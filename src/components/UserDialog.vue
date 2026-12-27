<template>
  <el-dialog
    v-model="dialogVisible"
    :title="isEdit ? '编辑用户' : '添加用户'"
    :width="isMobile ? '90%' : '600px'"
    class="user-dialog"
    :fullscreen="isMobile"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      :label-width="isMobile ? '80px' : '120px'"
      @submit.prevent
    >
      <el-form-item label="用户名" prop="name">
        <el-input v-model="form.name" placeholder="请输入用户名" />
      </el-form-item>

      <el-form-item label="服务器" prop="server">
        <el-select
          v-model="form.server"
          placeholder="选择服务器"
          size="large"
          @visible-change="handleDropdownVisibleChange"
        >
          <el-option
            v-for="option in serverOptions"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>

      <el-form-item v-if="isEdit" label="UID">
        <el-input v-model="form.uid" disabled />
      </el-form-item>

      <el-form-item v-if="form.server === 'cn'" label="游戏URL" prop="gameUrl">
        <el-input
          v-model="form.gameUrl"
          type="textarea"
          :rows="3"
          placeholder="请粘贴完整的游戏URL，例如：&#10;https://cdn-activity.game.qq.com/xxx?role_id=123&role_name=xxx&area_id=1&zone_id=1&...&#10;&#10;系统会自动解析URL中的参数信息"
        />
      </el-form-item>

      <!-- 邮箱登录 -->
      <template v-if="showEmailLogin && form.server !== 'cn'">
        <el-divider content-position="left">凭证登录</el-divider>
        <el-alert
          v-if="savedCredentialHint"
          :title="`已保存加密凭证：${savedCredentialHint}`"
          type="success"
          show-icon
          :closable="false"
          class="credential-alert"
        >
          <template #default>
            <div class="credential-alert-content">
              <span>保存后可在用户列表点击“获取Token”刷新 Cookie。</span>
              <el-button type="danger" link size="small" @click="clearSavedCredential">
                清除凭证
              </el-button>
            </div>
          </template>
        </el-alert>
        <el-form-item label="邮箱">
          <el-input
            v-model="emailForm.email"
            placeholder="your@email.com"
            autocomplete="username"
          />
        </el-form-item>
        <el-form-item label="密码">
          <el-input
            v-model="emailForm.password"
            type="password"
            placeholder="输入密码"
            show-password
            autocomplete="current-password"
          />
        </el-form-item>
        <el-form-item>
          <el-checkbox v-model="emailForm.saveCredential">
            在本机保存账号密码，用于下次获取Token
          </el-checkbox>
        </el-form-item>
        <el-form-item>
          <div style="display: flex; gap: 8px; align-items: center">
            <el-button
              type="primary"
              :loading="emailLoginLoading"
              :disabled="!emailForm.email || !emailForm.password"
              @click="handleEmailLogin"
            >
              获取Token并填充Cookie
            </el-button>
            <el-button @click="showEmailLogin = false">取消</el-button>
            <el-text v-if="emailLoginStatus" type="info" size="small">{{
              emailLoginStatus
            }}</el-text>
          </div>
        </el-form-item>
      </template>

      <!-- 国际服显示Cookie信息 -->
      <el-form-item v-if="form.server !== 'cn'" label="Cookie信息" prop="cookie">
        <template v-if="isEdit && !showCookie">
          <el-card class="cookie-mask" shadow="never" @click="showCookie = true">
            <div class="cookie-mask-content">
              <div class="cookie-mask-icon">
                <el-icon><Lock /></el-icon>
              </div>
              <div class="cookie-mask-text">
                <span class="cookie-mask-title">Cookie 已加密存储</span>
                <span class="cookie-mask-desc">点击查看 Cookie 详情</span>
              </div>
            </div>
          </el-card>
        </template>
        <template v-else-if="isEdit && showCookie">
          <div class="cookie-content">
            <div class="cookie-content-header">
              <span class="cookie-content-title">Cookie 详情</span>
              <el-button type="primary" link class="cookie-hide-btn" @click="showCookie = false">
                <el-icon><ArrowLeft /></el-icon>
                返回
              </el-button>
            </div>
            <el-input
              v-model="form.cookie"
              type="textarea"
              :rows="10"
              :placeholder="cookiePlaceholder"
            />

            <!-- Cookie工具栏 - 编辑模式 -->
            <div v-if="form.cookie" class="cookie-tools">
              <div class="cookie-tools-left">
                <span class="format-info">
                  <el-icon><InfoFilled /></el-icon>
                  {{ cookieFormatInfo }}
                </span>
              </div>
              <div class="cookie-tools-right">
                <el-button
                  size="small"
                  type="primary"
                  plain
                  :disabled="!isApplicationFormat"
                  :icon="Refresh"
                  @click="convertCookieFormat"
                >
                  转换为标准格式
                </el-button>
                <el-button
                  size="small"
                  type="success"
                  plain
                  :loading="manualValidationLoading"
                  :icon="Check"
                  @click="validateCookieManually"
                >
                  验证Cookie
                </el-button>
              </div>
            </div>
          </div>
        </template>
        <div v-else>
          <el-input
            v-model="form.cookie"
            type="textarea"
            :rows="10"
            :placeholder="cookiePlaceholder"
          />

          <!-- Cookie工具栏 -->
          <div v-if="form.cookie" class="cookie-tools">
            <div class="cookie-tools-left">
              <span class="format-info">
                <el-icon><InfoFilled /></el-icon>
                {{ cookieFormatInfo }}
              </span>
            </div>
            <div class="cookie-tools-right">
              <el-button
                size="small"
                type="primary"
                plain
                :disabled="!isApplicationFormat"
                :icon="Refresh"
                @click="convertCookieFormat"
              >
                转换为标准格式
              </el-button>
              <el-button
                size="small"
                type="success"
                plain
                :loading="manualValidationLoading"
                :icon="Check"
                @click="validateCookieManually"
              >
                验证Cookie
              </el-button>
            </div>
          </div>
        </div>
      </el-form-item>

      <!-- 服务器类型检测警告 -->
      <el-form-item v-if="showServerMismatchAlert && serverDetectionResult && form.server !== 'cn'">
        <el-alert
          :title="`检测到服务器类型可能不匹配`"
          type="warning"
          show-icon
          class="server-detection-alert"
          :closable="false"
        >
          <template #default>
            <div class="server-detection-content">
              <p>{{ serverDetectionResult.suggestion }}</p>
              <p class="server-comparison">
                当前选择：<el-tag size="small">{{
                  serverOptions.find((s) => s.value === form.server)?.label
                }}</el-tag>
                建议切换到：<el-tag size="small" type="primary">{{
                  serverOptions.find((s) => s.value === serverDetectionResult.detectedServer)?.label
                }}</el-tag>
              </p>
              <div class="server-detection-actions">
                <el-button size="small" type="primary" @click="applyDetectedServer">
                  自动切换
                </el-button>
                <el-button size="small" @click="showServerMismatchAlert = false">
                  忽略建议
                </el-button>
              </div>
            </div>
          </template>
        </el-alert>
      </el-form-item>

      <!-- 国服显示角色信息 -->
      <el-form-item v-if="form.server === 'cn' && parsedGameInfo" label="角色信息">
        <div class="cn-game-info">
          <div class="info-card">
            <div class="info-row">
              <span class="info-label">游戏服区:</span>
              <el-tag :type="parsedGameInfo.area_id === '1' ? 'success' : 'primary'" size="small">
                {{ parsedGameInfo.area_id === '1' ? '微信' : 'QQ' }}
              </el-tag>
            </div>
            <div class="info-row">
              <span class="info-label">角色名称:</span>
              <span class="info-value">{{ parsedGameInfo.role_name_decoded }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">角色ID:</span>
              <span class="info-value">{{ parsedGameInfo.role_id }}</span>
            </div>
          </div>
        </div>
      </el-form-item>

      <!-- 国际服/港澳台服显示角色信息 -->
      <el-form-item
        v-if="
          (form.server === 'global' || form.server === 'tw') &&
          (parsedGlobalInfo || globalInfoLoading)
        "
        label="角色信息"
      >
        <div v-loading="globalInfoLoading" class="global-game-info">
          <div v-if="parsedGlobalInfo" class="info-card">
            <!-- 第一行：Cookie过期时间 -->
            <div v-if="cookieExpireDate" class="info-row expire-time-row">
              <span class="info-label">过期时间:</span>
              <el-tag
                :type="getCookieExpireTagType(cookieExpireDate)"
                size="small"
                class="expire-tag"
              >
                {{ formatCookieExpireTime(cookieExpireDate) }}
              </el-tag>
            </div>
            <!-- 其他信息 -->
            <div class="info-row">
              <span class="info-label">游戏服区:</span>
              <el-tag type="primary" size="small">
                {{ parsedGlobalInfo.region_name }}
              </el-tag>
            </div>
            <div class="info-row">
              <span class="info-label">角色名称:</span>
              <span class="info-value">{{ parsedGlobalInfo.role_name }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">角色等级:</span>
              <span class="info-value">{{ parsedGlobalInfo.player_level }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">拥有角色数:</span>
              <span class="info-value">{{ parsedGlobalInfo.own_nikke_cnt }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">战力:</span>
              <span class="info-value">{{ parsedGlobalInfo.team_combat?.toLocaleString() }}</span>
            </div>
          </div>
          <div v-else-if="globalInfoLoading" class="loading-placeholder">
            <span>正在获取角色信息...</span>
          </div>
        </div>
      </el-form-item>

      <el-divider content-position="left">BlaBla 任务</el-divider>
      <el-form-item label="自动执行">
        <el-switch v-model="form.blaEnabled" />
        <span style="margin-left: 8px; font-size: 12px; color: var(--el-text-color-secondary)">
          开启后每日访问自动执行 Blabla Link 签到任务
        </span>
      </el-form-item>
    </el-form>

    <template #footer>
      <div class="dialog-footer">
        <div class="dialog-footer-left">
          <el-button type="info" link class="help-button" @click="openHelpLink">
            <el-icon><QuestionFilled /></el-icon>
            获取帮助
          </el-button>
          <el-button type="primary" link class="help-button" @click="openBookmarkletHelper">
            <el-icon><Link /></el-icon>
            官方登录助手
          </el-button>
          <el-button
            type="success"
            link
            class="help-button"
            :loading="proxyLoginLoading"
            @click="openProxyLogin"
          >
            <el-icon><Upload /></el-icon>
            官方代理登录
          </el-button>
          <el-button
            type="warning"
            link
            class="help-button"
            :loading="emailLoginLoading"
            @click="openEmailLogin"
          >
            <template v-if="!emailLoginLoading">
              <el-icon><Message /></el-icon>
              邮箱登录
            </template>
          </el-button>
        </div>
        <div class="dialog-footer-right">
          <el-button @click="handleClose">取消</el-button>
          <el-button type="primary" :loading="saving" @click="handleSubmit"> 保存 </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, reactive, watch, nextTick, computed, onMounted, onBeforeUnmount } from 'vue'
import {
  Lock,
  InfoFilled,
  ArrowLeft,
  QuestionFilled,
  Refresh,
  Check,
  Link,
  Upload,
  Message,
} from '@element-plus/icons-vue'
import { useUserStore } from '../stores/user'
import { useExchangeStore } from '../stores/exchange'
import {
  parseGameUrlCN,
  getGlobalUserCompleteInfo,
  validateGlobalCookie,
  refreshCookieByCredential,
} from '../utils/api'
import {
  parseAndStandardizeCookie,
  createInitialEditCookieState,
  isCookieUnchangedInEdit,
  resolveCookieSavePlan,
} from '../utils/cookieUtils.js'
import { showCustomMessage } from '../utils/customMessage'
import { formatCookieExpireTime, getCookieExpireTagType } from '../utils/dateUtils'
import { getTencentCaptcha } from '../utils/tencentCaptcha'
import {
  createLoginCredentialVault,
  getLoginCredential,
  getLoginCredentialHint,
} from '../utils/credentialVault'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  isEdit: {
    type: Boolean,
    default: false,
  },
  userId: {
    type: [Number, String],
    default: null,
  },
})

const emit = defineEmits(['update:visible'])

const userStore = useUserStore()
const exchangeStore = useExchangeStore()
const formRef = ref(null)
const saving = ref(false)
const dialogVisible = ref(false)
const showCookie = ref(false)

// 官方代理登录状态
const proxyLoginLoading = ref(false)
const proxyLoginWindow = ref(null)
const proxyLoginSid = ref(null)

// 邮箱直接登录状态
const showEmailLogin = ref(false)
const emailLoginLoading = ref(false)
const emailLoginStatus = ref('')
const emailForm = reactive({
  email: '',
  password: '',
  saveCredential: false,
})

const savedCredentialHint = computed(() => {
  if (form.loginCredentialVault?.emailHint) return form.loginCredentialVault.emailHint
  if (form.loginEmail) return getLoginCredentialHint(form)
  return ''
})

// 国服游戏信息解析
const parsedGameInfo = ref(null)

// 国际服角色信息解析
const parsedGlobalInfo = ref(null)
const globalInfoLoading = ref(false)

// Cookie过期时间计算
const cookieExpireDate = computed(() => {
  if (form.server === 'cn' || form.cookieExpireDays < 0) return null
  return form.cookieActualExpireDate || null
})

// 编辑前 Cookie 快照与当前 form.cookie 绑定的强鉴权状态
const initialEditCookieState = ref(null)
const cookieValidationState = reactive({
  targetCookie: '',
  status: 'idle', // idle | unchanged | pending | valid | invalid | transient_error
  message: '',
  code: null,
})

// 局部控制标志（替代挂在 window 上的全局变量）
let isInitializingDialog = false
let isProgrammaticExpiryUpdate = false
let globalCookieParseTimer = null
let activeValidationSeq = 0

const setFormCookieExpiry = (days, expireDate) => {
  isProgrammaticExpiryUpdate = true
  form.cookieExpireDays = days
  form.cookieActualExpireDate = expireDate
  nextTick(() => {
    isProgrammaticExpiryUpdate = false
  })
}

const resetCookieValidationState = () => {
  cookieValidationState.targetCookie = ''
  cookieValidationState.status = 'idle'
  cookieValidationState.message = ''
  cookieValidationState.code = null
}

const clearGlobalCookieParseTimer = () => {
  if (globalCookieParseTimer) {
    clearTimeout(globalCookieParseTimer)
    globalCookieParseTimer = null
  }
}

// 新增：标记用户是否手动修改了过期天数
const manualExpireDaysEdit = ref(false)

// Cookie工具相关状态
const manualValidationLoading = ref(false)

// 镜像登录工具已下线，相关状态与方法已移除

// 服务器检测相关状态
const serverDetectionResult = ref(null)
const showServerMismatchAlert = ref(false)

// 服务器选项
const serverOptions = [
  { label: '国际服', value: 'global' },
  { label: '港澳台服', value: 'tw' },
  { label: '国服', value: 'cn' },
]

// 表单数据
const form = reactive({
  name: '',
  server: 'global',
  cookie: '',
  cookieExpireDays: 0,
  cookieActualExpireDate: null,
  uid: '',
  gameUrl: '',
  loginEmail: '',
  loginPassword: '',
  loginCredentialVault: null,
  blaEnabled: false,
})

// 临时存储编辑模式的数据
const editFormData = ref(null)

// 检测Cookie中的服务器类型
const detectServerFromCookie = async (cookieStr) => {
  if (!cookieStr || !cookieStr.trim()) {
    return {
      detectedServer: null,
      confidence: 0,
      channelId: null,
      suggestion: null,
    }
  }

  try {
    // 从Cookie中提取game_channelid用于日志记录
    const channelMatch = cookieStr.match(/game_channelid=([^;]+)/)
    const channelId = channelMatch ? parseInt(channelMatch[1]) : null

    let detectedServer = null
    let confidence = 0
    let suggestion = null

    // 🔧 改进：仅通过获取用户信息中的region_name来准确判断服务器类型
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
            suggestion = `根据游戏服区"${regionName}"推测为国际服，请确认`
          } else {
            // 完全未知的区域名称
            detectedServer = null
            confidence = 0
            suggestion = `未知的游戏服区"${regionName}"，请手动选择服务器类型`
          }
        }

        return {
          detectedServer,
          confidence,
          channelId,
          suggestion,
          regionName,
        }
      } else {
        // API调用成功但没有获取到region_name
        return {
          detectedServer: null,
          confidence: 0,
          channelId,
          suggestion: '无法获取游戏服区信息，请手动选择服务器类型',
        }
      }
    } catch (apiError) {
      console.warn('通过API检测服务器类型失败:', apiError)

      // API调用失败，无法进行准确检测
      return {
        detectedServer: null,
        confidence: 0,
        channelId,
        suggestion: '无法连接到游戏服务器获取服区信息，请手动选择服务器类型',
      }
    }
  } catch (error) {
    console.warn('服务器类型检测失败:', error)
    return {
      detectedServer: null,
      confidence: 0,
      channelId: null,
      suggestion: '检测失败，请手动选择服务器类型',
    }
  }
}

// 应用检测到的服务器类型
const applyDetectedServer = () => {
  if (serverDetectionResult.value?.detectedServer) {
    form.server = serverDetectionResult.value.detectedServer
    showServerMismatchAlert.value = false

    const serverName = serverOptions.find(
      (s) => s.value === serverDetectionResult.value.detectedServer
    )?.label
    showCustomMessage(`已自动切换到${serverName}`, 'success')
  }
}

// 兼容性处理：处理老版本数据
const migrateOldCookieData = (userData) => {
  if (!userData.cookie) return userData

  // 只要已有 expires、cookieActualExpireDate 或数值型 cookieExpireDays（包括 -1 与 0），均视为现代格式
  const hasExpires = userData.cookie.includes('expires=')
  const hasNumericExpireDays = typeof userData.cookieExpireDays === 'number'
  const hasActualExpireDate = Boolean(userData.cookieActualExpireDate)

  if (
    hasExpires ||
    hasNumericExpireDays ||
    hasActualExpireDate ||
    userData.needsCookieUpdate === false
  ) {
    return {
      ...userData,
      needsCookieUpdate: false,
      needsApiValidation: false,
    }
  }

  // 老版本数据，标记为需要验证状态，不伪造 +30 天过期时间
  console.log('检测到老版本Cookie数据，标记为待验证:', userData.name)

  return {
    ...userData,
    cookieExpireDays: -1,
    cookieActualExpireDate: null,
    needsCookieUpdate: true,
    needsApiValidation: true,
  }
}

// Cookie输入框提示文本
const cookiePlaceholder = computed(() => {
  return `请粘贴完整的Cookie信息，支持以下两种格式：

1. 从Application面板复制的格式（推荐，可自动解析过期时间）：
game_token  abc123  .domain.com  /  2025-07-19T13:03:11.018Z
game_uid    123456  .domain.com  /  2025-07-19T13:03:11.018Z

2. 标准Cookie格式（如包含expires或max-age属性也可自动解析过期时间）：
game_token=abc123; game_uid=123456; expires=Wed, 21 Oct 2025 07:28:00 GMT

注意：Cookie最大有效期为30天，您可以手动调整过期天数，也可以随时点击续期按钮将Cookie续期至30天`
})

// 表单验证规则
const rules = {
  name: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 2, max: 20, message: '长度在 2 到 20 个字符', trigger: 'blur' },
  ],
  server: [{ required: true, message: '请选择服务器', trigger: 'change' }],
  cookie: [
    {
      required: () => form.server !== 'cn',
      message: '请输入Cookie信息',
      trigger: 'blur',
    },
    {
      validator: (rule, value, callback) => {
        // 国服不验证cookie字段
        if (form.server === 'cn') {
          callback()
          return
        }

        if (!value) {
          callback(new Error('请输入Cookie信息'))
          return
        }

        // 使用新的解析逻辑（仅校验格式，不修改过期天数或触发验证状态）
        const parseResult = parseAndStandardizeCookie(value)

        if (!parseResult.isValid) {
          callback(new Error(parseResult.error))
          return
        }

        callback()
      },
      trigger: 'blur',
    },
  ],
  gameUrl: [
    {
      required: true,
      message: '请输入游戏URL',
      trigger: 'blur',
      validator: (rule, value, callback) => {
        if (form.server !== 'cn') {
          callback()
          return
        }

        if (!value) {
          callback(new Error('请输入游戏URL'))
          return
        }

        const result = parseGameUrlCN(value)
        if (!result.isValid) {
          const errorMsg =
            result.missingParams?.length > 0
              ? `游戏URL缺少必要参数: ${result.missingParams.join(', ')}`
              : '游戏URL格式不正确'
          callback(new Error(errorMsg))
          return
        }

        callback()
      },
    },
  ],
}

// 检测是否为移动端
const screenWidth = ref(window.innerWidth)
const isMobile = computed(() => screenWidth.value <= 768)

// 更新屏幕尺寸
const updateScreenSize = () => {
  screenWidth.value = window.innerWidth
}

// 处理下拉菜单显示状态变化，避免与导航菜单冲突
const handleDropdownVisibleChange = (visible) => {
  if (visible) {
    document.body.classList.add('dropdown-open')
  } else {
    document.body.classList.remove('dropdown-open')
  }
}

// 添加窗口尺寸监听
onMounted(() => {
  window.addEventListener('resize', updateScreenSize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateScreenSize)
  clearGlobalCookieParseTimer()
  // 清理下拉菜单状态
  document.body.classList.remove('dropdown-open')
})

// 检测Cookie格式
const isApplicationFormat = computed(() => {
  return form.cookie && form.cookie.includes('\t')
})

// Cookie格式信息
const cookieFormatInfo = computed(() => {
  if (!form.cookie) return ''

  if (isApplicationFormat.value) {
    return '检测到Application面板格式'
  } else {
    return '标准Cookie格式'
  }
})

// 新增：监听用户手动修改过期天数
watch(
  () => form.cookieExpireDays,
  (newValue, oldValue) => {
    if (
      newValue !== oldValue &&
      oldValue !== undefined &&
      !isInitializingDialog &&
      !isProgrammaticExpiryUpdate
    ) {
      manualExpireDaysEdit.value = true
      console.log('检测到用户手动修改过期天数:', newValue)
    }
  }
)

// 监听visible属性变化
watch(
  () => props.visible,
  (val) => {
    dialogVisible.value = val
    showCookie.value = false // 重置Cookie显示状态
    clearGlobalCookieParseTimer()
    activeValidationSeq++

    if (val) {
      isInitializingDialog = true
      if (props.isEdit && props.userId) {
        // 编辑模式：获取用户数据
        const userData = userStore.getUserById(props.userId)
        if (userData) {
          // 兼容性处理：不篡改已有过期天数（含 -1/0）
          const migratedData = migrateOldCookieData(userData)

          // 保存编辑前的数据，用于取消时恢复
          editFormData.value = { ...migratedData }
          const savedCredential = getLoginCredential(migratedData)
          const credentialVault =
            migratedData.loginCredentialVault ||
            (savedCredential?.source === 'legacy'
              ? createLoginCredentialVault(savedCredential.email, savedCredential.password)
              : null)

          // 设置表单数据
          Object.assign(form, {
            name: migratedData.name,
            server: migratedData.server,
            cookie: migratedData.cookieOriginal || migratedData.cookie, // 显示原始Cookie格式
            uid: migratedData.uid,
            gameUrl: migratedData.gameUrl,
            loginEmail: savedCredential?.email || migratedData.loginEmail || '',
            loginPassword: '',
            loginCredentialVault: credentialVault,
            blaEnabled: migratedData.blaEnabled || false,
          })
          emailForm.email = savedCredential?.email || migratedData.loginEmail || ''
          emailForm.password = ''

          // 如果是国际服或港澳台服，记录基准快照并原样恢复过期信息
          if (migratedData.server !== 'cn') {
            const initialState = createInitialEditCookieState(migratedData)
            initialEditCookieState.value = initialState
            setFormCookieExpiry(initialState.cookieExpireDays, initialState.cookieActualExpireDate)

            cookieValidationState.targetCookie = initialState.standardCookie
            cookieValidationState.status = initialState.cookieExpireDays < 0 ? 'invalid' : 'unchanged'
            cookieValidationState.message =
              initialState.cookieExpireDays < 0 ? 'Cookie当前处于失效状态' : ''
            cookieValidationState.code = null

            if (migratedData.needsCookieUpdate) {
              console.warn('检测到老版本Cookie，建议用户更新Cookie信息')
            }

            manualExpireDaysEdit.value = false
          } else {
            initialEditCookieState.value = null
            resetCookieValidationState()
          }

          // 如果是国服，需要解析游戏信息
          if (userData.server === 'cn' && userData.gameUrl) {
            nextTick(() => {
              handleGameUrlParse()
            })
          }

          // 如果是国际服或港澳台服，仅加载角色展示信息（不刷新倒计时）
          if ((userData.server === 'global' || userData.server === 'tw') && userData.cookie) {
            if (userData.playerInfo) {
              parsedGlobalInfo.value = userData.playerInfo
            } else if (migratedData.cookieExpireDays >= 0) {
              const targetCookie = userData.cookie
              nextTick(async () => {
                try {
                  globalInfoLoading.value = true
                  const infoResult = await getGlobalUserCompleteInfo(targetCookie)
                  if (infoResult.success && infoResult.data && form.cookie) {
                    parsedGlobalInfo.value = infoResult.data
                  }
                } catch (error) {
                  console.warn('补充加载角色展示信息失败:', error)
                } finally {
                  globalInfoLoading.value = false
                }
              })
            }
          }
        }
      } else {
        // 添加模式：重置表单
        resetForm()
        editFormData.value = null
        parsedGameInfo.value = null
      }
      nextTick(() => {
        isInitializingDialog = false
      })
    } else {
      // 对话框关闭时，如果是编辑模式且没有保存，恢复原始数据
      if (props.isEdit && editFormData.value) {
        const userData = userStore.getUserById(props.userId)
        if (userData) {
          // 恢复用户列表中的实际数据
          Object.assign(userData, editFormData.value)
        }
      }
      // 清理临时数据
      isInitializingDialog = false
      editFormData.value = null
      initialEditCookieState.value = null
      resetCookieValidationState()
      parsedGameInfo.value = null
      parsedGlobalInfo.value = null
      manualExpireDaysEdit.value = false
    }
  }
)

// 监听对话框可见性变化
watch(
  () => dialogVisible.value,
  (val) => {
    emit('update:visible', val)
  }
)

// 重置表单
const resetForm = () => {
  if (formRef.value) {
    formRef.value.resetFields()
  }
  // 完全重置所有字段到初始值
  Object.assign(form, {
    name: '',
    server: 'global',
    cookie: '',
    uid: '',
    gameUrl: '',
    loginEmail: '',
    loginPassword: '',
    loginCredentialVault: null,
    blaEnabled: false,
  })
  setFormCookieExpiry(0, null)
  initialEditCookieState.value = null
  resetCookieValidationState()
  clearGlobalCookieParseTimer()
  // 重置手动修改标志
  manualExpireDaysEdit.value = false
}

const clearSavedCredential = () => {
  form.loginEmail = ''
  form.loginPassword = ''
  form.loginCredentialVault = null
  emailForm.email = ''
  emailForm.password = ''
  emailForm.saveCredential = false
  showCustomMessage('已清除本地保存的账号密码凭证', 'success')
}

// 处理关闭
const handleClose = () => {
  clearGlobalCookieParseTimer()
  activeValidationSeq++
  dialogVisible.value = false

  // 重置服务器检测状态
  serverDetectionResult.value = null
  showServerMismatchAlert.value = false

  // 重置邮箱登录状态
  showEmailLogin.value = false
  emailForm.email = ''
  emailForm.password = ''
  emailForm.saveCredential = false
  emailLoginStatus.value = ''
}

// 打开书签助手页
const openBookmarkletHelper = () => {
  const url = `${location.origin}${location.pathname}#/helper/bookmarklet`
  window.open(url, '_blank')
}

// 生成唯一的登录会话 SID
const generateLoginSID = () => {
  const timestamp = Date.now()
  const random = Math.random().toString(36).substring(2, 10) // 8位随机字符
  return `login-${timestamp}-${random}`
}

// 官方代理登录
const openProxyLogin = () => {
  if (proxyLoginLoading.value) {
    showCustomMessage('登录流程进行中，请勿重复操作', 'warning')
    return
  }

  // 生成唯一 SID
  proxyLoginSid.value = generateLoginSID()

  // 构造登录引导页 URL (默认正式环境，测试环境读取env)
  const workerBaseUrl = import.meta.env.VITE_API_BASE_URL || 'https://nikke-cdk.hayasa.org'
  // 将当前主站基址作为回调基址传给助手页（支持本地 127.0.0.1/localhost 和 GitHub Pages 子路径）
  const callbackBase = `${location.origin}${location.pathname}`
  const loginUrl = `${workerBaseUrl}/login?sid=${proxyLoginSid.value}&cb=${encodeURIComponent(callbackBase)}`

  // 打开登录窗口
  // 第一个窗口：作为“登录助手”使用，采用新标签页，避免被当作小窗后再被浏览器限制
  proxyLoginWindow.value = window.open(loginUrl, '_blank')

  if (!proxyLoginWindow.value) {
    showCustomMessage('无法打开登录窗口，请检查浏览器弹窗设置', 'error')
    return
  }

  // 不再在主站轮询/监听；让“登录助手”窗口承担后续工作（打开官网登录 -> 登录 -> 点击发送 -> 回调并关闭）
  proxyLoginLoading.value = false
  showCustomMessage(
    '已打开“官方登录助手”窗口：先点击“前往官网登录”，登录完成后点“发送到 CallbackAuth”',
    'info'
  )
}

// 旧版代理登录轮询与自动跳转逻辑已移除，改由助手页内手动发送到 CallbackAuth 完成后续流程

// 邮箱直接登录
const openEmailLogin = () => {
  if (form.server === 'cn') {
    showCustomMessage('国服暂不支持邮箱登录，请使用游戏URL', 'warning')
    return
  }
  if (!showEmailLogin.value && !emailForm.email) {
    const savedCredential = getLoginCredential(form)
    emailForm.email = savedCredential?.email || form.loginEmail || ''
  }
  showEmailLogin.value = !showEmailLogin.value
}

const isMachineCheckError = (msg) => msg && msg.toLowerCase().includes('machine check')

const translateLoginError = (msg) => {
  const map = {
    'machine check err!': '登录验证失败（可能是验证码未正确加载，或邮箱/密码错误）',
    'login failed; invalid account or password!': '密码错误，请检查后重试',
    'invalid account or password!': '账号或密码错误',
    'account or password error!': '账号或密码错误',
    'login failed!': '登录失败，请检查账号密码',
  }
  for (const [key, val] of Object.entries(map)) {
    if (msg.toLowerCase().includes(key.toLowerCase())) return val
  }
  return msg
}

const handleEmailLogin = async () => {
  if (!emailForm.email || !emailForm.password) {
    showCustomMessage('请输入邮箱和密码', 'warning')
    return
  }
  emailLoginLoading.value = true
  emailLoginStatus.value = '正在登录...'
  try {
    let loginResult = await refreshCookieByCredential(
      emailForm.email.trim(),
      emailForm.password,
      '',
      '',
      ''
    )

    if (
      !loginResult.success &&
      (loginResult.ret === 2170 || isMachineCheckError(loginResult.message))
    ) {
      emailLoginStatus.value = '正在打开腾讯验证码...'
      const captchaAppId = loginResult.captchaAppId || ''
      const captchaResult = await getTencentCaptcha({ appid: captchaAppId })
      if (captchaResult.ret !== 0) {
        emailLoginStatus.value = ''
        showCustomMessage('验证码验证失败，请重试', 'warning')
        return
      }

      emailLoginStatus.value = '验证码完成，正在获取Token...'
      loginResult = await refreshCookieByCredential(
        emailForm.email.trim(),
        emailForm.password,
        captchaResult.ticket,
        captchaResult.randstr,
        captchaResult.appid
      )
    }

    if (loginResult.success) {
      const { cookie, userName, uid } = loginResult
      form.cookie = cookie || ''
      if (userName && !form.name) form.name = userName
      if (uid) form.uid = uid

      if (emailForm.saveCredential) {
        form.loginEmail = emailForm.email.trim()
        form.loginPassword = ''
        form.loginCredentialVault = createLoginCredentialVault(
          emailForm.email.trim(),
          emailForm.password
        )
      } else {
        form.loginEmail = ''
        form.loginPassword = ''
        form.loginCredentialVault = null
      }

      await nextTick()
      let verified = false
      if (form.cookie) {
        verified = await handleGlobalCookieParse()
      }

      if (verified) {
        emailLoginStatus.value = 'Token获取成功！已通过游戏强鉴权'
        showCustomMessage('Token获取成功，Cookie已通过强鉴权并填充到表单', 'success')
        setTimeout(() => {
          showEmailLogin.value = false
          emailForm.email = ''
          emailForm.password = ''
          emailForm.saveCredential = false
          emailLoginStatus.value = ''
        }, 1500)
      } else {
        emailLoginStatus.value = '已填充Cookie，但未通过游戏强鉴权，请检查提示'
        showCustomMessage(
          `Cookie已填充，但游戏强鉴权未通过：${cookieValidationState.message || '游戏未登录或Cookie已过期'}`,
          'warning',
          0
        )
      }
    } else {
      emailLoginStatus.value = ''
      showCustomMessage(translateLoginError(loginResult.message || '获取Token失败'), 'error', 0)
    }
  } catch (e) {
    emailLoginStatus.value = ''
    const errMsg = (e.message || '').toLowerCase()
    if (errMsg.includes('验证码') || errMsg.includes('captcha') || errMsg.includes('tcaptcha')) {
      showCustomMessage('验证码加载失败，请检查网络或关闭广告拦截器后重试', 'error', 0)
    } else {
      showCustomMessage('获取Token失败: ' + (e.message || '网络错误'), 'error', 0)
    }
  } finally {
    emailLoginLoading.value = false
  }
}

// “发送到 CallbackAuth”完成后续流程

// 打开帮助链接
const openHelpLink = () => {
  window.open(
    'https://chalk-quotation-b2d.notion.site/20f563f728f180d9a526ccbc8a278d60#213563f728f18056ad62dc32552a50bb',
    '_blank'
  )
}

// 处理国服游戏URL解析
const handleGameUrlParse = async () => {
  if (!form.gameUrl || form.server !== 'cn') {
    parsedGameInfo.value = null
    return
  }

  try {
    const result = parseGameUrlCN(form.gameUrl)

    if (!result.isValid) {
      parsedGameInfo.value = null
      const errorMsg =
        result.missingParams?.length > 0
          ? `游戏URL缺少必要参数: ${result.missingParams.join(', ')}`
          : '游戏URL格式不正确，请检查URL是否完整'
      showCustomMessage(errorMsg, 'error')
      return
    }

    // 解码角色名称
    const roleNameDecoded = result.params.role_name
      ? decodeURIComponent(result.params.role_name)
      : ''

    // 设置解析后的游戏信息
    parsedGameInfo.value = {
      ...result.params,
      role_name_decoded: roleNameDecoded,
    }

    // 自动填充用户名和UID
    if (roleNameDecoded && !form.name) {
      form.name = roleNameDecoded
    }

    if (result.params.role_id) {
      form.uid = result.params.role_id
    }

    // 将解析后的参数作为cookie存储（国服特殊处理）
    form.cookie = JSON.stringify(result.params)
  } catch (error) {
    parsedGameInfo.value = null
    console.error('解析游戏URL时出错:', error)
  }
}

// 监听游戏URL变化
watch(() => form.gameUrl, handleGameUrlParse)

// 处理国际服Cookie强鉴权校验与角色信息补充
const handleGlobalCookieParse = async ({ manual = false } = {}) => {
  if (!form.cookie || form.server === 'cn') {
    parsedGlobalInfo.value = null
    return false
  }

  // 只有国际服和港澳台服才需要强鉴权校验与获取角色信息
  if (form.server !== 'global' && form.server !== 'tw') {
    parsedGlobalInfo.value = null
    return false
  }

  const parseResult = parseAndStandardizeCookie(form.cookie)
  if (!parseResult.isValid) {
    parsedGlobalInfo.value = null
    cookieValidationState.targetCookie = ''
    cookieValidationState.status = 'invalid'
    cookieValidationState.message = parseResult.error
    cookieValidationState.code = -1
    setFormCookieExpiry(-1, null)
    if (manual) {
      showCustomMessage(`Cookie格式错误：${parseResult.error}`, 'error')
    }
    return false
  }

  const targetCookie = parseResult.standardCookie
  const seq = ++activeValidationSeq

  try {
    globalInfoLoading.value = true

    // 强鉴权：必须通过游戏侧 /api/game/proxy/Game/* 接口，角色信息仅用于展示
    const result = await validateGlobalCookie(targetCookie, { includePlayerInfo: true })

    // 丢弃过期或与当前表单不再匹配的异步结果
    const currentParsed = parseAndStandardizeCookie(form.cookie)
    if (seq !== activeValidationSeq || currentParsed.standardCookie !== targetCookie) {
      return false
    }

    if (result.success) {
      cookieValidationState.targetCookie = targetCookie
      cookieValidationState.status = 'valid'
      cookieValidationState.message = ''
      cookieValidationState.code = 0

      if (result.data) {
        parsedGlobalInfo.value = result.data
        if (!form.name && result.data.role_name) {
          form.name = result.data.role_name
        }
      }

      const uidMatch = targetCookie.match(/(?:^|;\s*)game_uid=([^;]+)/)
      if (uidMatch?.[1]) {
        form.uid = uidMatch[1]
      }

      if (manual) {
        form.cookie = targetCookie
      }

      const unchanged = Boolean(
        props.isEdit && isCookieUnchangedInEdit(targetCookie, initialEditCookieState.value)
      )
      if (
        unchanged &&
        initialEditCookieState.value?.cookieExpireDays >= 0 &&
        initialEditCookieState.value?.cookieActualExpireDate
      ) {
        // 编辑模式下未修改 Cookie 时保留原有倒计时，不刷新为 30 天
        setFormCookieExpiry(
          initialEditCookieState.value.cookieExpireDays,
          initialEditCookieState.value.cookieActualExpireDate
        )
      } else if (!manualExpireDaysEdit.value) {
        const effectiveDays = parseResult.expireDays > 0 ? parseResult.expireDays : 30
        const effectiveDate =
          parseResult.expireDays > 0
            ? parseResult.expireDate
            : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        setFormCookieExpiry(effectiveDays, effectiveDate)
      }

      if (manual) {
        if (result.data?.role_name) {
          showCustomMessage(
            `Cookie验证成功！角色：${result.data.role_name}，等级：${result.data.player_level}`,
            'success'
          )
        } else {
          showCustomMessage('Cookie强鉴权验证成功', 'success')
        }
      }
      return true
    }

    parsedGlobalInfo.value = null
    const nextStatus = result.authInvalid ? 'invalid' : 'transient_error'
    cookieValidationState.targetCookie = targetCookie
    cookieValidationState.status = nextStatus
    cookieValidationState.message = result.message || '游戏未登录或Cookie已过期'
    cookieValidationState.code = result.code ?? null

    if (result.authInvalid || manual) {
      setFormCookieExpiry(-1, null)
      showCustomMessage(
        `Cookie验证失败：${result.message || '游戏未登录或Cookie已过期'}`,
        result.authInvalid ? 'error' : 'warning'
      )
    } else {
      showCustomMessage(
        `无法完成Cookie强鉴权校验：${result.message || '网络异常，请稍后重试'}`,
        'warning'
      )
    }
    return false
  } catch (error) {
    console.error('强鉴权校验国际服Cookie时出错:', error)
    const currentParsed = parseAndStandardizeCookie(form.cookie)
    if (seq === activeValidationSeq && currentParsed.standardCookie === targetCookie) {
      parsedGlobalInfo.value = null
      cookieValidationState.targetCookie = targetCookie
      cookieValidationState.status = 'transient_error'
      cookieValidationState.message = error.message || '网络异常'
      cookieValidationState.code = -1
      if (manual) {
        setFormCookieExpiry(-1, null)
        showCustomMessage(`Cookie验证异常：${error.message || '未知错误'}`, 'error')
      }
    }
    return false
  } finally {
    if (seq === activeValidationSeq) {
      globalInfoLoading.value = false
    }
  }
}

// 统一监听Cookie变化：绑定校验状态、保留未改动倒计时、防抖强鉴权与服区检测
watch(
  () => form.cookie,
  async (newCookie) => {
    if (isInitializingDialog) return

    clearGlobalCookieParseTimer()

    if (form.server === 'cn' || !newCookie) {
      parsedGlobalInfo.value = null
      serverDetectionResult.value = null
      showServerMismatchAlert.value = false
      resetCookieValidationState()
      return
    }

    if (props.isEdit && isCookieUnchangedInEdit(newCookie, initialEditCookieState.value)) {
      const initialState = initialEditCookieState.value
      const explicitlyInvalid =
        cookieValidationState.targetCookie === initialState?.standardCookie &&
        cookieValidationState.status === 'invalid'
      if (!explicitlyInvalid && initialState) {
        setFormCookieExpiry(initialState.cookieExpireDays, initialState.cookieActualExpireDate)
      }
      return
    }

    // 新增或修改了 Cookie 文本：重置手动编辑标志，清除旧账号展示信息
    if (manualExpireDaysEdit.value) {
      manualExpireDaysEdit.value = false
    }
    parsedGlobalInfo.value = null

    const parseResult = parseAndStandardizeCookie(newCookie)
    if (!parseResult.isValid) {
      cookieValidationState.targetCookie = ''
      cookieValidationState.status = 'invalid'
      cookieValidationState.message = parseResult.error
      cookieValidationState.code = -1
      setFormCookieExpiry(-1, null)
      serverDetectionResult.value = null
      showServerMismatchAlert.value = false
      return
    }

    // 未通过强鉴权前不展示假 30 天
    if (cookieValidationState.targetCookie !== parseResult.standardCookie) {
      cookieValidationState.targetCookie = parseResult.standardCookie
      cookieValidationState.status = 'pending'
      cookieValidationState.message = ''
      cookieValidationState.code = null
      setFormCookieExpiry(0, null)
    }

    // 异步检测服务器类型（仅做服区提示）
    detectServerFromCookie(parseResult.standardCookie)
      .then((detection) => {
        if (parseAndStandardizeCookie(form.cookie).standardCookie !== parseResult.standardCookie) {
          return
        }
        serverDetectionResult.value = detection
        if (detection.detectedServer && detection.confidence > 0.8) {
          showServerMismatchAlert.value = detection.detectedServer !== form.server
        } else {
          showServerMismatchAlert.value = false
        }
      })
      .catch(() => {
        serverDetectionResult.value = null
        showServerMismatchAlert.value = false
      })

    globalCookieParseTimer = setTimeout(() => {
      handleGlobalCookieParse()
    }, 800)
  }
)

// 监听服务器变化，清理角色信息并检查是否存在历史记录
watch(
  () => form.server,
  (newServer, oldServer) => {
    parsedGlobalInfo.value = null
    clearGlobalCookieParseTimer()

    // 如果是编辑模式且服务器类型发生变化，警告用户
    if (props.isEdit && oldServer && newServer !== oldServer) {
      showCustomMessage(
        '注意：修改服务器类型可能会影响历史记录的显示。如果之前的历史记录显示错误，建议删除用户后重新添加。',
        'warning'
      )
    }

    // 重新检测服务器类型（如果有Cookie）
    if (form.cookie && newServer !== 'cn') {
      // 异步检测服务器类型
      detectServerFromCookie(form.cookie)
        .then((detection) => {
          serverDetectionResult.value = detection

          if (detection.detectedServer && detection.confidence > 0.8) {
            if (detection.detectedServer !== newServer) {
              showServerMismatchAlert.value = true
            } else {
              showServerMismatchAlert.value = false
            }
          }
        })
        .catch((error) => {
          console.warn('异步服务器检测失败:', error)
          serverDetectionResult.value = null
        })
    } else {
      serverDetectionResult.value = null
      showServerMismatchAlert.value = false
    }
  }
)

// 手动转换Cookie格式
const convertCookieFormat = () => {
  if (!form.cookie || !isApplicationFormat.value) {
    showCustomMessage('当前不是Application面板格式，无需转换', 'info')
    return
  }

  try {
    const parseResult = parseAndStandardizeCookie(form.cookie)

    if (parseResult.isValid) {
      // 更新为去重后的标准格式（不伪造已校验状态）
      form.cookie = parseResult.standardCookie

      if (
        props.isEdit &&
        isCookieUnchangedInEdit(parseResult.standardCookie, initialEditCookieState.value)
      ) {
        setFormCookieExpiry(
          initialEditCookieState.value.cookieExpireDays,
          initialEditCookieState.value.cookieActualExpireDate
        )
        showCustomMessage('转换成功！Cookie格式已标准化并去重', 'success')
      } else {
        showCustomMessage('转换成功！Cookie格式已标准化，正在进行强鉴权校验...', 'info')
        nextTick(() => {
          handleGlobalCookieParse()
        })
      }
    } else {
      showCustomMessage(`转换失败：${parseResult.error}`, 'error')
    }
  } catch (error) {
    console.error('Cookie格式转换异常:', error)
    showCustomMessage('Cookie格式转换异常', 'error')
  }
}

// 手动验证Cookie有效性（走游戏侧强鉴权）
const validateCookieManually = async () => {
  if (!form.cookie) {
    showCustomMessage('请先输入Cookie信息', 'warning')
    return
  }

  clearGlobalCookieParseTimer()
  manualValidationLoading.value = true

  try {
    await handleGlobalCookieParse({ manual: true })
  } finally {
    manualValidationLoading.value = false
  }
}

// 处理提交
const handleSubmit = async () => {
  if (!formRef.value) return

  try {
    await formRef.value.validate()

    saving.value = true

    let uid = ''
    let userName = form.name
    let skipHistorySync = false
    let cookieChangedOnSave = false

    // 构建服务器显示名称
    let serverName = serverOptions.find((s) => s.value === form.server)?.label
    if (form.server === 'cn' && parsedGameInfo.value) {
      serverName = `国服 | ${parsedGameInfo.value.area_id === '1' ? '微信' : 'QQ'}`
    } else if ((form.server === 'global' || form.server === 'tw') && parsedGlobalInfo.value) {
      serverName = `${
        serverOptions.find((s) => s.value === form.server)?.label
      } | ${parsedGlobalInfo.value.region_name}`
    }

    let cookieData = {
      cookie: form.cookie,
      cookieOriginal: form.cookie,
      cookieExpireDays: Number(form.cookieExpireDays),
      cookieActualExpireDate: form.cookieActualExpireDate,
    }

    if (form.server === 'cn') {
      try {
        const params = JSON.parse(form.cookie)
        uid = params.role_id || ''
        userName = decodeURIComponent(params.role_name || form.name)
      } catch (error) {
        console.warn('解析国服参数失败:', error)
      }
    } else {
      // 国际服/港澳台服：使用保存决策纯函数守卫强鉴权与倒计时
      let savePlan = resolveCookieSavePlan({
        isEdit: props.isEdit,
        cookieInput: form.cookie,
        initialState: initialEditCookieState.value,
        validationState: cookieValidationState,
        manualExpireDaysEdit: manualExpireDaysEdit.value,
        manualExpireDays: form.cookieExpireDays,
        manualActualExpireDate: form.cookieActualExpireDate,
      })

      if (savePlan.needsValidation) {
        clearGlobalCookieParseTimer()
        await handleGlobalCookieParse()
        savePlan = resolveCookieSavePlan({
          isEdit: props.isEdit,
          cookieInput: form.cookie,
          initialState: initialEditCookieState.value,
          validationState: cookieValidationState,
          manualExpireDaysEdit: manualExpireDaysEdit.value,
          manualExpireDays: form.cookieExpireDays,
          manualActualExpireDate: form.cookieActualExpireDate,
        })
      }

      if (!savePlan.allowed) {
        setFormCookieExpiry(-1, null)
        showCustomMessage(
          savePlan.reason || 'Cookie未通过游戏强鉴权，无法保存',
          'error'
        )
        return
      }

      cookieData = {
        cookie: savePlan.cookie,
        cookieOriginal: savePlan.cookieOriginal,
        cookieExpireDays: savePlan.cookieExpireDays,
        cookieActualExpireDate: savePlan.cookieActualExpireDate,
      }
      skipHistorySync = Boolean(savePlan.skipHistorySync)
      cookieChangedOnSave = !savePlan.unchanged

      uid = savePlan.cookie.match(/(?:^|;\s*)game_uid=([^;]+)/)?.[1] || ''
      userName = savePlan.cookie.match(/(?:^|;\s*)game_user_name=([^;]+)/)?.[1] || form.name
    }

    const userData = {
      name: form.name,
      server: form.server,
      serverName,
      uid,
      userName,
      loginEmail: form.loginEmail || '',
      loginPassword: '',
      loginCredentialVault: form.loginCredentialVault || null,
      blaEnabled: form.blaEnabled || false,
      ...cookieData,
    }

    // 如果是国服，额外保存原始游戏URL，并设置Cookie过期天数为0（表示不适用）
    if (form.server === 'cn') {
      userData.gameUrl = form.gameUrl
      userData.cookieExpireDays = 0
    } else if ((form.server === 'global' || form.server === 'tw') && parsedGlobalInfo.value) {
      userData.playerInfo = {
        player_level: parsedGlobalInfo.value.player_level,
        own_nikke_cnt: parsedGlobalInfo.value.own_nikke_cnt,
        team_combat: parsedGlobalInfo.value.team_combat,
        region_name: parsedGlobalInfo.value.region_name,
        region_id: parsedGlobalInfo.value.region_id,
        area_id: parsedGlobalInfo.value.area_id,
        role_name: parsedGlobalInfo.value.role_name,
        avatar_frame: parsedGlobalInfo.value.avatar_frame,
        costume: parsedGlobalInfo.value.costume,
        guild_name: parsedGlobalInfo.value.guild_name,
        hard_progress: parsedGlobalInfo.value.hard_progress,
        normal_progress: parsedGlobalInfo.value.normal_progress,
        tower_floor: parsedGlobalInfo.value.tower_floor,
        icon: parsedGlobalInfo.value.icon,
      }
    } else if (props.isEdit && cookieChangedOnSave) {
      userData.playerInfo = null
    }

    let savedUser
    if (props.isEdit && props.userId) {
      const existingUser = userStore.getUserById(props.userId)
      if (existingUser) {
        userData.id = existingUser.id
        userData.createTime = existingUser.createTime
      }
      await userStore.updateUser(props.userId, userData, { cookieVerified: true })
      editFormData.value = null
      savedUser = userStore.getUserById(props.userId)
    } else {
      userData.createTime = new Date().toLocaleString()
      savedUser = await userStore.addUser(userData)
    }

    showCustomMessage(props.isEdit ? '更新成功' : '添加成功', 'success')

    if (savedUser && savedUser.server !== 'cn' && !skipHistorySync && savedUser.cookieExpireDays >= 0) {
      setTimeout(() => {
        try {
          exchangeStore
            .syncUserHistory(savedUser, { page: 1, user: savedUser })
            .then((result) => {
              if (result && result.success) {
                console.log('自动同步历史记录成功:', result.message)
              }
            })
            .catch((err) => {
              console.warn('自动同步历史记录失败:', err)
            })
        } catch (error) {
          console.warn('同步历史记录出错:', error)
        }
      }, 500)
    } else if (savedUser && savedUser.server !== 'cn') {
      console.log('Cookie未通过校验或处于失效状态，跳过自动同步历史记录功能')
    }

    handleClose()
  } catch (error) {
    if (error.message) {
      showCustomMessage(error.message, 'error')
    }
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss">
// 全局样式，确保在生产环境中也能正确应用
.el-dialog {
  // 统一所有 textarea 的字体样式（PC端和移动端通用）
  .el-textarea {
    width: 100% !important;

    .el-textarea__inner {
      font-size: 13px !important;
      line-height: 1.5;
      font-family: inherit;
      width: 100% !important;
    }
  }

  // 精确针对Cookie输入框的宽度设置，不影响其他元素
  .el-form-item .el-form-item__content {
    // 直接选中textarea元素，无论嵌套层级
    .el-textarea {
      width: 100% !important;
      box-sizing: border-box !important;

      .el-textarea__inner {
        width: 100% !important;
        box-sizing: border-box !important;
        resize: vertical !important;
        min-width: 100% !important;
        max-width: 100% !important;
      }
    }
  }

  // 为添加模式下的div容器设置宽度（但不影响其他类型的div）
  .el-form-item .el-form-item__content > div {
    // 只有当div直接包含textarea时才设置宽度
    &:not(.cookie-mask):not(.cookie-content):not(.cookie-info-footer):not(.cn-game-info):not(
        .global-game-info
      ):not(.cookie-tools) {
      width: 100% !important;
      box-sizing: border-box !important;
    }
  }

  // 更高权重的强制样式
  .user-dialog .el-form .el-form-item .el-form-item__content .el-textarea .el-textarea__inner {
    width: 100% !important;
    min-width: 100% !important;
    max-width: 100% !important;
    box-sizing: border-box !important;
  }

  @media screen and (max-width: 768px) {
    &.user-dialog {
      // 确保对话框在移动端正确显示
      width: 100% !important;
      height: 100% !important;
      margin: 0 !important;
      max-width: 100% !important;
      max-height: 100% !important;
      .el-dialog__body {
        padding: 16px !important;
        max-height: calc(100vh - 120px);
        overflow-y: auto;
      }

      .el-dialog__header {
        padding: 16px !important;
        margin-right: 0;
        .el-dialog__title {
          font-size: 16px;
        }
      }

      .el-dialog__footer {
        padding: 12px 16px !important;
      }

      .el-form-item {
        margin-bottom: 18px;

        .el-form-item__label {
          font-size: 14px;
          line-height: 1.4;
        }

        .el-form-item__content {
          line-height: 1.4;
        }
      }

      .el-input,
      .el-select {
        font-size: 14px;
      }

      // 优化表单在移动端的间距
      .el-form-item {
        margin-bottom: 20px;
        position: relative;

        &:last-child {
          margin-bottom: 0;
        }

        // 特别处理cookie字段的间距
        &:has([prop='cookie']) {
          margin-bottom: 16px;

          .el-form-item__content {
            .cookie-mask,
            .cookie-content {
              margin-bottom: 0;
            }

            .cookie-info-footer {
              margin-top: 8px;
            }
          }
        }
      }
    }
  }

  .cookie-mask {
    height: 120px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
    background: var(--el-fill-color-light);
    margin-bottom: 16px;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    cursor: pointer;
    position: relative;
    overflow: hidden;
    width: 100%;
    max-width: 360px;
    box-sizing: border-box;
    display: flex;
    align-items: center;

    > .el-card__body {
      width: 100%;
      box-sizing: border-box;
      padding: 0;
      display: flex;
      align-items: center;
    }

    @media screen and (max-width: 768px) {
      height: 90px;
      margin-bottom: 12px;
      border-radius: 6px;
      max-width: none;
    }

    &:hover {
      @media screen and (min-width: 769px) {
        border-color: var(--el-color-primary-light-5);
        box-shadow: var(--el-box-shadow-light);
        transform: translateY(-2px);

        .cookie-mask-icon {
          transform: scale(1.1);
          background-color: var(--el-color-primary-light-8);

          .el-icon {
            color: var(--el-color-primary);
          }
        }

        .cookie-mask-text {
          .cookie-mask-title {
            color: var(--el-color-primary);
          }
        }
      }
    }

    &:active {
      transform: translateY(0);
      box-shadow: var(--el-box-shadow-lighter);
    }

    .cookie-mask-content {
      width: 100%;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      padding: 0 24px;
      gap: 16px;
      position: relative;
      z-index: 1;

      @media screen and (max-width: 768px) {
        padding: 0 14px;
        gap: 12px;
      }
    }

    .cookie-mask-icon {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background-color: var(--el-color-primary-light-9);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);

      @media screen and (max-width: 768px) {
        width: 36px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .el-icon {
        font-size: 24px;
        color: var(--el-color-primary-light-3);
        transition: color 0.3s ease;
        display: flex;
        align-items: center;
        justify-content: center;

        @media screen and (max-width: 768px) {
          font-size: 18px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
      }
    }

    .cookie-mask-text {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
      text-align: left;
      flex-grow: 1;
      justify-content: center;

      @media screen and (max-width: 768px) {
        gap: 2px;
        justify-content: center;
        align-self: center;
      }

      .cookie-mask-title {
        font-size: 15px;
        font-weight: 500;
        color: var(--el-text-color-primary);
        transition: color 0.3s ease;
        line-height: 1.3;

        @media screen and (max-width: 768px) {
          font-size: 13px;
          line-height: 1.2;
        }
      }

      .cookie-mask-desc {
        font-size: 13px;
        color: var(--el-text-color-secondary);
        line-height: 1.3;

        @media screen and (max-width: 768px) {
          font-size: 11px;
          line-height: 1.2;
        }
      }
    }
  }

  .credential-alert {
    margin-bottom: 16px;

    .credential-alert-content {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      width: 100%;

      @media screen and (max-width: 768px) {
        align-items: flex-start;
        flex-direction: column;
        gap: 6px;
      }
    }
  }

  .cookie-info-footer {
    margin-top: 12px;
    padding: 16px;
    background-color: var(--el-fill-color-light);
    border-radius: 6px;
    border: 1px solid var(--el-border-color-lighter);
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: max-content;
    max-width: 100%;
    box-sizing: border-box;
    align-self: flex-start;

    @media screen and (max-width: 768px) {
      padding: 12px;
      margin-top: 10px;
      gap: 10px;
      border-radius: 6px;
      width: 100%;
      align-self: stretch;
    }

    .cookie-expire-info {
      display: flex;
      align-items: center;
      justify-content: flex-start;

      .cookie-days {
        font-size: 14px;
        padding: 0 12px;
        height: 28px;
        line-height: 28px;
        white-space: nowrap;
        border-radius: 4px;

        @media screen and (max-width: 768px) {
          font-size: 13px;
          height: 26px;
          line-height: 26px;
          padding: 0 10px;
        }
      }
    }
  }

  // Cookie工具栏样式
  .cookie-tools {
    margin-top: 8px;
    padding: 8px 12px;
    background-color: var(--el-fill-color-extra-light);
    border-radius: 6px;
    border: 1px solid var(--el-border-color-light);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    width: 100%;
    box-sizing: border-box;

    @media screen and (max-width: 768px) {
      flex-direction: column;
      align-items: stretch;
      gap: 8px;
      padding: 8px;
    }

    .cookie-tools-left {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 1;
      min-width: 0;

      .format-info {
        display: flex;
        align-items: center;
        gap: 4px;
        color: var(--el-text-color-regular);
        font-size: 12px;
        white-space: nowrap;
        flex-shrink: 1;
        min-width: 0;
        overflow: hidden;

        .el-icon {
          font-size: 13px;
          color: var(--el-color-info);
          flex-shrink: 0;
        }

        @media screen and (max-width: 768px) {
          font-size: 11px;
        }
      }

      .mirror-session-status {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 12px;
        color: var(--el-color-primary);
        white-space: nowrap;
        padding-left: 8px;
        border-left: 1px solid var(--el-border-color-lighter);
        margin-left: 8px;

        @media screen and (max-width: 768px) {
          margin-left: 0;
          border-left: none;
          padding-left: 0;
          justify-content: center;
          font-size: 11px;
        }
      }

      @media screen and (max-width: 768px) {
        justify-content: center;
      }
    }

    .cookie-tools-right {
      display: flex;
      gap: 6px;
      align-items: center;
      flex-shrink: 0;

      @media screen and (max-width: 768px) {
        flex-direction: row;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;

        .el-button {
          flex: 1 1 45%;
          min-width: 120px;
          max-width: calc(50% - 8px);
        }
      }

      .el-button {
        font-size: 11px;
        padding: 3px 6px;
        height: 22px;
        white-space: nowrap;
        flex-shrink: 0;

        .el-icon {
          font-size: 11px;
        }

        @media screen and (max-width: 768px) {
          height: 32px;
          font-size: 13px;
          padding: 6px 12px;

          .el-icon {
            font-size: 13px;
          }
        }
      }
    }
  }

  .cookie-content {
    max-width: 360px;
    box-sizing: border-box;

    @media screen and (max-width: 768px) {
      width: 100%;
      max-width: none;
      box-sizing: border-box;
    }

    .cookie-content-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;

      @media screen and (max-width: 768px) {
        margin-bottom: 10px;
        flex-wrap: wrap;
        gap: 8px;
      }

      .cookie-content-title {
        font-size: 15px;
        font-weight: 500;
        color: var(--el-text-color-primary);

        @media screen and (max-width: 768px) {
          font-size: 14px;
        }
      }

      .cookie-hide-btn {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 13px;

        @media screen and (max-width: 768px) {
          font-size: 12px;
        }

        .el-icon {
          font-size: 14px;

          @media screen and (max-width: 768px) {
            font-size: 13px;
          }
        }
      }
    }

    .el-textarea {
      @media screen and (max-width: 768px) {
        font-size: 13px;
      }
    }
  }

  // 国服角色信息显示样式
  .cn-game-info {
    .info-card {
      padding: 16px;
      background-color: var(--el-fill-color-light);
      border-radius: 8px;
      border: 1px solid var(--el-border-color-lighter);

      @media screen and (max-width: 768px) {
        padding: 12px;
        border-radius: 6px;
      }

      .info-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 12px;

        @media screen and (max-width: 768px) {
          margin-bottom: 10px;
          flex-direction: row;
          gap: 8px;
        }

        &:last-child {
          margin-bottom: 0;
        }

        .info-label {
          font-size: 14px;
          color: var(--el-text-color-regular);
          font-weight: 500;
          min-width: 80px;

          @media screen and (max-width: 768px) {
            font-size: 13px;
            min-width: 70px;
          }
        }

        .info-value {
          font-size: 14px;
          color: var(--el-text-color-primary);
          font-weight: 500;
          text-align: right;
          flex: 1;
          word-break: break-all;

          @media screen and (max-width: 768px) {
            font-size: 13px;
            text-align: left;
          }
        }
      }
    }
  }

  // 国际服角色信息显示样式（复用国服样式）
  .global-game-info {
    .info-card {
      padding: 16px;
      background-color: var(--el-fill-color-light);
      border-radius: 8px;
      border: 1px solid var(--el-border-color-lighter);

      @media screen and (max-width: 768px) {
        padding: 12px;
        border-radius: 6px;
      }

      .info-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 12px;

        @media screen and (max-width: 768px) {
          margin-bottom: 10px;
          flex-direction: row;
          gap: 8px;
        }

        &:last-child {
          margin-bottom: 0;
        }

        .info-label {
          font-size: 14px;
          color: var(--el-text-color-regular);
          font-weight: 500;
          min-width: 80px;

          @media screen and (max-width: 768px) {
            font-size: 13px;
            min-width: 70px;
          }
        }

        .info-value {
          font-size: 14px;
          color: var(--el-text-color-primary);
          font-weight: 500;
          text-align: right;
          flex: 1;
          word-break: break-all;

          @media screen and (max-width: 768px) {
            font-size: 13px;
            text-align: left;
          }
        }

        // 过期时间行特殊样式
        &.expire-time-row {
          .info-label {
            min-width: 60px;
          }

          .expire-tag {
            font-size: 11px;
            padding: 0 6px;
            height: 20px;
            line-height: 18px;
            border-radius: 4px;
            font-weight: 500;
          }
        }
      }
    }

    .loading-placeholder {
      padding: 24px;
      text-align: center;
      color: var(--el-text-color-secondary);
      font-size: 14px;
      background-color: var(--el-fill-color-light);
      border-radius: 8px;
      border: 1px solid var(--el-border-color-lighter);

      @media screen and (max-width: 768px) {
        padding: 16px;
        font-size: 13px;
      }
    }
  }

  // Dialog footer样式
  .dialog-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;

    @media screen and (max-width: 768px) {
      flex-direction: column;
      gap: 12px;
      align-items: stretch;
    }

    // 登录辅助入口：两列网格对齐，每项用各自的强调色区分
    .dialog-footer-left {
      display: grid;
      grid-template-columns: repeat(2, max-content);
      gap: 2px 4px;

      @media screen and (max-width: 768px) {
        order: 2;
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .help-button {
        --accent: var(--el-color-info);

        margin: 0; // 去掉 el-button 相邻按钮的默认左边距，避免两行错位
        height: 30px;
        padding: 0 10px;
        justify-content: flex-start;
        border-radius: 6px;
        font-size: 12px;
        color: var(--el-text-color-secondary);
        transition:
          color 0.2s ease,
          background-color 0.2s ease;

        > span {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        .el-icon {
          font-size: 14px;
          color: var(--accent);
        }

        // 选择器要压过主题里 html.dark .el-button--xxx:hover:not(...) 的通用光晕/上浮
        &.el-button:hover:not(.is-disabled):not(.is-loading),
        &.el-button:focus-visible {
          color: var(--accent);
          background-color: color-mix(in srgb, var(--accent) 12%, transparent);
          box-shadow: none;
          transform: none;
        }

        &:active {
          background-color: color-mix(in srgb, var(--accent) 20%, transparent);
        }

        &.el-button--primary {
          --accent: var(--el-color-primary);
        }

        &.el-button--success {
          --accent: var(--el-color-success);
        }

        &.el-button--warning {
          --accent: var(--el-color-warning);
        }

        @media screen and (max-width: 768px) {
          height: 34px;
          justify-content: center;
        }
      }
    }

    .dialog-footer-right {
      display: flex;
      gap: 12px;
      align-items: center;

      @media screen and (max-width: 768px) {
        order: 1;
        width: 100%;
        justify-content: flex-end;
        gap: 10px;
      }
    }
  }
}

.renew-button {
  margin-left: 10px;
  vertical-align: middle;
  height: 32px; // 与输入框对齐
  border-radius: 4px;
  transition: all 0.3s;

  &:hover {
    transform: translateY(-1px);
    box-shadow: 0 2px 6px rgba(64, 158, 255, 0.3);
  }
}

// 服务器检测警告样式
.server-detection-alert {
  margin-top: 12px;

  .server-detection-content {
    p {
      margin: 8px 0;
      font-size: 14px;

      &.server-comparison {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
    }

    .server-detection-actions {
      margin-top: 12px;
      display: flex;
      gap: 8px;

      @media screen and (max-width: 768px) {
        flex-direction: column;

        .el-button {
          width: 100%;
        }
      }
    }
  }
}
</style>
