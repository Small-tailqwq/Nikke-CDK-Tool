import { ref, onMounted, onBeforeUnmount } from 'vue'

const ROTATE_X_GAIN = 22.5
const ROTATE_Y_GAIN = 19.5
const BRIGHTNESS_GAIN = 0.45
const SHADOW_X_GAIN = 14
const SHADOW_Y_GAIN = 10
const SHADOW_BLUR_BASE = 28

const TILT_PROPS = [
  '--tilt-x',
  '--tilt-y',
  '--img-brightness',
  '--shadow-x',
  '--shadow-y',
  '--shadow-blur',
  '--pointer-x',
  '--pointer-y',
] as const

let activeCard: HTMLElement | null = null
let activeRect: DOMRect | null = null
let hoveredCardCandidate: HTMLElement | null = null
let needsHitTest = false
let pointerX = 0
let pointerY = 0
let hasPointer = false
let rafId = 0
let subscribers = 0

let finePointerQuery: MediaQueryList | null = null
let reducedMotionQuery: MediaQueryList | null = null
let isFinePointer = true
let isReducedMotion = false

function onFinePointerChange(event: MediaQueryListEvent) {
  isFinePointer = event.matches
  if (!isFinePointer) clearHover()
}

function onReducedMotionChange(event: MediaQueryListEvent) {
  isReducedMotion = event.matches
  if (isReducedMotion && activeCard) {
    for (const name of TILT_PROPS) {
      activeCard.style.removeProperty(name)
    }
  }
}

function initMediaQueries() {
  if (typeof window === 'undefined' || !window.matchMedia) return
  finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)')
  reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  isFinePointer = finePointerQuery.matches
  isReducedMotion = reducedMotionQuery.matches
  finePointerQuery.addEventListener?.('change', onFinePointerChange)
  reducedMotionQuery.addEventListener?.('change', onReducedMotionChange)
}

function teardownMediaQueries() {
  finePointerQuery?.removeEventListener?.('change', onFinePointerChange)
  reducedMotionQuery?.removeEventListener?.('change', onReducedMotionChange)
  finePointerQuery = null
  reducedMotionQuery = null
}

function resetCard(card: HTMLElement) {
  card.classList.remove('is-pointer-hovered')
  for (const name of TILT_PROPS) {
    card.style.removeProperty(name)
  }
}

function invalidateRect() {
  activeRect = null
}

function updateHover() {
  rafId = 0
  if (!hasPointer || !isFinePointer) return

  let card: HTMLElement | null
  if (needsHitTest) {
    needsHitTest = false
    card =
      document.elementFromPoint(pointerX, pointerY)?.closest<HTMLElement>('[data-card-tilt]') ??
      null
    hoveredCardCandidate = card
  } else {
    card = hoveredCardCandidate
  }

  if (activeCard !== card) {
    if (activeCard) resetCard(activeCard)
    activeCard = card
    activeRect = null
  }
  if (!card || !card.isConnected) return

  card.classList.add('is-pointer-hovered')
  if (isReducedMotion) return

  // 动态位移卡片（如扇形手牌）需实时测量，其余网格卡片复用缓存 rect 避免每帧重排
  if (!activeRect || card.dataset.cardTilt === 'dynamic') {
    activeRect = card.getBoundingClientRect()
  }
  const rect = activeRect
  if (!rect || rect.width === 0 || rect.height === 0) return

  const nx = Math.max(-1, Math.min(1, (pointerX - rect.left - rect.width / 2) / (rect.width / 2)))
  const ny = Math.max(-1, Math.min(1, (pointerY - rect.top - rect.height / 2) / (rect.height / 2)))

  card.style.setProperty('--tilt-x', `${(-ny * ROTATE_X_GAIN).toFixed(3)}deg`)
  card.style.setProperty('--tilt-y', `${(nx * ROTATE_Y_GAIN).toFixed(3)}deg`)
  card.style.setProperty('--img-brightness', `${(1 - ny * BRIGHTNESS_GAIN).toFixed(3)}`)
  card.style.setProperty('--shadow-x', `${(-nx * SHADOW_X_GAIN).toFixed(2)}px`)
  card.style.setProperty(
    '--shadow-y',
    `${(SHADOW_Y_GAIN + Math.abs(ny) * SHADOW_Y_GAIN).toFixed(2)}px`
  )
  card.style.setProperty('--shadow-blur', `${(SHADOW_BLUR_BASE + Math.abs(nx) * 12).toFixed(2)}px`)
  card.style.setProperty('--pointer-x', `${((nx + 1) * 50).toFixed(1)}%`)
  card.style.setProperty('--pointer-y', `${((ny + 1) * 50).toFixed(1)}%`)
}

function scheduleHover() {
  if (hasPointer && isFinePointer && !rafId) {
    rafId = requestAnimationFrame(updateHover)
  }
}

function onScroll() {
  invalidateRect()
  if (!hasPointer || !isFinePointer) return
  needsHitTest = true
  scheduleHover()
}

function trackPointer(event: PointerEvent) {
  if (event.pointerType === 'touch' || !isFinePointer) return
  hasPointer = true
  pointerX = event.clientX
  pointerY = event.clientY
  const target = event.target as Element | null
  const nextCard = target?.closest?.<HTMLElement>('[data-card-tilt]') ?? null
  if (nextCard !== hoveredCardCandidate) {
    hoveredCardCandidate = nextCard
    activeRect = null
  }
  // 离开所有卡片且当前没有激活卡片时，无需触发 rAF
  if (!nextCard && !activeCard) return
  scheduleHover()
}

function clearHover() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  hasPointer = false
  needsHitTest = false
  hoveredCardCandidate = null
  activeRect = null
  if (activeCard) resetCard(activeCard)
  activeCard = null
}

function onPointerOut(event: PointerEvent) {
  if (!event.relatedTarget) clearHover()
}

export function useCardTilt() {
  const wrapperRef = ref<HTMLElement | null>(null)
  const resetHover = () => {
    if (wrapperRef.value) {
      resetCard(wrapperRef.value)
      if (activeCard === wrapperRef.value) {
        activeCard = null
        activeRect = null
      }
      if (hoveredCardCandidate === wrapperRef.value) {
        hoveredCardCandidate = null
      }
    }
  }
  const onPointerEnter = (event: PointerEvent) => {
    wrapperRef.value = event.currentTarget as HTMLElement
    trackPointer(event)
  }

  onMounted(() => {
    if (subscribers++ > 0) return
    initMediaQueries()
    window.addEventListener('pointermove', trackPointer, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('resize', invalidateRect, { passive: true })
    window.addEventListener('pointerout', onPointerOut)
    window.addEventListener('blur', clearHover)
  })
  onBeforeUnmount(() => {
    if (activeCard === wrapperRef.value) clearHover()
    if (--subscribers > 0) return
    clearHover()
    teardownMediaQueries()
    window.removeEventListener('pointermove', trackPointer)
    window.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', invalidateRect)
    window.removeEventListener('pointerout', onPointerOut)
    window.removeEventListener('blur', clearHover)
  })

  return {
    wrapperRef,
    onPointerEnter,
    onPointerMove: trackPointer,
    onPointerLeave: trackPointer,
    resetHover,
  }
}
