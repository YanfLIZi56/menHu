<template>
  <div class="hb-entry-grid">
    <ul class="hb-entry-list">
      <li v-for="item in entries" :key="item.key">
        <NuxtLink :to="item.link" :title="item.name">
          <i :class="item.icon" />
          <div>{{ item.name }}</div>
        </NuxtLink>
      </li>
    </ul>

    <div v-if="promoImage" class="hb-entry-promo">
      <NuxtLink v-if="promoLink" :to="promoLink">
        <img :src="promoImage" alt="爱心捐赠" />
      </NuxtLink>
      <img v-else :src="promoImage" alt="爱心捐赠" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { infoPublicEntries } from '~/utils/site'
import type { HomeBlock } from '~/utils/homeBlocks'

/**
 * 信息公开：入口宫格 + 底部公益图。
 * 后台配 sourceType=category + sourceConfig.items:[{categoryId, icon}]，
 * 每个入口是老站的一个叶子栏目，名称/模板类型由 /category/category/batch 补齐：
 *   templateType=1 → /list/{id}，templateType=2 → /page/{id}。
 * 没配 items（或接口无数据）时回落到老站静态 6 项。
 */
const props = defineProps<{ block: HomeBlock }>()

/** 图标：后台直接传 iconfont 类名，兼容 "icon-xxx" 与 "iconfont icon-xxx" 两种写法 */
const iconClass = (raw?: string) => {
  const name = String(raw || '').trim()
  if (!name) return 'iconfont icon-gongkai'
  return /(^|\s)iconfont(\s|$)/.test(name) ? name : `iconfont ${name}`
}

const entries = computed(() => {
  const items = props.block.items ?? []
  if (!items.length) {
    return infoPublicEntries.map((item) => ({ ...item, key: item.name }))
  }
  return items.map((item) => ({
    key: String(item.id || item.title),
    name: item.title,
    link: item.link || `/list/${item.id}`,
    icon: iconClass(item.icon),
  }))
})

const promoImage = computed(() => props.block.sourceConfig?.promoImage ?? '')
const promoLink = computed(() => props.block.sourceConfig?.promoLink ?? '')
</script>
