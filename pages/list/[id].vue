<template>
  <div class="w1200">
    <!-- 面包屑 -->
    <SiteBreadcrumb :items="[{ title: currentName }]" />

    <!-- 栏目分类 -->
    <div class="lefts mt" style="width: 23%">
      <div class="navLeft">
        <div class="title">{{ groupName }}</div>
        <ul>
          <!-- 顶层目录只作分组，不可点击；children 里的子目录才可点 -->
          <li v-if="!sideCategories.length && groupName" class="this" :title="groupName">
            {{ groupName }}
          </li>
          <NuxtLink v-for="item in sideCategories" :key="item.id" :to="`/list/${item.id}`">
            <li :class="{ this: item.id === categoryId }" :title="item.name">
              {{ item.name }}
            </li>
          </NuxtLink>
        </ul>
      </div>

      <div class="contactSide mt bgWhite">
        <div class="titles">联系我们</div>
        <div class="wenzi" style="padding: 0 15px 15px; font-size: 12px; line-height: 28px">
          电话号码：{{ contactInfo.tel }} <br />
          传真号码：{{ contactInfo.fax }}<br />
          邮政编码：{{ contactInfo.zip }}<br />
          地址：{{ contactInfo.address }}
        </div>
      </div>

      <div class="adSide mt">
        <img src="/images/theme/side-ad.gif" alt="红十字公益广告" />
      </div>
    </div>

    <!-- 主内容 -->
    <div
      class="mainContent rights mt"
      style="width: 76%; margin-left: 1%; background: #fff; min-height: 810px"
    >
      <div class="title2s">{{ currentName }}</div>

      <ul v-if="rows.length">
        <li v-for="item in rows" :key="item.id">
          <NuxtLink
            :to="rowLink(item)"
            :target="isRowExternal(item) ? '_blank' : undefined"
            :rel="isRowExternal(item) ? 'noopener' : undefined"
            :title="item.title"
          >
            <span class="lefts title">
              <i class="layui-icon layui-icon-right" style="font-size: 13px; color: #ccc" />
              {{ item.title }}
            </span>
            <span class="rights">[ {{ item.publishTime }} ]</span>
            <div class="clearfix" />
          </NuxtLink>
        </li>
      </ul>

      <div v-else class="cen layui-anim layui-anim-fadein" style="padding: 50px">
        <img src="/images/theme/empty.gif" alt="暂无数据" style="width: 100%; max-width: 620px" />
      </div>

      <!-- 老站：只要有数据就显示分页（哪怕只有 1 条），空数据时整块不显示 -->
      <SitePager
        v-if="rows.length"
        :total="total"
        :page-num="pageNum"
        :page-size="pageSize"
        @change="goPage"
        @size-change="changeSize"
      />
    </div>
    <div class="clearfix" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { MenuNode } from '~/composables/useApi'
import { contactInfo } from '~/utils/site'
import { articleTarget, flattenMenu, findMenuNode } from '~/utils/menu'

/**
 * 栏目列表页（替代老站 newList.html）
 * 路由：/list/{categoryId}
 */
const route = useRoute()
const api = useApi()

const categoryId = computed(() => Number(route.params.id) || 412)

/** 每页条数：老站列表页 limit=25，可切 10/20/30/40/50 */
const pageSize = ref(25)
/** 当前页码：进入时取 ?page=（并兼容老站外链的 #!page=） */
const initialPage = (() => {
  const q = Number(route.query.page)
  return Number.isFinite(q) && q > 0 ? q : 1
})()
const pageNum = ref(initialPage)

/**
 * 列表页左侧分组：走专用接口 /category/category/ListPage/{id}。
 * 菜单接口只返回顶部可见栏目，首页专题/子类别进来会取不到分组，
 * 所以侧栏单独用这个接口；接口不可用时再回落到菜单树推导。
 */
const { data: listPageCategory } = await useAsyncData(
  () => `list-page-category-${categoryId.value}`,
  () => api.getListPageCategory(categoryId.value).catch(() => null),
  { watch: [categoryId] },
)

/** 门户栏目树（接口驱动，含 templateType 决定单页/列表） */
const { data: menuTreeData } = await useAsyncData('portal-menu', () =>
  api.getMenuTree().catch(() => [] as MenuNode[]),
)
const categories = computed(() => flattenMenu(menuTreeData.value ?? []))

/** 当前栏目节点；列表页侧边栏切换一律按列表展示，单页栏目也不跳到 /page */
const currentNode = computed(() => findMenuNode(menuTreeData.value ?? [], categoryId.value))
/** 列表页固定按列表类型查询（侧边栏切换到单页栏目也当列表展示） */
const templateType = 1

const { data: listData } = await useAsyncData(
  () => `list-${categoryId.value}-${pageNum.value}-${pageSize.value}`,
  () =>
    api.getArticles({
      categoryId: categoryId.value,
      templateType,
      pageNum: pageNum.value,
      pageSize: pageSize.value,
    }),
  { watch: [categoryId, pageNum, pageSize] },
)

const rows = computed(() => listData.value?.rows ?? [])
const total = computed(() => listData.value?.total ?? 0)

/** 列表行跳转：文章带外链（非视频）时优先外链，新窗口打开 */
const rowLink = (item: any) => articleTarget(item).href || `/article/${item.id}`
const isRowExternal = (item: any) => articleTarget(item).external

const parentOf = (id: number) =>
  categories.value.find((c) => c.id === id)?.parentId ?? 0
const childrenOf = (id: number) =>
  categories.value.filter((c) => c.parentId === id)

/** 当前栏目的名字 */
const currentName = computed(() => {
  const page = listPageCategory.value
  if (page) {
    const child = page.children.find((c) => c.id === categoryId.value)
    return child?.name || page.name || '栏目'
  }
  if (currentNode.value) return currentNode.value.name
  const cat = categories.value.find((c) => c.id === categoryId.value)
  return cat?.name || '栏目'
})

/** 左侧导航分组：有子栏目就以自身为分组，否则用父级 */
const groupCategory = computed(() => {
  // 接口优先：直接就是「分组」本身
  if (listPageCategory.value) return listPageCategory.value as any
  const current = categories.value.find((c) => c.id === categoryId.value)
  if (!current) return undefined
  if (childrenOf(current.id).length) return current
  const parent = categories.value.find((c) => c.id === current.parentId)
  if (parent && childrenOf(parent.id).length) return parent
  return current
})

const groupName = computed(() => groupCategory.value?.name ?? currentName.value)

const sideCategories = computed(() => {
  const page = listPageCategory.value
  if (page) return page.children // 空则只显示不可点的分组名
  const group = groupCategory.value
  if (!group) return []
  const children = childrenOf(group.id)
  return children.length ? children : [group]
})

const goPage = (page: number) => {
  pageNum.value = page
  // 页码同步到地址栏（可分享、刷新保留位置），老站 hash #!page= 也照写一份便于外链一致
  navigateTo({ query: { ...route.query, page: String(page) } }, { replace: true })
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' })
}

const changeSize = (size: number) => {
  pageSize.value = size
  pageNum.value = 1
  navigateTo({ query: { ...route.query, page: '1' } }, { replace: true })
}

/** 切换栏目回到第 1 页（老站是整页跳转，页码不继承） */
watch(categoryId, () => {
  pageNum.value = 1
  pageSize.value = 25
})

/** 浏览器前进/后退时按地址栏的 page 同步 */
watch(
  () => route.query.page,
  (v) => {
    const n = Number(v)
    if (n > 0 && n !== pageNum.value) pageNum.value = n
  },
)

/** 兼容老站外链 #!page=3：SSR 读不到 hash，客户端挂载后补一次 */
onMounted(() => {
  const m = window.location.hash.match(/page=(\d+)/)
  const hashPage = m ? Number(m[1]) : 0
  if (hashPage > 0 && hashPage !== pageNum.value) goPage(hashPage)
})

useSeoMeta({
  title: () => `${currentName.value} - 汕头市红十字会`,
  description: () =>
    `汕头市红十字会${currentName.value}栏目，发布相关新闻资讯、公告与业务动态。`,
})
</script>
