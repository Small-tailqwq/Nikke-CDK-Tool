const DAY_MS = 24 * 60 * 60 * 1000

export const GAME_COOKIE_NAMES = [
  'game_token',
  'game_uid',
  'game_openid',
  'game_gameid',
  'game_channelid',
  'game_user_name',
  'game_adult_status',
  'game_login_game',
]

export const REQUIRED_GLOBAL_COOKIE_FIELDS = [
  'game_token',
  'game_gameid',
  'game_openid',
  'game_uid',
  'game_channelid',
  'game_user_name',
]

const COOKIE_ATTRIBUTE_NAMES = new Set([
  'expires',
  'max-age',
  'path',
  'domain',
  'secure',
  'httponly',
  'samesite',
  'priority',
  'partitioned',
])

const AUTH_INVALID_CODES = new Set([300001, 300002, 401, 403, 1100001, 1300001])
const AUTH_INVALID_MSG_RE =
  /game\s*not\s*login|not\s*login|unauth|token\s*(?:is\s*)?(?:invalid|expired)|login\s*expired|invalid\s*token|未登录|过期|失效|认证失败/i

const getEntryTier = (entry, nowMs) => {
  if (entry.expireTime !== null && entry.expireTime > nowMs) return 2
  if (entry.expireTime === null) return 1
  return 0
}

const shouldReplaceCookieEntry = (existing, candidate, nowMs) => {
  const existingTier = getEntryTier(existing, nowMs)
  const candidateTier = getEntryTier(candidate, nowMs)
  if (candidateTier !== existingTier) {
    return candidateTier > existingTier
  }
  if (candidate.expireTime !== null && existing.expireTime !== null) {
    return candidate.expireTime >= existing.expireTime
  }
  return true
}

/**
 * 解析 Application 面板格式 Cookie（制表符分隔），按 key 去重并优先保留过期时间更晚者。
 * @param {string} cookieStr
 * @param {Date} [now=new Date()]
 */
export function parseApplicationCookie(cookieStr, now = new Date()) {
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  const cookieLines = String(cookieStr || '')
    .split(/\r?\n/)
    .filter((line) => line.trim())
  const cookieEntries = new Map()

  for (const line of cookieLines) {
    const parts = line.split('\t')
    if (parts.length < 5) continue

    const cookieName = parts[0]?.trim()
    const cookieValue = parts[1]?.trim()
    const expireDateStr = parts[4]?.trim()

    if (!GAME_COOKIE_NAMES.includes(cookieName) || !cookieValue) continue

    let expireTime = null
    if (expireDateStr && expireDateStr !== 'Session') {
      const parsedTs = new Date(expireDateStr).getTime()
      if (!Number.isNaN(parsedTs)) {
        expireTime = parsedTs
      }
    }

    const candidate = { value: cookieValue, expireTime }
    const existing = cookieEntries.get(cookieName)
    if (!existing || shouldReplaceCookieEntry(existing, candidate, nowMs)) {
      cookieEntries.set(cookieName, candidate)
    }
  }

  const missingFields = REQUIRED_GLOBAL_COOKIE_FIELDS.filter(
    (field) => !cookieEntries.get(field)?.value
  )

  if (missingFields.length > 0) {
    return {
      standardCookie: '',
      originalCookie: cookieStr,
      expireDays: -1,
      expireDate: null,
      isValid: false,
      error: `缺少必需的Cookie字段: ${missingFields.join(', ')}`,
    }
  }

  const standardCookie = Array.from(cookieEntries.entries())
    .map(([key, entry]) => `${key}=${entry.value}`)
    .join('; ')

  const tokenEntry = cookieEntries.get('game_token')
  let expireDays = 30
  let expireDate

  if (tokenEntry?.expireTime !== null && tokenEntry.expireTime > nowMs) {
    const diffTime = tokenEntry.expireTime - nowMs
    expireDays = Math.min(30, Math.max(1, Math.ceil(diffTime / DAY_MS)))
    expireDate = new Date(tokenEntry.expireTime).toISOString()
  } else if (tokenEntry?.expireTime !== null && tokenEntry.expireTime <= nowMs) {
    expireDays = 0
    expireDate = new Date(tokenEntry.expireTime).toISOString()
  } else {
    expireDate = new Date(nowMs + 30 * DAY_MS).toISOString()
  }

  return {
    standardCookie,
    originalCookie: cookieStr,
    expireDays,
    expireDate,
    isValid: true,
    error: null,
  }
}

/**
 * 解析标准 Cookie 字符串（分号分隔），按 key 去重并拒绝空值伪造。
 * @param {string} cookieStr
 * @param {Date} [now=new Date()]
 */
export function parseStandardCookie(cookieStr, now = new Date()) {
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  const cookieMap = new Map()
  const segments = String(cookieStr || '').split(';')

  for (const segment of segments) {
    const trimmed = segment.trim()
    if (!trimmed) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex <= 0) continue

    const key = trimmed.slice(0, eqIndex).trim()
    const value = trimmed.slice(eqIndex + 1).trim()
    if (!key || !value) continue
    if (COOKIE_ATTRIBUTE_NAMES.has(key.toLowerCase())) continue

    cookieMap.set(key, value)
  }

  const missingFields = REQUIRED_GLOBAL_COOKIE_FIELDS.filter((field) => !cookieMap.get(field))

  if (missingFields.length > 0) {
    return {
      standardCookie: '',
      originalCookie: cookieStr,
      expireDays: -1,
      expireDate: null,
      isValid: false,
      error: `缺少必需的Cookie字段: ${missingFields.join(', ')}`,
    }
  }

  const standardCookie = Array.from(cookieMap.entries())
    .map(([key, value]) => `${key}=${value}`)
    .join('; ')

  return {
    standardCookie,
    originalCookie: cookieStr,
    expireDays: 30,
    expireDate: new Date(nowMs + 30 * DAY_MS).toISOString(),
    isValid: true,
    error: null,
  }
}

/**
 * 统一解析并标准化国际服/港澳台服 Cookie。
 * @param {string} cookieInput
 * @param {Date} [now=new Date()]
 */
export function parseAndStandardizeCookie(cookieInput, now = new Date()) {
  if (!cookieInput || !cookieInput.trim()) {
    return {
      standardCookie: '',
      originalCookie: '',
      expireDays: 0,
      expireDate: null,
      isValid: false,
      error: 'Cookie输入为空',
    }
  }

  const originalCookie = cookieInput.trim()

  try {
    if (originalCookie.includes('\t')) {
      return parseApplicationCookie(originalCookie, now)
    }
    return parseStandardCookie(originalCookie, now)
  } catch (error) {
    return {
      standardCookie: '',
      originalCookie,
      expireDays: -1,
      expireDate: null,
      isValid: false,
      error: `Cookie解析失败: ${error.message}`,
    }
  }
}

/**
 * 判断检测失败是否属于上游临时错误（如 1300015 system error、网络抖动）。
 * @param {string} message
 * @returns {boolean}
 */
export function isTransientCookieCheckError(message) {
  if (!message || typeof message !== 'string') return true
  const text = message.toLowerCase()
  return (
    /system error/i.test(text) ||
    /network|failed to fetch|fetch failed|timeout|aborted|econn|socket|eai_again/i.test(text) ||
    /网络错误|暂时|临时|稍后重试|超时|连接失败/i.test(text) ||
    /http 5\d\d/i.test(text) ||
    /^5\d\d$/.test(text.trim())
  )
}

/**
 * 对游戏侧强鉴权接口（/api/game/proxy/Game/*）的响应进行分类。
 * @param {Object|null|undefined} payload
 * @param {any} [error=null]
 */
export function classifyGameProxyAuthResponse(payload, error = null) {
  let effectivePayload = payload

  if (error) {
    const responseData = error?.response?.data
    if (responseData && typeof responseData === 'object' && 'code' in responseData) {
      effectivePayload = responseData
    } else {
      const status = error?.response?.status
      if (status === 401 || status === 403) {
        return {
          valid: false,
          authInvalid: true,
          transient: false,
          code: status,
          message: '游戏未登录或Cookie已过期',
        }
      }
      return {
        valid: false,
        authInvalid: false,
        transient: true,
        code: status ?? -1,
        message: error?.message || '网络错误，请稍后重试',
      }
    }
  }

  const code = effectivePayload?.code
  const numericCode = Number(code)
  const msg = typeof effectivePayload?.msg === 'string' ? effectivePayload.msg.trim() : ''

  if (code === 0) {
    return {
      valid: true,
      authInvalid: false,
      transient: false,
      code: 0,
      message: '验证通过',
    }
  }

  if (code === 300001 || AUTH_INVALID_CODES.has(numericCode) || AUTH_INVALID_MSG_RE.test(msg)) {
    const message =
      code === 300001
        ? '游戏未登录或Cookie已过期 (300001)'
        : msg
          ? `${msg} (${code ?? -1})`
          : `游戏未登录或Cookie已过期 (${code ?? -1})`
    return {
      valid: false,
      authInvalid: true,
      transient: false,
      code: code ?? -1,
      message,
    }
  }

  if (numericCode === 1300015 || (msg !== '' && isTransientCookieCheckError(msg))) {
    return {
      valid: false,
      authInvalid: false,
      transient: true,
      code: code ?? -1,
      message: msg || `上游临时错误 (${code ?? -1})`,
    }
  }

  return {
    valid: false,
    authInvalid: true,
    transient: false,
    code: code ?? -1,
    message: msg ? `${msg} (${code ?? -1})` : `游戏侧鉴权未通过 (${code ?? -1})`,
  }
}

/**
 * 依赖注入版国际服 Cookie 强鉴权校验器。
 * 必须通过游戏侧强鉴权接口（GetCdkRedemptionHistory），GetUserGamePlayerInfo 仅用于补充展示信息。
 * @param {string} cookie
 * @param {{ requestGameHistory: Function, fetchCompletePlayerInfo?: Function }} deps
 * @param {{ includePlayerInfo?: boolean, now?: Date }} [options={}]
 */
export async function validateGlobalCookieWithDeps(
  cookie,
  { requestGameHistory, fetchCompletePlayerInfo },
  options = {}
) {
  const { includePlayerInfo = true, now = new Date() } = options
  const parsed = parseAndStandardizeCookie(cookie, now)

  if (!parsed.isValid) {
    return {
      success: false,
      authInvalid: true,
      transient: false,
      code: -1,
      message: parsed.error,
      data: null,
      playerInfo: null,
      standardCookie: '',
      parseResult: parsed,
    }
  }

  let historyPayload = null
  let caughtError = null
  try {
    historyPayload = await requestGameHistory(parsed.standardCookie)
  } catch (error) {
    caughtError = error
  }

  const auth = classifyGameProxyAuthResponse(historyPayload, caughtError)
  if (!auth.valid) {
    return {
      success: false,
      authInvalid: auth.authInvalid,
      transient: auth.transient,
      code: auth.code,
      message: auth.message,
      data: null,
      playerInfo: null,
      standardCookie: parsed.standardCookie,
      parseResult: parsed,
    }
  }

  let playerData = null
  if (includePlayerInfo && typeof fetchCompletePlayerInfo === 'function') {
    try {
      const infoResult = await fetchCompletePlayerInfo(parsed.standardCookie)
      if (infoResult?.success && infoResult.data) {
        playerData = infoResult.data
      }
    } catch {
      // 展示信息拉取失败不推翻强鉴权结果
    }
  }

  return {
    success: true,
    authInvalid: false,
    transient: false,
    code: 0,
    message: '验证通过',
    data: playerData,
    playerInfo: playerData,
    standardCookie: parsed.standardCookie,
    parseResult: parsed,
  }
}

/**
 * 构建编辑弹窗打开时的 Cookie 初始快照。
 * @param {Object} userData
 */
export function createInitialEditCookieState(userData) {
  const rawCookie = String(userData?.cookieOriginal || userData?.cookie || '').trim()
  const storedCookie = String(userData?.cookie || '').trim()
  const parsed = parseAndStandardizeCookie(storedCookie || rawCookie)
  return {
    rawCookie,
    storedCookie,
    standardCookie: parsed.isValid ? parsed.standardCookie : '',
    cookieExpireDays: typeof userData?.cookieExpireDays === 'number' ? userData.cookieExpireDays : 0,
    cookieActualExpireDate: userData?.cookieActualExpireDate || null,
  }
}

/**
 * 判断编辑弹窗中的 Cookie 文本相对于打开前是否未改动。
 * @param {string} cookieInput
 * @param {Object|null} initialState
 */
export function isCookieUnchangedInEdit(cookieInput, initialState) {
  if (!initialState) return false
  const trimmed = String(cookieInput || '').trim()
  if (trimmed === initialState.rawCookie) return true
  const parsed = parseAndStandardizeCookie(trimmed)
  return Boolean(
    parsed.isValid &&
      initialState.standardCookie &&
      parsed.standardCookie === initialState.standardCookie
  )
}

/**
 * 计算编辑/新增用户弹窗保存时的 Cookie 处理决策。
 */
export function resolveCookieSavePlan({
  isEdit,
  cookieInput,
  initialState,
  validationState,
  manualExpireDaysEdit = false,
  manualExpireDays = 30,
  manualActualExpireDate = null,
  now = new Date(),
}) {
  const nowDate = now instanceof Date ? now : new Date(now)
  const parseResult = parseAndStandardizeCookie(cookieInput, nowDate)

  if (!parseResult.isValid) {
    return {
      allowed: false,
      needsValidation: false,
      reason: parseResult.error,
      cookieExpireDays: -1,
    }
  }

  const unchanged = Boolean(isEdit && isCookieUnchangedInEdit(cookieInput, initialState))
  const matchedStatus =
    validationState?.targetCookie === parseResult.standardCookie ? validationState.status : 'idle'

  if (unchanged) {
    if (matchedStatus === 'invalid') {
      return {
        allowed: true,
        needsValidation: false,
        unchanged: true,
        cookie: parseResult.standardCookie,
        cookieOriginal: parseResult.originalCookie,
        cookieExpireDays: -1,
        cookieActualExpireDate: initialState.cookieActualExpireDate,
        cookieVerified: true,
        skipHistorySync: true,
      }
    }

    if (matchedStatus === 'valid' && initialState.cookieExpireDays < 0) {
      const effectiveDays = parseResult.expireDays > 0 ? parseResult.expireDays : 30
      const effectiveDate =
        parseResult.expireDays > 0
          ? parseResult.expireDate
          : new Date(nowDate.getTime() + 30 * DAY_MS).toISOString()
      return {
        allowed: true,
        needsValidation: false,
        unchanged: true,
        cookie: parseResult.standardCookie,
        cookieOriginal: parseResult.originalCookie,
        cookieExpireDays: manualExpireDaysEdit ? Number(manualExpireDays) : effectiveDays,
        cookieActualExpireDate: manualExpireDaysEdit ? manualActualExpireDate : effectiveDate,
        cookieVerified: true,
        skipHistorySync: false,
      }
    }

    return {
      allowed: true,
      needsValidation: false,
      unchanged: true,
      cookie: initialState.storedCookie || parseResult.standardCookie,
      cookieOriginal: initialState.rawCookie || parseResult.originalCookie,
      cookieExpireDays: manualExpireDaysEdit
        ? Number(manualExpireDays)
        : initialState.cookieExpireDays,
      cookieActualExpireDate: manualExpireDaysEdit
        ? manualActualExpireDate
        : initialState.cookieActualExpireDate,
      cookieVerified: true,
      skipHistorySync: initialState.cookieExpireDays < 0,
    }
  }

  if (
    matchedStatus !== 'valid' &&
    matchedStatus !== 'invalid' &&
    matchedStatus !== 'transient_error'
  ) {
    return {
      allowed: false,
      needsValidation: true,
      standardCookie: parseResult.standardCookie,
      parseResult,
    }
  }

  if (matchedStatus === 'invalid') {
    return {
      allowed: false,
      needsValidation: false,
      reason: validationState?.message || 'Cookie未通过游戏强鉴权（游戏未登录或Cookie已过期）',
      cookieExpireDays: -1,
    }
  }

  if (matchedStatus === 'transient_error') {
    return {
      allowed: false,
      needsValidation: false,
      reason: `无法完成Cookie强鉴权校验（${validationState?.message || '网络或上游服务暂时异常'}），请稍后重试`,
      cookieExpireDays: -1,
    }
  }

  const effectiveDays = parseResult.expireDays > 0 ? parseResult.expireDays : 30
  const effectiveDate =
    parseResult.expireDays > 0
      ? parseResult.expireDate
      : new Date(nowDate.getTime() + 30 * DAY_MS).toISOString()

  return {
    allowed: true,
    needsValidation: false,
    unchanged: false,
    cookie: parseResult.standardCookie,
    cookieOriginal: parseResult.originalCookie,
    cookieExpireDays: manualExpireDaysEdit ? Number(manualExpireDays) : effectiveDays,
    cookieActualExpireDate: manualExpireDaysEdit ? manualActualExpireDate : effectiveDate,
    cookieVerified: true,
    skipHistorySync: false,
  }
}
