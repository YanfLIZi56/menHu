import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

/**
 * 动效基础服务（仅客户端）
 * - 统一注册 ScrollTrigger，避免各处重复 register
 * - 全局平滑滚动（Lenis），并与 ScrollTrigger 的更新节奏对齐
 * - 提供给页面/composable：$gsap / $ScrollTrigger / $lenis
 *
 * 开关：runtimeConfig.public.anim.scroll = false 时不开启平滑滚动与滚动特效
 */
export default defineNuxtPlugin(() => {
  const flags = (useRuntimeConfig().public as any).anim || {}

  gsap.registerPlugin(ScrollTrigger)

  let lenis: Lenis | null = null
  let ticker: ((time: number) => void) | null = null

  if (flags.scroll !== false) {
    lenis = new Lenis({
      duration: 1.1, // 滚动惯性时长，越小越跟手
      smoothWheel: true,
      wheelMultiplier: 0.9,
      touchMultiplier: 1.4,
    })
    // Lenis 滚动时驱动 ScrollTrigger 重新计算
    lenis.on('scroll', ScrollTrigger.update)
    ticker = (time: number) => lenis?.raf(time * 1000)
    gsap.ticker.add(ticker)
    gsap.ticker.lagSmoothing(0)
  }

  // 路由切换（keepalive 页面回来）后重新测量位置，避免触发器错位
  const nuxtApp = useNuxtApp()
  nuxtApp.hook('page:finish', () => {
    ScrollTrigger.refresh()
  })

  return {
    provide: {
      gsap,
      ScrollTrigger,
      lenis,
    },
  }
})
