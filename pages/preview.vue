<template>
  <div class="w1200">
    <SiteBreadcrumb :items="[{ title: '附件预览' }]" />

    <div class="pv-wrap mt">
      <div class="pv-bar">
        <span class="pv-name">{{ fileName || '附件预览' }}</span>
        <a v-if="fileUrl" class="pv-dl" :href="fileUrl" target="_blank" rel="noopener">下载原文件</a>
      </div>

      <div v-if="!fileUrl" class="pv-empty">缺少文件地址</div>
      <div v-else-if="error" class="pv-empty">{{ error }}</div>
      <iframe v-else-if="kind === 'pdf'" class="pv-frame" :src="srcUrl" />
      <img v-else-if="kind === 'image'" class="pv-img" :src="srcUrl" alt="" />
      <pre v-else-if="kind === 'text'" class="pv-text">{{ text }}</pre>
      <div v-else-if="kind === 'sheet'" class="pv-sheet" v-html="sheetHtml" />
      <div v-else-if="kind === 'docx'" ref="docxHost" class="pv-docx" />
      <div v-else class="pv-empty">该格式暂不支持在线预览，请下载后查看</div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 附件在线预览：/preview?file=/profile/upload/xxx.xlsx
 * PDF/图片/文本用浏览器原生能力，xlsx 用 SheetJS 渲染成表格，docx 用 docx-preview。
 * 其他格式退回下载，正文里的 Office 链接由 useApi.rewriteContent 改写到这里。
 */
const route = useRoute()
const config = useRuntimeConfig()
const fileBase = String(config.public.fileBase || '')
const raw = String(route.query.file ?? '')

const fileUrl = computed(() => {
  if (!raw) return ''
  if (/^(?:https?:)?\/\//i.test(raw)) return raw
  return fileBase ? `${fileBase.replace(/\/+$/, '')}/${raw.replace(/^\/+/, '')}` : raw
})

/** 页面内展示走同源 /profile（Nitro 已反代），避免 fileBase 与门户不同源时被 CORS 拦掉 */
const srcUrl = computed(() => {
  const u = fileUrl.value
  if (!/^https?:\/\//i.test(u)) return u
  try {
    const p = new URL(u)
    return p.pathname.startsWith('/profile/') ? p.pathname + p.search : u
  } catch {
    return u
  }
})

/** 剩下的绝对地址都是老站等外部域名，没有 CORS 头，只能由服务端代取 */
const fetchUrl = computed(() =>
  /^https?:\/\//i.test(srcUrl.value)
    ? `/api/attachment?url=${encodeURIComponent(srcUrl.value)}`
    : srcUrl.value,
)

const fileName = computed(() => {
  try {
    return decodeURIComponent(srcUrl.value.split('/').pop() || '')
  } catch {
    return ''
  }
})

const kind = computed(() => {
  const m = srcUrl.value.match(/\.([a-z0-9]+)(?:[?#]|$)/i)
  const ext = (m?.[1] || '').toLowerCase()
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'sheet'
  if (ext === 'docx') return 'docx'
  if (ext === 'pdf') return 'pdf'
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return 'image'
  if (['txt', 'md', 'log', 'json'].includes(ext)) return 'text'
  return 'other'
})

const sheetHtml = ref('')
const text = ref('')
const error = ref('')
const docxHost = ref<HTMLElement | null>(null)

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

onMounted(async () => {
  if (!fetchUrl.value) return
  try {
    if (kind.value === 'sheet') {
      const XLSX = await import('xlsx')
      const buf = await (await fetch(fetchUrl.value)).arrayBuffer()
      const wb = XLSX.read(buf, { type: 'array' })
      sheetHtml.value = wb.SheetNames.map((name) => {
        const ws = wb.Sheets[name]
        if (!ws) return ''
        return `<h4>${escapeHtml(name)}</h4>${XLSX.utils.sheet_to_html(ws, { header: '', footer: '' })}`
      }).join('')
    } else if (kind.value === 'docx') {
      const { renderAsync } = await import('docx-preview')
      if (!docxHost.value) return
      await renderAsync(await (await fetch(fetchUrl.value)).arrayBuffer(), docxHost.value, undefined, {
        inWrapper: true,
      })
    } else if (kind.value === 'text') {
      text.value = await (await fetch(fetchUrl.value)).text()
    }
  } catch (e) {
    console.warn('[preview] 附件加载失败：', e)
    error.value = '附件加载失败，请下载后查看'
  }
})

useSeoMeta({ title: () => `${fileName.value || '附件预览'} - 汕头市红十字会` })
</script>

<style scoped>
.pv-wrap {
  background: #fff;
  min-height: 810px;
  padding: 20px 24px;
}
.pv-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #eee;
  padding-bottom: 12px;
  margin-bottom: 16px;
}
.pv-name {
  color: #333;
  font-size: 15px;
}
.pv-dl {
  color: #0066cc;
  font-size: 14px;
}
.pv-frame {
  width: 100%;
  height: 78vh;
  border: 0;
}
.pv-img {
  display: block;
  max-width: 100%;
  margin: 0 auto;
}
.pv-text {
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 14px;
  line-height: 1.8;
}
.pv-sheet {
  overflow: auto;
}
.pv-sheet :deep(h4) {
  margin: 16px 0 8px;
  font-size: 14px;
  color: #333;
}
.pv-sheet :deep(table) {
  border-collapse: collapse;
  width: 100%;
  font-size: 13px;
}
.pv-sheet :deep(td) {
  border: 1px solid #ddd;
  padding: 4px 8px;
}
.pv-empty {
  padding: 60px 0;
  text-align: center;
  color: #666;
}
</style>
