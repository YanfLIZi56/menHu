# 首页动效说明（开屏 / 滚动）

技术栈：Nuxt 3 + Vue 3 + GSAP（ScrollTrigger）+ Three.js（原生，不用贴图，粒子全部程序化绘制）+ Lenis（平滑滚动）。

流程严格按顺序串起来（页面入场动画已按需求移除，开屏结束后页面直接露出）：

| 阶段 | 内容 | 位置 |
| --- | --- | --- |
| 1 | 全屏 `#1a1a1a` 遮罩，粒子从视口外螺旋汇聚成红十字 + 外圈光晕 | `components/splash/SplashScreen.vue` |
| 2 | 红十字定格，站名淡入 → 停留 2s → 打散粒子并用 1 秒进入首页 | 同上 |
| 3 | 直接露出原页面（无缩放、无位移，页面从头到尾就是原尺寸） | `composables/useHomeAnimations.ts` → `reveal()` |
| 4 | 滚动触发：区块淡入上移、标题逐字浮现、卡片 hover 红光描边、图片视差、全局平滑滚动 | 同上 → `setupScroll()` + `plugins/animations.client.ts` |

## 开关（三处，按需关）

`nuxt.config.ts` → `runtimeConfig.public.anim`，全部是「默认开」，用环境变量关：

```bash
# 一键关掉整套动效（开屏 + 滚动）
NUXT_PUBLIC_ANIM_OFF=true

# 单独关某一阶段
NUXT_PUBLIC_ANIM_SPLASH=false     # 不播开屏，首页直接显示
NUXT_PUBLIC_ANIM_SCROLL=false     # 不挂 ScrollTrigger，同时关闭 Lenis 平滑滚动
```

开屏关闭时首页首帧就是正常内容，没有任何预隐藏；`revealAll()` 仍保留为兜底（任何情况下内容都不会停在透明状态）。

## 动画钩子（接业务内容时不用改代码）

滚动特效只依赖这些**通用选择器**，后台配置出来的版块换内容也不影响：

- 版块：`.home-grid > .hb`（`HomeBlock` 的根节点，阶段 4 滚动淡入用）
- 页脚：`.foots` / `footer`
- 标题：`.hb .titles` 内的标题文字（运行时拆成 `<span class="anim-char">` 逐字浮现，>40 字或含子元素时跳过，不破坏链接）
- 卡片：`CARD_SELECTORS`（`.hb-news-rows > li`、`.hb-card-list > li`、`.hb-strip > a` 等），JS 挂 `.anim-card`，hover 上浮 + `::after` 渐变描边流动
- 图片：`PARALLAX_SELECTORS`（`.hb-news-lead-img img`、`.hb-strip img` 等），`scale: 1.08` + `yPercent ±3.2` 的 scrub 视差（依赖容器已有 `overflow: hidden`）

`setupScroll()` 只给「顶部在首屏之外」的版块挂淡入上移，首屏内容本来就是直接可见的。

## 常调参数

开屏（`SplashScreen.vue` 顶部常量 / `buildParticles`）：

- `N_CROSS = 3600`、`N_RING = 1000`：十字主体 / 外圈光晕粒子数
- 配色 `PALETTE`：白 45% / 暖黄 30% / 红十字红 25%（红色用提亮版 `0.92,0.2,0.22`，纯 `#B01F24` 在暗底上几乎看不见）
- 十字尺寸 `halfL = min(h*0.245, w*0.165)`、`thick = halfL*0.55`（接近红十字徽记的 1:3 比例）、外圈 `ringR = halfL*1.26`
- 目标点构成：26% 沿十字轮廓等比例取点（勾出清晰外形）+ 74% 内部填充
- 螺旋：**整数圈**（1 或 2 圈）——必须整数，否则终点会偏离目标点（这是之前“拼不齐”、糊成一团的根因）
- 分批进场延迟铺开到 40% 进度，聚拢时有层次
- 粒子尺寸：主体 `rand(4.8, 6.8)` px、外圈 `rand(3.6, 5.2)` px（比初版大 40%，光点更结实）
- 时间轴：0–2.9s 汇聚 / 2.9–4.3s 站名 / 4.3–6.3s 定格 2s / **6.3–7.3s 打散 + 遮罩淡出，1 秒进入首页**（总时长约 7.3s）

## 清理与内存

- `finish()`：取消 rAF、`geometry/material/renderer.dispose()`、`forceContextLoss()`、解锁 `body.anim-locked`、`emit('done')`
- `dispose()`：批量 `ScrollTrigger.kill()` + `refresh()`（首页 keepalive 的 `onDeactivated` 调用）
- `resume()`：从缓存回到首页时只重建滚动特效，不重播开屏
- WebGL 不可用（老显卡 / 远程桌面 / 无头环境）时 `onMounted` catch 直接 `skip()`，遮罩立刻消失，不会挡页面
