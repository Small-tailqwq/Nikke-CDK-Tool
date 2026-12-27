<template>
  <div
    ref="groupCardRef"
    class="cdk-group-card-wrapper"
    :class="[
      statusClass,
      {
        'is-expanded': isExpanded || isClosing,
        'is-catching': isCatching,
      },
    ]"
    data-card-tilt
    @pointerenter="onPointerEnter"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <div v-if="group.cdks.length > 1" class="group-card-stack" aria-hidden="true">
      <span class="stack-card stack-card-left"></span>
      <span class="stack-card stack-card-right"></span>
    </div>
    <!-- 主卡片 — NIKKE 玻璃卡 -->
    <div
      class="nikke-card"
      :class="{
        available: groupStatus === '可用',
        unavailable: groupStatus === '已过期',
        'partially-available': groupStatus === '部分可用',
        expanding: isExpanded,
      }"
    >
      <!-- 复选框 -->
      <div
        class="cdk-checkbox-wrapper"
        :class="{
          'is-checked': isGroupSelected,
          'is-indeterminate': isGroupIndeterminate,
        }"
      >
        <el-checkbox
          v-model="isGroupSelected"
          :indeterminate="isGroupIndeterminate"
          :aria-label="`选择 ${group.groupName || group.groupId} 的可用 CDK`"
          :disabled="groupStatus === '已过期'"
          class="cdk-checkbox"
          :class="{ 'is-indeterminate': isGroupIndeterminate }"
          :show-label="false"
          @click.stop=""
        />
      </div>

      <!-- Header / 图片 -->
      <div
        class="cdk-image"
        :class="{ 'has-image': !!group.image }"
        :role="group.image ? 'button' : undefined"
        :tabindex="group.image ? 0 : undefined"
        :aria-label="group.image ? `查看 ${group.groupName || group.groupId} 图片` : undefined"
        :style="group.image ? { cursor: 'zoom-in' } : null"
        @click="group.image && openViewer(group.image)"
        @keydown.enter.prevent="group.image && openViewer(group.image)"
        @keydown.space.prevent="group.image && openViewer(group.image)"
      >
        <img
          v-if="group.image"
          :src="getImageUrl(group.image)"
          :srcset="getImageSrcset(group.image)"
          :alt="group.groupName || '未命名CDK组合'"
          :loading="imageLoading"
          :fetchpriority="imageLoading === 'eager' ? 'high' : undefined"
          decoding="async"
          width="320"
          height="180"
        />
        <div v-else class="image-placeholder">
          <el-icon><Picture /></el-icon>
          <span>CDK组合</span>
        </div>

        <!-- 状态条（已兑换时隐藏可用状态） -->
        <div
          v-if="!(selectedUserExchangeHistory && exchangeStatus === '已兑换')"
          class="cdk-status"
          :class="{
            'status-available': groupStatus === '可用',
            'status-unavailable': groupStatus === '已过期',
            'status-partially-available': groupStatus === '部分可用',
          }"
        >
          {{ groupStatus }}
        </div>

        <!-- 兑换状态条（仅在选中角色时显示） -->
        <div
          v-if="exchangeStatus"
          class="exchange-status"
          :class="{
            'exchange-not-redeemed': exchangeStatus === '未兑换',
            'exchange-partially-redeemed': exchangeStatus === '部分兑换',
            'exchange-exhausted': exchangeStatus === '已失效',
            'exchange-redeemed': exchangeStatus === '已兑换',
          }"
        >
          {{ exchangeStatus }}
        </div>

        <!-- 组合标识 -->
        <div
          class="group-badge"
          :class="{
            'has-selection': selectedSubCount > 0,
            'is-partial': isGroupIndeterminate,
          }"
        >
          <el-icon><Collection /></el-icon>
          <span>{{ group.cdks.length }}个CDK</span>
          <span v-if="selectedSubCount > 0" class="group-selected-pill">
            已选 {{ selectedSubCount }}
          </span>
        </div>
      </div>

      <!-- Body -->
      <div class="cdk-content">
        <h3>{{ group.groupName || '未命名CDK组合' }}</h3>

        <div class="group-summary">
          <h4>包含CDK：</h4>
          <div class="cdk-codes-preview">
            <el-tag
              v-for="cdkInfo in displayCdkInfo"
              :key="cdkInfo.code"
              size="small"
              class="code-preview-tag"
              :class="{
                expired: cdkInfo.status === '已过期',
              }"
            >
              {{ cdkInfo.code }}
            </el-tag>
            <span v-if="hasMoreCodes" class="more-indicator"> …… </span>
          </div>
        </div>

        <div class="group-total-reward">
          <h4>总奖励：</h4>
          <p class="reward-text">{{ totalReward }}</p>
        </div>

        <div class="cdk-servers">
          <el-tag v-for="server in groupServers" :key="server" size="small">
            {{ getServerName(server) }}
          </el-tag>
        </div>

        <!-- 展开/收起按钮 - 上移 -->
        <div class="expand-button">
          <el-button type="primary" size="default" @click="toggleExpanded">
            <el-icon><Grid /></el-icon>
            查看详情
          </el-button>
        </div>

        <!-- 备注信息 - 下移 -->
        <div v-if="group.note" class="cdk-note">
          <el-tooltip
            placement="top"
            :show-after="500"
            :teleported="true"
            popper-class="cdk-note-tooltip"
            :append-to-body="true"
          >
            <template #content>
              <div class="note-content" v-html="formatNoteContent(group.note)"></div>
            </template>
            <div class="note-trigger">
              <el-icon class="note-icon"><InfoFilled /></el-icon>
              <span>备注</span>
            </div>
          </el-tooltip>
        </div>
      </div>
    </div>

    <!-- 遮罩层和展开的子CDK卡片 -->
    <teleport to="body">
      <transition
        name="card-expand"
        appear
        @leave="leaveOverlay"
        @after-leave="finishClose"
        @leave-cancelled="finishClose"
      >
        <div
          v-if="isExpanded"
          ref="backdropRef"
          class="overlay-backdrop"
          :class="{ 'is-fan': useFan, 'is-fanned': fanned }"
          tabindex="-1"
          role="dialog"
          aria-modal="true"
          aria-labelledby="overlay-title"
          @click="closeOverlay"
          @keydown="handleOverlayKeydown"
        >
          <div class="overlay-scrim" aria-hidden="true"></div>
          <div class="overlay-container" @click.stop="">
            <div class="overlay-header">
              <h3 id="overlay-title">
                {{ group.groupName || '未命名CDK组合' }}
              </h3>
              <div class="overlay-header-actions">
                <span class="overlay-selected-count" :class="{ active: selectedSubCount > 0 }">
                  {{ selectedSubCount }} / {{ group.cdks.length }}
                </span>
                <el-button type="primary" circle size="small" @click="closeOverlay">
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
            </div>

            <!-- 宽屏精确指针：手牌扇形展开（外槽负责位移/扇形/防抖热区，内层负责 3D 倾斜与按压反馈） -->
            <div
              v-if="useFan"
              ref="fanStageRef"
              class="fan-stage"
              :style="fanStageStyle"
              @pointerleave="onStagePointerLeave"
              @click.self="closeOverlay"
            >
              <div
                v-for="(subCdk, index) in group.cdks"
                :key="subCdk.code"
                class="fan-card-slot"
                :class="{
                  'is-active': activeIndex === index,
                  'is-settled': settled,
                  'is-selected': isSubSelected(subCdk.code),
                }"
                :style="getFanSlotStyle(index)"
                @pointerenter="onFanCardEnter(index)"
                @click="toggleSubSelection(subCdk)"
              >
                <div
                  class="sub-cdk-card fan-card-surface"
                  :class="{
                    available: subCdk.status === '可用',
                    unavailable: subCdk.status === '已过期',
                    'is-active': activeIndex === index,
                    'is-selected': isSubSelected(subCdk.code),
                  }"
                  data-card-tilt="dynamic"
                  role="checkbox"
                  :aria-checked="isSubSelected(subCdk.code)"
                  :aria-disabled="subCdk.status === '已过期'"
                >
                  <span class="sub-cdk-check" aria-hidden="true">
                    <el-icon><Check /></el-icon>
                  </span>

                  <div class="sub-cdk-header">
                    <h4>{{ subCdk.name || subCdk.code }}</h4>
                    <div class="sub-cdk-status-group">
                      <div
                        v-if="
                          !(
                            selectedUserExchangeHistory &&
                            getSubCdkExchangeStatus(subCdk.code) === '已兑换'
                          )
                        "
                        class="sub-cdk-status"
                        :class="{
                          'status-available': subCdk.status === '可用',
                          'status-unavailable': subCdk.status === '已过期',
                        }"
                      >
                        {{ subCdk.status }}
                      </div>

                      <div
                        v-if="getSubCdkExchangeStatus(subCdk.code)"
                        class="sub-cdk-exchange-status"
                        :class="{
                          'exchange-not-redeemed':
                            getSubCdkExchangeStatus(subCdk.code) === '未兑换',
                          'exchange-redeemed': getSubCdkExchangeStatus(subCdk.code) === '已兑换',
                          'exchange-exhausted': getSubCdkExchangeStatus(subCdk.code) === '已失效',
                        }"
                      >
                        {{ getSubCdkExchangeStatus(subCdk.code) }}
                      </div>
                    </div>
                  </div>

                  <div class="sub-cdk-code-section">
                    <button
                      type="button"
                      class="code-tag el-tag el-tag--large el-tag--light el-tag--primary"
                      :aria-label="`复制 ${subCdk.code}`"
                      :class="{ copied: copiedCode === subCdk.code }"
                      @click.stop="copyCdk(subCdk.code, $event)"
                    >
                      <span class="code-text" :style="'--char-count:' + subCdk.code.length">{{
                        subCdk.code
                      }}</span>
                      <el-icon class="copy-icon"><Document /></el-icon>
                    </button>
                  </div>

                  <div v-if="subCdk.reward" class="sub-cdk-reward">
                    <h4>奖励内容：</h4>
                    <p>{{ subCdk.reward }}</p>
                  </div>

                  <div class="sub-cdk-servers">
                    <el-tag v-for="server in subCdk.servers" :key="server" size="small">
                      {{ getServerName(server) }}
                    </el-tag>
                  </div>

                  <div v-if="subCdk.note" class="sub-cdk-note" @click.stop="">
                    <el-tooltip
                      placement="top"
                      :show-after="500"
                      :teleported="true"
                      popper-class="cdk-note-tooltip"
                      :append-to-body="true"
                    >
                      <template #content>
                        <div class="note-content" v-html="formatNoteContent(subCdk.note)"></div>
                      </template>
                      <div class="note-trigger">
                        <el-icon class="note-icon"><InfoFilled /></el-icon>
                        <span>备注</span>
                      </div>
                    </el-tooltip>
                  </div>

                  <div
                    v-if="subCdk.author || subCdk.created"
                    class="sub-cdk-meta"
                    :class="{
                      'has-space-for-row': shouldUseRowLayout(subCdk.author),
                    }"
                  >
                    <span v-if="subCdk.author" class="sub-cdk-author"
                      >贡献者：{{ subCdk.author }}</span
                    >
                    <span v-if="subCdk.created" class="sub-cdk-created"
                      >收录时间：{{ subCdk.created }}</span
                    >
                  </div>
                </div>
              </div>
            </div>

            <!-- 窄屏/触屏：网格列表回落 -->
            <div v-else class="sub-cards-container beautiful-scrollbar">
              <div
                v-for="(subCdk, index) in group.cdks"
                :key="subCdk.code"
                class="sub-cdk-card"
                :class="{
                  available: subCdk.status === '可用',
                  unavailable: subCdk.status === '已过期',
                  'is-selected': isSubSelected(subCdk.code),
                }"
                :style="{ '--delay': Math.min(index, 8) * 45 + 'ms' }"
                role="checkbox"
                :aria-checked="isSubSelected(subCdk.code)"
                :aria-disabled="subCdk.status === '已过期'"
                @click="toggleSubSelection(subCdk)"
              >
                <span class="sub-cdk-check" aria-hidden="true">
                  <el-icon><Check /></el-icon>
                </span>

                <div class="sub-cdk-header">
                  <h4>{{ subCdk.name || subCdk.code }}</h4>
                  <div class="sub-cdk-status-group">
                    <div
                      v-if="
                        !(
                          selectedUserExchangeHistory &&
                          getSubCdkExchangeStatus(subCdk.code) === '已兑换'
                        )
                      "
                      class="sub-cdk-status"
                      :class="{
                        'status-available': subCdk.status === '可用',
                        'status-unavailable': subCdk.status === '已过期',
                      }"
                    >
                      {{ subCdk.status }}
                    </div>

                    <div
                      v-if="getSubCdkExchangeStatus(subCdk.code)"
                      class="sub-cdk-exchange-status"
                      :class="{
                        'exchange-not-redeemed': getSubCdkExchangeStatus(subCdk.code) === '未兑换',
                        'exchange-redeemed': getSubCdkExchangeStatus(subCdk.code) === '已兑换',
                        'exchange-exhausted': getSubCdkExchangeStatus(subCdk.code) === '已失效',
                      }"
                    >
                      {{ getSubCdkExchangeStatus(subCdk.code) }}
                    </div>
                  </div>
                </div>

                <div class="sub-cdk-code-section">
                  <button
                    type="button"
                    class="code-tag el-tag el-tag--large el-tag--light el-tag--primary"
                    :aria-label="`复制 ${subCdk.code}`"
                    :class="{ copied: copiedCode === subCdk.code }"
                    @click.stop="copyCdk(subCdk.code, $event)"
                  >
                    <span class="code-text" :style="'--char-count:' + subCdk.code.length">{{
                      subCdk.code
                    }}</span>
                    <el-icon class="copy-icon"><Document /></el-icon>
                  </button>
                </div>

                <div v-if="subCdk.reward" class="sub-cdk-reward">
                  <h4>奖励内容：</h4>
                  <p>{{ subCdk.reward }}</p>
                </div>

                <div class="sub-cdk-servers">
                  <el-tag v-for="server in subCdk.servers" :key="server" size="small">
                    {{ getServerName(server) }}
                  </el-tag>
                </div>

                <div v-if="subCdk.note" class="sub-cdk-note" @click.stop="">
                  <el-tooltip
                    placement="top"
                    :show-after="500"
                    :teleported="true"
                    popper-class="cdk-note-tooltip"
                    :append-to-body="true"
                  >
                    <template #content>
                      <div class="note-content" v-html="formatNoteContent(subCdk.note)"></div>
                    </template>
                    <div class="note-trigger">
                      <el-icon class="note-icon"><InfoFilled /></el-icon>
                      <span>备注</span>
                    </div>
                  </el-tooltip>
                </div>

                <div
                  v-if="subCdk.author || subCdk.created"
                  class="sub-cdk-meta"
                  :class="{
                    'has-space-for-row': shouldUseRowLayout(subCdk.author),
                  }"
                >
                  <span v-if="subCdk.author" class="sub-cdk-author"
                    >贡献者：{{ subCdk.author }}</span
                  >
                  <span v-if="subCdk.created" class="sub-cdk-created"
                    >收录时间：{{ subCdk.created }}</span
                  >
                </div>
              </div>
            </div>

            <p v-if="useFan" class="fan-hint" aria-hidden="true">
              点击卡牌勾选 · ← / → 切换 · ESC 收起
            </p>
          </div>
        </div>
      </transition>
    </teleport>

    <ImageViewer
      v-model="viewerVisible"
      :url="viewerUrl"
      :title="viewerTitle"
      :collected-at="viewerCollectedAt"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import {
  Document,
  InfoFilled,
  Picture,
  Collection,
  Grid,
  Close,
  Check,
} from '@element-plus/icons-vue'
import { getImageUrl, getImageSrcset, getMediumImageUrl } from '@/utils/imageUtils'
import type { CDKGroup } from '../utils/fetchCdk'
import {
  getGroupTotalReward,
  getGroupCodes,
  getGroupStatus,
  getGroupServers,
} from '../utils/fetchCdk'
import { showCustomMessage } from '../utils/customMessage'
import { formatNoteContent } from '../utils/noteUtils'
import { useCardTilt } from '@/composables/useCardTilt'
import { useViewport } from '@/composables/useViewport'
import ImageViewer from './ImageViewer.vue'
import { useModalFocus } from '@/composables/useModalFocus'

interface Props {
  group: CDKGroup
  imageLoading?: 'eager' | 'lazy'
  selectedCdks: string[]
  exchangeStatus?: string | null
  selectedUserExchangeHistory?: any[]
}

interface Emits {
  (e: 'update:selectedCdks', value: string[]): void
}

const props = withDefaults(defineProps<Props>(), { imageLoading: 'lazy' })
const emit = defineEmits<Emits>()

const { onPointerEnter, onPointerMove, onPointerLeave } = useCardTilt()

// ===== 缓存派生数据，避免模板与悬浮切换时重复计算 =====
const groupStatus = computed(() => getGroupStatus(props.group))
const groupServers = computed(() => getGroupServers(props.group))
const totalReward = computed(() => getGroupTotalReward(props.group) || '暂无详细信息')
const statusClass = computed(() => {
  if (groupStatus.value === '可用') return 'status-is-available'
  if (groupStatus.value === '部分可用') return 'status-is-partially'
  return 'status-is-unavailable'
})

const MAX_PREVIEW_CODES = 6
const hasMoreCodes = computed(() => props.group.cdks.length > MAX_PREVIEW_CODES)
const displayCdkInfo = computed(() => {
  const displayCount = hasMoreCodes.value ? MAX_PREVIEW_CODES - 1 : MAX_PREVIEW_CODES
  return props.group.cdks.slice(0, displayCount).map((c) => ({
    code: c.code,
    status: c.status,
  }))
})

const subCdkExchangeStatusMap = computed(() => {
  const map = new Map<string, string>()
  const history = props.selectedUserExchangeHistory
  if (!history || history.length === 0) return map

  const exchanged = new Set<string>()
  const exhausted = new Set<string>()
  for (const record of history) {
    const code = typeof record.cdk === 'string' ? record.cdk.toLowerCase() : ''
    if (!code) continue
    if (
      record.success === true ||
      record.source === '云端' ||
      record.code === 1302016 ||
      (typeof record.message === 'string' && record.message.includes('已兑换过'))
    ) {
      exchanged.add(code)
    }
    const msg = record.message || ''
    if (record.code === 1302017 || msg.includes('使用次数已耗尽') || msg.includes('无效')) {
      exhausted.add(code)
    }
  }

  for (const sub of props.group.cdks) {
    const lower = sub.code.toLowerCase()
    if (exchanged.has(lower)) map.set(sub.code, '已兑换')
    else if (exhausted.has(lower)) map.set(sub.code, '已失效')
    else map.set(sub.code, '未兑换')
  }
  return map
})

const getSubCdkExchangeStatus = (cdkCode: string): string | null => {
  return subCdkExchangeStatusMap.value.get(cdkCode) ?? null
}

// 展开状态
const isExpanded = ref(false)
const isClosing = ref(false)
const isCatching = ref(false)
const groupCardRef = ref<HTMLElement | null>(null)
const fanStageRef = ref<HTMLElement | null>(null)

const backdropRef = ref<HTMLElement | null>(null)
useModalFocus(
  computed(() => isExpanded.value || isClosing.value),
  backdropRef
)

// ===== 扇形展开 =====
const { width: viewportWidth, finePointer } = useViewport()
const FAN_CARD_WIDTH = 236
const FAN_CARD_HEIGHT = 312
const FAN_STAGE_TOP = 64
const DEAL_STAGGER_MS = 26

// 宽屏 + 精确指针才使用扇形，触屏和窄屏回落为列表
const useFan = computed(
  () => finePointer.value && viewportWidth.value >= 900 && props.group.cdks.length > 1
)

const activeIndex = ref(-1)
const fanned = ref(false) // 入场：先叠成一摞落在源卡片位置，再散开成扇形
const settled = ref(false) // 入场结束后取消逐张延迟，悬浮瞬时跟手
const dealOrigin = ref({ x: 0, y: 44, scale: 0.72 })

let settleTimer: ReturnType<typeof setTimeout> | null = null
let catchTimer: ReturnType<typeof setTimeout> | null = null
let fanFrame = 0
let closeAnimations: Animation[] = []
let openedAt = 0

const fanGeometry = computed(() => {
  const n = props.group.cdks.length
  const mid = (n - 1) / 2
  const stageWidth = Math.min(viewportWidth.value - 80, 1160)
  // 相邻两张的水平间距：尽量舒展，同时保留手牌式的重叠层次
  const spacing =
    n > 1
      ? Math.max(52, Math.min(FAN_CARD_WIDTH * 0.76, (stageWidth - FAN_CARD_WIDTH - 48) / (n - 1)))
      : 0
  const angleStep = n > 1 ? Math.min(8, 38 / (n - 1)) : 0
  const maxDrop = Math.min(50, 14 * mid)
  const dropK = mid > 0 ? maxDrop / (mid * mid) : 0
  // 悬浮时邻居让位的距离：确保当前悬浮卡牌完整露出，无遮挡
  const push = Math.max(24, Math.min(96, FAN_CARD_WIDTH * 1.08 - spacing) * 0.56)
  return { n, mid, spacing, angleStep, dropK, maxDrop, push }
})

const fanStageStyle = computed(() => ({
  '--fan-card-w': FAN_CARD_WIDTH + 'px',
  '--fan-card-h': FAN_CARD_HEIGHT + 'px',
  height: FAN_CARD_HEIGHT + fanGeometry.value.maxDrop + 104 + 'px',
}))

const computeSourceOffset = () => {
  const stage = fanStageRef.value
  const source = groupCardRef.value?.getBoundingClientRect()
  if (!stage || !source) {
    return { x: 0, y: 44, scale: 0.72 }
  }
  const stageRect = stage.getBoundingClientRect()
  const scale = Math.max(
    0.52,
    Math.min(0.88, Math.min(source.width / FAN_CARD_WIDTH, source.height / FAN_CARD_HEIGHT) * 0.76)
  )
  const x = source.left + source.width / 2 - (stageRect.left + stageRect.width / 2)
  // 卡片围绕高度的 85% 旋转，换算使缩放中心精确落在源组合卡片中心
  const y =
    source.top +
    source.height / 2 +
    FAN_CARD_HEIGHT * 0.35 * scale -
    (stageRect.top + FAN_STAGE_TOP + FAN_CARD_HEIGHT * 0.85)
  return { x, y, scale }
}

const getFanSlotStyle = (index: number) => {
  const { mid, spacing, angleStep, dropK, push } = fanGeometry.value
  const offset = index - mid
  const active = activeIndex.value

  if (!fanned.value) {
    const { x, y, scale } = dealOrigin.value
    return {
      '--x': `${x.toFixed(1)}px`,
      '--y': `${y.toFixed(1)}px`,
      '--r': `${(offset * 1.4).toFixed(2)}deg`,
      '--s': scale.toFixed(3),
      '--delay': '0ms',
      zIndex: index + 1,
      opacity: 0.01,
    }
  }

  let x = offset * spacing
  let y = offset * offset * dropK
  let r = offset * angleStep
  let s = 1
  let z = index + 1

  const selected = isSubSelected(props.group.cdks[index].code)

  if (active >= 0) {
    if (index === active) {
      // 悬浮卡牌柔和上浮、几乎摆正，方便阅读与复制
      y -= selected ? 44 : 38
      r *= 0.12
      s = 1.065
      z = 100
    } else {
      const dist = index - active
      const distAbs = Math.abs(dist)
      const falloff = Math.pow(0.62, distAbs - 1)
      x += Math.sign(dist) * push * falloff
      y += 9 * falloff - (selected ? 10 : 0)
      // 邻近手牌自然向外微微侧倾让位
      r += Math.sign(dist) * 2.8 * falloff
      s = 0.985
    }
  } else if (selected) {
    // 已勾选的卡牌像选中的手牌一样微微浮出牌阵
    y -= 12
  }

  const instant = settled.value || active >= 0
  return {
    '--x': `${x.toFixed(1)}px`,
    '--y': `${y.toFixed(1)}px`,
    '--r': `${r.toFixed(2)}deg`,
    '--s': String(s),
    '--delay': instant ? '0ms' : `${Math.min(index, 8) * DEAL_STAGGER_MS}ms`,
    zIndex: z,
    opacity: 1,
  }
}

const onFanCardEnter = (index: number) => {
  if (isClosing.value) return
  activeIndex.value = index
  if (fanned.value && !settled.value) {
    settled.value = true
    if (settleTimer) {
      clearTimeout(settleTimer)
      settleTimer = null
    }
  }
}

const onStagePointerLeave = () => {
  activeIndex.value = -1
}

const startFanIn = async () => {
  openedAt = performance.now()
  fanned.value = false
  settled.value = false
  activeIndex.value = -1
  if (settleTimer) {
    clearTimeout(settleTimer)
    settleTimer = null
  }
  cancelAnimationFrame(fanFrame)

  await nextTick()
  if (!isExpanded.value) return

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reducedMotion || !useFan.value) {
    fanned.value = true
    settled.value = true
    return
  }

  dealOrigin.value = computeSourceOffset()

  // 双 rAF：确保浏览器先提交源卡片叠放位置，再平滑发牌展开
  fanFrame = requestAnimationFrame(() => {
    fanFrame = requestAnimationFrame(() => {
      fanFrame = 0
      if (!isExpanded.value) return
      fanned.value = true
      settleTimer = setTimeout(
        () => {
          settled.value = true
          settleTimer = null
        },
        Math.min(props.group.cdks.length, 8) * DEAL_STAGGER_MS + 420
      )
    })
  })
}

watch(isExpanded, (val) => {
  if (val) {
    document.body.style.overflow = 'hidden'
    startFanIn()
  }
})

const leaveOverlay = (element: Element, done: () => void) => {
  const overlay = element as HTMLElement
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const stage = overlay.querySelector<HTMLElement>('.fan-stage')
  const scrim = overlay.querySelector<HTMLElement>('.overlay-scrim')
  const header = overlay.querySelector<HTMLElement>('.overlay-header')
  const hint = overlay.querySelector<HTMLElement>('.fan-hint')
  const source = groupCardRef.value?.getBoundingClientRect()

  const animate = (
    target: HTMLElement | null,
    frames: Parameters<HTMLElement['animate']>[0],
    options: Exclude<Parameters<HTMLElement['animate']>[1], number | undefined>
  ) => {
    if (!target) return null
    const animation = target.animate(frames, { fill: 'forwards', ...options })
    closeAnimations.push(animation)
    return animation
  }

  if (reducedMotion || !stage || !source) {
    if (!reducedMotion) {
      animate(
        overlay.querySelector<HTMLElement>('.overlay-container'),
        [
          { transform: 'scale(1) translateY(0)', opacity: 1 },
          { transform: 'scale(0.96) translateY(10px)', opacity: 0 },
        ],
        { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)' }
      )
    }
    const fade = animate(
      overlay,
      [{ opacity: getComputedStyle(overlay).opacity }, { opacity: 0 }],
      {
        duration: reducedMotion ? 110 : 200,
        easing: 'ease-out',
      }
    )
    if (fade) fade.onfinish = done
    else done()
    return
  }

  const stageRect = stage.getBoundingClientRect()
  const scale = Math.max(
    0.52,
    Math.min(0.88, Math.min(source.width / FAN_CARD_WIDTH, source.height / FAN_CARD_HEIGHT) * 0.76)
  )
  const targetX = source.left + source.width / 2 - (stageRect.left + stageRect.width / 2)
  const targetY =
    source.top +
    source.height / 2 +
    FAN_CARD_HEIGHT * 0.35 * scale -
    (stageRect.top + FAN_STAGE_TOP + FAN_CARD_HEIGHT * 0.85)

  const slots = [...stage.querySelectorAll<HTMLElement>('.fan-card-slot')]
  const duration = 430
  const stagger = 14
  const totalDuration = duration + Math.min(Math.max(slots.length - 1, 0), 6) * stagger

  slots.forEach((slot, index) => {
    const current = getComputedStyle(slot)
    const rotation = (index - (slots.length - 1) / 2) * 1.4
    animate(
      slot,
      [
        { transform: current.transform, opacity: current.opacity },
        {
          transform: `translate3d(0, 12px, 0) rotate(${rotation}deg) scale(0.9)`,
          opacity: 1,
          offset: 0.34,
        },
        {
          transform: `translate3d(${targetX}px, ${targetY}px, 0) rotate(${rotation}deg) scale(${scale})`,
          opacity: 1,
          offset: 0.9,
        },
        {
          transform: `translate3d(${targetX}px, ${targetY}px, 0) rotate(${rotation}deg) scale(${scale * 0.9})`,
          opacity: 0,
        },
      ],
      {
        duration,
        delay: Math.min(index, 6) * stagger,
        easing: 'cubic-bezier(0.32, 0, 0.2, 1)',
        fill: 'both',
      }
    )
  })

  animate(
    header,
    [
      { opacity: 1, transform: 'translateY(0)' },
      { opacity: 0, transform: 'translateY(-8px)' },
    ],
    {
      duration: 150,
      easing: 'ease-out',
    }
  )
  animate(hint, [{ opacity: 1 }, { opacity: 0 }], {
    duration: 120,
    easing: 'ease-out',
  })
  // 仅对独立遮罩层做纯 opacity 过渡，避免逐帧重算 backdrop-filter 导致掉帧
  const scrimAnim = animate(scrim || overlay, [{ opacity: 1 }, { opacity: 0 }], {
    duration: totalDuration,
    easing: 'cubic-bezier(0.32, 0, 0.2, 1)',
  })
  if (scrimAnim) scrimAnim.onfinish = done
  else done()
}

const finishClose = () => {
  closeAnimations.forEach((animation) => animation.cancel())
  closeAnimations = []
  isClosing.value = false
  activeIndex.value = -1
  fanned.value = false
  settled.value = false
  document.body.style.overflow = ''

  // 卡牌回落到源卡组时触发一次轻盈的“接住”微弹反馈
  if (useFan.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (catchTimer) clearTimeout(catchTimer)
    isCatching.value = true
    catchTimer = setTimeout(() => {
      isCatching.value = false
      catchTimer = null
    }, 280)
  }

  groupCardRef.value
    ?.querySelector<HTMLButtonElement>('.expand-button button')
    ?.focus({ preventScroll: true })
}

onBeforeUnmount(() => {
  cancelAnimationFrame(fanFrame)
  if (settleTimer) clearTimeout(settleTimer)
  if (catchTimer) clearTimeout(catchTimer)
  closeAnimations.forEach((animation) => animation.cancel())
  if (isExpanded.value || isClosing.value) document.body.style.overflow = ''
})

// ===== 子卡片单独选择 =====
const isSubSelected = (code: string) => props.selectedCdks.includes(code)

const selectedSubCount = computed(
  () => props.group.cdks.filter((cdk) => props.selectedCdks.includes(cdk.code)).length
)

const toggleSubSelection = (subCdk: { code: string; status: string }) => {
  if (isClosing.value || subCdk.status === '已过期') return
  // 打开瞬间的同一次点击/双击不应落到刚出现的卡片上
  if (performance.now() - openedAt < 260) return
  const selected = props.selectedCdks.includes(subCdk.code)
  emit(
    'update:selectedCdks',
    selected
      ? props.selectedCdks.filter((code) => code !== subCdk.code)
      : [...props.selectedCdks, subCdk.code]
  )
}

const handleOverlayKeydown = (e: KeyboardEvent) => {
  if (isClosing.value) return
  const n = props.group.cdks.length
  if (e.key === 'Escape') {
    closeOverlay()
    return
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    const step = e.key === 'ArrowRight' ? 1 : -1
    const current = activeIndex.value < 0 ? (step > 0 ? -1 : n) : activeIndex.value
    activeIndex.value = (current + step + n) % n
    settled.value = true
    return
  }
  if ((e.key === 'Enter' || e.key === ' ') && activeIndex.value >= 0) {
    if ((e.target as HTMLElement)?.closest?.('button, input, a')) return
    e.preventDefault()
    toggleSubSelection(props.group.cdks[activeIndex.value])
  }
}

// 复制状态管理
const copiedCode = ref<string | null>(null)

// 大图预览
const viewerVisible = ref(false)
const viewerUrl = ref('')
const viewerTitle = ref('')
const viewerCollectedAt = ref('')
function openViewer(image: string) {
  if (!image) return
  viewerUrl.value = getMediumImageUrl(image)
  viewerTitle.value = props.group.groupName || props.group.groupId || 'CDK组合'
  viewerCollectedAt.value = getEarliestGroupCreated()
  viewerVisible.value = true
}

function getEarliestGroupCreated(): string {
  return (
    props.group.cdks
      .map((cdk) => cdk.created)
      .filter((created): created is string => Boolean(created))
      .sort((a, b) => a.localeCompare(b))[0] || ''
  )
}

// 组合中可用的 CDK 代码列表
const availableGroupCodes = computed(() =>
  props.group.cdks.filter((cdk) => cdk.status === '可用').map((cdk) => cdk.code)
)

const selectedAvailableCount = computed(
  () => availableGroupCodes.value.filter((code) => props.selectedCdks.includes(code)).length
)

// 是否选中整个组合（智能判断）
const isGroupSelected = computed({
  get() {
    return (
      availableGroupCodes.value.length > 0 &&
      selectedAvailableCount.value === availableGroupCodes.value.length
    )
  },
  set(value: boolean) {
    handleGroupSelection(value)
  },
})

// 是否处于部分勾选的中间态
const isGroupIndeterminate = computed(
  () =>
    selectedAvailableCount.value > 0 &&
    selectedAvailableCount.value < availableGroupCodes.value.length
)

const handleGroupSelection = (value: boolean) => {
  const groupCodes = getGroupCodes(props.group)
  let newSelected = [...props.selectedCdks]

  if (value) {
    const codesToSelect = groupStatus.value === '可用' ? groupCodes : availableGroupCodes.value
    codesToSelect.forEach((code) => {
      if (!newSelected.includes(code)) {
        newSelected.push(code)
      }
    })
  } else {
    newSelected = newSelected.filter((code) => !groupCodes.includes(code))
  }

  emit('update:selectedCdks', newSelected)
}

const getServerName = (server: string): string => {
  const serverNames: Record<string, string> = {
    global: '国际服',
    tw: '港澳台服',
    cn: '国服',
  }
  return serverNames[server] || server
}

const toggleExpanded = () => {
  if (isClosing.value) return
  if (isExpanded.value) closeOverlay()
  else isExpanded.value = true
}

const closeOverlay = () => {
  if (!isExpanded.value || isClosing.value) return
  cancelAnimationFrame(fanFrame)
  if (settleTimer) {
    clearTimeout(settleTimer)
    settleTimer = null
  }
  isClosing.value = true
  isExpanded.value = false
}

const fallbackCopyTextToClipboard = (code: string, e: MouseEvent) => {
  const textArea = document.createElement('textarea')
  textArea.value = code
  textArea.style.cssText = 'position:fixed;pointer-events:none;opacity:0;'
  document.body.appendChild(textArea)

  try {
    if (navigator.userAgent.match(/ipad|iphone/i)) {
      const range = document.createRange()
      range.selectNodeContents(textArea)
      const selection = window.getSelection()
      if (selection) {
        selection.removeAllRanges()
        selection.addRange(range)
      }
      textArea.setSelectionRange(0, 999999)
    } else {
      textArea.select()
    }

    document.execCommand('copy')
    handleCopySuccess(code, e)
  } catch (err) {
    console.error('复制失败:', err)
    showCustomMessage('复制失败，请手动复制', 'error')
  }

  document.body.removeChild(textArea)
}

const handleCopySuccess = (code: string, e: MouseEvent) => {
  const target = e.target as HTMLElement
  const tagElement = target.closest('.code-tag') as HTMLElement
  if (!tagElement) return

  const rect = tagElement.getBoundingClientRect()
  const x = e.clientX - rect.left
  const y = e.clientY - rect.top
  tagElement.style.setProperty('--x', `${x}px`)
  tagElement.style.setProperty('--y', `${y}px`)

  copiedCode.value = code
  showCustomMessage()

  setTimeout(() => {
    if (copiedCode.value === code) copiedCode.value = null
  }, 1500)
}

const copyCdk = async (code: string, e: MouseEvent) => {
  e.preventDefault()
  e.stopPropagation()

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(code)
      handleCopySuccess(code, e)
    } else {
      fallbackCopyTextToClipboard(code, e)
    }
  } catch (err) {
    console.error('Clipboard API失败，使用回退方法:', err)
    fallbackCopyTextToClipboard(code, e)
  }
}

const shouldUseRowLayout = (author?: string): boolean => {
  return !author || author.length < 10
}
</script>

<style lang="scss" scoped>
.cdk-group-card-wrapper {
  --tilt-x: 0deg;
  --tilt-y: 0deg;
  --img-brightness: 1;
  --shadow-x: 0px;
  --shadow-y: 0px;
  --shadow-blur: 0px;
  --stack-border: var(--cdk-border-available);
  --stack-tint: rgba(0, 212, 255, 0.09);
  position: relative;
  z-index: 1;
  height: 100%;
  perspective: 800px;

  &.status-is-partially {
    --stack-border: var(--cdk-border-partially);
    --stack-tint: rgba(240, 160, 48, 0.09);
  }

  &.status-is-unavailable {
    --stack-border: var(--cdk-border-unavailable);
    --stack-tint: rgba(255, 51, 85, 0.08);
  }

  &.is-pointer-hovered,
  &:focus-within {
    z-index: 6;
  }

  &.is-catching .nikke-card {
    animation: deckCatch 0.28s cubic-bezier(0.22, 1.35, 0.36, 1);
  }
}

@keyframes deckCatch {
  0% {
    transform: scale(0.975) translateY(2px);
  }
  55% {
    transform: scale(1.018) translateY(-2px);
  }
  100% {
    transform: scale(1) translateY(0);
  }
}

.group-card-stack {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transition: opacity 0.22s ease;
}

.stack-card {
  position: absolute;
  inset: 10px 8px;
  border: 1px solid var(--stack-border);
  border-radius: var(--cdk-card-radius, 12px);
  background: var(--cdk-overlay-bg);
  box-shadow: 0 8px 18px rgba(5, 8, 15, 0.2);
  transform-origin: 50% 80%;
  transition:
    transform 0.38s cubic-bezier(0.22, 1.25, 0.36, 1),
    border-color 0.25s ease,
    box-shadow 0.28s ease;

  &::before {
    content: '';
    position: absolute;
    inset: 12px;
    border: 1px solid var(--cdk-glass-border);
    border-radius: 6px;
    background: linear-gradient(150deg, var(--stack-tint), transparent 62%);
  }
}

.stack-card-left {
  transform: translate3d(-4px, 2px, 0) rotate(-2.2deg);
}

.stack-card-right {
  transform: translate3d(4px, 2px, 0) rotate(2.2deg);
}

.is-expanded .group-card-stack {
  opacity: 0;
}

@media (hover: hover) and (pointer: fine) {
  // 第一阶段：悬浮卡组任意位置，背后牌堆轻盈舒展，提示“这是多卡卡组”
  .cdk-group-card-wrapper.is-pointer-hovered:not(.is-expanded) {
    .stack-card {
      will-change: transform;
      box-shadow: 0 12px 24px rgba(5, 8, 15, 0.28);
    }

    .stack-card-left {
      transform: translate3d(-11%, -4px, 0) rotate(-5.5deg);
    }

    .stack-card-right {
      transform: translate3d(11%, -4px, 0) rotate(5.5deg);
    }
  }
}

@media (hover: hover) and (pointer: fine) and (min-width: 900px) {
  // 第二阶段：聚焦或悬浮“查看详情”按钮，背后牌堆弹性大角度展开预告发牌
  .cdk-group-card-wrapper:not(.is-expanded):has(
      .expand-button .el-button:hover,
      .expand-button .el-button:focus-visible
    ) {
    .stack-card {
      border-color: var(--cdk-border-hover);
      box-shadow: 0 16px 28px rgba(5, 8, 15, 0.34);
    }

    .stack-card-left {
      transform: translate3d(-22%, -11px, 0) rotate(-9.5deg);
    }

    .stack-card-right {
      transform: translate3d(22%, -11px, 0) rotate(9.5deg);
    }
  }
}

.nikke-card {
  position: relative;
  overflow: hidden;
  border-radius: var(--cdk-card-radius, 12px);
  border: 1px solid var(--cdk-glass-border);
  transition:
    transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.25s ease,
    background 0.25s ease,
    box-shadow 0.28s ease;
  background: var(--cdk-glass-bg);
  z-index: 2;
  display: flex;
  flex-direction: column;
  height: 100%;
  transform: rotateX(var(--tilt-x)) rotateY(var(--tilt-y)) translateY(0px) scale(1);
  box-shadow: 0 18px 28px rgba(5, 8, 15, 0.18);

  &.expanding {
    transform: scale(1.02);
    z-index: 3000;
  }

  &.available {
    border-color: var(--cdk-border-available);
  }

  &.unavailable {
    opacity: 0.8;
    border-color: var(--cdk-border-unavailable);
  }

  &.partially-available {
    border-color: var(--cdk-border-partially);
  }
}

@media (hover: hover) and (pointer: fine) {
  .cdk-group-card-wrapper.is-pointer-hovered .nikke-card {
    will-change: transform;
    transition:
      transform 0.12s ease-out,
      border-color 0.25s ease,
      background 0.25s ease,
      box-shadow 0.25s ease;
    transform: rotateX(var(--tilt-x)) rotateY(var(--tilt-y)) translateY(-8px) scale(1.028);
    border-color: var(--cdk-border-hover);
    background: var(--cdk-glass-hover-bg);
    box-shadow:
      var(--shadow-x) var(--shadow-y) var(--shadow-blur) rgba(5, 8, 15, 0.32),
      var(--cdk-state-shadow, 0 0 0 rgba(0, 0, 0, 0));
  }

  .cdk-group-card-wrapper.is-pointer-hovered .nikke-card.available {
    border-color: var(--cdk-border-available-hover);
    --cdk-state-shadow: var(--cdk-glow-cyan);
  }

  .cdk-group-card-wrapper.is-pointer-hovered .nikke-card.unavailable {
    border-color: var(--cdk-border-unavailable-hover);
    --cdk-state-shadow: var(--cdk-glow-red);
  }

  .cdk-group-card-wrapper.is-pointer-hovered .nikke-card.partially-available {
    border-color: var(--cdk-border-partially-hover);
    --cdk-state-shadow: var(--cdk-glow-orange);
  }

  .cdk-group-card-wrapper.is-pointer-hovered .cdk-image img {
    transform: scale(1.045);
    filter: brightness(var(--img-brightness));
  }
}

/* =============== 复选框 =============== */
.cdk-checkbox-wrapper {
  --checkbox-size: 1.4em;

  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 20;
  width: var(--checkbox-size);
  height: var(--checkbox-size);
  border-radius: 4px;
  background: rgba(5, 6, 10, 0.78);
  border: 1.5px solid var(--cdk-border-hover);
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    border-color 0.25s ease,
    box-shadow 0.25s ease;

  &:hover {
    border-color: var(--el-color-primary);
    box-shadow: 0 0 8px rgba(0, 212, 255, 0.15);
  }

  &.is-indeterminate,
  &.is-checked {
    border-color: #00d4ff;
    box-shadow: 0 0 8px rgba(0, 212, 255, 0.25);
  }
}

.cdk-checkbox {
  pointer-events: auto;
  margin: 0;
  width: 100%;
  height: 100%;
  position: relative;
  border-radius: inherit;

  &.is-checked::after {
    content: '✓';
    position: absolute;
    top: 1px;
    left: 1px;
    right: 1px;
    bottom: 1px;
    background: #00d4ff;
    border-radius: 3px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #05060a;
    font-size: 0.7em;
    font-weight: 800;
    line-height: 1;
    z-index: 2;
  }

  &.is-indeterminate:not(.is-checked) {
    &::after {
      content: '';
      position: absolute;
      inset: 1px;
      background: #00d4ff;
      border-radius: 3px;
      z-index: 2;
    }

    &::before {
      content: '';
      position: absolute;
      top: 50%;
      left: 50%;
      width: 56%;
      height: 2px;
      border-radius: 1px;
      background: #05060a;
      transform: translate(-50%, -50%);
      z-index: 3;
      pointer-events: none;
    }
  }

  :deep(.el-checkbox__input) {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0;
    z-index: 1;
    background: transparent !important;

    .el-checkbox__inner {
      width: 0 !important;
      height: 0 !important;
      border: none !important;
      background: transparent !important;
      box-shadow: none !important;
      opacity: 0 !important;

      &::after {
        content: none !important;
      }
    }

    .el-checkbox__label {
      display: none;
    }
  }
}

/* =============== 图片 =============== */
.cdk-image {
  width: 100%;
  height: 130px;
  position: relative;
  overflow: hidden;
  background: var(--el-fill-color);

  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 50%;
    background: linear-gradient(transparent, rgba(5, 6, 10, 0.7));
    pointer-events: none;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transform: scale(1);
    transform-origin: center center;
    filter: brightness(1);
    transition:
      transform 0.32s cubic-bezier(0.22, 0.61, 0.36, 1),
      filter 0.24s ease;
  }

  .image-placeholder {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    color: rgba(255, 255, 255, 0.3);
    font-size: 13px;
    font-weight: 500;
    z-index: 1;

    .el-icon {
      font-size: 22px;
    }
  }

  @media screen and (max-width: 768px) {
    height: 110px;
  }
}

/* =============== 状态徽章 =============== */
.cdk-status {
  position: absolute;
  top: 10px;
  right: 10px;
  padding: 3px 10px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  font-family: var(--cdk-font-mono);
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: #fff;
  z-index: 2;

  &.status-available {
    background: rgba(0, 212, 255, 0.88);
  }
  &.status-unavailable {
    background: rgba(255, 51, 85, 0.88);
  }
  &.status-partially-available {
    background: rgba(240, 160, 48, 0.88);
  }
}

.exchange-status {
  position: absolute;
  top: 34px;
  right: 10px;
  padding: 2px 8px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 600;
  font-family: var(--cdk-font-mono);
  color: #fff;
  z-index: 2;

  &.exchange-not-redeemed {
    background: rgba(0, 212, 255, 0.78);
  }
  &.exchange-partially-redeemed {
    background: rgba(240, 160, 48, 0.78);
  }
  &.exchange-redeemed {
    background: rgba(108, 110, 114, 0.78);
  }
  &.exchange-exhausted {
    background: rgba(240, 160, 48, 0.65);
  }
}

.group-badge {
  position: absolute;
  bottom: 8px;
  left: 10px;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  font-family: var(--cdk-font-mono);
  color: #00d4ff;
  background: rgba(5, 16, 26, 0.76);
  border: 1px solid rgba(0, 212, 255, 0.25);
  display: flex;
  align-items: center;
  gap: 4px;
  z-index: 2;
  transition:
    border-color 0.2s ease,
    background 0.2s ease;

  &.has-selection {
    border-color: rgba(0, 212, 255, 0.55);
    background: rgba(5, 22, 36, 0.86);
  }

  .group-selected-pill {
    margin-left: 2px;
    padding: 0 5px;
    border-radius: 3px;
    background: rgba(0, 212, 255, 0.2);
    color: #7eeeff;
    font-size: 10px;
    line-height: 1.5;
  }

  .el-icon {
    font-size: 12px;
  }
}

/* =============== 内容区 =============== */
.cdk-content {
  flex: 1;
  padding: 14px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  position: relative;
  z-index: 1;

  h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    line-height: 1.3;
  }

  h4 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
    letter-spacing: 0.3px;
  }
}

.group-summary {
  .cdk-codes-preview {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;
    margin-top: 4px;
    max-height: calc(1.6em * 2 + 4px);
    overflow: hidden;

    .code-preview-tag {
      font-family: var(--cdk-font-mono);
      font-size: 11px;
      letter-spacing: 0.3px;
      padding: 1px 6px;
      height: auto;
      line-height: 1.6;
      border-radius: 3px;

      &.expired {
        text-decoration: line-through;
      }
    }

    .more-indicator {
      font-size: 11px;
      color: var(--el-text-color-secondary);
      font-style: italic;
      font-weight: 600;
    }
  }
}

.group-total-reward {
  .reward-text {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--el-text-color-regular);
    line-height: 1.4;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
}

.cdk-servers {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.cdk-note {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  cursor: pointer;
  margin-top: 4px;

  .note-icon {
    font-size: 12px !important;
  }

  span {
    line-height: 1;
  }
}

.expand-button {
  margin-top: auto;
  padding-top: 8px;

  .el-button {
    width: 100%;
    height: 34px;
    font-size: 13px;
    border-radius: 6px;
  }
}

/* =============== 遮罩层 =============== */
.overlay-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2500;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;

  @media screen and (max-width: 768px) {
    padding: 12px;
    align-items: flex-start;
  }
  @media screen and (max-width: 480px) {
    padding: 8px;
  }
}

// 独立的背景遮罩层：backdrop-filter 静态保持，出入场只做纯 GPU opacity 过渡
.overlay-scrim {
  position: absolute;
  inset: 0;
  background: rgba(5, 6, 10, 0.78);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  pointer-events: none;
  z-index: 0;
}

.overlay-container {
  position: relative;
  z-index: 1;
  background: var(--cdk-overlay-bg);
  border: 1px solid var(--cdk-overlay-border);
  border-radius: 16px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.6);
  max-width: 1200px;
  max-height: 90vh;
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  @media screen and (max-width: 768px) {
    border-radius: 12px;
    max-height: 95vh;
  }
  @media screen and (max-width: 480px) {
    border-radius: 8px;
    max-height: 100vh;
    height: 100%;
    width: 100%;
  }
}

.overlay-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--cdk-overlay-border);

  h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.overlay-header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.overlay-selected-count {
  font-family: var(--cdk-font-mono);
  font-size: 12px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
  color: var(--el-text-color-secondary);
  border: 1px solid var(--cdk-glass-border);
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    background 0.2s ease;

  &.active {
    color: #00d4ff;
    border-color: rgba(0, 212, 255, 0.4);
    background: rgba(0, 212, 255, 0.08);
  }
}

/* =============== 扇形展开 =============== */
.overlay-backdrop.is-fan .overlay-container {
  max-width: 1240px;
  background: transparent;
  border-color: transparent;
  box-shadow: none;
  overflow: visible;

  .overlay-header {
    border-bottom: none;
    max-width: 760px;
    width: 100%;
    margin: 0 auto;
    padding: 0 8px 6px;
    opacity: 0;
    transform: translateY(-10px);
    transition:
      opacity 0.26s ease 0.06s,
      transform 0.3s cubic-bezier(0.22, 1, 0.36, 1) 0.06s;

    h3 {
      color: #fff;
      text-shadow: 0 2px 12px rgba(0, 0, 0, 0.55);
    }
  }

  .overlay-selected-count:not(.active) {
    color: rgba(255, 255, 255, 0.72);
    border-color: rgba(255, 255, 255, 0.22);
  }
}

.overlay-backdrop.is-fan.is-fanned .overlay-container .overlay-header {
  opacity: 1;
  transform: translateY(0);
}

.fan-stage {
  position: relative;
  width: 100%;
  flex-shrink: 0;
  padding-top: 64px;
}

.fan-hint {
  margin: 4px 0 0;
  text-align: center;
  font-size: 12px;
  letter-spacing: 0.4px;
  color: rgba(255, 255, 255, 0.5);
  user-select: none;
  pointer-events: none;
  opacity: 0;
  transform: translateY(6px);
  transition:
    opacity 0.28s ease 0.16s,
    transform 0.28s ease 0.16s;
}

.overlay-backdrop.is-fan.is-fanned .fan-hint {
  opacity: 1;
  transform: translateY(0);
}

// 外槽：负责发牌路径、扇形角度、悬浮上浮与邻居让位，带透明底部桥接热区防止边缘抽搐
.fan-card-slot {
  position: absolute;
  left: 50%;
  top: 64px;
  width: var(--fan-card-w);
  height: var(--fan-card-h);
  margin-left: calc(var(--fan-card-w) / -2);
  transform-origin: 50% 85%;
  transform: translate3d(var(--x), var(--y), 0) rotate(var(--r)) scale(var(--s));
  transition:
    transform 0.44s cubic-bezier(0.2, 1.08, 0.28, 1) var(--delay, 0ms),
    opacity 0.28s ease var(--delay, 0ms);
  will-change: transform;

  &.is-settled {
    transition:
      transform 0.32s cubic-bezier(0.22, 1.1, 0.36, 1),
      opacity 0.2s ease;
  }

  &.is-active {
    transition:
      transform 0.28s cubic-bezier(0.22, 1.14, 0.36, 1),
      opacity 0.2s ease;

    // 向下延伸透明命中桥接区，上浮 38px 后指针仍停留在原位置不会触发抖动
    &::before {
      content: '';
      position: absolute;
      inset: -4px -8px -48px -8px;
      pointer-events: auto;
    }
  }
}

// 内层卡面：负责跟手 3D 倾斜、指针追光高光与点击按压弹性，与外槽位移互不抢占 transition
.sub-cdk-card.fan-card-surface {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  overflow: hidden;
  cursor: pointer;
  // 不透明背景：重叠卡片无需逐层 backdrop-filter，渲染性能稳定
  background: var(--cdk-overlay-bg);
  animation: none;
  transform-style: preserve-3d;
  transform: perspective(900px) rotateX(calc(var(--tilt-x, 0deg) * 0.38))
    rotateY(calc(var(--tilt-y, 0deg) * 0.38)) scale(1);
  box-shadow: -6px 10px 24px rgba(0, 0, 0, 0.36);
  transition:
    transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 0.25s ease,
    border-color 0.22s ease;
  contain: layout paint;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    opacity: 0;
    background: radial-gradient(
      circle at var(--pointer-x, 50%) var(--pointer-y, 20%),
      rgba(255, 255, 255, 0.16) 0%,
      rgba(255, 255, 255, 0.04) 38%,
      transparent 68%
    );
    transition: opacity 0.24s ease;
  }

  .sub-cdk-reward p {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .sub-cdk-meta {
    margin-top: auto;
  }

  &.is-active {
    // 悬浮时内层 3D 倾斜使用短缓动，跟手且不拖沓
    transition:
      transform 0.09s ease-out,
      box-shadow 0.22s ease,
      border-color 0.22s ease;
    box-shadow:
      var(--shadow-x, 0px) calc(var(--shadow-y, 10px) + 18px) calc(var(--shadow-blur, 28px) + 18px)
        rgba(0, 0, 0, 0.46),
      var(--cdk-state-glow, 0 0 0 rgba(0, 0, 0, 0));
    border-color: var(--cdk-border-hover);

    &::after {
      opacity: 1;
    }

    &.available {
      --cdk-state-glow: var(--cdk-glow-cyan);
      border-color: var(--cdk-border-available-hover);
    }

    &.unavailable {
      --cdk-state-glow: var(--cdk-glow-red);
      border-color: var(--cdk-border-unavailable-hover);
    }
  }

  // 点击勾选时的物理按压感
  &:not(.unavailable):active {
    transform: perspective(900px) rotateX(calc(var(--tilt-x, 0deg) * 0.28))
      rotateY(calc(var(--tilt-y, 0deg) * 0.28)) scale(0.975);
    transition: transform 0.08s ease-out;
  }

  &.unavailable {
    opacity: 1;
    cursor: default;

    > :not(.sub-cdk-check) {
      opacity: 0.75;
    }
  }
}

/* 选中标记（扇形与列表共用） */
.sub-cdk-card {
  position: relative;
  cursor: pointer;

  &.unavailable {
    cursor: default;
  }

  .sub-cdk-check {
    position: absolute;
    left: 10px;
    top: 10px;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    border: 1.5px solid var(--cdk-border-hover);
    background: rgba(5, 6, 10, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    color: transparent;
    font-size: 12px;
    transition:
      background 0.18s ease,
      border-color 0.18s ease,
      color 0.18s ease,
      transform 0.22s cubic-bezier(0.22, 1.4, 0.36, 1);
  }

  &.unavailable .sub-cdk-check {
    display: none;
  }

  .sub-cdk-header {
    padding-left: 26px;
  }

  &.is-selected:not(.unavailable) {
    border-color: #00d4ff;

    .sub-cdk-check {
      background: #00d4ff;
      border-color: #00d4ff;
      color: #05060a;
      transform: scale(1.1);
    }
  }
}

.sub-cards-container {
  padding: 20px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
  overflow-y: auto;
  flex: 1;
}

.sub-cdk-card {
  background: var(--cdk-glass-bg);
  border: 1px solid var(--cdk-glass-border);
  border-radius: 10px;
  padding: 14px;
  transition:
    transform 0.26s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.22s ease,
    box-shadow 0.24s ease;
  animation: cardRise 0.42s cubic-bezier(0.22, 1, 0.36, 1) var(--delay, 0ms) both;
  display: flex;
  flex-direction: column;

  &.available {
    border-color: var(--cdk-border-available);
  }
  &.unavailable {
    opacity: 0.8;
    border-color: var(--cdk-border-unavailable);
  }

  .sub-cdk-header {
    margin-bottom: 10px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 8px;

    h4 {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
      margin: 0;
      font-size: 14px;
      font-weight: 600;
      color: var(--el-text-color-primary);
    }
  }

  .sub-cdk-status-group {
    display: flex;
    flex-shrink: 0;
    flex-direction: column;
    gap: 3px;
    align-items: flex-end;
    white-space: nowrap;
  }

  .sub-cdk-status {
    padding: 2px 6px;
    border-radius: 3px;
    font-size: 10px;
    font-weight: 600;
    font-family: var(--cdk-font-mono);
    color: #fff;

    &.status-available {
      background: rgba(0, 212, 255, 0.85);
    }
    &.status-unavailable {
      background: rgba(255, 51, 85, 0.85);
    }
  }

  .sub-cdk-exchange-status {
    padding: 1px 5px;
    border-radius: 2px;
    font-size: 9px;
    font-weight: 600;
    font-family: var(--cdk-font-mono);
    color: #fff;

    &.exchange-not-redeemed {
      background: rgba(0, 212, 255, 0.72);
    }
    &.exchange-redeemed {
      background: rgba(108, 110, 114, 0.72);
    }
    &.exchange-exhausted {
      background: rgba(240, 160, 48, 0.65);
    }
  }

  .sub-cdk-code-section {
    margin-bottom: 10px;

    .code-tag {
      position: relative;
      overflow: hidden;
      width: 100%;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 6px;
      font-family: var(--cdk-font-mono);
      font-size: 13px;
      cursor: pointer;
      transition:
        border-color 0.25s ease,
        transform 0.18s ease;

      &:focus-visible {
        outline: 2px solid var(--el-color-primary);
        outline-offset: 2px;
      }

      .code-text {
        position: relative;
        z-index: 1;
        transition:
          color 0.35s,
          clip-path 0.35s;
      }

      .copy-icon {
        position: relative;
        z-index: 1;
      }

      &::before {
        content: '';
        position: absolute;
        inset: 0;
        background: #00d4ff;
        transform: scaleX(0);
        transform-origin: left;
        pointer-events: none;
        z-index: 0;
        transition: transform 0.35s ease-out;
      }

      &.copied {
        border-color: #00d4ff;

        &::before {
          transform: scaleX(1);
        }

        .code-text {
          color: #05060a;
          animation: typeReveal 0.35s steps(var(--char-count, 6)) 0.35s both;
          transition: none;
        }
      }
    }
  }

  .sub-cdk-reward {
    margin-bottom: 10px;

    h4 {
      margin: 0 0 3px;
      color: var(--el-text-color-secondary);
      font-size: 12px;
    }

    p {
      margin: 0;
      color: var(--el-text-color-secondary);
      font-size: 12px;
      line-height: 1.4;
    }
  }

  .sub-cdk-servers {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 6px;
  }

  .sub-cdk-note {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--el-text-color-secondary);
    font-size: 11px;
    cursor: pointer;
    margin-top: 6px;

    .note-icon {
      font-size: 12px !important;
    }
  }
}

/* =============== 动画 =============== */
.card-expand-enter-active {
  transition: opacity 0.24s ease-out;

  .overlay-container {
    transition:
      transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
      opacity 0.24s ease-out;
  }
}

.card-expand-enter-from {
  opacity: 0;
}

// 仅在网格弹窗模式下对容器整体做缩放入场，扇形模式由卡牌自身从源卡片位置起飞
.card-expand-enter-from:not(.is-fan) .overlay-container {
  transform: scale(0.94) translateY(20px);
  opacity: 0;
}

.card-expand-leave-active .overlay-container {
  pointer-events: none;
}

@keyframes typeReveal {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}

@media (hover: hover) and (pointer: fine) {
  .sub-cdk-card:not(.fan-card-surface):hover {
    transform: translateY(-4px) scale(1.015);
    border-color: var(--cdk-border-hover);
    box-shadow: 0 18px 30px rgba(5, 8, 15, 0.2);
  }

  .sub-cdk-card.available:not(.fan-card-surface):hover {
    border-color: var(--cdk-border-available-hover);
    box-shadow:
      0 18px 30px rgba(5, 8, 15, 0.2),
      var(--cdk-glow-cyan);
  }

  .sub-cdk-card.unavailable:not(.fan-card-surface):hover {
    border-color: var(--cdk-border-unavailable-hover);
    box-shadow:
      0 18px 30px rgba(5, 8, 15, 0.2),
      var(--cdk-glow-red);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nikke-card,
  .cdk-image img,
  .stack-card,
  .group-card-stack,
  .fan-card-slot,
  .sub-cdk-card.fan-card-surface,
  .overlay-header,
  .fan-hint {
    transition: none !important;
    animation: none !important;
  }
}

.sub-cdk-meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 2px 10px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--cdk-glass-border);
}

.sub-cdk-author {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}
.sub-cdk-created {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.note-trigger {
  display: flex;
  align-items: center;
  gap: 3px;
  cursor: pointer;
  transition: color 0.3s ease;
  color: var(--el-text-color-secondary);

  &:hover {
    color: #00d4ff;
  }
}
</style>
