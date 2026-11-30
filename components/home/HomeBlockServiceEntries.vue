<template>
  <div class="hb-service-list">
    <ul>
      <li
        v-for="item in entries"
        :key="item.name"
        :title="item.name"
        :data-href="item.link"
        @click="goEntry(item)"
      >
        <i :class="item.icon" />
        <div class="wenzi">
          {{ item.name }}<template v-if="item.sub"><br /><span>{{ item.sub }}</span></template>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { serviceEntries } from '~/utils/site'
import type { HomeBlock, HomeBlockItem } from '~/utils/homeBlocks'

/**
 * 网上办事：
 * - 后台把它配成 category（栏目 15 的子类别）时，按接口返回的子类别**顺序**渲染，
 *   名称就是类别名，点击进该栏目的列表页；不写死栏目 id，id 变了配置改一行即可。
 * - 最后一行「我要报名」固定写死（救护员培训报名页，不是栏目）。
 * - 没配子类别（老配置 static / 接口没数据）时回落到老的静态 5 项。
 */
const props = defineProps<{ block: HomeBlock }>()

/** 图标只按位置取，保证样式与老站一致（不依赖具体类别） */
const SERVICE_ICONS = [
  'iconfont icon-shixishengzhaomu',
  'iconfont icon-jiarubanji',
  'iconfont icon-airudiantubiaohuizhi-zhuanqu_xianaixin',
  'iconfont icon-hear-half',
]

/** 固定项：我要报名（救护员培训） */
const SIGNUP = serviceEntries[4]

const items = computed<HomeBlockItem[]>(() => props.block.items ?? [])

const entries = computed(() => {
  if (!items.value.length) return serviceEntries
  const dynamic = items.value.map((item, index) => ({
    name: item.title,
    sub: '',
    // 列表类别 → /list/{id}；单页类别 → /page/{id}；单页文章带外链 → 外链（均由取数层算好）
    link: item.link || `/list/${item.id}`,
    icon: SERVICE_ICONS[index % SERVICE_ICONS.length],
    external: !!item.external,
  }))
  return [...dynamic, SIGNUP]
})

const goEntry = (item: { link: string; external?: boolean }) => {
  if (item.external) {
    window.open(item.link, '_blank', 'noopener')
  } else {
    navigateTo(item.link)
  }
}
</script>
