// 지구본의 GLSL. 문자열 안의 주석은 영어로 짧게(묶음에 들어가므로), 설명은 밖에 한국어로 적습니다.

// 자료 그림은 경도 −180도에서 시작하는 직사각 지도입니다. 구의 uv(u = 0.5가 경도 0도)와 그대로 맞습니다.
export const GLOBE_VERTEX = /* glsl */ `
varying vec3 vNormal;
varying vec3 vEye;
void main() {
  vNormal = normalize(position);
  vEye = cameraPosition - position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

/**
 * 색 층: 앞뒤 두 시각을 섞어 값을 얻고 색 막대에서 색을 찾습니다.
 * - uMode 0 밝기 한 장, 1 위아래로 나뉜 두 성분(세기), 2 16비트(등치선용)
 * - 위 겹침(uOver)은 흰 눈·구름처럼 바탕 위에 다시 얹음
 * 땅의 점무늬는 위도마다 경도 간격을 달리해 고르게 찍습니다.
 */
export const GLOBE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vEye;
uniform sampler2D uA, uB, uRamp, uOverA, uOverB, uOverRamp, uLand, uNight, uPhoto;
uniform vec4 uCurve;
uniform vec2 uRange, uFade;
uniform vec4 uOverCurve;
uniform vec2 uOverRange, uOverFade;
uniform float uShare, uMode, uOn, uOverShare, uOver, uStrength, uContour;
uniform float uPhotoOn, uStyle, uShade, uLights, uDots;
uniform vec3 uSun, uView;
const float PI = 3.14159265;

vec2 toUv(vec3 n) {
  return vec2(atan(-n.z, n.x) / (2.0 * PI) + 0.5, asin(clamp(n.y, -1.0, 1.0)) / PI + 0.5);
}
vec4 look(sampler2D map, vec2 uv) { return textureGrad(map, uv, vec2(0.0005, 0.0), vec2(0.0, 0.0005)); }
float scalar(vec4 t, vec4 c) { return c.x + (c.y - c.x) * pow(t.r, 1.0 / c.z); }
vec2 flow(sampler2D map, vec2 uv, vec4 c) {
  float y = clamp(uv.y, 0.004, 0.996) * 0.5;
  return vec2(look(map, vec2(uv.x, 0.5 + y)).r, look(map, vec2(uv.x, y)).r) * (c.y - c.x) + c.x;
}
float deep(vec4 t, vec4 c) { return c.x + (c.y - c.x) * (t.r * 65280.0 + t.g * 255.0) / 65535.0; }
float cubic(sampler2D map, vec2 uv, vec4 c) {
  vec2 size = vec2(360.0, 180.0);
  vec2 p = uv * size - 0.5;
  vec2 f = fract(p); vec2 i = floor(p);
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  float sum = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    float wx = x == 0 ? w0.x : x == 1 ? w1.x : x == 2 ? w2.x : w3.x;
    float wy = y == 0 ? w0.y : y == 1 ? w1.y : y == 2 ? w2.y : w3.y;
    vec2 at = (i + vec2(float(x), float(y)) - 0.5) / size;
    sum += wx * wy * deep(look(map, vec2(fract(at.x), clamp(at.y, 0.003, 0.997))), c);
  }
  return sum;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec3 n = normalize(vNormal);
  vec2 uv = toUv(n);
  vec3 eye = normalize(vEye);
  float facing = dot(n, eye);
  float land = smoothstep(0.35, 0.65, look(uLand, uv).b);
  float sun = dot(n, uSun);
  float day = smoothstep(-0.18, 0.25, sun);

  vec3 sea = mix(vec3(0.012, 0.035, 0.085), vec3(0.03, 0.085, 0.19), day);
  vec3 base = sea;
  if (uStyle < 0.5) {
    base = mix(sea, mix(vec3(0.02, 0.05, 0.085), vec3(0.055, 0.115, 0.185), day), land);
  } else if (uStyle < 1.5) {
    base = mix(look(uPhoto, uv).rgb * 0.0 + sea, mix(vec3(0.05, 0.075, 0.06), vec3(0.16, 0.21, 0.15), day), land);
  } else {
    base = mix(vec3(0.01, 0.018, 0.035), vec3(0.035, 0.045, 0.065), land);
  }
  float rows = 500.0;
  float lat = uv.y * rows;
  float ring = max(6.0, floor(rows * 2.0 * cos((floor(lat) + 0.5) / rows * PI - PI * 0.5)));
  vec2 cell = vec2(fract(uv.x * ring), fract(lat)) - 0.5;
  float soft = clamp(fwidth(lat), 0.02, 0.6);
  float dot_ = 1.0 - smoothstep(0.24 - soft * 0.3, 0.24 + soft * 0.5, length(cell));
  float glint = pow(max(dot(reflect(-uSun, n), eye), 0.0), 14.0) * step(0.0, sun);
  vec2 grain = vec2(uv.x * cos((uv.y - 0.5) * PI) * 2.0, uv.y) * 1500.0;
  float sparkle = smoothstep(0.55, 1.0, hash(floor(grain)) * hash(floor(grain) + 17.0) * 1.9);

  vec3 color = base;
  if (uPhotoOn > 0.5) color = look(uPhoto, uv).rgb;
  color += look(uNight, uv).rgb * vec3(1.0, 0.78, 0.5) * (1.0 - day) * uLights * (1.0 - uOn * 0.6) * 0.9;
  float strength = 0.0;
  if (uOn > 0.5) {
    float value;
    float seen = 1.0;
    if (uMode < 0.5) {
      vec4 a = look(uA, uv); vec4 b = look(uB, uv);
      seen = mix(a.a, b.a, uShare);
      value = mix(scalar(a, uCurve), scalar(b, uCurve), uShare);
    } else if (uMode < 1.5) {
      value = length(mix(flow(uA, uv, uCurve), flow(uB, uv, uCurve), uShare));
    } else {
      value = mix(cubic(uA, uv, uCurve), cubic(uB, uv, uCurve), uShare);
    }
    float at = clamp((value - uRange.x) / (uRange.y - uRange.x), 0.0, 1.0);
    strength = uStrength * smoothstep(0.35, 0.9, seen) * (uFade.y > uFade.x ? smoothstep(uFade.x, uFade.y, value) : 1.0);
    vec4 tint = texture2D(uRamp, vec2(at, 0.5));
    strength *= tint.a;
    color = mix(color, tint.rgb * mix(1.0 - 0.1 * uShade, 1.0, day), strength);
    if (uContour > 0.0) {
      float level = value / uContour;
      float line = abs(fract(level - 0.5) - 0.5) / max(fwidth(level), 1e-4);
      color = mix(color, vec3(0.93, 0.96, 1.0), (1.0 - smoothstep(0.5, 1.5, line)) * 0.85 * step(fwidth(level), 0.5));
    }
  }
  if (uOver > 0.5) {
    vec4 a = look(uOverA, uv); vec4 b = look(uOverB, uv);
    float value = mix(scalar(a, uOverCurve), scalar(b, uOverCurve), uOverShare);
    float at = clamp((value - uOverRange.x) / (uOverRange.y - uOverRange.x), 0.0, 1.0);
    vec4 tint = texture2D(uOverRamp, vec2(at, 0.5));
    float shown = uOverFade.y > uOverFade.x ? smoothstep(uOverFade.x, uOverFade.y, value) : 1.0;
    color = mix(color, tint.rgb, tint.a * shown * smoothstep(0.35, 0.9, mix(a.a, b.a, uOverShare)) * 0.85);
  }
  if (uPhotoOn < 0.5) {
    color += land * dot_ * uDots * mix(0.06, 0.15, day) * vec3(0.75, 0.88, 1.0);
    color += sparkle * glint * (1.0 - land) * vec3(0.95, 0.97, 1.0) * 0.42;
  }
  color = mix(color, color * mix(0.72, 1.0, day), uShade * (uOn > 0.5 || uPhotoOn > 0.5 ? 0.6 : 0.2));
  float rim = pow(1.0 - max(facing, 0.0), 3.0);
  color += vec3(0.10, 0.24, 0.55) * rim * mix(0.25, 1.0, smoothstep(-0.2, 0.4, sun)) * (uOn > 0.5 ? 0.15 : 0.8);
  gl_FragColor = vec4(color, 1.0);
}`

/** 대기: 낮 쪽은 푸르고 밤으로 넘어가는 곳은 붉은 테두리. 그리는 것은 뒷면이지만 밤낮은 눈 쪽 앞면의 자리로 셈함(원본과 대조) */
export const AIR_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vEye;
uniform vec3 uSun;
uniform float uEdge;
void main() {
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(vEye);
  float facing = abs(dot(n, eye));
  float day = smoothstep(-0.1, 0.3, dot(n - 2.0 * dot(n, eye) * eye, uSun));
  float deep = clamp(facing / uEdge, 0.0, 1.0);
  vec3 outer = mix(vec3(0.15, 0.065, 0.05), vec3(0.25, 0.47, 0.82), day);
  vec3 inner = mix(vec3(0.055, 0.03, 0.03), vec3(0.13, 0.235, 0.39), day);
  gl_FragColor = vec4(mix(outer, inner, pow(deep, 0.8)), smoothstep(0.0, 0.03, facing));
}`

/** 구름 껍질: uMode 0은 위성이 찍은 밝기, 1은 예보한 구름양으로 무늬를 드러냄 */
export const CLOUD_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vEye;
uniform sampler2D uA, uB, uPattern;
uniform float uShare, uMode;
uniform vec3 uSun;
void main() {
  vec3 n = normalize(vNormal);
  vec2 uv = vec2(atan(-n.z, n.x) / 6.2831853 + 0.5, asin(clamp(n.y, -1.0, 1.0)) / 3.14159265 + 0.5);
  vec2 gx = vec2(0.0005, 0.0); vec2 gy = vec2(0.0, 0.0005);
  float amount = mix(textureGrad(uA, uv, gx, gy).r, textureGrad(uB, uv, gx, gy).r, uShare);
  float day = smoothstep(-0.18, 0.25, dot(n, uSun));
  float strength = uMode < 0.5
    ? smoothstep(0.42, 0.86, amount)
    : smoothstep(0.95 - amount * 0.95, 1.25 - amount * 0.75, textureGrad(uPattern, uv, gx, gy).r + amount * 0.35);
  if (strength < 0.01) discard;
  gl_FragColor = vec4(vec3(0.94, 0.965, 1.0) * mix(0.62, 1.0, day), strength * 0.88);
}`

/** 해안선·국경·주 경계·길. 지구 뒤쪽은 버리고, 주 경계와 길은 다가가야 보이며 해안선·국경은 다가갈수록 희고 또렷해짐 */
export const LINE_VERTEX = /* glsl */ `
attribute float aKind;
uniform float uBorders, uNear;
varying float vShow;
varying float vKind;
void main() {
  vec3 n = normalize(position);
  vKind = aKind;
  vShow = smoothstep(0.0, 0.25, dot(n, normalize(cameraPosition - n))) * (aKind > 0.5 && aKind < 1.5 ? uBorders : 1.0) * (aKind > 2.5 ? uNear : 1.0) * (aKind > 2.5 && aKind < 3.5 ? uBorders : 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
export const LINE_FRAGMENT = /* glsl */ `
precision highp float;
varying float vShow;
varying float vKind;
uniform float uClose;
void main() {
  if (vShow < 0.01) discard;
  vec3 tint = vKind > 4.5 ? vec3(0.78, 0.72, 0.95) : vKind > 3.5 ? vec3(1.0, 0.88, 0.66) : vec3(0.72, 0.84, 1.0);
  float alpha = vKind > 3.5 ? 0.3 : vKind > 2.5 ? 0.2 : vKind > 0.5 && vKind < 1.5 ? 0.34 : 0.62;
  if (vKind < 2.5) {
    tint = mix(tint, vec3(1.0), uClose);
    alpha = mix(alpha, 0.95, uClose);
  }
  gl_FragColor = vec4(tint, vShow * alpha);
}`

/** 흐르는 줄: 꼬리로 갈수록 흐려짐 */
export const FLOW_VERTEX = /* glsl */ `
attribute float aAlpha;
varying float vAlpha;
void main() {
  // 땅에서 조금 떠 있어, 지구 테두리 밖으로 나온 줄이 흰 테로 보이지 않게 지움.
  // 눈에서 그 점을 지나는 곧은 길이 지구 가운데에서 1(반지름)보다 멀면 테두리 밖
  vec3 place = (modelMatrix * vec4(position, 1.0)).xyz;
  float off = length(cross(place, normalize(place - cameraPosition)));
  vAlpha = aAlpha * (1.0 - smoothstep(0.985, 1.0, off));
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}`
export const FLOW_FRAGMENT = /* glsl */ `
precision highp float;
varying float vAlpha;
uniform float uStrength;
void main() {
  if (vAlpha < 0.01) discard;
  gl_FragColor = vec4(1.0, 1.0, 1.0, vAlpha * uStrength);
}`
