import { createApp } from 'vue'
import { createPinia } from 'pinia'
// Element Plus 组件由 unplugin-vue-components 按需引入，这里只装全局能力，避免整包打进首屏
import { ElLoading, ElMessage, ElMessageBox, provideGlobalConfig } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn.mjs'
import 'element-plus/es/components/message/style/css'
import 'element-plus/es/components/message-box/style/css'
import 'element-plus/es/components/loading/style/css'
import App from './App.vue'
import router from './router'
import { setupInstallPrompt } from './utils/installPrompt'

// 尽早注册 PWA 安装监听，确保不丢失浏览器的 beforeinstallprompt
setupInstallPrompt()

// 设置触摸事件的passive默认值为true
// 这会消除Chrome的警告: [Violation] Added non-passive event listener to a scroll-blocking 'touchstart' event
if (window.addEventListener) {
  const supportsPassive = (() => {
    let passiveSupported = false
    try {
      const options = Object.defineProperty({}, 'passive', {
        get: function () {
          passiveSupported = true
          return true
        },
      })
      window.addEventListener('test', null, options)
      window.removeEventListener('test', null, options)
    } catch (err) {
      // 不支持 passive 选项时静默降级
    }
    return passiveSupported
  })()

  if (supportsPassive) {
    const originalAddEventListener = EventTarget.prototype.addEventListener
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (type === 'touchstart' || type === 'touchmove') {
        if (typeof options === 'boolean') {
          options = { passive: true, capture: options }
        } else if (options == null) {
          options = { passive: true }
        } else if (typeof options === 'object' && options.passive === undefined) {
          options.passive = true
        }
      }
      originalAddEventListener.call(this, type, listener, options)
    }
  }
}

const app = createApp(App)

// 使用插件
app.use(createPinia())
app.use(router)
app.use(ElLoading) // v-loading 指令
app.use(ElMessage)
app.use(ElMessageBox) // 让函数式调用的 MessageBox 也拿到下面的全局语言配置
provideGlobalConfig({ locale: zhCn }, app, true)

// 首次异步路由就绪后再绘制页面，避免空内容下的页脚先显示再移动。
router.isReady().then(() => app.mount('#app'))

// 在空闲时间预取常用路由的代码块，减少首次导航卡顿
const prefetchRouteModules = () => {
  const loaders = [
    () => import('./views/CdkExchange.vue'),
    () => import('./views/UserManagement.vue'),
    () => import('./views/ExchangeHistory.vue'),
    // 常用异步子组件/工具预热
    () => import('./components/UserDialog.vue'),
  ]

  loaders.forEach((load) => {
    try {
      load().catch(() => {})
    } catch (_) {
      // 忽略预取失败
    }
  })
}

if (typeof window !== 'undefined') {
  const schedulePrefetch = () => {
    // 省流量模式下不主动预取次级页面代码块
    if (navigator.connection?.saveData) return
    const schedule = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500))
    schedule(() => prefetchRouteModules(), { timeout: 4000 })
  }
  if (document.readyState === 'complete') {
    schedulePrefetch()
  } else {
    window.addEventListener('load', schedulePrefetch, { once: true })
  }
}
