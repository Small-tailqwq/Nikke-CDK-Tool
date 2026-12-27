import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { userStorage } from '../utils/storage'
import { createLogger } from '../utils/logger'

import {
  shouldRenewCookie,
  validateGlobalCookie,
  refreshCookieByCredential,
  isTransientError,
} from '../utils/api'
import { parseAndStandardizeCookie } from '../utils/cookieUtils.js'
import { showCustomMessage } from '../utils/customMessage'
import { getLoginCredential } from '../utils/credentialVault'
import { getCookieExpireDays } from '../utils/dateUtils'

// 创建用户存储模块的日志记录器
const logger = createLogger('UserStore')

const syncUserCookieExpiry = (user) => {
  if (!user || user.server === 'cn' || !user.cookie) {
    return user
  }

  if (user.cookieExpireDays === -1) {
    return user
  }

  const recalculatedDays = getCookieExpireDays(user.cookieActualExpireDate)
  if (recalculatedDays < 0) {
    return user
  }

  if (user.cookieExpireDays === recalculatedDays) {
    return user
  }

  return {
    ...user,
    cookieExpireDays: recalculatedDays,
  }
}

// 带重试的Cookie检测：上游临时错误（如1300015 system error）时自动重试，
// 明确失效（token无效等）则立即返回，避免把临时故障误判为Cookie失效
const detectCookieWithRetry = async (
  cookie,
  { retries = 2, interval = 3000, includePlayerInfo = false } = {}
) => {
  let lastResult = null
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, interval))
    }
    try {
      lastResult = await validateGlobalCookie(cookie, { includePlayerInfo })
    } catch (error) {
      lastResult = { success: false, authInvalid: false, message: error.message || '检测异常' }
    }
    if (lastResult.success) {
      return lastResult
    }
    if (lastResult.authInvalid || !isTransientError(lastResult.message)) {
      return lastResult
    }
    logger.debug(`Cookie检测遇到临时错误，第${attempt + 1}/${retries + 1}次重试: ${lastResult.message}`)
  }
  return lastResult
}

export const useUserStore = defineStore('user', () => {
  // 状态
  const users = ref(userStorage.loadUsers().map((user) => syncUserCookieExpiry(user)))
  const loading = ref(false)

  // 用于跟踪正在进行的Cookie检测，避免竞态条件
  const cookieDetectionMap = new Map()

  // 计算属性
  const userCount = computed(() => users.value.length)
  const userOptions = computed(() =>
    users.value.map((user) => ({
      label: user.name,
      value: user.id,
    }))
  )

  // 获取用户列表
  const fetchUsers = async () => {
    logger.startOperation('获取用户列表')
    loading.value = true
    try {
      let loadedUsers = userStorage.loadUsers()

      // 🔧 兼容性处理：检查并迁移老版本数据
      let hasUpdates = false
      loadedUsers = loadedUsers.map((user) => {
        // 优先判断cookieActualExpireDate字段
        if (user.server !== 'cn' && user.cookie) {
          if (user.cookieActualExpireDate) {
            const expireDate = new Date(user.cookieActualExpireDate)
            const now = new Date()
            if (expireDate > now) {
              // Cookie有效，跳过迁移
              return user
            }
          }
          // 只有没有cookieActualExpireDate或已过期，且cookie不含expires=时才迁移
          if (!user.cookieActualExpireDate && !user.cookie.includes('expires=')) {
            logger.info(`迁移用户${user.name}的Cookie数据`)
            const expireDate = new Date()
            const expireStr = expireDate.toUTCString()
            const migratedUser = {
              ...user,
              cookie: `${user.cookie}; expires=${expireStr}`,
              cookieOriginal: user.cookie,
              cookieExpireDays: 0,
              cookieActualExpireDate: expireDate.toISOString(),
              needsCookieUpdate: true,
            }
            hasUpdates = true
            return migratedUser
          }
        }
        // 对于新版本数据，确保有cookieOriginal字段
        if (user.server !== 'cn' && user.cookie && !user.cookieOriginal) {
          return {
            ...user,
            cookieOriginal: user.cookie,
          }
        }
        return user
      })

      const syncedUsers = loadedUsers.map((user) => syncUserCookieExpiry(user))
      if (JSON.stringify(syncedUsers) !== JSON.stringify(loadedUsers)) {
        loadedUsers = syncedUsers
        hasUpdates = true
      } else {
        loadedUsers = syncedUsers
      }

      // 如果有数据更新，保存到本地存储
      if (hasUpdates) {
        logger.info('保存迁移后的用户数据')
        userStorage.saveUsers(loadedUsers)
      }

      users.value = loadedUsers

      // 🔧 数据修复：检测并修正服务器类型
      await detectAndFixServerTypes()

      logger.operationSuccess('获取用户列表', { userCount: loadedUsers.length })
    } catch (error) {
      logger.operationError('获取用户列表', error)
      throw error
    } finally {
      loading.value = false
    }
  }

  // 添加用户
  const addUser = async (userData) => {
    logger.startOperation('添加用户', { userName: userData.name })
    try {
      const newUser = {
        id: Date.now(),
        ...userData,
        createTime: new Date().toLocaleString(),
      }
      if (userStorage.addUser(newUser)) {
        users.value.push(newUser)
        logger.operationSuccess('添加用户', { userId: newUser.id, userName: newUser.name })
        return newUser
      }
      throw new Error('保存失败')
    } catch (error) {
      logger.operationError('添加用户', error, { userData })
      throw error
    }
  }

  // 更新用户
  const updateUser = async (id, userData, options = {}) => {
    logger.startOperation('更新用户', { userId: id, updateFields: Object.keys(userData) })
    try {
      const index = users.value.findIndex((u) => u.id === id)
      if (index !== -1) {
        const cookieChanged = Boolean(
          userData.cookie && userData.cookie !== users.value[index].cookie
        )
        const cookieVerified = Boolean(options.cookieVerified)
        const updatedUser = {
          ...users.value[index],
          ...userData,
          id: users.value[index].id,
          createTime: users.value[index].createTime,
        }

        if (cookieVerified) {
          // 调用方已完成强鉴权校验：取消旧后台检测任务，避免旧结果回写覆盖最新状态
          if (cookieDetectionMap.has(id)) {
            logger.debug(`取消用户 ${updatedUser.name} 之前的Cookie检测任务`)
            const previousDetection = cookieDetectionMap.get(id)
            if (previousDetection.cancel) {
              previousDetection.cancel()
            }
            cookieDetectionMap.delete(id)
          }

          if (updatedUser.cookieExpireDays >= 0) {
            cookieWarnings.value = cookieWarnings.value.filter((w) => w.userId !== id)
            if (dailyCheckStatus.value.dismissedWarnings.includes(id)) {
              dailyCheckStatus.value.dismissedWarnings =
                dailyCheckStatus.value.dismissedWarnings.filter((uid) => uid !== id)
            }
            if (!dailyCheckStatus.value.checkedUserIds.includes(id)) {
              dailyCheckStatus.value.checkedUserIds.push(id)
            }
            saveDailyCheckStatus()
          }
        } else if (cookieChanged) {
          // 未经强鉴权的兜底分支：保留候选期限并立即触发强鉴权异步检测
          logger.info(`用户 ${updatedUser.name} 的Cookie已更新，重新检测状态`)

          const candidateDays =
            typeof userData.cookieExpireDays === 'number' && userData.cookieExpireDays > 0
              ? userData.cookieExpireDays
              : 30
          const candidateExpireDate = userData.cookieActualExpireDate

          // 重置Cookie状态，等待强鉴权结果确认后再写入有效期
          updatedUser.cookieExpireDays = undefined
          updatedUser.cookieActualExpireDate = undefined
          updatedUser.needsCookieUpdate = false

          // 从每日检测状态中移除，允许重新检测
          if (dailyCheckStatus.value.checkedUserIds.includes(id)) {
            dailyCheckStatus.value.checkedUserIds = dailyCheckStatus.value.checkedUserIds.filter(
              (uid) => uid !== id
            )
          }
          if (dailyCheckStatus.value.dismissedWarnings.includes(id)) {
            dailyCheckStatus.value.dismissedWarnings =
              dailyCheckStatus.value.dismissedWarnings.filter((uid) => uid !== id)
          }
          saveDailyCheckStatus()

          // 🔧 修复竞态条件：取消之前的检测任务
          if (cookieDetectionMap.has(id)) {
            logger.debug(`取消用户 ${updatedUser.name} 之前的Cookie检测任务`)
            const previousDetection = cookieDetectionMap.get(id)
            if (previousDetection.cancel) {
              previousDetection.cancel()
            }
          }

          // 异步检测新Cookie状态，使用Promise避免setTimeout的问题
          const detectionPromise = (async () => {
            try {
              // 添加取消标志
              let isCancelled = false
              const detection = {
                cancel: () => {
                  isCancelled = true
                },
              }
              cookieDetectionMap.set(id, detection)

              const result = await detectCookieWithRetry(userData.cookie, {
                includePlayerInfo: true,
              })

              // 检查是否被取消
              if (isCancelled) {
                logger.debug(`用户 ${updatedUser.name} 的Cookie检测被取消`)
                return
              }

              if (result.success) {
                logger.operationSuccess('用户 Cookie检测', {
                  userName: updatedUser.name,
                  status: '正常',
                })
                const nextExpireDate =
                  candidateExpireDate ||
                  new Date(Date.now() + candidateDays * 24 * 60 * 60 * 1000).toISOString()
                await updateUser(
                  id,
                  {
                    cookieExpireDays: candidateDays,
                    cookieActualExpireDate: nextExpireDate,
                    ...(result.playerInfo ? { playerInfo: result.playerInfo } : {}),
                  },
                  { cookieVerified: true }
                )
              } else if (!result.authInvalid && isTransientError(result.message)) {
                // 上游临时错误（如1300015 system error）：不覆盖当前状态，避免误判
                logger.warn(`用户 ${updatedUser.name} 的Cookie检测遇到临时错误，保持当前状态`, {
                  message: result.message,
                })
              } else {
                logger.warn(`用户 ${updatedUser.name} 的新Cookie仍然无效`, {
                  message: result.message,
                })
                await updateUser(
                  id,
                  {
                    cookieExpireDays: -1,
                    cookieActualExpireDate: new Date().toISOString(),
                  },
                  { cookieVerified: true }
                )
              }
            } catch (error) {
              logger.operationError(`检测用户 ${updatedUser.name} 新Cookie状态`, error)
            } finally {
              // 清理检测记录
              cookieDetectionMap.delete(id)
            }
          })()

          // 存储检测Promise
          cookieDetectionMap.set(id, { ...cookieDetectionMap.get(id), promise: detectionPromise })
        }

        users.value[index] = updatedUser
        if (!userStorage.saveUsers(users.value)) {
          throw new Error('保存到本地存储失败')
        }
        logger.operationSuccess('更新用户', { userId: id, userName: updatedUser.name })
        return true
      }
      throw new Error('用户不存在')
    } catch (error) {
      logger.operationError('更新用户', error, { userId: id, userData })
      throw error
    }
  }

  // 删除用户
  const deleteUser = async (id) => {
    logger.startOperation('删除用户', { userId: id })
    try {
      const user = users.value.find((u) => u.id === id)
      const userName = user?.name || `ID:${id}`

      if (userStorage.deleteUser(id)) {
        users.value = users.value.filter((u) => u.id !== id)
        logger.operationSuccess('删除用户', { userId: id, userName })
        return true
      }
      throw new Error('删除失败')
    } catch (error) {
      logger.operationError('删除用户', error, { userId: id })
      throw error
    }
  }

  // 获取用户信息
  const getUserById = (id) => {
    // 确保类型匹配，支持字符串和数字类型的ID
    if (id === null || id === undefined) {
      logger.debug('getUserById: 无效的ID，为null或undefined')
      return null
    }

    // 将id转换为字符串进行比较，确保能匹配
    const idStr = String(id)
    logger.debug(`getUserById: 尝试查找ID=${idStr} (类型: ${typeof id})`)

    const user = users.value.find((u) => String(u.id) === idStr)
    if (user) {
      logger.debug(`getUserById: 找到用户 ${user.name}, ID=${user.id}`)
      return user
    } else {
      logger.debug(`getUserById: 未找到ID为${idStr}的用户`)
      return null
    }
  }

  // Cookie状态检测相关状态
  const cookieWarnings = ref([]) // 当前显示的Cookie警告
  const dailyCheckStatus = ref({
    lastCheckDate: null,
    checkedUserIds: [], // 今日已检测的用户ID
    dismissedWarnings: [], // 今日已关闭的警告用户ID
  })

  // 初始化每日检测状态
  const initDailyCheckStatus = () => {
    try {
      const stored = localStorage.getItem('nikke_daily_cookie_check')
      if (stored) {
        const parsed = JSON.parse(stored)
        const today = new Date().toDateString()

        // 如果不是今天的数据，重置状态
        if (parsed.lastCheckDate !== today) {
          dailyCheckStatus.value = {
            lastCheckDate: today,
            checkedUserIds: [],
            dismissedWarnings: [],
          }
          saveDailyCheckStatus()
          logger.info('每日检测状态已重置为今日')
        } else {
          dailyCheckStatus.value = parsed
          logger.debug('已加载今日的检测状态')
        }
      } else {
        // 首次访问，初始化
        dailyCheckStatus.value = {
          lastCheckDate: new Date().toDateString(),
          checkedUserIds: [],
          dismissedWarnings: [],
        }
        saveDailyCheckStatus()
        logger.info('首次访问，已初始化每日检测状态')
      }
    } catch (error) {
      logger.operationError('初始化每日检测状态', error)
      dailyCheckStatus.value = {
        lastCheckDate: new Date().toDateString(),
        checkedUserIds: [],
        dismissedWarnings: [],
      }
    }
  }

  // 保存每日检测状态
  const saveDailyCheckStatus = () => {
    try {
      localStorage.setItem('nikke_daily_cookie_check', JSON.stringify(dailyCheckStatus.value))
    } catch (error) {
      logger.operationError('保存每日检测状态失败', error)
    }
  }

  /**
   * 每日首次访问时自动检测所有国际服用户的Cookie状态
   * 检测到问题会显示常驻警告提示
   */
  const performDailyCookieCheck = async () => {
    try {
      console.log('[UserStore] 开始每日Cookie状态检测')

      // 获取所有国际服用户（排除国服用户）
      const globalUsers = users.value.filter((user) => {
        // 只检测国际服和港澳台服用户
        if (user.server === 'cn' || !user.cookie) {
          return false
        }

        // 已异常用户每天重新验证一次，避免上游临时错误导致的误判永久持续
        // （但已主动关闭警告的用户跳过，尊重用户选择）
        if (user.cookieExpireDays < 0) {
          if (dailyCheckStatus.value.dismissedWarnings.includes(user.id)) {
            console.log(`[CookieCheck] 跳过已关闭警告的异常用户: ${user.name}`)
            return false
          }
          console.log(`[CookieCheck] 重新验证已异常用户: ${user.name} (状态: ${user.cookieExpireDays})`)
          return true
        }

        // 跳过今日已检测的用户
        if (dailyCheckStatus.value.checkedUserIds.includes(user.id)) {
          console.log(`[CookieCheck] 跳过今日已检测用户: ${user.name}`)
          return false
        }

        // 跳过今日已关闭警告的用户
        if (dailyCheckStatus.value.dismissedWarnings.includes(user.id)) {
          console.log(`[CookieCheck] 跳过今日已关闭警告用户: ${user.name}`)
          return false
        }

        return true
      })

      if (globalUsers.length === 0) {
        console.log('[UserStore] 没有需要检测的用户')
        return
      }

      console.log(
        `[UserStore] 发现${globalUsers.length}个用户需要检测Cookie状态:`,
        globalUsers.map((u) => `${u.name}(当前${u.cookieExpireDays}天)`)
      )

      let checkedCount = 0
      let problemUsers = []

      // 检测每个用户的Cookie状态
      for (const user of globalUsers) {
        try {
          console.log(`[CookieCheck] 正在检测用户 ${user.name} 的Cookie状态...`)

          // 调用API检测Cookie有效性（临时错误自动重试）
          const result = await detectCookieWithRetry(user.cookie, { includePlayerInfo: true })

          // 标记为已检测
          dailyCheckStatus.value.checkedUserIds.push(user.id)
          checkedCount++

          if (!result.success) {
            if (isTransientError(result.message)) {
              // 重试后仍失败：每日检测是"当日最终判定"，为避免真正失效的Cookie静默
              // 仍标记为异常（误标可由次日的重新验证自愈），仅调整提示语义
              console.warn(
                `[CookieCheck] 用户 ${user.name} 检测多次失败(可能为上游临时错误)，标记为异常并等待次日重新验证:`,
                result.message
              )
            }

            // Cookie失效，添加到问题用户列表
            problemUsers.push({
              user: user,
              problem: 'invalid',
              message: result.message || 'Cookie已失效',
            })

            // 更新用户状态为异常
            await updateUser(
              user.id,
              {
                cookieExpireDays: -1,
                cookieActualExpireDate: new Date().toISOString(),
              },
              { cookieVerified: true }
            )

            console.log(`[CookieCheck] 用户 ${user.name} Cookie已失效`)
          } else {
            console.log(`[CookieCheck] 用户 ${user.name} Cookie状态正常`)

            // 如果之前被误判为异常，检测成功则恢复状态
            if (user.cookieExpireDays < 0) {
              const expireDays = 30
              await updateUser(
                user.id,
                {
                  cookieExpireDays: expireDays,
                  cookieActualExpireDate: new Date(
                    Date.now() + expireDays * 24 * 60 * 60 * 1000
                  ).toISOString(),
                  needsCookieUpdate: false,
                  needsApiValidation: false,
                },
                { cookieVerified: true }
              )
              console.log(`[CookieCheck] 用户 ${user.name} 的Cookie状态已恢复`)

              // 从已关闭警告中移除，允许下次正常检测
              if (dailyCheckStatus.value.dismissedWarnings.includes(user.id)) {
                dailyCheckStatus.value.dismissedWarnings = dailyCheckStatus.value.dismissedWarnings.filter(
                  (uid) => uid !== user.id
                )
                saveDailyCheckStatus()
              }
            }

            // 如果检测成功，可以更新角色信息（可选）
            if (result.playerInfo) {
              await updateUser(
                user.id,
                {
                  playerInfo: result.playerInfo,
                },
                { cookieVerified: true }
              )
            }
          }
        } catch (error) {
          console.warn(`[CookieCheck] 检测用户 ${user.name} 时出错:`, error)

          // 标记为已检测（避免重复检测）
          dailyCheckStatus.value.checkedUserIds.push(user.id)
          checkedCount++

          // 如果是明确的认证错误，标记为问题用户
          if (
            error.message &&
            (error.message.includes('token is invalid') ||
              error.message.includes('无法从Cookie中提取') ||
              error.message.includes('认证失败'))
          ) {
            problemUsers.push({
              user: user,
              problem: 'error',
              message: '检测失败，可能已失效',
            })

            // 更新用户状态为异常
            await updateUser(
              user.id,
              {
                cookieExpireDays: -1,
                cookieActualExpireDate: new Date().toISOString(),
              },
              { cookieVerified: true }
            )
          }
        }
      }

      // 保存检测状态
      saveDailyCheckStatus()

      // 生成警告信息
      if (problemUsers.length > 0) {
        const newWarnings = problemUsers.map((item) => ({
          id: `cookie-warning-${item.user.id}`,
          userId: item.user.id,
          userName: item.user.name,
          userServer: item.user.server,
          problem: item.problem,
          message: item.message,
          timestamp: new Date().toISOString(),
        }))

        // 添加到警告列表
        cookieWarnings.value.push(...newWarnings)

        console.log(`[CookieCheck] 发现${problemUsers.length}个用户存在Cookie问题，已生成警告`)
      }

      console.log(
        `[UserStore] 每日Cookie状态检测完成：检测${checkedCount}个用户，发现${problemUsers.length}个问题`
      )
    } catch (error) {
      console.error('[UserStore] 每日Cookie状态检测异常:', error)
    }
  }

  // 关闭特定的Cookie警告
  const dismissCookieWarning = (warningId, userId) => {
    // 从警告列表中移除
    cookieWarnings.value = cookieWarnings.value.filter((w) => w.id !== warningId)

    // 标记为今日已关闭
    if (userId && !dailyCheckStatus.value.dismissedWarnings.includes(userId)) {
      dailyCheckStatus.value.dismissedWarnings.push(userId)
      saveDailyCheckStatus()
    }

    console.log(`[CookieWarning] 已关闭警告: ${warningId}`)
  }

  // 关闭所有Cookie警告
  const dismissAllCookieWarnings = () => {
    const userIds = cookieWarnings.value.map((w) => w.userId)

    // 清空警告列表
    cookieWarnings.value = []

    // 标记所有为今日已关闭
    userIds.forEach((userId) => {
      if (!dailyCheckStatus.value.dismissedWarnings.includes(userId)) {
        dailyCheckStatus.value.dismissedWarnings.push(userId)
      }
    })

    saveDailyCheckStatus()
    console.log('[CookieWarning] 已关闭所有警告')
  }

  const refreshCookieBySavedCredential = async (user) => {
    const credential = getLoginCredential(user)
    if (!credential) {
      return { success: false, message: '未保存账号密码凭证' }
    }

    const result = await refreshCookieByCredential(
      credential.email,
      credential.password,
      '',
      '',
      ''
    )
    if (!result.success || !result.cookie) {
      return {
        success: false,
        message: result.message || '凭证登录失败',
      }
    }

    const parseResult = parseAndStandardizeCookie(result.cookie)
    if (!parseResult.isValid) {
      return {
        success: false,
        message: parseResult.error || '登录返回的Cookie格式不完整',
      }
    }
    const cleanCookie = parseResult.standardCookie
    const authCheck = await detectCookieWithRetry(cleanCookie, {
      retries: 1,
      interval: 1500,
      includePlayerInfo: true,
    })
    if (!authCheck.success) {
      return {
        success: false,
        message: `获取到的Token未通过游戏强鉴权：${authCheck.message || '游戏未登录或Cookie已过期'}`,
      }
    }
    const expireDays = 30
    const expireAt = new Date(Date.now() + expireDays * 24 * 60 * 60 * 1000).toISOString()

    await updateUser(
      user.id,
      {
        cookie: cleanCookie,
        cookieOriginal: cleanCookie,
        cookieExpireDays: expireDays,
        cookieActualExpireDate: expireAt,
        needsCookieUpdate: false,
        needsApiValidation: false,
        uid: result.uid || user.uid,
        ...(authCheck.playerInfo ? { playerInfo: authCheck.playerInfo } : {}),
      },
      { cookieVerified: true }
    )

    return {
      success: true,
      data: {
        newCookie: cleanCookie,
        expireDays,
        expireAt,
        totalCookies: cleanCookie.split(';').filter(Boolean).length,
        hasGameToken: cleanCookie.includes('game_token='),
        source: 'credential',
      },
    }
  }

  /**
   * 自动检测并续期临近过期的Cookie
   * 页面加载时执行，自动为需要续期的用户进行Cookie续期
   */
  const performAutoRenewal = async () => {
    try {
      console.log('[UserStore] 开始自动Cookie续期检测')

      // 过滤出需要续期的用户（国际服/港澳台服，且Cookie剩余天数≤7天）
      const usersNeedRenewal = users.value.filter((user) => {
        if (user.server === 'cn' || !user.cookie) {
          return false
        }
        const expireDays =
          user.cookieExpireDays === -1 ? -1 : getCookieExpireDays(user.cookieActualExpireDate)
        return shouldRenewCookie(expireDays, 7)
      })

      if (usersNeedRenewal.length === 0) {
        console.log('[UserStore] 没有用户需要自动续期')
        return
      }

      console.log(
        `[UserStore] 发现${usersNeedRenewal.length}个用户需要自动续期:`,
        usersNeedRenewal.map((u) => `${u.name}(${u.cookieExpireDays}天)`)
      )

      let renewedCount = 0
      let failedCount = 0
      let skippedCount = 0

      // 为每个需要续期的用户执行续期
      for (const user of usersNeedRenewal) {
        try {
          console.log(`[UserStore] 正在为用户 ${user.name} 自动续期Cookie...`)

          const hasCredential = Boolean(getLoginCredential(user))
          if (!hasCredential) {
            skippedCount++
            console.warn(
              `[UserStore] 用户 ${user.name} 未保存账号密码，跳过自动续期（旧 cookie 续期不会真正延长上游会话）`
            )
            continue
          }

          const result = await refreshCookieBySavedCredential(user)

          if (result.success) {
            // 🚨 检查是否包含关键的game_token
            if (!result.data.hasGameToken) {
              console.error(`❌ [UserStore] 用户 ${user.name} 自动续期失败：响应中未包含game_token`)
              failedCount++
              continue
            }

            renewedCount++
            console.log(
              `[UserStore] 用户 ${user.name} Cookie自动续期成功，新有效期：${result.data.expireDays}天，获取了${result.data.totalCookies}个Cookie，过期日期：${result.data.expireAt}`
            )
          } else {
            failedCount++
            console.warn(`[UserStore] 用户 ${user.name} Cookie自动续期失败:`, result.message)
          }
        } catch (error) {
          failedCount++
          console.error(`[UserStore] 用户 ${user.name} Cookie自动续期异常:`, error)
        }
      }

      // 显示续期结果摘要
      if (renewedCount > 0) {
        const parts = [`成功${renewedCount}个`]
        if (failedCount > 0) parts.push(`失败${failedCount}个`)
        if (skippedCount > 0) parts.push(`跳过${skippedCount}个`)
        const message = `自动续期完成：${parts.join('，')}`

        showCustomMessage(message, failedCount > 0 ? 'warning' : 'success')
      } else if (failedCount > 0) {
        showCustomMessage(`自动续期失败：${failedCount}个用户续期失败`, 'error')
      }

      console.log(
        `[UserStore] 自动Cookie续期完成：成功${renewedCount}个，失败${failedCount}个，跳过${skippedCount}个`
      )
    } catch (error) {
      console.error('[UserStore] 自动Cookie续期检测异常:', error)
    }
  }

  // 🔧 检测并修复用户的服务器类型
  const detectAndFixServerTypes = async () => {
    try {
      // 检查是否已经执行过修复（避免重复执行）
      const fixedFlag = localStorage.getItem('server_types_fixed_v2') // 🔧 更新版本号
      if (fixedFlag === 'true') {
        logger.debug('服务器类型修复已执行过，跳过')
        return
      }

      logger.startOperation('检测并修复服务器类型')
      let hasChanges = false
      const fixedUsers = []

      // 检查每个用户的服务器类型
      for (const user of users.value) {
        if (user.server === 'cn' || !user.cookie) {
          continue // 跳过国服用户和没有Cookie的用户
        }

        // 🔧 使用新的异步检测逻辑
        try {
          const detectionResult = await detectServerFromCookieAsync(user.cookie)

          if (
            detectionResult &&
            detectionResult.detectedServer &&
            detectionResult.confidence > 0.8 &&
            detectionResult.detectedServer !== user.server
          ) {
            logger.info(
              `检测到用户 ${user.name} 的服务器类型需要修复: ${user.server} -> ${detectionResult.detectedServer} (${detectionResult.suggestion})`
            )

            // 更新用户的服务器类型
            const updatedUser = {
              ...user,
              server: detectionResult.detectedServer,
            }

            // 更新内存中的用户数据
            const userIndex = users.value.findIndex((u) => u.id === user.id)
            if (userIndex !== -1) {
              users.value[userIndex] = updatedUser
              hasChanges = true
              fixedUsers.push({
                name: user.name,
                from: user.server,
                to: detectionResult.detectedServer,
                reason: detectionResult.suggestion,
              })
            }
          }
        } catch (error) {
          logger.warn(`检测用户 ${user.name} 的服务器类型失败:`, error)
          // 继续处理其他用户，不中断整个修复过程
        }
      }

      // 如果有变更，保存到存储
      if (hasChanges) {
        userStorage.saveUsers(users.value)
        logger.operationSuccess('服务器类型修复完成', {
          fixedCount: fixedUsers.length,
          details: fixedUsers,
        })

        // 显示修复结果给用户
        if (fixedUsers.length > 0) {
          const message = `已自动修复 ${fixedUsers.length} 个用户的服务器类型`
          console.log('🔧 服务器类型自动修复完成:', fixedUsers)
        }
      } else {
        logger.info('所有用户的服务器类型都正确，无需修复')
      }

      // 标记修复已完成（使用新版本号）
      localStorage.setItem('server_types_fixed_v2', 'true')
    } catch (error) {
      logger.operationError('服务器类型修复失败', error)
    }
  }

  // 🔧 新的异步服务器检测函数（基于region_name）
  const detectServerFromCookieAsync = async (cookieStr) => {
    if (!cookieStr || typeof cookieStr !== 'string') {
      return null
    }

    try {
      // 导入API函数
      const { getGlobalUserCompleteInfo } = await import('../utils/api.js')

      // 从Cookie中提取game_channelid用于日志记录
      const channelMatch = cookieStr.match(/game_channelid=([^;]+)/)
      const channelId = channelMatch ? parseInt(channelMatch[1]) : null

      let detectedServer = null
      let confidence = 0
      let suggestion = null

      // 🔧 通过获取用户信息中的region_name来准确判断服务器类型
      try {
        const userInfoResult = await getGlobalUserCompleteInfo(cookieStr)

        if (userInfoResult.success && userInfoResult.data && userInfoResult.data.region_name) {
          const regionName = userInfoResult.data.region_name

          // 根据region_name的模式判断服务器类型
          // 国际服区域：全球区、韩区、日区、北美区、东南亚区等
          if (
            regionName === '日区' ||
            regionName === '全球区' ||
            regionName === '韩区' ||
            regionName === '北美区' ||
            regionName === '东南亚区' ||
            regionName === 'Japan' ||
            regionName === 'Global' ||
            regionName === 'Korea' ||
            regionName === 'NA' ||
            regionName === 'SEA'
          ) {
            detectedServer = 'global'
            confidence = 0.95
            suggestion = `检测到国际服特征 (游戏服区: ${regionName})`
          } else if (regionName.startsWith('区域')) {
            detectedServer = 'tw'
            confidence = 0.95
            suggestion = `检测到港澳台服特征 (游戏服区: ${regionName})`
          } else {
            // 其他情况，根据名称特征进行推测
            if (regionName.includes('区') && !regionName.startsWith('区域')) {
              // 包含"区"但不是"区域XX"格式的，可能是国际服的其他区域
              detectedServer = 'global'
              confidence = 0.7
              suggestion = `根据游戏服区"${regionName}"推测为国际服`
            } else {
              // 完全未知的区域名称
              return null
            }
          }

          return {
            detectedServer,
            confidence,
            channelId,
            suggestion,
            regionName,
          }
        }
      } catch (apiError) {
        logger.warn('通过API检测服务器类型失败:', apiError)
        // API调用失败，不进行修复
        return null
      }

      return null
    } catch (error) {
      logger.warn('服务器类型检测失败:', error)
      return null
    }
  }

  return {
    // 状态
    users,
    loading,
    // hasTutorialShown, // This line is removed
    cookieWarnings,
    dailyCheckStatus,

    // 计算属性
    userCount,
    userOptions,

    // 方法
    fetchUsers,
    addUser,
    updateUser,
    deleteUser,
    getUserById,

    // Cookie检测和管理方法
    initDailyCheckStatus,
    performDailyCookieCheck,
    dismissCookieWarning,
    dismissAllCookieWarnings,

    // 服务器类型修复方法
    detectAndFixServerTypes,

    // Cookie自动续期方法
    performAutoRenewal,
  }
})
