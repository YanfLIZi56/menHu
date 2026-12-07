import { ref } from 'vue'

/**
 * 首页动效编排（阶段 3 页面入场 + 阶段 4 滚动特效）
 *
 * 用法（pages/index.vue）：
 *   const { playEntrance, setupScroll, dispose } = useHomeAnimations({ entrance, scroll })
 *   开屏结束（或未启用开屏）后调用 playEntrance()
 *
 * 设计原则：
 * - 只挂通用选择器（.site-header / .home-grid > .hb / .foots / .hb .titles ...），
 *   业务内容后续替换都不用改这里，等于一套「动画钩子」
 * - 首屏元素交给入场动画，首屏之外才挂 ScrollTrigger，避免同一条内容被两套动画抢
 */
export interface HomeAnimOptions {
  entrance?: boolean
  scroll?: boolean
}

/** 卡片类版块里需要 hover 效果的条目选择器 */
const CARD_SELECTORS = [
  '.hb-news-lead',
  '.hb-news-rows > li',
  '.hb-strip > a',
  '.hb-card-list > li',
  '.hb-entry-list > li',
  '.hb-cover-right > li',
]

/** 需要轻微视差的图片选择器 */
const PARALLAX_SELECTORS = [
  '.hb-news-lead-img img',
  '.hb-card-list img',
  '.hb-cover-left img',
  '.hb-strip img',
]

export function useHomeAnimations(options: HomeAnimOptions = {}) {
  const entranceEnabled = options.entrance !== false
  const scrollEnabled = options.scroll !== false

  /** 入场动画是否播完（滚动特效据此挂载） */
  const entranceDone = ref(false)

  let played = false
  let gsap: any = null
  let ScrollTrigger: any = null
  let triggers: any[] = []

  /** 从 client 插件拿 gsap / ScrollTrigger */
  function ensureLibs() {
    if (gsap && ScrollTrigger) return true
    const app = useNuxtApp() as any
    gsap = app.$gsap
    ScrollTrigger = app.$ScrollTrigger
    return Boolean(gsap && ScrollTrigger)
  }

  /** 兜底：任何情况下内容都必须可见，绝不能让页面停在 opacity:0 */
  function revealAll() {
    document.documentElement.classList.remove('anim-prehide')
    document
      .querySelectorAll<HTMLElement>('.site-header, .home-grid > .hb, .foots, footer')
      .forEach((el) => {
        el.style.opacity = ''
        el.style.transform = ''
      })
  }

  function clearInline(el: HTMLElement | null) {
    if (!el) return
    el.style.opacity = ''
    el.style.transform = ''
  }

  /* ============================================================
   * 阶段 3：页面入场
   * 头部自上而下、各版块左右交替聚拢、footer 自下而上，错峰 + 轻微回弹
   * ============================================================ */
  function playEntrance() {
    if (played) return
    if (!ensureLibs()) {
      revealAll()
      entranceDone.value = true
      return
    }
    played = true

    const header = document.querySelector<HTMLElement>('.site-header')
    const blocks = Array.from(document.querySelectorAll<HTMLElement>('.home-grid > .hb'))
    const footer =
      document.querySelector<HTMLElement>('.foots') ||
      document.querySelector<HTMLElement>('footer')

    // 关闭入场动画：直接把这些元素恢复原样
    if (!entranceEnabled) {
      clearInline(header)
      blocks.forEach(clearInline)
      clearInline(footer)
      document.documentElement.classList.remove('anim-prehide')
      entranceDone.value = true
      setupScroll()
      return
    }

    // 初始状态（只在这里设一次，后续都用 to，避免首帧闪烁）
    if (header) gsap.set(header, { y: -36, opacity: 0 })
    blocks.forEach((el, i) => {
      const fromLeft = i % 2 === 0
      gsap.set(el, {
        y: 44,
        x: fromLeft ? -38 : 38,
        scale: 0.97,
        opacity: 0,
      })
    })
    if (footer) gsap.set(footer, { y: 48, opacity: 0 })

    // 初始状态已由 GSAP 接管，撤掉 SSR 阶段的「预隐藏」类，避免内容一直透明
    document.documentElement.classList.remove('anim-prehide')

    const tl = gsap.timeline({
      onComplete: () => {
        entranceDone.value = true
        setupScroll()
      },
    })

    if (header) {
      tl.to(header, { y: 0, opacity: 1, duration: 0.85, ease: 'power3.out' }, 0)
    }
    // 版块错峰入场，back.out 带来一点点回弹，不夸张
    tl.to(
      blocks,
      {
        x: 0,
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 1,
        stagger: 0.11,
        ease: 'back.out(1.35)',
      },
      header ? 0.28 : 0
    )
    if (footer) {
      tl.to(footer, { y: 0, opacity: 1, duration: 0.8, ease: 'power2.out' }, '-=0.35')
    }
  }

  /* ============================================================
   * 阶段 4：滚动特效
   * ============================================================ */
  function setupScroll() {
    if (!ensureLibs() || !scrollEnabled) return

    const vh = window.innerHeight

    // 4.1 区块进入视口：淡入 + 轻微上移（首屏已入场的跳过）
    document.querySelectorAll<HTMLElement>('.home-grid > .hb').forEach((el) => {
      const top = el.getBoundingClientRect().top
      if (top < vh - 60) return // 首屏交给阶段 3
      gsap.set(el, { opacity: 0, y: 48 })
      triggers.push(
        ScrollTrigger.create({
          trigger: el,
          start: 'top 90%',
          once: true,
          onEnter: () => {
            gsap.to(el, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' })
          },
        })
      )
    })

    // 4.2 标题逐字浮现
    document.querySelectorAll<HTMLElement>('.hb .titles').forEach((box) => {
      const main =
        box.querySelector<HTMLElement>(':scope > a') ||
        box.querySelector<HTMLElement>(':scope > span:not(.more)')
      if (!main) return
      splitChars(main)

      const chars = main.querySelectorAll<HTMLElement>('.anim-char')
      if (!chars.length) return
      gsap.set(chars, { opacity: 0, y: 14 })
      triggers.push(
        ScrollTrigger.create({
          trigger: box,
          start: 'top 88%',
          once: true,
          onEnter: () => {
            gsap.to(chars, {
              opacity: 1,
              y: 0,
              duration: 0.5,
              stagger: 0.045,
              ease: 'power2.out',
            })
          },
        })
      )
    })

    // 4.3 图片轻微视差：先放大一点点，位移时才不会露出边缘
    document.querySelectorAll<HTMLImageElement>(PARALLAX_SELECTORS.join(',')).forEach((img) => {
      const wrap = img.parentElement
      if (!wrap) return
      gsap.set(img, { scale: 1.08 })
      const tween = gsap.fromTo(
        img,
        { yPercent: -3.2 },
        {
          yPercent: 3.2,
          ease: 'none',
          scrollTrigger: {
            trigger: wrap,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.6,
          },
        }
      )
      if (tween.scrollTrigger) triggers.push(tween.scrollTrigger)
    })

    // 4.4 卡片 hover 视觉（纯 CSS 生效，这里只负责挂类名）
    document.querySelectorAll<HTMLElement>(CARD_SELECTORS.join(',')).forEach((el) => {
      el.classList.add('anim-card')
    })

    ScrollTrigger.refresh()
  }

  /** 把元素里的文字拆成单字符 span，保留原有样式 */
  function splitChars(el: HTMLElement) {
    if (el.dataset.animSplit === '1') return
    // 有子元素（比如图标）时只处理纯文本节点，避免把 <i> 也拆掉
    const text = (el.textContent || '').trim()
    if (!text || text.length > 40) return // 过长标题不做逐字，避免节点过多
    el.dataset.animSplit = '1'
    el.innerHTML = Array.from(text)
      .map((ch) => `<span class="anim-char">${ch === ' ' ? '&nbsp;' : ch}</span>`)
      .join('')
  }

  /**
   * 离开首页（keepalive 场景）时清掉 ScrollTrigger 实例。
   * 入场动画本身已播完，不需要回滚；只清理触发器避免内存泄漏与错位测量。
   */
  function dispose() {
    triggers.forEach((t) => t?.kill?.())
    triggers = []
    try {
      ScrollTrigger?.refresh()
    } catch {
      /* 组件已卸载时忽略 */
    }
  }

  /** keepalive 页面重新激活：只重建滚动特效，不重播入场 */
  function resume() {
    if (!entranceDone.value) return
    dispose()
    setupScroll()
  }

  return {
    entranceDone,
    playEntrance,
    setupScroll,
    dispose,
    resume,
  }
}
