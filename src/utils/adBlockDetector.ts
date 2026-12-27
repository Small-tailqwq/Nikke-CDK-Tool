/**
 * 广告拦截检测工具
 * 用于检测广告是否被广告拦截器屏蔽
 */

const HIDDEN_CLASSES = ['adsbygoogle-noablate', 'adblock-hide', 'ad-blocked', 'ublock-hide']

export class AdBlockDetector {
  private element: HTMLElement | null = null
  private isBlocked = false
  private observer: IntersectionObserver | null = null
  private mutationObserver: MutationObserver | null = null
  private initTimers: number[] = []
  private resizeTimer: number | null = null
  private callbacks: Array<(isBlocked: boolean) => void> = []
  private readonly handleResize: () => void

  constructor(element: HTMLElement) {
    this.element = element
    this.handleResize = () => {
      if (this.resizeTimer !== null) clearTimeout(this.resizeTimer)
      this.resizeTimer = window.setTimeout(() => {
        this.resizeTimer = null
        this.checkBlocked()
      }, 150)
    }
    this.setupDetection()
  }

  /**
   * 添加检测回调
   */
  onBlockedChange(callback: (isBlocked: boolean) => void) {
    this.callbacks.push(callback)
  }

  /**
   * 设置检测机制
   */
  private setupDetection() {
    if (!this.element) return

    // 挂载初期检测两次，覆盖同步与异步广告拦截规则注入，避免常驻轮询
    this.initTimers.push(
      window.setTimeout(() => this.checkBlocked(), 120),
      window.setTimeout(() => this.checkBlocked(), 1000)
    )

    this.setupIntersectionObserver()
    this.setupMutationObserver()
    window.addEventListener('resize', this.handleResize, { passive: true })
  }

  /**
   * 检测元素是否被屏蔽（单次读取 style 与 rect，避免重复触发重排）
   */
  private checkBlocked(): boolean {
    if (!this.element || !this.element.isConnected) return this.isBlocked

    const wasBlocked = this.isBlocked
    const style = window.getComputedStyle(this.element)
    const rect = this.element.getBoundingClientRect()

    const hiddenByVisibility =
      style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0
    const hiddenByDimensions = rect.height === 0 || rect.width === 0
    const hiddenByComputedStyle =
      (style.position === 'absolute' && style.left === '-9999px') ||
      style.clip === 'rect(0px, 0px, 0px, 0px)' ||
      style.clipPath === 'inset(50%)'
    const hiddenByOffsetParent = this.element.offsetParent === null && style.position !== 'fixed'
    const hiddenByClass = HIDDEN_CLASSES.some((className) =>
      this.element!.classList.contains(className)
    )
    const hasVisibleContent = Boolean(
      this.element.children.length > 0 || this.element.textContent?.trim()
    )
    const hiddenByEmptyContent = !hiddenByDimensions && !hasVisibleContent

    this.isBlocked =
      hiddenByVisibility ||
      hiddenByDimensions ||
      hiddenByComputedStyle ||
      hiddenByOffsetParent ||
      hiddenByClass ||
      hiddenByEmptyContent

    if (wasBlocked !== this.isBlocked) {
      this.notifyCallbacks()
    }

    return this.isBlocked
  }

  /**
   * 设置 Intersection Observer
   */
  private setupIntersectionObserver() {
    if (!this.element || !window.IntersectionObserver) return

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            entry.target === this.element &&
            entry.intersectionRatio === 0 &&
            entry.boundingClientRect.height === 0
          ) {
            this.checkBlocked()
          }
        }
      },
      {
        threshold: [0, 0.1, 1],
        rootMargin: '50px',
      }
    )

    this.observer.observe(this.element)
  }

  /**
   * 设置 Mutation Observer 监听 DOM 变化
   */
  private setupMutationObserver() {
    if (!this.element || !window.MutationObserver) return

    this.mutationObserver = new MutationObserver(() => {
      this.checkBlocked()
    })

    this.mutationObserver.observe(this.element, {
      attributes: true,
      attributeFilter: ['style', 'class'],
      childList: true,
      subtree: true,
    })
  }

  /**
   * 通知所有回调
   */
  private notifyCallbacks() {
    this.callbacks.forEach((callback) => {
      try {
        callback(this.isBlocked)
      } catch (error) {
        console.error('AdBlockDetector callback error:', error)
      }
    })
  }

  /**
   * 手动触发检测
   */
  public check(): boolean {
    return this.checkBlocked()
  }

  /**
   * 获取当前状态
   */
  public getIsBlocked(): boolean {
    return this.isBlocked
  }

  /**
   * 销毁检测器并释放所有监听器与定时器
   */
  public destroy() {
    if (this.observer) {
      this.observer.disconnect()
      this.observer = null
    }

    if (this.mutationObserver) {
      this.mutationObserver.disconnect()
      this.mutationObserver = null
    }

    for (const timer of this.initTimers) {
      clearTimeout(timer)
    }
    this.initTimers = []

    if (this.resizeTimer !== null) {
      clearTimeout(this.resizeTimer)
      this.resizeTimer = null
    }

    window.removeEventListener('resize', this.handleResize)

    this.callbacks = []
    this.element = null
  }
}

/**
 * 创建广告拦截检测器的工厂函数
 */
export function createAdBlockDetector(element: HTMLElement): AdBlockDetector {
  return new AdBlockDetector(element)
}

/**
 * 简单的广告拦截检测函数
 */
export function detectAdBlock(element: HTMLElement): Promise<boolean> {
  return new Promise((resolve) => {
    const detector = new AdBlockDetector(element)
    let settled = false

    const finish = (blocked: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timeoutId)
      resolve(blocked)
      detector.destroy()
    }

    detector.onBlockedChange((isBlocked) => {
      finish(isBlocked)
    })

    const timeoutId = window.setTimeout(() => {
      finish(detector.getIsBlocked())
    }, 2000)
  })
}
