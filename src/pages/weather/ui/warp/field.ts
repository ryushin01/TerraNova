/**
 * 광속 이동의 빛줄기입니다. Original Universe의 우주 지도와 같은 장면이라, 두 사이트를 오갈 때 이어져 보입니다. 정지에서 빨라졌다가(0.96초) 고르게 달리고, 도착하면 느려지며 걷힙니다(1.25초).
 * 원본(agmedia.hr)의 분홍·보라는 유신의 결정(2026-12-28)대로 푸른 계열로 바꿨습니다.
 */

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))

/** 씨앗이 같으면 늘 같은 차례로 나오는 난수(mulberry32) */
function seededRandom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 시간(밀리초): 덮기, 장면 바꾸기, 걷기 시작, 걷히는 데 걸리는 시간 */
export const WARP = { cover: 960, swap: 1040, reveal: 1480, arrive: 1250 }
const RAMP = 0.96
const IDLE = 0.03
const CRUISE = 0.95

/** 빛줄기 색 넷: 파랑, 하늘, 흰색, 연한 남색 */
const TINTS = [
  [79, 156, 249],
  [170, 214, 255],
  [235, 240, 250],
  [182, 196, 236],
] as const

const smooth = (x: number) => x * x * (3 - 2 * x)

/** 출발부터 t초까지 나아간 길이 */
export function travelled(t: number): number {
  const u = clamp(t / RAMP, 0, 1)
  return (
    IDLE * t +
    (CRUISE - IDLE) * (RAMP * u ** 3 * (1 - 0.5 * u) + Math.max(0, t - RAMP))
  )
}
export const speedAt = (t: number) =>
  IDLE + (CRUISE - IDLE) * smooth(clamp(t / RAMP, 0, 1))

interface Ray {
  x: number
  y: number
  phase: number
  far: number
  tint: number
  size: number
  flux: number
  exposure: number
}

/** 빛줄기 하나의 밝기 무늬를 미리 구워 둠: 머리 쪽이 밝고 양 끝이 옅음 */
function bake(tint: readonly number[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  const w = (canvas.width = 240)
  const h = (canvas.height = 40)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const image = context.createImageData(w, h)
  for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w
    const d = (u - 0.61) / (u < 0.61 ? 0.56 : 0.35)
    const shutter =
      Math.exp(-2.2 * d * d) *
      smooth(clamp(u * 8, 0, 1)) *
      smooth(clamp((1 - u) * 7, 0, 1))
    const scatter =
      Math.exp(-9 * (u - 0.56) ** 2) *
      smooth(clamp(u * 6, 0, 1)) *
      smooth(clamp((1 - u) * 6, 0, 1))
    for (let y = 0; y < h; y++) {
      const q = (((y + 0.5) / h - 0.5) / (0.8 + 0.32 * u)) ** 2
      const core = shutter * Math.exp(-350 * q)
      const halo =
        scatter * (0.25 * Math.exp(-43 * q) + 0.07 * Math.exp(-14 * q))
      const i = (y * w + x) * 4
      for (let k = 0; k < 3; k++)
        image.data[i + k] = tint[k] + (255 - tint[k]) * 0.67 * core
      image.data[i + 3] = 255 * (0.84 * core + halo)
    }
  }
  context.putImageData(image, 0, 0)
  return canvas
}

/** 화면에 빛줄기를 그리기 시작하고, 걷기·멈춤을 돌려줌 */
export function startField(canvas: HTMLCanvasElement, ahead = 0) {
  const context = canvas.getContext('2d')
  const plates = TINTS.map(bake)
  const width = canvas.clientWidth || window.innerWidth
  const height = canvas.clientHeight || window.innerHeight
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = width * ratio
  canvas.height = height * ratio
  const cx = width / 2
  const cy = height / 2
  const random = seededRandom(104729)
  const density = clamp(width / 1280, 0.45, 1)
  const scale = clamp(Math.sqrt((width * height) / 1540000), 0.65, 1)
  const rays: Ray[] = []
  // 네 겹: 먼 점부터 가까이 스치는 긴 줄까지. 가까울수록 길고 밝음
  const LAYERS = [
    { count: 310, bias: 6.5, size: 1.34, flux: 0.58, exposure: 0.005 },
    { count: 150, bias: 1.3, size: 1.17, flux: 0.59, exposure: 0.046 },
    { count: 100, bias: 0.28, size: 1.5, flux: 0.75, exposure: 0.138 },
    { count: 54, bias: 0, size: 1.85, flux: 0.93, exposure: 0.242 },
  ]
  LAYERS.forEach((layer, k) => {
    for (let i = 0; i < layer.count * density; i++) {
      const angle = random() * Math.PI * 2
      const r =
        k === 0
          ? i % 3 === 0
            ? 0.68 * random() ** 1.09
            : 1.88 * Math.sqrt(random())
          : 1.36 * random() ** 0.68
      const roll = random()
      const light = random() ** 1.8
      const wide = 1 + layer.bias / 1.65
      rays.push({
        x: Math.cos(angle) * r * cx * wide,
        y: Math.sin(angle) * r * cy * wide,
        phase: random(),
        far: 1.65 + layer.bias,
        tint: roll < 0.19 ? 0 : roll < 0.48 ? 1 : roll < 0.88 ? 2 : 3,
        size: layer.size * (0.82 + 0.45 * light) * scale,
        flux: layer.flux * (0.51 + 0.65 * light),
        exposure: layer.exposure * (0.81 + 0.4 * random()),
      })
    }
  })
  /** 가장 빠를 때만 앞을 스치는 줄 */
  const close = Array.from({ length: Math.ceil(162 * density) }, (_, i) => {
    const angle = Math.PI * 2 * (i * 0.618033989 + 0.009 * random())
    const r = 0.055 + 0.32 * random() ** 1.25
    const light = random() ** 2
    const roll = random()
    return {
      x: cx * Math.cos(angle) * r,
      y: cy * Math.sin(angle) * r,
      phase: random(),
      tint: roll < 0.32 ? 0 : roll < 0.63 ? 1 : roll < 0.92 ? 2 : 3,
      size: scale * (0.64 + 1.74 * light),
      flux: 0.23 + 0.65 * light,
      exposure: 0.13 + 0.29 * random(),
    }
  })

  const began = performance.now() - ahead * 1000
  let brake: number | undefined
  let frame = 0

  const streak = (
    ray: { x: number; y: number; tint: number },
    from: number,
    length: number,
    thick: number,
    alpha: number,
  ) => {
    if (!context || alpha < 0.004) return
    const r = Math.hypot(ray.x, ray.y) || 1
    context.setTransform(
      (ray.x / r) * ratio,
      (ray.y / r) * ratio,
      (-ray.y / r) * ratio,
      (ray.x / r) * ratio,
      cx * ratio,
      cy * ratio,
    )
    context.globalAlpha = Math.min(1, alpha)
    context.drawImage(plates[ray.tint], from, -thick / 2, length, thick)
  }

  const draw = () => {
    if (!context) return
    const now = performance.now()
    const running = ((brake ?? now) - began) / 1000
    const braking = brake === undefined ? 0 : (now - brake) / WARP.arrive
    const v = clamp(braking, 0, 1)
    const top = speedAt(running)
    const speed = top * (1 - v) ** 3 * (1 + 3 * v)
    const coast = v * (1 - v * v * (2 - v * (2 - 0.6 * v)))
    const distance = travelled(running) + (top * WARP.arrive * coast) / 1000
    const level = smooth(clamp((speed / CRUISE - 0.12) / 0.88, 0, 1))
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalAlpha = 1
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.globalCompositeOperation = 'lighter'
    for (const ray of rays) {
      const phase = (ray.phase + distance) % 1
      const z = ray.far - 1.61 * phase
      const near = ray.far < 3
      // 빛줄기 길이 = 셔터가 열린 동안 나아간 길이
      const back = Math.min(
        phase * 1.61,
        speed * ray.exposure * (near ? 1.66 : 1),
      )
      const r = Math.hypot(ray.x, ray.y)
      const head = r / z
      const length = head - r / (z + back)
      if (head - length > Math.hypot(cx, cy) + 40) continue
      const approach = clamp(1.44 - z, 0, 1)
      const blur = clamp(length / (0.34 * Math.max(cx, cy)), 0, 1)
      const size = ray.size * (0.83 + 0.45 * approach + 0.66 * blur * blur)
      const thick = size * 10 * (1 - 0.17 * level + 0.18 * (near ? level : 0))
      const long = Math.sqrt(length * length + size * size * 8.6)
      const edge =
        smooth(clamp(phase * (near ? 7 : 5), 0, 1)) *
        smooth(clamp((1 - phase) * (near ? 14 : 5), 0, 1))
      streak(
        ray,
        head - 0.61 * long - 0.39 * length,
        long,
        thick,
        ray.flux *
          edge *
          (0.92 + 0.19 * approach) *
          (1 - 0.29 * blur) *
          (1 + 0.25 * (near ? level : 0)),
      )
    }
    if (level > 0)
      for (const ray of close) {
        const p = (ray.phase + 2 * distance) % 1
        const a = 1.04 - p
        const b = a + Math.min(p, speed * ray.exposure)
        const r = Math.hypot(ray.x, ray.y)
        const head = r / Math.sqrt(a * a + 0.009)
        const tail = r / Math.sqrt(b * b + 0.009)
        const length = head - tail
        const edge = clamp(length / (0.76 * Math.max(cx, cy)), 0, 1)
        const focus = smooth(clamp((p - 0.27) / 0.69, 0, 1))
        const weight =
          level *
          ray.flux *
          smooth(clamp(p * 3.6, 0, 1)) *
          smooth(clamp((1 - p) * 5.5, 0, 1))
        const thick = (0.57 + focus * 0.85 + edge * 1.25) * ray.size * 7.5
        if (ray.flux > 0.61)
          streak(
            { ...ray, tint: 0 },
            tail - length * 0.1,
            length * 1.18,
            thick * 5.4,
            weight * (0.075 + 0.105 * focus),
          )
        streak(
          ray,
          tail,
          length,
          thick,
          weight * (0.55 + 0.45 * focus) * (1 - 0.5 * edge),
        )
      }
    if (v < 1) frame = requestAnimationFrame(draw)
  }
  draw()
  return {
    /** 도착: 느려지며 걷힘 */
    brake: () => (brake ??= performance.now()),
    stop: () => cancelAnimationFrame(frame),
  }
}
