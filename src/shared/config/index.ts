// 앱 전체가 함께 쓰는 고정 값(주소, 텍스처 경로, 고도 패치 목록)을 모아 둔 파일입니다.
// FSD(Feature-Sliced Design)에서 shared/config는 "어느 화면에서나 쓰는 설정"의 자리입니다.
// 값을 한곳에 모으면 경로가 바뀌어도 여기만 고치면 됩니다.

/**
 * 배포 경로 접두사. Vite가 빌드할 때 넣어 주는 값으로, 로컬에서는 '/', GitHub Pages에서는 '/TerraNova/'입니다.
 * public 폴더의 파일 주소를 만들 때 반드시 앞에 붙여야 하위 경로 배포에서도 파일을 찾습니다.
 */
const BASE = import.meta.env.BASE_URL

/**
 * 실제 서비스 주소. 검색 엔진에 알리는 대표 주소(canonical)와 공유 미리보기(Open Graph)에 씁니다.
 * 이 둘은 상대 경로를 쓸 수 없어(메신저가 주소를 그대로 읽음) 전체 주소를 적어 둡니다.
 */
export const SITE_URL = 'https://ryushin01.github.io/TerraNova/'

/**
 * 형제 프로젝트 Original Universe의 우주 지도. 같은 주소(ryushin01.github.io) 아래라 경로만 적습니다.
 * from=earth를 보고 우주 지도가 지구 가까이에서 도착 장면을 보입니다.
 */
export const COSMOS = '/Original_Universe/cosmos/'
export const COSMOS_PATH = `${COSMOS}?from=earth`

/**
 * RSS 피드 주소. 피드 파일은 빌드 때 scripts/vite-feed.ts가 만듭니다.
 * 백틱 문자열(템플릿 리터럴)의 ${ } 안에는 변수나 식을 넣을 수 있습니다.
 */
export const FEED_URL = `${SITE_URL}feed.xml`

/**
 * 링크를 메신저·SNS에 붙였을 때 보이는 미리보기 이미지(1200×630).
 * 끝의 `as const`는 "이 객체의 값은 바뀌지 않는다"고 타입스크립트에 알려, width가 number가 아니라 정확히 1200으로 추론되게 합니다.
 */
export const OG_IMAGE = {
  url: `${SITE_URL}og-image.jpg`,
  width: 1200,
  height: 630,
  alt: '구름 낀 하늘을 담은 둥근 창 로고와 TerraNova, 지구 환경·재해 대응 시뮬레이터 문구',
} as const

/**
 * public/textures 폴더에 있는 지구 텍스처(구에 입히는 그림) 경로.
 * albedo는 낮의 지표 색, lights는 밤의 도시 불빛, clouds는 구름, elevation은 고도(높낮이) 자료입니다.
 */
export const TEXTURES = {
  albedo: `${BASE}textures/earth-albedo.webp`,
  lights: `${BASE}textures/earth-lights.webp`,
  clouds: `${BASE}textures/earth-clouds.webp`,
  /** R: −50~205m(1m 단위), G: 전체 고도·수심(제곱근 척도), B: 육지 마스크 */
  elevation: `${BASE}textures/earth-elevation.webp`,
  /** 512×256 Uint8 육지 고도: 0 바다, 1~254 (값 − 51)m, 255 204m 이상 */
  /**
   * (바로 위 elevation 설명 참고) landGrid는 그림이 아니라 숫자 배열 파일입니다.
   * 침수 면적을 계산할 때 512×256칸의 육지 고도를 읽습니다(api/loadFloodCurve.ts).
   */
  landGrid: `${BASE}textures/land-elevation-512x256.u8`,
} as const

/**
 * '오늘의 지구' 자료 주소. 배포할 때 scripts/fetch-today.ts가 USGS(지진)와 NOAA(지자기 Kp) 자료를 받아 이 파일로 저장합니다.
 * 방문자의 브라우저는 외부 API를 직접 부르지 않고 사이트 안의 이 파일만 읽습니다.
 * 그래서 서비스 워커가 미리 받아 둘 수 있고, 오프라인에서도 마지막 자료가 보입니다.
 */
export const TODAY_DATA = `${BASE}data/today.json`

/** 고해상도 고도 패치 한 장의 정보. interface는 "이런 모양의 객체"라는 약속(타입)입니다. */
export interface DetailPatch {
  id: string
  /** 회색조 ETOPO1 1분 고도: −50~205m (값 − 50), 첫 줄이 북쪽·첫 칸이 서쪽 */
  url: string
  /** 덮는 범위 (도, 픽셀 가장자리) */
  bounds: { west: number; east: number; south: number; north: number }
}

/**
 * 1분 격자(1/60도 간격) 자료가 덮는 범위를 계산합니다.
 * 격자점은 픽셀의 한가운데에 있으므로, 그림의 가장자리는 격자 범위보다 사방으로 반 칸(1/120도)씩 넓습니다.
 * 이 반 칸을 빼먹으면 패치가 지도 위에서 살짝 어긋나 보입니다.
 * 화살표 함수가 ({ ... })를 돌려주는 모양: 중괄호를 소괄호로 감싸야 "함수 몸통"이 아니라 "객체"로 읽힙니다.
 */
const minuteGrid = (
  south: number,
  north: number,
  west: number,
  east: number,
) => ({
  west: west - 1 / 120,
  east: east + 1 / 120,
  south: south - 1 / 120,
  north: north + 1 / 120,
})

/**
 * 고해상도 고도 패치 목록. 전 세계 고도보다 10배 촘촘한 1분 격자(약 1.8km)입니다.
 *
 * 왜 필요한가: 해수면이 오를 때 낮은 해안이 잠기는 모습을 세밀하게 그리려면 전 세계 자료만으로는 거칩니다.
 * 그래서 침수에 취약한 곳(서해안 간척지·한강·낙동강 하구, 도쿄만, 네덜란드, 큰 삼각주들, 자카르타, 플로리다 남부)만 따로 촘촘한 자료를 둡니다.
 *
 * 주의(성능 한도): 패치 하나가 지구 셰이더의 텍스처 하나를 차지합니다. WebGL2가 보장하는 최소 텍스처 수가 16개라
 * 기본 텍스처 + 패치 합이 16을 넘으면 일부 기기에서 지구가 그려지지 않습니다(lib/detailPatches.test.ts가 지킴).
 * 셰이더 입력 이름(uDetail0, uDetail1 …)은 이 배열의 순서대로 만들어지므로 순서도 의미가 있습니다(lib/shaders.ts).
 * `readonly DetailPatch[]`는 "읽기만 하는 배열"이라는 뜻으로, 실수로 push하는 코드를 막습니다.
 */
export const DETAIL_PATCHES: readonly DetailPatch[] = [
  {
    id: 'korea',
    url: `${BASE}textures/korea-elevation.webp`,
    bounds: minuteGrid(33, 43, 124, 131),
  },
  {
    id: 'tokyo-bay',
    url: `${BASE}textures/tokyo-bay-elevation.webp`,
    bounds: minuteGrid(34.8, 36.5, 139.2, 141),
  },
  {
    id: 'netherlands',
    url: `${BASE}textures/netherlands-elevation.webp`,
    bounds: minuteGrid(50.7, 53.8, 2.5, 7.5),
  },
  {
    // 갠지스·브라마푸트라(벵골) 삼각주: 방글라데시와 콜카타, 순다르반스, 실렛 저지대
    id: 'bengal-delta',
    url: `${BASE}textures/bengal-delta-elevation.webp`,
    bounds: minuteGrid(20.4, 25.4, 87, 92.8),
  },
  {
    // 메콩 삼각주: 호찌민, 까마우 반도, 프놈펜까지의 범람원
    id: 'mekong-delta',
    url: `${BASE}textures/mekong-delta-elevation.webp`,
    bounds: minuteGrid(8.2, 12, 104.2, 107.4),
  },
  {
    // 차오프라야 삼각주: 방콕, 타이만 북쪽 끝
    id: 'chao-phraya',
    url: `${BASE}textures/chao-phraya-elevation.webp`,
    bounds: minuteGrid(12.9, 14.9, 99.6, 101.3),
  },
  {
    // 창장(양쯔강) 삼각주: 상하이, 충밍섬, 항저우만, 저우산 군도
    id: 'yangtze-delta',
    url: `${BASE}textures/yangtze-delta-elevation.webp`,
    bounds: minuteGrid(29.8, 32.6, 119.6, 122.6),
  },
  {
    // 주장 삼각주: 광저우, 홍콩, 마카오
    id: 'pearl-river-delta',
    url: `${BASE}textures/pearl-river-delta-elevation.webp`,
    bounds: minuteGrid(21.6, 23.6, 112.4, 114.6),
  },
  {
    // 나일 삼각주: 알렉산드리아에서 포트사이드까지
    id: 'nile-delta',
    url: `${BASE}textures/nile-delta-elevation.webp`,
    bounds: minuteGrid(29.9, 31.9, 29.3, 32.7),
  },
  {
    // 자카르타와 브카시·탕그랑 해안 저지대 (지반 침하)
    id: 'jakarta',
    url: `${BASE}textures/jakarta-elevation.webp`,
    bounds: minuteGrid(-6.7, -5.8, 106.3, 107.6),
  },
  {
    // 플로리다 남부: 마이애미, 에버글레이즈, 플로리다 키스
    id: 'south-florida',
    url: `${BASE}textures/south-florida-elevation.webp`,
    bounds: minuteGrid(24.4, 27, -82, -79.8),
  },
]

/**
 * 작은 화면용 1024px 텍스처. 모바일에서 내려받는 양과 GPU에 올리는 시간을 줄입니다.
 * 구름은 원래 작아서 같은 파일을 그대로 씁니다.
 */
export const TEXTURES_SMALL = {
  albedo: `${BASE}textures/earth-albedo-1024.webp`,
  lights: `${BASE}textures/earth-lights-1024.webp`,
  clouds: TEXTURES.clouds,
  elevation: `${BASE}textures/earth-elevation-1024.webp`,
} as const

/**
 * 큰 화면용 4K 지표 색. 지금 2K 사진의 색에 4K 사진의 고운 결만 더한 것(scripts/build-albedo-4k.mjs)이라 색감은 2K와 같습니다.
 * 지구가 보인 뒤에 받아 바꿔 끼우므로 첫 화면을 늦추지 않고, 받지 못하면 2K로 남습니다
 */
export const ALBEDO_LARGE = `${BASE}textures/earth-albedo-4096.webp`

/** 큰 화면용 4K 구름(회색 R 채널, scripts/build-clouds.mjs). 4K 지표와 함께 받아 구름 층과 구름 그림자를 바꿔 끼웁니다 */
export const CLOUDS_LARGE = `${BASE}textures/earth-clouds-4096.webp`

/**
 * 하늘 자료. 지구가 보인 뒤 따로 받으므로 첫 화면을 늦추지 않습니다.
 * stars: 6.5등급까지의 실제 별 8,404개(예일 밝은 별 목록, 별 하나 6바이트, scripts/build-stars.mjs)
 * moon: 달 표면(512×256)
 */
export const SKY_FILES = {
  stars: `${BASE}textures/stars-bsc5.bin`,
  moon: `${BASE}textures/moon-512.webp`,
} as const

/** 기기 메모리(GB). 크롬 계열에만 있고 나머지 브라우저는 undefined */
function deviceMemory(): number | undefined {
  // deviceMemory는 표준 Navigator 타입에 없어, in으로 있는지 확인해 좁힌 뒤 숫자인지 봅니다(as 단언 없이)
  if (!('deviceMemory' in navigator)) return undefined
  return typeof navigator.deviceMemory === 'number'
    ? navigator.deviceMemory
    : undefined
}

/** 작은 텍스처를 쓸지 정합니다: 화면이 좁거나(767px 이하) 기기 메모리가 2GB 이하일 때. */
export function prefersSmallTextures(): boolean {
  // 사전 렌더링(서버)에는 window가 없으므로 먼저 확인합니다. typeof는 선언되지 않은 이름에도 오류 없이 쓸 수 있습니다
  if (typeof window === 'undefined') return false
  const memory = deviceMemory()
  return (
    window.matchMedia('(max-width: 767px)').matches ||
    (memory !== undefined && memory <= 2)
  )
}

/**
 * 4K 지표를 받을지 정합니다: 넓은 화면(1280px 이상)이고, 메모리가 4GB 이상(모르는 브라우저는 허용)이며, 데이터 절약을 켜지 않았을 때.
 * 4K는 GPU 메모리를 약 43MB(밉맵 포함) 쓰고 436KB를 더 받으므로 모바일·저사양에는 주지 않습니다
 */
export function prefersLargeTextures(): boolean {
  if (typeof window === 'undefined') return false
  const memory = deviceMemory()
  // connection.saveData도 표준 타입에 없어 같은 방식으로 좁혀 읽음
  const connection = 'connection' in navigator ? navigator.connection : null
  const saveData =
    typeof connection === 'object' &&
    connection !== null &&
    'saveData' in connection &&
    connection.saveData === true
  return (
    window.matchMedia('(min-width: 1280px)').matches &&
    (memory === undefined || memory >= 4) &&
    !saveData
  )
}

/** 육지 고도 격자(landGrid)의 가로·세로 칸 수 */
export const LAND_GRID_SIZE = { width: 512, height: 256 } as const
