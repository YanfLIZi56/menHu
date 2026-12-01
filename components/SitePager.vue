<template>
  <!-- 与老站一致：layui laypage（共 N 条 / 上一页 / 页码 / 下一页 / 条每页） -->
  <div class="cen Page">
    <div class="layui-box layui-laypage layui-laypage-default">
      <span class="layui-laypage-count">共 {{ total }} 条</span>

      <a
        href="javascript:;"
        class="layui-laypage-prev"
        :class="{ 'layui-disabled': pageNum <= 1 }"
        @click.prevent="go(pageNum - 1)"
        >&lt;</a
      >

      <template v-for="(p, i) in pages" :key="`${p}-${i}`">
        <span v-if="p === '...'" class="layui-laypage-spr">…</span>
        <span v-else-if="p === pageNum" class="layui-laypage-curr">
          <em class="layui-laypage-em" /><em>{{ p }}</em>
        </span>
        <a
          v-else
          href="javascript:;"
          :class="{ 'layui-laypage-last': p === pageCount }"
          :title="p === pageCount ? '尾页' : undefined"
          @click.prevent="go(Number(p))"
          >{{ p }}</a
        >
      </template>

      <a
        href="javascript:;"
        class="layui-laypage-next"
        :class="{ 'layui-disabled': pageNum >= pageCount }"
        @click.prevent="go(pageNum + 1)"
        >&gt;</a
      >

      <span class="layui-laypage-limits">
        <select :value="pageSize" @change="onSize">
          <option v-for="s in sizes" :key="s" :value="s" :selected="s === pageSize">
            {{ s }} 条/页
          </option>
        </select>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

/**
 * 列表页分页：结构与老站 layui laypage 完全一致（共 N 条、<、页码、>、条/页）。
 * 老站即使只有 1 条也会显示分页，所以列表页只按「有没有数据」判断，不按总数判断。
 * 样式直接用老站搬来的 layui.css + legacy.css 的 .Page/.cen，不再单独写样式。
 */
const props = withDefaults(
  defineProps<{
    total: number
    pageNum: number
    pageSize?: number
    sizes?: number[]
  }>(),
  // 老站列表页每页 25 条，但它的下拉只有 10/20/30/40/50，导致回显成「10 条/页」；
  // 这里把 25 补进选项，保证回显与真实条数一致
  { pageSize: 25, sizes: () => [10, 20, 25, 30, 40, 50] },
)

const emit = defineEmits<{
  (e: 'change', page: number): void
  (e: 'size-change', size: number): void
}>()

const pageCount = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))

/** 页码：≤6 页全显示；否则 1…当前页附近…尾页（与 layui laypage 视觉一致） */
const pages = computed<(number | '...')[]>(() => {
  const last = pageCount.value
  const curr = props.pageNum
  if (last <= 6) return Array.from({ length: last }, (_, i) => i + 1)

  if (curr <= 4) return [1, 2, 3, 4, 5, '...', last]
  if (curr >= last - 3) return [1, '...', last - 4, last - 3, last - 2, last - 1, last]
  return [1, '...', curr - 1, curr, curr + 1, '...', last]
})

const go = (page: number) => {
  if (page < 1 || page > pageCount.value || page === props.pageNum) return
  emit('change', page)
}

const onSize = (e: Event) => {
  const size = Number((e.target as HTMLSelectElement).value)
  if (size && size !== props.pageSize) emit('size-change', size)
}
</script>
