<template>
  <div class="w1200">
    <div class="home-grid">
      <HomeBlock v-for="block in blocks" :key="block.blockKey" :block="block" />
    </div>
  </div>

  <!-- 阶段 1-2：开屏遮罩（splash 开关关闭时不渲染） -->
  <SplashScreen v-if="showSplash" @done="onSplashDone" />
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, onActivated, onDeactivated } from 'vue'
import { DEFAULT_HOME_BLOCKS, sortHomeBlocks, type HomeBlock } from '~/utils/homeBlocks'
import SplashScreen from '~/components/splash/SplashScreen.vue'

/**
 * 首页完全由后台「首页区块配置」驱动：
 * GET /portal/home 一次返回 版块骨架 + 已取好的条目，
 * 版块顺序与栅格占位（rowNo / rowSpan / colStart / colSpan）都来自 home_block 表。
 * 接口异常或表为空时回落到 utils/homeBlocks.ts 的默认布局，保证首屏不空白。
 */
const api = useApi()

const { data } = await useAsyncData('portal-home', () => api.getHomePage(), {
  default: () => ({ blocks: [] as HomeBlock[] }),
})

const blocks = computed(() => {
  const remote = data.value?.blocks ?? []
  const list = remote.length ? remote : DEFAULT_HOME_BLOCKS
  return sortHomeBlocks(list).filter((b) => Number(b.isVisible) === 1)
})

/**
 * 动效开关（nuxt.config.ts → runtimeConfig.public.anim）
 *   splash   阶段 1-2 开屏遮罩
 *   entrance 阶段 3 页面入场
 *   scroll   阶段 4 滚动特效 + 全局平滑滚动
 * 环境变量：NUXT_PUBLIC_ANIM_SPLASH / NUXT_PUBLIC_ANIM_ENTRANCE / NUXT_PUBLIC_ANIM_SCROLL
 */
const animFlags = ((useRuntimeConfig().public as any).anim || {}) as {
  splash?: boolean
  entrance?: boolean
  scroll?: boolean
}

const showSplash = ref(animFlags.splash !== false)

// 关掉开屏但保留入场时，首帧先隐藏目标元素，避免「闪一下再重播」
const prehide = ref(!animFlags.splash && animFlags.entrance !== false ? 'anim-prehide' : '')
useHead({ htmlAttrs: { class: prehide } })

const { playEntrance, dispose, resume } = useHomeAnimations({
  entrance: animFlags.entrance !== false,
  scroll: animFlags.scroll !== false,
})

/** 开屏结束：收起遮罩，接着播「阶段 3 页面入场」 */
function onSplashDone() {
  showSplash.value = false
  playEntrance()
}

onMounted(() => {
  // 未启用开屏时，直接播页面入场
  if (!showSplash.value) playEntrance()
  // 兜底：无论动画是否起来，1.5s 后必须让内容可见
  setTimeout(() => {
    prehide.value = ''
  }, 1500)
})

// keepalive：离开首页时清理 ScrollTrigger，回来时只重建滚动特效
onDeactivated(() => dispose())
onActivated(() => resume())

onBeforeUnmount(() => dispose())

useSeoMeta({
  title: '汕头市红十字会 官方网站 www.stredcross.org.cn',
  description:
    '汕头市红十字会官方门户，提供机构简介、新闻资讯、红会事业、政策法规、网上办事与公告公示等信息。',
  ogTitle: '汕头市红十字会 官方网站',
  ogDescription: '人道 博爱 奉献 —— 汕头市红十字会官方网站',
})

definePageMeta({
  keepalive: true,
})
</script>
