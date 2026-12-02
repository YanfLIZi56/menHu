/**
 * 版块取数：服务端只负责「布局」（home_block 配置），
 * 条目不参与聚合 —— 由每个版块组件拿着自己的 sourceType / sourceConfig 自行请求。
 *
 * - sourceType=banner   → /system/banner/portalList
 * - sourceType=category → /article/article/menu/list（父栏目由后端聚合子栏目）
 * - sourceType=article  → /article/article/menu/info/{id}
 * - sourceType=custom   → 直接用 sourceConfig.items
 * - sourceType=static   → 入口型版块，由组件读前端静态配置，不发请求
 *
 * 若接口已经返回了 items（后端将来把条目一起带回来），则优先用，避免重复请求。
 */
import type { HomeBlock, HomeBlockItem } from '~/utils/homeBlocks'
import { articleExternalLink } from '~/utils/menu'

const pickImage = (item: any) => item?.image ?? item?.imageUrl ?? ''

const normalize = (item: any): HomeBlockItem => ({
  ...item,
  id: Number(item?.id ?? 0),
  title: item?.title ?? '',
  image: pickImage(item),
  cover: item?.cover ?? item?.image ?? item?.imageUrl ?? '',
  summary: item?.summary ?? '',
  publishAt: String(item?.publishAt ?? item?.publishTime ?? '').slice(0, 10),
  link: item?.link ?? '',
  categoryId: Number(item?.categoryId ?? 0),
  linkUrl: item?.linkUrl ?? '',
  resourceType: Number(item?.resourceType ?? 0),
  resourceId: item?.resourceId ?? null,
  openType: Number(item?.openType ?? 0),
  sort: Number(item?.sort ?? 0),
  templateType: item?.templateType,
  icon: item?.icon ?? '',
})

export const useHomeBlockItems = (block: HomeBlock) =>
  useAsyncData<HomeBlockItem[]>(
    `home-block-${block.blockKey}`,
    async () => {
      // 1) 后端/接口已带条目 → 直接用
      const given = Array.isArray(block.items) ? block.items : []
      if (given.length) return given.map(normalize)

      const api = useApi()
      const cfg: any = block.sourceConfig ?? {}
      const limit = Number(block.limitCount || 6)

      // 2) 轮播（后端 portalList 已支持 ?limit=）
      // limitCount 为 0 / 空 = 不限量，此时不传 limit，后端返回全部
      if (block.blockType === 'banner' || block.sourceType === 'banner') {
        const bannerLimit = Number(block.limitCount || 0)
        const rows = await api.getBanners(bannerLimit > 0 ? bannerLimit : undefined)
        return rows.map((b) => normalize({ ...b, image: b.image }))
      }

      // 3) 指定文章
      if (block.sourceType === 'article') {
        const ids: number[] = Array.isArray(cfg.articleIds) ? cfg.articleIds : []
        const out: HomeBlockItem[] = []
        for (const id of ids) {
          const row = await api.getArticle(id)
          if (row?.id) out.push(normalize(row))
        }
        return out
      }

      // 4) 自定义写入的条目
      if (block.sourceType === 'custom') {
        return Array.isArray(cfg.items) ? cfg.items.map(normalize) : []
      }

      // 5) 入口型静态版块（网上办事 / 信息公开 / 红会事业），不发请求
      if (block.sourceType === 'static') return []

      // 6) 直接子类别（target=children）：条目是类别，点进去是列表页
      //    「网上办事」这类入口型版块即使只配 categoryIds 也按子类别取（顺序即渲染顺序）
      const wantsChildren =
        cfg.target === 'children' ||
        (block.styleKey === 'service_entries' && block.sourceType === 'category')
      if (wantsChildren) {
        const ids: number[] = Array.isArray(cfg.categoryIds) ? cfg.categoryIds : []
        const cats: any[] = []
        for (const id of ids) {
          cats.push(...(await api.getCategoryItems(id)))
        }
        const picked = cats
          .sort((a, b) => Number(a.sort ?? 0) - Number(b.sort ?? 0))
          .slice(0, limit)

        // 单页类别（templateType=2）：先查它绑定的文章，文章带外链就直接跳外链，
        // 否则进单页 /page/{id}；列表类别（templateType=1）进 /list/{id}。
        return await Promise.all(
          picked.map(async (c) => {
            const templateType = Number(c.templateType ?? 1)
            let link = `/list/${c.id}`
            let external = false
            if (templateType === 2) {
              const article = await api.getMenuArticle(c.id, 2).catch(() => null)
              const href = articleExternalLink(article as any)
              if (href) {
                link = href
                external = true
              } else {
                link = `/page/${c.id}`
              }
            }
            return normalize({
              id: c.id,
              categoryId: c.parentId ?? ids[0] ?? 0,
              title: c.name,
              cover: c.cover,
              templateType,
              external,
              link,
            })
          }),
        )
      }

      // 6.5) 入口宫格（信息公开）：配置了 categoryIds 时按 id 顺序取类别名/模板类型
      //      每个入口就是后台选的一个叶子栏目，点进去按 templateType 走列表/单页
      if (block.styleKey === 'entry_grid' && block.sourceType === 'category') {
        // 后台存的是 items:[{categoryId, icon}]，顺序即渲染顺序；只配 categoryIds 也兼容
        const pairs: Array<{ categoryId: number; icon?: string }> = Array.isArray(cfg.items)
          ? cfg.items
              .map((it: any) => ({
                categoryId: Number(it?.categoryId ?? it?.id ?? 0),
                icon: it?.icon ?? '',
              }))
              .filter((it) => it.categoryId > 0)
          : (Array.isArray(cfg.categoryIds) ? cfg.categoryIds : []).map((id: number) => ({
              categoryId: Number(id),
            }))
        const ids = pairs.map((p) => p.categoryId)
        if (!ids.length) return []
        const rows = await api.getCategoriesBatch(ids).catch(() => [])
        const byId = new Map(rows.map((r) => [r.id, r]))
        return pairs
          .map((pair) => ({ pair, cat: byId.get(pair.categoryId) }))
          .filter((x) => x.cat)
          .map(({ pair, cat: c }) => {
            const templateType = Number(c.templateType ?? 1)
            // 单页栏目：绑定文章带外链时跳外链，否则 /page/{id}
            const link = templateType === 2 ? `/page/${c.id}` : `/list/${c.id}`
            return normalize({
              id: c.id,
              categoryId: c.parentId ?? 0,
              title: c.name,
              cover: c.cover,
              templateType,
              icon: pair.icon,
              link,
            })
          })
      }

      // 7) 栏目文章
      const ids: number[] = Array.isArray(cfg.categoryIds) ? cfg.categoryIds : []
      const rows: any[] = []
      for (const id of ids) {
        const res = await api.getArticles({ categoryId: id, pageSize: limit })
        rows.push(...(res.rows ?? []))
      }

      const seen = new Set<number>()
      return rows
        .filter((a) => {
          if (seen.has(Number(a.id))) return false
          seen.add(Number(a.id))
          return true
        })
        .slice(0, limit)
        .map(normalize)
    },
    { default: () => (Array.isArray(block.items) ? block.items.map(normalize) : []) },
  )
