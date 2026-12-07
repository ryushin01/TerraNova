// 지구·구름·대기를 그리는 셰이더(GLSL)입니다.
//
// 셰이더란: GPU에서 도는 작은 프로그램. 두 종류가 짝을 이룹니다.
// - 버텍스 셰이더: 도형의 꼭짓점마다 한 번 돌아 "화면의 어디에 찍힐지"를 정합니다.
// - 프래그먼트 셰이더: 화면의 픽셀마다 한 번 돌아 "무슨 색일지"를 정합니다. 지구의 모든 표현(낮밤, 침수, 눈, 화산재 등)이 여기서 만들어집니다.
// 값을 넘기는 통로:
// - uniform: 자바스크립트가 프레임마다 넣어 주는 값(태양 방향 uSun, 해수면 uSeaLevel 등). 모든 픽셀이 같은 값을 봅니다.
// - varying: 버텍스 셰이더가 계산해 프래그먼트 셰이더로 넘기는 값(픽셀마다 부드럽게 이어짐). 예: vUv(텍스처 좌표), vNormalW(표면의 바깥 방향)
// - sampler2D: 텍스처(그림). texture2D(그림, 좌표)로 색을 읽습니다.
//
// 이 파일의 문자열은 그대로 GPU로 가는 프로그램입니다. 백틱 앞의 glsl 표시는 편집기가 문법 색을 입히게 하는 꼬리표일 뿐입니다.
// ${MAX_WAVES}처럼 자바스크립트 값을 끼워 넣어, 배열 길이가 모델(model/planet.ts)과 반드시 같게 합니다.
// 주의: 템플릿 문자열 "안"에 쓴 한글은 주석이라도 코드(문자열)의 일부라 번들에 실리고 화면 글꼴 수집에도 들어갑니다.
// 그래서 긴 설명은 문자열 밖의 자바스크립트 주석에 씁니다.

import {
  MAX_ASHES,
  MAX_DROUGHTS,
  MAX_FIRES,
  MAX_STORMS,
  MAX_WAVES,
} from '../model/planet'
import { DETAIL_PATCHES } from '@/shared/config'

// 고해상도 고도 패치마다 텍스처 입력(샘플러)을 하나씩 선언하는 GLSL 줄을 만들어 냅니다(uDetail0, uDetail1, …).
// 배열 하나로 선언하지 않는 까닭: GLSL ES 3.0은 샘플러 배열을 반복문 변수로 고를 수 없습니다. 그래서 패치 수만큼 줄을 찍어 냅니다
const detailSamplers = DETAIL_PATCHES.map(
  (_, i) => `uniform sampler2D uDetail${i};`,
).join('\n')
// 패치마다 withDetail을 한 번씩 부르는 GLSL 줄을 만들어 냅니다.
// withDetail은 패치 밖 픽셀이면 텍스처를 읽지 않고 바로 돌아갑니다(대부분의 픽셀은 어느 패치에도 없으므로 비용이 거의 없음).
// 분기 안에서 텍스처를 읽으면 GPU가 "얼마나 축소된 그림을 쓸지"(밉맵)를 잘못 고를 수 있어,
// 필요한 변화율(dFdx·dFdy)을 분기 밖에서 미리 구해 textureGrad로 읽습니다
const applyDetails = DETAIL_PATCHES.map(
  (_, i) =>
    `  hLow = withDetail(hLow, uDetail${i}, uDetailRect[${i}], uDetailOn[${i}], uvDx, uvDy);`,
).join('\n')

/** 지구의 버텍스 셰이더: 꼭짓점마다 텍스처 좌표, 구 위의 방향, 바깥 방향(법선), 카메라를 보는 방향을 계산해 넘기고 화면 위치를 정합니다 */
export const earthVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNormalW;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vPos = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

/**
 * 지구의 프래그먼트 셰이더: 픽셀 하나의 색을 정합니다. 대략 이 순서로 겹쳐 그립니다.
 * 1) 지표 색(낮의 지구 사진)에서 시작 → 건조화·가뭄으로 초록을 누렇게
 * 2) 눈(계절 적설선과 고도), 해수면 상승으로 잠긴 땅(고도 텍스처와 고해상도 패치로 판정), 해빙
 * 3) 화산재 구름, 산불(탄 자리·불씨·연기)
 * 4) 빛: 태양 방향으로 낮과 밤을 나누고, 경계의 붉은 빛, 밤의 도시 불빛(잠긴 곳과 화산재 아래는 꺼짐)
 * 5) 태양 폭풍 오로라(지자기 극을 둘러싼 띠, 밤에만), 쓰나미 파면, 대기 가장자리의 푸른 빛
 * 경계를 자연스럽게 하려고 곳곳에 노이즈(무작위 무늬)를 섞습니다
 */
export const earthFragment = /* glsl */ `
#define MAX_WAVES ${MAX_WAVES}
#define MAX_ASHES ${MAX_ASHES}
#define MAX_FIRES ${MAX_FIRES}
#define MAX_DROUGHTS ${MAX_DROUGHTS}

uniform sampler2D uAlbedo;
uniform sampler2D uLights;
uniform sampler2D uElevation;
// 고해상도 고도 패치 (uDetailRect: 텍스처 좌표의 서·남·동·북, uDetailOn: 받았으면 1)
${detailSamplers}
uniform vec4 uDetailRect[${DETAIL_PATCHES.length}];
uniform float uDetailOn[${DETAIL_PATCHES.length}];
uniform vec3 uSun;
uniform float uSeaLevel;
uniform float uIceN;
uniform float uIceS;
uniform float uSnowN;
uniform float uSnowS;
uniform float uSnowAlt;
uniform float uArid;
uniform float uTime;
uniform vec4 uWaves[MAX_WAVES];
uniform float uWaveStrength[MAX_WAVES];
uniform vec4 uAsh[MAX_ASHES];
uniform float uAshAmount[MAX_ASHES];
uniform vec4 uFires[MAX_FIRES];
uniform vec2 uFireInfo[MAX_FIRES];
uniform vec4 uDroughts[MAX_DROUGHTS];
uniform float uDroughtAmount[MAX_DROUGHTS];
// 태양 폭풍 오로라 (x: 밝기, y: 띠가 내려오는 지자기 위도°) · 지자기 북극 방향
uniform vec2 uAurora;
uniform vec3 uMagPole;

varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNormalW;
varying vec3 vViewDir;

float fullHeight(float g) {
  g *= 255.0;
  if (g >= 128.0) { float t = (g - 128.0) / 127.0; return t * t * 8800.0; }
  float t = (127.0 - g) / 127.0;
  return -t * t * 11000.0;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// 부드러운 값 노이즈 (적설·해빙 경계를 자연스럽게)
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.3) * 0.3 + noise(p * 5.1) * 0.15;
}

// 패치 안이면 10배 촘촘한 고도로 침수를 판정 (가장자리는 바깥 고도와 부드럽게 섞음)
float withDetail(float h, sampler2D tex, vec4 rect, float on, vec2 uvDx, vec2 uvDy) {
  vec2 size = rect.zw - rect.xy;
  vec2 dUv = (vUv - rect.xy) / size;
  vec2 dIn = min(dUv, 1.0 - dUv);
  float w = on * smoothstep(0.0, 0.04, min(dIn.x, dIn.y));
  if (w <= 0.0) return h;
  float hDetail = max(textureGrad(tex, clamp(dUv, 0.0, 1.0), uvDx / size, uvDy / size).r * 255.0 - 50.0, 0.5);
  return mix(h, hDetail, w);
}

void main() {
  vec4 elev = texture2D(uElevation, vUv);
  float land = step(0.5, elev.b);
  // 해발 0m 미만 육지(간척지 등)는 기존 제방이 0.5m까지 지킨다고 봅니다
  float hLow = max(elev.r * 255.0 - 50.0, 0.5);
  // 고도 패치 (src/shared/config의 DETAIL_PATCHES)
  vec2 uvDx = dFdx(vUv);
  vec2 uvDy = dFdy(vUv);
${applyDetails}
  float h = fullHeight(elev.g);
  float lat = degrees(asin(clamp(vPos.y, -1.0, 1.0)));
  vec3 albedo = texture2D(uAlbedo, vUv).rgb;
  vec3 color = albedo;

  // 건조화: 기온이 오르면 중위도·저위도 초록 지대가 누렇게
  float green = clamp((albedo.g - max(albedo.r, albedo.b)) * 6.0, 0.0, 1.0);
  float belt = 1.0 - smoothstep(48.0, 66.0, abs(lat));
  vec3 dry = vec3(0.62, 0.5, 0.32) * (0.45 + dot(albedo, vec3(0.6)));
  color = mix(color, dry, land * green * belt * uArid * 0.85);

  // 가뭄 지역: 초록이 빠지고 땅이 갈라진 듯 누렇게
  for (int i = 0; i < MAX_DROUGHTS; i++) {
    if (uDroughtAmount[i] <= 0.0) continue;
    float d = acos(clamp(dot(vPos, uDroughts[i].xyz), -1.0, 1.0));
    float a = uDroughtAmount[i] * (1.0 - smoothstep(uDroughts[i].w * 0.6, uDroughts[i].w, d));
    vec3 parched = vec3(0.7, 0.56, 0.36) * (0.55 + dot(albedo, vec3(0.5)));
    color = mix(color, parched, land * a * (0.55 + 0.45 * green));
  }

  // 계절 적설과 만년설
  float n = fbm(vUv * vec2(160.0, 80.0));
  float snowN = smoothstep(uSnowN - 3.0, uSnowN + 3.0, lat + (n - 0.5) * 10.0);
  float snowS = 1.0 - smoothstep(uSnowS - 3.0, uSnowS + 3.0, lat - (n - 0.5) * 10.0);
  float snowAlt = smoothstep(uSnowAlt - 300.0, uSnowAlt + 500.0, h + (n - 0.5) * 900.0);
  float snow = land * clamp(max(max(snowN, snowS) * (0.55 + 0.35 * n), snowAlt * 0.9), 0.0, 1.0);
  color = mix(color, vec3(0.92, 0.95, 1.0), snow);

  // 해수면 상승 침수
  float flooded = land * (1.0 - smoothstep(uSeaLevel - 0.35, uSeaLevel + 0.35, hLow)) * step(hLow, 204.0);
  float depth = clamp((uSeaLevel - hLow) / 30.0, 0.0, 1.0);
  vec3 floodColor = mix(vec3(0.09, 0.42, 0.55), vec3(0.03, 0.16, 0.32), depth);
  color = mix(color, floodColor, flooded * 0.92);
  float front = flooded * (1.0 - flooded) * 4.0;
  color += vec3(0.0, 0.63, 1.0) * front * 0.6;
  float water = mix(1.0, flooded, land);

  // 해빙
  float iceN = smoothstep(uIceN - 1.5, uIceN + 1.5, lat + (n - 0.5) * 6.0);
  float iceS = 1.0 - smoothstep(uIceS - 1.5, uIceS + 1.5, lat - (n - 0.5) * 6.0);
  float ice = (1.0 - land) * max(iceN, iceS);
  color = mix(color, vec3(0.86, 0.92, 0.97), ice * 0.92);
  water *= 1.0 - ice;

  // 화산재
  float ashCover = 0.0;
  for (int i = 0; i < MAX_ASHES; i++) {
    if (uAshAmount[i] <= 0.0) continue;
    float d = acos(clamp(dot(vPos, uAsh[i].xyz), -1.0, 1.0));
    float a = uAshAmount[i] * (1.0 - smoothstep(uAsh[i].w * 0.45, uAsh[i].w, d));
    color = mix(color, vec3(0.3, 0.27, 0.25), a * 0.78);
    ashCover = max(ashCover, a);
  }

  // 산불: 탄 자리(낮)와 불씨(밤에 빛남), 연기
  float fireGlow = 0.0;
  for (int i = 0; i < MAX_FIRES; i++) {
    float intensity = uFireInfo[i].x;
    float scar = uFireInfo[i].y;
    if (intensity <= 0.0 && scar <= 0.0) continue;
    float d = acos(clamp(dot(vPos, uFires[i].xyz), -1.0, 1.0));
    float r = uFires[i].w;
    float inside = 1.0 - smoothstep(r * 0.55, r, d);
    float pattern = fbm(vUv * vec2(520.0, 260.0) + float(i) * 7.3);
    float burnt = land * inside * smoothstep(0.32, 0.5, pattern);
    float front = land * inside * smoothstep(0.5, 0.62, pattern) * (1.0 - smoothstep(0.62, 0.75, pattern));
    color = mix(color, vec3(0.1, 0.07, 0.05), burnt * max(scar, intensity) * 0.9);
    float flicker = 0.75 + 0.25 * sin(uTime * 8.0 + pattern * 60.0);
    fireGlow = max(fireGlow, (front + burnt * 0.35) * intensity * flicker);
    // 바람에 날리는 연기
    float smoke = (1.0 - smoothstep(r * 0.4, r * 2.2, d)) * intensity * smoothstep(0.35, 0.7, fbm(vUv * vec2(160.0, 80.0) + uTime * 0.03));
    color = mix(color, vec3(0.58, 0.52, 0.46), smoke * 0.7);
  }

  // 빛: 태양 방향으로 낮과 밤
  vec3 nrm = normalize(vNormalW);
  float ndl = dot(nrm, uSun);
  float day = smoothstep(-0.1, 0.2, ndl);
  vec3 lit = color * (0.035 + 1.1 * max(ndl, 0.0));
  vec3 halfV = normalize(uSun + vViewDir);
  lit += vec3(1.0, 0.94, 0.82) * pow(max(dot(nrm, halfV), 0.0), 900.0) * water * 0.5 * step(0.0, ndl);
  // 낮·밤 경계의 붉은 빛
  lit += vec3(0.9, 0.35, 0.1) * (1.0 - abs(ndl * 6.0)) * step(abs(ndl), 0.16) * 0.06;

  // 밤의 도시 불빛 (잠긴 곳과 화산재 아래는 꺼짐)
  vec3 lights = texture2D(uLights, vUv).rgb * (1.0 - flooded) * (1.0 - ashCover * 0.85);
  lit += lights * vec3(1.0, 0.72, 0.4) * (1.0 - day) * 1.3;

  // 산불 불빛 (낮에도 약하게, 밤에는 강하게)
  lit += vec3(1.0, 0.36, 0.06) * fireGlow * (0.9 + 1.6 * (1.0 - day));

  // 태양 폭풍 오로라: 지자기 극을 둘러싼 띠가 저위도까지 내려옴 (밤에만 보임).
  // 경계 바로 위에 밝은 초록 아치와 세로 광선, 극 쪽으로 옅은 분홍 빛이 퍼짐
  if (uAurora.x > 0.0) {
    float mlat = abs(degrees(asin(clamp(dot(vPos, uMagPole), -1.0, 1.0))));
    float edge = uAurora.y;
    float arc = smoothstep(edge - 1.0, edge + 1.5, mlat) * (1.0 - smoothstep(edge + 3.0, edge + 9.0, mlat));
    float haze = smoothstep(edge, edge + 4.0, mlat) * (1.0 - smoothstep(edge + 8.0, edge + 22.0, mlat)) * 0.35;
    vec3 e1 = normalize(cross(uMagPole, vec3(0.0, 1.0, 0.0)));
    vec3 e2 = cross(uMagPole, e1);
    float mlon = atan(dot(vPos, e2), dot(vPos, e1));
    // 고리 좌표(cos, sin)로 노이즈를 만들어 한 바퀴 도는 곳에 이음매가 없음
    vec2 ring = vec2(cos(mlon), sin(mlon));
    float curtain = fbm(ring * 4.0 + vec2(uTime * 0.12, -uTime * 0.08));
    float rays = 0.6 + 0.4 * sin(mlon * 140.0 + curtain * 8.0 + uTime * 0.7);
    float glow = arc * (0.45 + 0.9 * smoothstep(0.35, 0.75, curtain)) * rays + haze * (0.5 + curtain);
    vec3 auroraColor = mix(vec3(0.25, 1.0, 0.6), vec3(0.95, 0.35, 0.6), smoothstep(edge + 4.0, edge + 14.0, mlat) * 0.7);
    lit += auroraColor * glow * uAurora.x * (1.0 - day) * 0.75;
  }

  // 밤에도 화산재 장막이 보이도록
  lit = mix(lit, vec3(0.11, 0.1, 0.095), ashCover * 0.55 * (1.0 - day));

  // 쓰나미 파면
  for (int i = 0; i < MAX_WAVES; i++) {
    if (uWaveStrength[i] <= 0.0) continue;
    float d = acos(clamp(dot(vPos, uWaves[i].xyz), -1.0, 1.0));
    float r = uWaves[i].w;
    float ring = exp(-pow((d - r) / 0.01, 2.0));
    float trail = step(d, r) * smoothstep(r - 0.12, r, d) * 0.35;
    float ripple = step(d, r) * (0.5 + 0.5 * sin((d - r) * 220.0 - uTime * 4.0)) * smoothstep(r - 0.3, r, d) * 0.15;
    lit += vec3(0.35, 0.85, 1.0) * (ring + trail + ripple) * uWaveStrength[i] * (0.06 + 0.94 * water);
  }

  // 대기 가장자리
  float rim = pow(1.0 - max(dot(nrm, vViewDir), 0.0), 3.0);
  lit += vec3(0.3, 0.6, 1.0) * rim * 0.45 * (0.15 + day);

  gl_FragColor = vec4(lit, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/**
 * 구름의 프래그먼트 셰이더: 구름 텍스처를 흐르게 하고(uOffset), 구름 양(uCover)에 따라 짙기를 바꾸고,
 * 열대 저기압 자리에는 소용돌이 구름을 그립니다(북반구와 남반구는 도는 방향이 반대)
 */
export const cloudFragment = /* glsl */ `
#define MAX_STORMS ${MAX_STORMS}

uniform sampler2D uClouds;
uniform vec3 uSun;
uniform float uCover;
uniform float uOffset;
uniform float uTime;
uniform vec4 uStorms[MAX_STORMS];
uniform vec2 uStormInfo[MAX_STORMS];

varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNormalW;
varying vec3 vViewDir;

void main() {
  // 구름 텍스처는 알파 채널에 구름 양이 들어 있음
  float c = texture2D(uClouds, vec2(vUv.x + uOffset, vUv.y)).a;
  float c2 = texture2D(uClouds, vec2(vUv.x - uOffset * 0.6 + 0.37, vUv.y)).a;
  float base = max(c, c2 * 0.55);
  float lo = 0.55 - uCover * 0.7;
  float a = smoothstep(lo, lo + 0.6, base) * 0.92;

  // 열대 저기압 나선
  for (int i = 0; i < MAX_STORMS; i++) {
    float strength = uStormInfo[i].x;
    if (strength <= 0.0) continue;
    vec3 center = uStorms[i].xyz;
    float radius = uStorms[i].w;
    float d = acos(clamp(dot(vPos, center), -1.0, 1.0));
    if (d > radius) continue;
    vec3 t1 = normalize(cross(center, vec3(0.0, 1.0, 0.0)));
    vec3 t2 = cross(center, t1);
    float ang = atan(dot(vPos, t2), dot(vPos, t1));
    float rr = d / radius;
    float hemi = uStormInfo[i].y;
    float spiral = sin(ang * 2.0 + hemi * log(rr + 0.03) * 7.0 + uTime * hemi * 1.2);
    float arms = smoothstep(-0.1, 0.8, spiral) * (1.0 - smoothstep(0.55, 1.0, rr));
    float core = 1.0 - smoothstep(0.0, 0.35, rr);
    float eye = smoothstep(0.03, 0.09, rr);
    a = max(a, clamp(max(arms * 0.85, core), 0.0, 1.0) * eye * strength);
  }

  vec3 nrm = normalize(vNormalW);
  float ndl = dot(nrm, uSun);
  float light = 0.04 + max(ndl, 0.0);
  float day = smoothstep(-0.15, 0.2, ndl);
  gl_FragColor = vec4(vec3(light), a * (0.12 + 0.88 * day));
  #include <colorspace_fragment>
}
`

/** 대기의 버텍스 셰이더: 지구보다 살짝 큰 구에 쓰며, 법선과 카메라 방향만 넘깁니다 */
export const atmosphereVertex = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vViewDir;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

/** 대기의 프래그먼트 셰이더: 가장자리로 갈수록(표면이 카메라를 비스듬히 볼수록) 밝아지는 푸른 테두리를 그립니다. 낮 쪽이 더 밝습니다 */
export const atmosphereFragment = /* glsl */ `
uniform vec3 uSun;
varying vec3 vNormalW;
varying vec3 vViewDir;
void main() {
  float facing = dot(normalize(vNormalW), normalize(vViewDir));
  float glow = pow(clamp(1.0 + facing * 1.25, 0.0, 1.0), 3.0);
  float day = smoothstep(-0.35, 0.4, dot(normalize(vNormalW), uSun));
  vec3 color = mix(vec3(0.1, 0.25, 0.6), vec3(0.35, 0.7, 1.0), day);
  gl_FragColor = vec4(color, glow * (0.12 + 0.88 * day) * 0.9);
}
`
