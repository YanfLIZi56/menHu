<template>
  <footer>
    <div class="foots mt">
      <!-- 后台配置了「底部版权信息」（home_block → styleKey=footer_copyright）时，
           直接渲染该栏目绑定文章的正文；行/列配置对该版式无意义，前端忽略 -->
      <div v-if="copyrightHtml" class="banQuan w1200" v-html="copyrightHtml" />

      <div v-else class="banQuan w1200">
        <table>
          <tbody>
            <tr>
              <td width="50%" valign="top">
                <p>汕头市红十字会</p>
                <p>地　　址：汕头市金平区中山路130号协华大厦11A</p>
                <p>电话号码：0754-88295834　　传真号码：0754-88295834</p>
                <p>邮政编码：515000</p>
                <p>
                  技术支持：广东弘业科技有限公司　
                  <a href="http://beian.miit.gov.cn/" target="_blank" rel="noopener">
                    粤ICP备20035147号
                  </a>
                </p>
              </td>
              <td width="9%" align="center" valign="middle">
                <img src="/images/demo/qr-wechat.jpg" alt="微信公众号" /><br />公众号
              </td>
              <td width="9%" align="center" valign="middle">
                <NuxtLink to="/article/32" target="_blank" rel="noopener">
                  <img src="/images/demo/qr-donate.jpg" alt="扫码捐款" />
                </NuxtLink>
                <br />扫码捐款
              </td>
              <td align="right">
                募捐账户<br />
                户名：汕头市红十字会<br />
                开户行：中行汕头金园支行<br />
                账号：665257760303<br />
                备注：捐款请注明用途
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DEFAULT_HOME_BLOCKS, type HomeBlock } from '~/utils/homeBlocks'

/**
 * 站点页脚：红底版权信息 + 公众号/捐款二维码。
 *
 * 内容可配置：home_block 放一条 styleKey=footer_copyright、sourceType=category 的记录，
 * sourceConfig.categoryIds[0] 指向「底部版权信息」栏目；本组件请求
 * GET /article/article/info/{categoryId} 取该栏目绑定的文章，正文 HTML 直接渲染。
 * 该版式不参与栅格，rowNo/colStart 等字段忽略。
 *
 * 没配或接口无数据时回落老站硬编码文案，保证页脚不空白。
 * 布局接口与首页共用 'portal-home' 这个 useAsyncData key，SSR 下不会重复请求。
 */
const api = useApi()

const { data: homePage } = await useAsyncData('portal-home', () => api.getHomePage(), {
  default: () => ({ blocks: [] as HomeBlock[] }),
})

const footerBlock = computed<HomeBlock | undefined>(() => {
  const remote = homePage.value?.blocks ?? []
  const list = remote.length ? remote : DEFAULT_HOME_BLOCKS
  return list.find(
    (b) => b.styleKey === 'footer_copyright' && Number(b.isVisible ?? 1) === 1,
  )
})

const categoryId = computed(() => Number(footerBlock.value?.sourceConfig?.categoryIds?.[0] ?? 0))

const { data: copyrightArticle } = await useAsyncData(
  'footer-copyright',
  () =>
    categoryId.value
      ? api.getCategoryArticle(categoryId.value).catch(() => null)
      : Promise.resolve(null),
  { watch: [categoryId] },
)

const copyrightHtml = computed(() => String(copyrightArticle.value?.content || '').trim())
</script>
