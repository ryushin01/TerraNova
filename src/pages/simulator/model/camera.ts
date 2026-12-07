// 카메라를 지구 둘레로 돌리고 당기는 계산입니다(버튼·키보드 조작용).

import { Spherical, Vector3 } from 'three'
import type { Vec3 } from '@/shared/lib'

/**
 * 카메라 조작 손잡이. 3D 장면(GlobeScene)이 만들어서 바깥(조작 버튼)에 건네줍니다.
 * rotate(가로 각, 세로 각), zoom(배율: 1보다 작으면 가까이), focus(그 방향을 정면으로)
 */
export interface CameraApi {
  rotate: (dTheta: number, dPhi: number) => void
  zoom: (factor: number) => void
  focus: (direction: Vec3) => void
}

/** 카메라가 지구 중심에서 떨어질 수 있는 거리의 범위(지구 반지름이 1). 1.35보다 가까우면 지표를 뚫고 들어갑니다 */
export const MIN_DISTANCE = 1.35
export const MAX_DISTANCE = 7

/**
 * 카메라 위치를 구면 좌표로 바꿔 돌리거나 당긴 "새 위치"를 돌려줍니다(원래 위치는 고치지 않음).
 * 구면 좌표: 반지름(radius), 가로 각(theta), 북극에서 내려온 각(phi). 지구 둘레를 도는 움직임은 이 좌표에서 덧셈 한 번입니다
 */
export function orbitPosition(
  position: Vec3,
  dTheta: number,
  dPhi: number,
  zoom = 1,
): Vec3 {
  // [x, y, z] 배열을 Vector3로 만들 때 ...로 펼쳐 인자 세 개로 넘깁니다
  const s = new Spherical().setFromVector3(new Vector3(...position))
  s.theta += dTheta
  // phi를 0.15 ~ π−0.15로 제한: 극점 바로 위에 서면 "위쪽"이 정해지지 않아 화면이 뒤집히므로 조금 못 미치게 합니다
  s.phi = Math.min(Math.PI - 0.15, Math.max(0.15, s.phi + dPhi))
  // 거리도 허용 범위 안으로
  s.radius = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, s.radius * zoom))
  const v = new Vector3().setFromSpherical(s)
  return [v.x, v.y, v.z]
}
