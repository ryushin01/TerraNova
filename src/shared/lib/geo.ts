// 위도·경도와 3차원 좌표를 오가고 거리를 재는 지리 계산 모음입니다.
// 지구본 위에 표식을 놓거나(위도·경도 → 3D 좌표), 클릭한 곳이 어디인지 알아낼 때(3D 좌표 → 위도·경도) 씁니다.

/** 위도(lat, 남북 −90~90)와 경도(lon, 동서 −180~180). 단위는 도 */
export interface LatLon {
  lat: number
  lon: number
}

/** 3차원 좌표 [x, y, z]. 길이가 정해진 배열 타입(튜플)입니다 */
export type Vec3 = [number, number, number]

/** 지구 평균 반지름(km) */
const EARTH_RADIUS_KM = 6371
/** 지구의 육지 면적(km²). 침수 면적의 비율을 구할 때 씁니다 */
export const EARTH_LAND_AREA_KM2 = 148_940_000

/** 도 → 라디안 변환 계수. 삼각함수(Math.sin 등)는 라디안을 받습니다 */
const DEG = Math.PI / 180

/**
 * 위도·경도를 구 위의 3D 좌표로 바꿉니다.
 * three.js의 구(SphereGeometry)가 텍스처를 입히는 방식(u = 0이 경도 −180도, v = 0이 북극)과 똑같이 맞춰야
 * 지도 그림 위의 도시와 표식의 자리가 일치합니다. y축이 북극 방향입니다.
 * `{ lat, lon }: LatLon`은 구조 분해: 받은 객체에서 lat, lon을 바로 꺼내 씁니다.
 */
export function latLonToVector3({ lat, lon }: LatLon, radius = 1): Vec3 {
  // phi: 경도를 0~360도로 옮긴 각(가로로 도는 각)
  const phi = (lon + 180) * DEG
  // theta: 북극에서 내려온 각(북극 0, 적도 90, 남극 180)
  const theta = (90 - lat) * DEG
  return [
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta),
  ]
}

/** latLonToVector3의 반대: 3D 좌표가 가리키는 위도·경도를 구합니다(지구본을 클릭한 지점 찾기) */
export function vector3ToLatLon([x, y, z]: Vec3): LatLon {
  // 원점에서의 거리(반지름). Math.hypot은 √(x²+y²+z²)
  const r = Math.hypot(x, y, z)
  // acos는 −1~1만 받는데 계산 오차로 1.0000001이 나올 수 있어 min/max로 범위를 잘라 줍니다(안 그러면 NaN)
  const lat = 90 - Math.acos(Math.min(1, Math.max(-1, y / r))) / DEG
  // atan2(z, −x)는 가로 방향의 각을 −180~180도로 돌려줍니다
  let lon = Math.atan2(z, -x) / DEG - 180
  if (lon < -180) lon += 360
  return { lat, lon }
}

/** 두 지점 사이의 대권 거리(km): 구 표면을 따라 가는 가장 짧은 길. 하버사인(haversine) 공식입니다 */
export function distanceKm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * DEG
  const dLon = (b.lon - a.lon) * DEG
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLon / 2) ** 2
  // Math.min(1, …)은 위와 같은 까닭(계산 오차로 asin 범위를 넘지 않게)
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** 거리(km)를 지구 중심에서 본 각(라디안)으로. 구 위에서 "반지름 500km짜리 원"을 그릴 때 씁니다 */
export function kmToRadians(km: number): number {
  return km / EARTH_RADIUS_KM
}
