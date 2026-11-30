<template>
  <ul class="hb-chips">
    <li v-for="item in entries" :key="item.name">
      <a
        v-if="item.external"
        :href="item.link"
        target="_blank"
        rel="noopener"
        >{{ item.name }}</a
      >
      <NuxtLink v-else :to="item.link">{{ item.name }}</NuxtLink>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { redCrossEntries } from '~/utils/site'
import type { HomeBlock } from '~/utils/homeBlocks'

/** 红会事业：6 个栏目入口，两列小卡片。
 *  后台配成 category + target=children 时，按该栏目的子类别顺序渲染（名称=类别名，点进 /list/{id}）；
 *  没配或接口无数据时回落到老站静态 6 项。
 */
const props = defineProps<{ block: HomeBlock }>()

const entries = computed(() => {
  const items = props.block.items ?? []
  if (!items.length) return redCrossEntries
  return items.map((item) => ({
    name: item.title,
    link: item.link || `/list/${item.id}`,
    external: !!item.external,
  }))
})
</script>
