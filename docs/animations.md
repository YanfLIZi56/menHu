# 首页动效说明（开屏 / 入场 / 滚动）

技术栈：Nuxt 3 + Vue 3 + GSAP（ScrollTrigger）+ Three.js（原生，不用贴图，粒子全部程序化绘制）+ Lenis（平滑滚动）。

四段流程严格按顺序串起来：

| 阶段 | 内容 | 位置 |
| --- | --- | --- |
| 1 | 全屏 `#1a1a1a` 遮罩，粒子从视口外螺旋汇聚成红十字 + 外圈光晕 | `components/splash/SplashScreen.vue` |
| 2 | 红十字定格，站名淡入 → 停留 2s → 粒子四散、遮罩淡出 | 同上 |
| 3 | 整页从小变大 + 轻微摔落入场（只动最外层 `.page-wrap`，不碰版块内部） | `composables/useHomeAnimations.ts` → `playEntrance()` |
| 4 | 滚动触发：区块淡入上移、标题逐字浮现、卡片 hover 红光描边、图片视差、全局平滑滚动 | 同上 → `setupScroll()` + `plugins/animations.client.ts` |

## 开关（三处，按需关）

`nuxt.config.ts` → `runtimeConfig.public.anim`，全部是「默认开」，用环境变量关：

```bash
# 一键关掉整套动效（开屏 + 入场 + 滚动）
NUXT_PUBLIC_ANIM_OFF=true

# 单独关某一阶段
NUXT_PUBLIC_ANIM_SPLASH=false     # 不播开屏（首帧会直接进入入场动画）
NUXT_PUBLIC_ANIM_ENTRANCE=false   # 不播页面入场（内容直接显示）
NUXT_PUBLIC_ANIM_SCROLL=false     # 不挂 ScrollTrigger，同时关闭 Lenis 平滑滚动
```

关掉开屏但保留入场时，页面首帧会先给 `.site-header / .home-grid > .hb / .foots` 加一个
`html.anim-prehide`（CSS 置 `opacity: 0`），等 GSAP 接管后再撤掉，避免“先整页闪一下再重播”。
另有 1.5s 兜底计时器 + `revealAll()`，任何情况下内容都不会停在透明状态。

## 阶段 3 参数（整页入场）

全部集中在 `composables/useHomeAnimations.ts` 顶部的 `ENTRANCE` 常量：

```ts
target: '.page-wrap'   // 整页外层容器（头部 + 内容 + 页脚 + 回到顶部）
fromScale: 0.86        // 起始缩放（0.82 ~ 0.88）
fromY: -58             // 起始纵向偏移（-40 ~ -70），负值=在落点上方
origin: '50% 0%'       // 顶部居中为原点，放大像整页压下来
fadeDuration: 0.38     // 透明度补齐
growDuration: 0.62     // 前半段快速放大到 1
overshootY: 7          // 后半段轻微越过落点
overshootDuration: 0.16
settleDuration: 0.24   // 回弹落定（整段约 1.02s）
```

节奏是「先快后缓 + 一次极轻的下坠回弹」，只给整页一个 `transform`，不给单个卡片做偏移。
时间轴结束时用 `gsap.set(wrap, { clearProps: 'transform,transformOrigin,opacity,willChange' })` 把临时属性全部清掉——
这一步必须做，因为只要保留 `translate(0px)`，`.page-wrap` 就会一直是「变换容器」，内部 `position: fixed`
的元素（如回到顶部按钮）会退化成相对它定位，滚动行为就跟原页面不一致了。

## 动画钩子（接业务内容时不用改代码）

入场与滚动只依赖这些**通用选择器**，后台配置出来的版块换内容也不影响：

- 整页：`.page-wrap`（阶段 3 只动这一个）
- 版块：`.home-grid > .hb`（`HomeBlock` 的根节点，阶段 4 滚动淡入用）
- 页脚：`.foots` / `footer`
- 标题：`.hb .titles` 内的标题文字（运行时拆成 `<span class="anim-char">` 逐字浮现，>40 字或含子元素时跳过，不破坏链接）
- 卡片：`CARD_SELECTORS`（`.hb-news-rows > li`、`.hb-card-list > li`、`.hb-strip > a` 等），JS 挂 `.anim-card`，hover 上浮 + `::after` 渐变描边流动
- 图片：`PARALLAX_SELECTORS`（`.hb-news-lead-img img`、`.hb-strip img` 等），`scale: 1.08` + `yPercent ±3.2` 的 scrub 视差（依赖容器已有 `overflow: hidden`）

首屏的 `.hb` 已由入场动画占用，`setupScroll()` 只给「顶部在首屏之外」的版块挂淡入上移，两套动画不会抢同一条内容。

## 常调参数

开屏（`SplashScreen.vue` 顶部常量 / `buildParticles`）：

- `N_CROSS = 3600`、`N_RING = 1000`：十字主体 / 外圈光晕粒子数
- 配色 `PALETTE`：白 45% / 暖黄 30% / 红十字红 25%（红色用提亮版 `0.92,0.2,0.22`，纯 `#B01F24` 在暗底上几乎看不见）
- 十字尺寸 `halfL = min(h*0.245, w*0.165)`、`thick = halfL*0.55`（接近红十字徽记的 1:3 比例）、外圈 `ringR = halfL*1.26`
- 目标点构成：26% 沿十字轮廓等比例取点（勾出清晰外形）+ 74% 内部填充
- 螺旋：**整数圈**（1 或 2 圈）——必须整数，否则终点会偏离目标点（这是之前“拼不齐”、糊成一团的根因）
- 分批进场延迟铺开到 40% 进度，聚拢时有层次
- 时间轴：0–2.9s 汇聚 / 2.9–4.3s 站名 / 4.3–6.3s 定格 2s / 6.3–8.2s 四散 / 7.2–8.7s 粒子+遮罩淡出

## 清理与内存

- `finish()`：取消 rAF、`geometry/material/renderer.dispose()`、`forceContextLoss()`、解锁 `body.anim-locked`、`emit('done')`
- `dispose()`：批量 `ScrollTrigger.kill()` + `refresh()`（首页 keepalive 的 `onDeactivated` 调用）
- `resume()`：从缓存回到首页时只重建滚动特效，不重播开屏与入场
- WebGL 不可用（老显卡 / 远程桌面 / 无头环境）时 `onMounted` catch 直接 `skip()`，遮罩立刻消失，不会挡页面
