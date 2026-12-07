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

/**
 * 阶段 3「整页入场」参数：整页从小变大 + 轻微摔落，统一在这里调
 * 想更克制：减小 fromScale 的落差 / overshootY；想更快：缩短各个 duration
 */
const ENTRANCE = {
  target: '.page-wrap', // 整页外层容器（头部 + 内容 + 页脚 + 回到顶部都在里面）
  fromScale: 0.86, // 起始缩放（建议 0.82 ~ 0.88）
  fromY: -58, // 起始纵向偏移，负值=在落点上方（建议 -40 ~ -70）
  origin: '50% 0%', // 以「顶部居中」为原点：放大时像整页从上方压下来
  fadeDuration: 0.38, // 透明度快速补齐
  growDuration: 0.62, // 前半段：快速放大到 1、落到 0
  overshootY: 7, // 后半段：轻微越过落点（px，务必克制）
  overshootDuration: 0.16, // 越过落点
  settleDuration: 0.24, // 回弹落定（整段约 1.02s）
}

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
    const wrap = document.querySelector<HTMLElement>(ENTRANCE.target)
    if (wrap) {
      wrap.style.transform = ''
      wrap.style.opacity = ''
      wrap.style.transformOrigin = ''
    }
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
    el.style.transformOrigin = ''
  }

  /* ============================================================
   * 阶段 3：整页入场（整页从小变大 + 轻微摔落）
   * 只动最外层 .page-wrap 一个 transform，不碰任何版块内部，
   * 结束后 clearProps 把临时 transform / opacity 全部清掉，
   * 保证 fixed 回到顶部等元素恢复原定位，滚动和交互不受影响。
   * ============================================================ */
  function playEntrance() {
    if (played) return
    if (!ensureLibs()) {
      revealAll()
      entranceDone.value = true
      return
    }
    played = true

    const wrap = document.querySelector<HTMLElement>(ENTRANCE.target)

    // 关闭入场动画：直接恢复原样
    if (!entranceEnabled || !wrap) {
      clearInline(wrap)
      document.documentElement.classList.remove('anim-prehide')
      entranceDone.value = true
      setupScroll()
      return
    }

    // 初始状态：整体缩小 + 位于落点上方 + 透明
    gsap.set(wrap, {
      scale: ENTRANCE.fromScale,
      y: ENTRANCE.fromY,
      opacity: 0,
      transformOrigin: ENTRANCE.origin,
      willChange: 'transform, opacity',
    })

    // 初始状态已由 GSAP 接管，撤掉 SSR 阶段的「预隐藏」类
    document.documentElement.classList.remove('anim-prehide')

    const tl = gsap.timeline({
      onComplete: () => {
        // 关键：清掉临时 transform，避免整页长期处于「变换容器」状态
        // （留着 translate(0) 也会让内部 position:fixed 元素的行为发生改变）
        gsap.set(wrap, { clearProps: 'transform,transformOrigin,opacity,willChange' })
        entranceDone.value = true
        setupScroll()
      },
    })

    // 3.1 前半段：快速放大到 1，同时落回原位（power2.out 前快后慢）
    tl.to(wrap, { opacity: 1, duration: ENTRANCE.fadeDuration, ease: 'power1.out' }, 0)
    tl.to(
      wrap,
      {
        scale: 1,
        y: 0,
        duration: ENTRANCE.growDuration,
        ease: 'power2.out',
      },
      0
    )

    // 3.2 后半段：轻微越过落点一点，再收回（摔落感，幅度克制）
    tl.to(wrap, {
      y: ENTRANCE.overshootY,
      duration: ENTRANCE.overshootDuration,
      ease: 'power1.in',
    })
    tl.to(wrap, {
      y: 0,
      duration: ENTRANCE.settleDuration,
      ease: 'power2.out',
    })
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
