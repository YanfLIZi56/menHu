<template>
  <div class="w1200">
    <SiteBreadcrumb :items="breadcrumbItems" />
    <ArticleDetail :article="article" empty-text="正在等待后台推送预览内容…" />
    <div class="clearfix" />
  </div>
</template>

<script setup lang="ts">
import type { Article, MenuNode } from '~/composables/useApi'
import { rewriteContent } from '~/composables/useApi'
import { findMenuNode, menuTarget } from '~/utils/menu'

/**
 * 文章预览（后台“文章管理”点标题弹出 iframe 时使用）
 *
 * - 服务端不请求文章数据，避免把未发布草稿暴露到公开接口；
 * - 后台通过 postMessage 推送 title/content/publishTime 等字段，这里只按详情页样式渲染；
 * - 消息来源按 NUXT_PUBLIC_PREVIEW_ORIGINS 白名单校验，本机调试默认放行 localhost。
 */
definePageMeta({ layout: 'default' })

const READY = 'stredcross:article-preview:ready'
const DATA = 'stredcross:article-preview:data'

const config = useRuntimeConfig()
const api = useApi()
const fileBase = String(config.public.fileBase || '')

const article = ref<Article | null>(null)

const { data: menuTree } = await useAsyncData('portal-menu', () =>
  api.getMenuTree().catch(() => [] as MenuNode[]),
)

const categoryNode = computed(() =>
  findMenuNode(menuTree.value ?? [], Number(article.value?.categoryId ?? 0)),
)

const breadcrumbItems = computed(() => {
  const items: { title: string; link?: string }[] = []
  const name = article.value?.categoryName
  if (name) {
    items.push({
      title: name,
      link: categoryNode.value
        ? menuTarget(categoryNode.value).to
        : article.value?.categoryId
          ? `/list/${article.value.categoryId}`
          : undefined,
    })
  }
  items.push({ title: '信息预览' })
  return items
})

/** 允许嵌入的后台源：配置了白名单就按白名单；没配置时放行本机（开发环境） */
const allowedOrigins = String(config.public.previewOrigins || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

function isTrustedOrigin(origin: string) {
  if (!origin) return false
  if (origin === window.location.origin) return true
  if (allowedOrigins.includes(origin)) return true
  try {
    const { hostname } = new URL(origin)
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
  } catch {
    return false
  }
}

function toPreviewArticle(payload: Record<string, any>): Article {
  return {
    id: Number(payload.id ?? 0),
    categoryId: Number(payload.categoryId ?? 0),
    title: String(payload.title ?? ''),
    summary: '',
    cover: String(payload.cover ?? ''),
    content: rewriteContent(String(payload.content ?? ''), fileBase),
    publishTime: String(payload.publishTime ?? '').slice(0, 10),
    views: 0,
    link: String(payload.link ?? ''),
    categoryName: String(payload.categoryName ?? ''),
  }
}

function handleMessage(event: MessageEvent) {
  // 只接受来自父窗口的消息
  if (event.source !== window.parent) return
  if (!isTrustedOrigin(event.origin)) return
  const data = event.data
  if (!data || data.type !== DATA || !data.payload) return
  article.value = toPreviewArticle(data.payload)
}

onMounted(() => {
  window.addEventListener('message', handleMessage)
  // 通知后台 iframe 已挂好监听，可以推数据了
  if (window.parent !== window) window.parent.postMessage({ type: READY }, '*')
})

onBeforeUnmount(() => window.removeEventListener('message', handleMessage))

useSeoMeta({
  title: '文章预览 - 汕头市红十字会',
  robots: 'noindex, nofollow',
})
</script>
