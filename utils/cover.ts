/**
 * 封面兜底：没配图（或图加载失败/较慢先报错）时统一显示 LOGO。
 * LOGO 放在 assets/pic/logo.jpg，构建后会生成带 hash 的地址。
 */
import logoUrl from '~/assets/pic/logo.jpg'

export const FALLBACK_COVER = logoUrl

/** 图片加载失败时替换成 LOGO，并用 contain 避免被拉伸 */
export function onCoverError(e: Event) {
  const img = e.target as HTMLImageElement | null
  if (!img || img.dataset.fallback === '1') return
  img.dataset.fallback = '1'
  img.classList.add('hb-fallback')
  img.src = FALLBACK_COVER
}
