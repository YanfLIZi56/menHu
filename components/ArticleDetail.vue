<template>
  <div class="newInfoContent mt" style="background: #fff; min-height: 810px">
    <div v-if="article">
      <div class="title">
        {{ article.title }}
        <div v-if="article.publishTime" class="more">时间：{{ article.publishTime }}</div>
      </div>

      <div v-if="isVideo" class="cen">
        <video :src="article.link" controls style="width: 80%; margin: 50px auto" autoplay />
      </div>

      <div class="contents newInfoContents" v-html="article.content" />
    </div>

    <div v-else class="empty-state">
      <p>{{ emptyText }}</p>
      <NuxtLink to="/">返回首页</NuxtLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Article } from '~/composables/useApi'

/**
 * 文章详情正文区（标题 / 时间 / 视频 / 正文 / 空状态）
 * 抽出来给文章详情页和后台预览页共用，保证两处样式完全一致。
 */
const props = withDefaults(defineProps<{ article: Article | null; emptyText?: string }>(), {
  emptyText: '内容不存在或已下线',
})

const isVideo = computed(() => {
  const link = (props.article?.link || '').toLowerCase()
  return link.endsWith('.mp4') || link.endsWith('.m3u8')
})
</script>
