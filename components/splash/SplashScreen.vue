<template>
  <!--
    阶段 1-2：首页开屏遮罩
    - 全屏高级深灰 (#1a1a1a) 打底，Three.js 粒子层叠在上面
    - 粒子从视口外侧螺旋汇聚 → 拼成红十字 + 外圈光晕 → 站名淡入 → 停留 2s → 四散消散 → 遮罩淡出
    - 结束后 emit('done')，由 pages/index.vue 接手「阶段 3 页面入场」
  -->
  <div ref="rootRef" class="splash-screen">
    <canvas ref="canvasRef" class="splash-canvas" />
    <div ref="titleRef" class="splash-title">
      <h1>汕头市红十字会</h1>
    </div>
    <button class="splash-skip" type="button" @click="skip">跳过</button>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'

const emit = defineEmits<{ (e: 'done'): void }>()

const rootRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const titleRef = ref<HTMLElement | null>(null)

/* ---------------- 运行期实例（全部在 onMounted 里动态加载，避免进 SSR bundle） ---------------- */
let THREE: any = null
let gsap: any = null
let renderer: any = null
let scene: any = null
let camera: any = null
let geometry: any = null
let material: any = null
let tl: any = null
let rafId = 0
let finished = false
let prevOverflow = ''

/** 动画进度：converge 汇聚 / disperse 四散 / fade 整体透明度 */
const state = { converge: 0, disperse: 0, fade: 1 }

/** 每颗粒子的静态参数：逐帧只做三角函数计算，不新建对象 */
interface ParticleData {
  startA: Float32Array // 起点极角
  startR: Float32Array // 起点极径（视口外）
  deltaA: Float32Array // 极角变化量（含额外圈数，形成螺旋缠绕）
  endR: Float32Array // 终点极径（红十字上该点到中心的距离）
  dx: Float32Array // 四散方向 x
  dy: Float32Array // 四散方向 y
  dist: Float32Array // 四散距离
  delay: Float32Array // 个体延迟（0~1），让汇聚有层次
  speed: Float32Array // 个体旋转圈数差异，轨迹不至于整齐得像机械
  pos: Float32Array // 当前位置缓冲（每帧写回 geometry）
}
let pd: ParticleData | null = null

/* 粒子配色：白 / 暖黄 / 红十字红，只用这三种 */
const PALETTE = [
  [1, 1, 1],
  [1, 0.86, 0.55],
  [0.92, 0.2, 0.22], // 红十字红 #B01F24 提亮版（暗底上才看得见）
]
/** 三种颜色的配比：白 45% / 暖黄 30% / 红 25% */
const PALETTE_WEIGHT = [0.45, 0.3, 0.25]

const N_CROSS = 3600 // 红十字主体粒子
const N_RING = 1000 // 外圈光晕粒子
const N_TOTAL = N_CROSS + N_RING

const rand = (min: number, max: number) => min + Math.random() * (max - min)
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** 按比例抽一个调色板下标 */
function pickColorIndex() {
  const r = Math.random()
  let acc = 0
  for (let i = 0; i < PALETTE_WEIGHT.length; i++) {
    acc += PALETTE_WEIGHT[i]
    if (r <= acc) return i
  }
  return PALETTE.length - 1
}

/** 十字轮廓的 12 个顶点（半臂长 L，半臂宽 t），用于勾勒清晰外形 */
function plusOutline(L: number, t: number): Array<[number, number]> {
  return [
    [-t, L],
    [t, L],
    [t, t],
    [L, t],
    [L, -t],
    [t, -t],
    [t, -L],
    [-t, -L],
    [-t, -t],
    [-L, -t],
    [-L, t],
    [-t, t],
  ]
}

/**
 * 红十字目标点采样：
 *  - 62% 沿「十字轮廓线」等比例取点 —— 让图形边缘清楚，肉眼一眼能看出是十字；
 *  - 其余在十字内部（竖向条 ∪ 横向条）均匀填充，补足体量。
 */
function sampleCross(count: number, halfL: number, thick: number): Array<[number, number]> {
  const th = thick / 2
  const outline = plusOutline(halfL, th)
  const out: Array<[number, number]> = []

  // 轮廓边按长度加权，避免短边（内凹处）粒子堆积
  const segs: Array<{ ax: number; ay: number; bx: number; by: number; len: number }> = []
  let totalLen = 0
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]
    const b = outline[(i + 1) % outline.length]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    segs.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], len })
    totalLen += len
  }

  const nOutline = Math.round(count * 0.26)
  for (let i = 0; i < nOutline; i++) {
    let rest = Math.random() * totalLen
    let seg = segs[0]
    for (const s of segs) {
      if (rest <= s.len) {
        seg = s
        break
      }
      rest -= s.len
    }
    const k = Math.random()
    out.push([
      seg.ax + (seg.bx - seg.ax) * k + rand(-2.2, 2.2),
      seg.ay + (seg.by - seg.ay) * k + rand(-2.2, 2.2),
    ])
  }

  let guard = 0
  while (out.length < count && guard < count * 40) {
    guard++
    const x = rand(-halfL, halfL)
    const y = rand(-halfL, halfL)
    if (Math.abs(x) > th && Math.abs(y) > th) continue
    out.push([x + rand(-0.9, 0.9), y + rand(-0.9, 0.9)])
  }
  return out
}

/** 外圈光晕：圆周上采样 + 少量外扩粒子（降低 alpha）模拟发光轮廓 */
function sampleRing(count: number, radius: number): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = []
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2)
    // 70% 贴着圆周，30% 稍微外扩做柔光
    const r = radius + (Math.random() < 0.7 ? rand(-1.4, 1.4) : rand(2, 9))
    out.push([Math.cos(a) * r, Math.sin(a) * r, Math.random() < 0.7 ? 1 : 0.45])
  }
  return out
}

/** 初始化 Three 场景：正交相机让 1 世界单位 = 1 像素，十字尺寸好控制 */
function initScene() {
  const w = window.innerWidth
  const h = window.innerHeight

  renderer = new THREE.WebGLRenderer({
    canvas: canvasRef.value,
    antialias: true,
    alpha: true,
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(w, h, false)

  scene = new THREE.Scene()
  camera = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, -1000, 1000)
  camera.position.z = 10
}

/** 生成粒子数据 + 几何体 */
function buildParticles() {
  const w = window.innerWidth
  const h = window.innerHeight

  // 红十字尺寸：半臂长不超过视口的 24%（高）/ 16%（宽），保证 PC 下居中留白
  const halfL = Math.min(h * 0.245, w * 0.165)
  const thick = halfL * 0.55
  const ringR = halfL * 1.26

  // 站名摆在「十字下沿再往下一点」的位置
  const titleOffset = Math.round(halfL + 76)
  if (titleRef.value) titleRef.value.style.top = `calc(50% + ${titleOffset}px)`

  const crossPts = sampleCross(N_CROSS, halfL, thick)
  const ringPts = sampleRing(N_RING, ringR)

  const maxDim = Math.max(w, h)
  const positions = new Float32Array(N_TOTAL * 3)
  const colors = new Float32Array(N_TOTAL * 3)
  const sizes = new Float32Array(N_TOTAL)
  const alphas = new Float32Array(N_TOTAL)

  pd = {
    startA: new Float32Array(N_TOTAL),
    startR: new Float32Array(N_TOTAL),
    deltaA: new Float32Array(N_TOTAL),
    endR: new Float32Array(N_TOTAL),
    dx: new Float32Array(N_TOTAL),
    dy: new Float32Array(N_TOTAL),
    dist: new Float32Array(N_TOTAL),
    delay: new Float32Array(N_TOTAL),
    speed: new Float32Array(N_TOTAL),
    pos: positions,
  }

  for (let i = 0; i < N_TOTAL; i++) {
    const isRing = i >= N_CROSS
    const [tx, ty, ringAlpha] = isRing
      ? ringPts[i - N_CROSS]
      : [crossPts[i][0], crossPts[i][1], 1]

    const i3 = i * 3
    // 目标点：直接用最终坐标
    positions[i3] = tx
    positions[i3 + 1] = ty
    positions[i3 + 2] = 0

    // 颜色
    const ci = pickColorIndex()
    colors[i3] = PALETTE[ci][0]
    colors[i3 + 1] = PALETTE[ci][1]
    colors[i3 + 2] = PALETTE[ci][2]

    // 尺寸：光点要「看得出是一颗一颗」——主体 3~5px，外圈更细
    // 粒子尺寸：主体 4.8~6.8px、外圈 3.6~5.2px（比上一版整体放大约 40%）
    sizes[i] = isRing ? rand(3.6, 5.2) : rand(4.8, 6.8)
    alphas[i] = (isRing ? 0.4 : 0.62) * ringAlpha * rand(0.8, 1)

    // 起点：视口外侧一圈，半径大于对角线，保证从「四面八方外侧」进来
    const endR = Math.sqrt(tx * tx + ty * ty)
    const endA = Math.atan2(ty, tx)
    const startA = rand(0, Math.PI * 2)
    // 统一逆时针多转「整数圈」：必须是整数，否则终点会偏离红十字目标点
    const turns = 1 + Math.floor(Math.random() * 2) // 1 或 2 圈，慢而稳
    const deltaA = endA - startA + Math.PI * 2 * turns

    pd.startA[i] = startA
    pd.startR[i] = maxDim * rand(0.52, 0.74) // 起于视口外沿，避免开头空屏太久
    pd.deltaA[i] = deltaA
    pd.endR[i] = endR
    pd.delay[i] = Math.random()
    pd.speed[i] = turns

    // 四散方向：以目标点方向为主 + 随机扰动，向外优雅散开
    const dirA = endA + rand(-0.5, 0.5)
    pd.dx[i] = Math.cos(dirA) + rand(-0.25, 0.25)
    pd.dy[i] = Math.sin(dirA) + rand(-0.25, 0.25)
    pd.dist[i] = maxDim * rand(0.45, 1.1)
  }

  geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1))

  material = new THREE.ShaderMaterial({
    uniforms: { uFade: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aAlpha;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // 正交相机下 gl_PointSize 即像素尺寸
        gl_PointSize = aSize;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uFade;
      void main() {
        // 圆形光点：内核 + 柔和光晕，保证「看得出是独立光点」
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.02, d);
        float halo = pow(smoothstep(0.5, 0.0, d), 3.2);
        // 控制总亮度，避免 4000+ 粒子叠加后整片糊成白团
        float a = (core * 0.5 + halo * 0.75) * vAlpha * uFade;
        gl_FragColor = vec4(vColor, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  const points = new THREE.Points(geometry, material)
  scene.add(points)

}

/** 逐帧按进度重算粒子位置 */
function updatePositions() {
  if (!pd) return
  const { converge, disperse } = state
  const positions = pd.pos
  const dispEased = disperse * disperse // 先慢后快，散开不突兀

  for (let i = 0; i < N_TOTAL; i++) {
    // 个体延迟：整体进度前 25% 用来错开入场
    // 个体延迟铺开到 40% 进度：粒子分批进场，聚拢时有层次而不是一堵墙
    const d = pd.delay[i] * 0.4
    const p = clamp01((converge - d) / (1 - 0.4))

    const a = pd.startA[i] + pd.deltaA[i] * p
    const r = pd.startR[i] + (pd.endR[i] - pd.startR[i]) * p

    let x = Math.cos(a) * r
    let y = Math.sin(a) * r

    if (disperse > 0) {
      x += pd.dx[i] * pd.dist[i] * dispEased
      y += pd.dy[i] * pd.dist[i] * dispEased
    }

    const i3 = i * 3
    positions[i3] = x
    positions[i3 + 1] = y
    positions[i3 + 2] = 0
  }

  geometry.attributes.position.needsUpdate = true
  material.uniforms.uFade.value = state.fade
}

function frame() {
  updatePositions()
  renderer.render(scene, camera)
  rafId = requestAnimationFrame(frame)
}

/** 时间轴：严格按「汇聚 → 站名 → 停留 2s → 四散 → 遮罩淡出」推进 */
function buildTimeline() {
  const title = titleRef.value
  const root = rootRef.value
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // 无动画偏好时压缩成一次快速淡出，不做长时间遮挡
  if (reduced) {
    tl = gsap.timeline({ onComplete: finish })
    tl.to(state, { converge: 1, duration: 0.8, ease: 'power2.out' })
    tl.to(root, { opacity: 0, duration: 0.5, delay: 0.6 })
    return
  }

  tl = gsap.timeline({ onComplete: finish })

  // 1) 0 → 2.9s：螺旋汇聚 → 红十字定型
  tl.to(state, { converge: 1, duration: 2.9, ease: 'power2.inOut' }, 0)

  // 2) 2.9 → 4.3s：十字定格后，站名在 logo 正下方缓慢淡入（带一点点上浮）
  tl.fromTo(
    title,
    { opacity: 0, y: 16 },
    { opacity: 1, y: 0, duration: 1.4, ease: 'power2.out' },
    2.9
  )

  // 3) 4.3 → 6.3s：停留 2 秒（红十字 + 站名）
  tl.to({}, { duration: 2 }, 4.3)

  // 4) 6.3 → 7.3s：打散粒子、进入首页，整段只给 1 秒
  //    粒子优雅四散（不是爆炸），同时淡出，遮罩一起平滑淡掉
  tl.to(state, { disperse: 1, duration: 0.85, ease: 'power2.inOut' }, 6.3)
  tl.to(title, { opacity: 0, duration: 0.5, ease: 'power1.in' }, 6.3)
  tl.to(state, { fade: 0, duration: 0.9, ease: 'power2.in' }, 6.35)
  tl.to(root, { opacity: 0, duration: 1, ease: 'power2.inOut' }, 6.3)
}

/** 收尾：无论正常播完还是点「跳过」，都走这里 */
function finish() {
  if (finished) return
  finished = true

  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
  disposeWebGL()

  document.body.classList.remove('anim-locked')
  if (prevOverflow !== undefined) document.body.style.overflow = prevOverflow

  emit('done')
}

function disposeWebGL() {
  try {
    geometry?.dispose()
    material?.dispose()
    renderer?.dispose()
    renderer?.forceContextLoss?.()
  } catch {
    /* 忽略卸载期的异常 */
  }
}

/** 跳过：直接结束整套开屏 */
function skip() {
  if (finished) return
  tl?.kill()
  tl = null
  finish()
}

function onResize() {
  if (!renderer || !camera) return
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setSize(w, h, false)
  camera.left = -w / 2
  camera.right = w / 2
  camera.top = h / 2
  camera.bottom = -h / 2
  camera.updateProjectionMatrix()
}

onMounted(async () => {
  // 先锁滚动，防止开屏期间滚到底层页面
  prevOverflow = document.body.style.overflow
  document.body.classList.add('anim-locked')

  try {
    // 动态引入，保证 Three.js / GSAP 不进 SSR 包
    const threeMod: any = await import('three')
    THREE = threeMod.default ?? threeMod
    const gsapMod: any = await import('gsap')
    gsap = gsapMod.gsap ?? gsapMod.default

    initScene()
    buildParticles()
    frame()
    buildTimeline()

    window.addEventListener('resize', onResize)
  } catch (err) {
    // WebGL 不可用（老显卡 / 远程桌面 / 部分无头环境）时不能让遮罩一直挡着页面
    console.warn('[splash] 开屏动画初始化失败，已自动跳过：', err)
    skip()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
  disposeWebGL()
  tl?.kill()
  tl = null
  document.body.classList.remove('anim-locked')
})
</script>
