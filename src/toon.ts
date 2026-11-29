import * as THREE from 'three';

// Uniform global yang dibagi SEMUA material (satu update per frame).
export const G = {
  uTime: { value: 0 },
  uLightDir: { value: new THREE.Vector3(0.45, 0.85, 0.35).normalize() },
  uFogColor: { value: new THREE.Color('#f7e2b6') },
  uFogNear: { value: 48 },
  uFogFar: { value: 135 },
  uPixelRatio: { value: 1 },
  uResolution: { value: new THREE.Vector2(1280, 720) },
  uShadowTint: { value: new THREE.Color('#a596e0') },
  uPlayerPos: { value: new THREE.Vector3() },
  // siang-malam (diatur DayNight)
  uLightColor: { value: new THREE.Color(0.42, 0.4, 0.36) },
  uAmbient: { value: new THREE.Color(0.62, 0.6, 0.57) },
  uNight: { value: 0 },
  uSnow: { value: 0 },
  uWind: { value: 0.2 }, // 0..1 kekuatan angin (goyang pohon & rumput)
  // lampu titik murah: xyz = posisi, w = radius (0 = mati)
  uPL: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uPLC: { value: Array.from({ length: 8 }, () => new THREE.Color(0, 0, 0)) },
};

/** Jumlah lampu titik dikunci saat kompilasi shader (per tier kualitas). */
let NUM_PL = 8;
export function setPointLightCount(n: number) { NUM_PL = Math.max(1, Math.min(8, n)); }
/** jumlah lampu titik yang sudah dikompilasi di shader (tidak berubah saat ganti grafik) */
export const NUM_PL_MAX = () => NUM_PL;

const COMMON_VERT = /* glsl */ `
uniform float uTime;
#ifdef USE_ANIM
attribute float aPhase;
uniform float uAnimSpeed;
uniform float uAnimAmp;
#endif
vec3 animPos(vec3 p, inout vec3 n) {
#ifdef USE_ANIM
  // "on twos": animasi di-step ke 12 fps, kamera tetap 60 fps (gaya Spider-Verse)
  float tq = floor(uTime * 12.0) / 12.0;
  float s = sin(tq * uAnimSpeed + aPhase);
  p.y += abs(s) * uAnimAmp;
  float a = s * 0.16; float c = cos(a), sn = sin(a);
  p.xy = mat2(c, sn, -sn, c) * p.xy;
  n.xy = mat2(c, sn, -sn, c) * n.xy;
#endif
  return p;
}
#ifdef USE_SWAY
uniform float uWind;
uniform float uSwayBase;
// goyang angin di ruang dunia: makin tinggi makin bergoyang
vec3 sway(vec3 wp) {
  float h = max(wp.y - uSwayBase, 0.0);
  float ph = uTime * (1.4 + uWind * 2.2) + wp.x * 0.33 + wp.z * 0.27;
  float amp = (0.035 + uWind * 0.16) * h;
  wp.x += (sin(ph) + sin(ph * 2.3) * 0.35 + uWind * 1.2) * amp;
  wp.z += cos(ph * 0.8) * amp * 0.6;
  return wp;
}
#endif
`;

const TOON_VERT = /* glsl */ `
${COMMON_VERT}
uniform vec3 uColor;
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vColor;
varying float vFlash;
#ifdef USE_FLASH
attribute float aFlash;
#endif
void main() {
  vec3 n = normal;
  vec3 p = animPos(position, n);
  vec4 wp = vec4(p, 1.0);
  vec3 wn = n;
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
  wn = mat3(instanceMatrix) * wn;
#endif
  wp = modelMatrix * wp;
#ifdef USE_SWAY
  wp.xyz = sway(wp.xyz);
#endif
  vNormalW = normalize(mat3(modelMatrix) * wn);
  vPosW = wp.xyz;
  vColor = uColor;
#ifdef USE_COLOR
  vColor *= color.rgb;
#endif
#ifdef USE_INSTANCING_COLOR
  vColor *= instanceColor;
#endif
  vFlash = 0.0;
#ifdef USE_FLASH
  vFlash = aFlash;
#endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const TOON_FRAG = /* glsl */ `


uniform vec3 uLightDir;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uPixelRatio;
uniform vec3 uShadowTint;
uniform float uRim;
uniform float uHalftone;
uniform float uEmissive;
uniform float uOpacity;
uniform vec3 uLightColor;
uniform vec3 uAmbient;
uniform float uNight;
uniform float uSnow;
uniform float uGlow;
uniform vec4 uPL[8];
uniform vec3 uPLC[8];
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vColor;
varying float vFlash;
#ifdef USE_OCCLUDE
uniform vec3 uPlayerPos;
void occlude(vec3 wp) {
  vec3 ab = uPlayerPos - cameraPosition; float L = length(ab); vec3 dir = ab / L;
  float tp = dot(wp - cameraPosition, dir);
  if (tp > 0.0 && tp < L - 1.0) {
    float d = length(wp - (cameraPosition + dir * tp));
    float fade = 1.0 - smoothstep(1.8, 3.6, d);
    if (fade > 0.0) {
      vec2 hp2 = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (gl_FragCoord.xy / (4.0 * uPixelRatio));
      if (length(fract(hp2) - 0.5) < fade * 0.72) discard;
    }
  }
}
#endif
void main() {
#ifdef USE_OCCLUDE
  occlude(vPosW);
#endif
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  vec3 V = normalize(cameraPosition - vPosW);
  float ndl = dot(n, uLightDir);
  // cel shading 3 tingkat
  float L = ndl > 0.38 ? 1.0 : (ndl > -0.12 ? 0.55 : 0.18);
  vec3 tint = mix(vec3(1.0), uShadowTint, L < 0.3 ? 0.55 : (L < 0.9 ? 0.22 : 0.0));
  vec3 col = vColor * (uAmbient + uLightColor * L) * tint;
  // lampu titik bertingkat (bukan gradasi halus) agar tetap terlihat komik
  vec3 plc = vec3(0.0);
  // cabang seragam: siang hari loop dilewati sepenuhnya (gratis di GPU)
  if (uNight > 0.04) for (int i = 0; i < NUM_PL; i++) {
    float r = uPL[i].w;
    if (r <= 0.0) continue;
    vec3 d = uPL[i].xyz - vPosW;
    float dist = length(d);
    if (dist >= r) continue;
    float a = 1.0 - dist / r; a *= a;
    float q = a > 0.42 ? 1.0 : (a > 0.14 ? 0.55 : 0.22);
    float nd = max(dot(n, d / max(dist, 0.001)), 0.0) * 0.6 + 0.4;
    plc += uPLC[i] * q * nd;
  }
  col += vColor * plc;
  // halftone Ben-Day di area gelap (screen space, grid 45 derajat)
  float dark = 1.0 - smoothstep(-0.35, 0.55, ndl);
  dark = clamp(dark + uNight * 0.35 - dot(plc, vec3(0.33)) * 0.9, 0.0, 1.0);
  vec2 hp = gl_FragCoord.xy / (5.5 * uPixelRatio);
  hp = mat2(0.7071, -0.7071, 0.7071, 0.7071) * hp;
  vec2 f = fract(hp) - 0.5;
  float rad = dark * 0.62;
  float dotm = 1.0 - smoothstep(rad - 0.07, rad + 0.07, length(f));
  col *= 1.0 - dotm * 0.28 * uHalftone;
  // rim light keras ala komik
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  col += step(0.5, rim) * uRim * vec3(1.0, 0.96, 0.85) * 0.4;
  col = mix(col, vColor, uEmissive);
  col = mix(col, vColor * 1.3, uGlow * uNight);
  col = mix(col, vec3(0.95, 0.97, 1.0) * (uAmbient + uLightColor), uSnow * 0.55 * smoothstep(0.55, 0.95, n.y));
  col = mix(col, vec3(1.0, 1.0, 0.92), vFlash);
  float fog = smoothstep(uFogNear, uFogFar, length(cameraPosition - vPosW));
  col = mix(col, uFogColor, fog);
  gl_FragColor = vec4(col, uOpacity);
}
`;

const OUTLINE_VERT = /* glsl */ `
${COMMON_VERT}
uniform float uWidth;
uniform vec2 uResolution;
uniform float uPixelRatio;
varying vec3 vPosW;
void main() {
  vec3 n = normal;
  vec3 p = animPos(position, n);
  vec4 wp = vec4(p, 1.0);
  vec3 wn = n;
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
  wn = mat3(instanceMatrix) * wn;
#endif
  wp = modelMatrix * wp;
#ifdef USE_SWAY
  wp.xyz = sway(wp.xyz);
#endif
  wn = normalize(mat3(modelMatrix) * wn);
  vPosW = wp.xyz;
  vec4 clip = projectionMatrix * viewMatrix * wp;
  vec3 vn = mat3(viewMatrix) * wn;
  vec2 dir = (projectionMatrix * vec4(vn, 0.0)).xy;
  float l = length(dir);
  dir = l > 1e-5 ? dir / l : vec2(0.0);
  // lebar garis konstan dalam pixel, menipis di kejauhan agar tidak "berlumpur"
  float w = uWidth * uPixelRatio * clamp(26.0 / max(clip.w, 1.0), 0.6, 1.0);
  clip.xy += dir * w * clip.w * 2.0 / uResolution;
  gl_Position = clip;
}
`;

const OUTLINE_FRAG = /* glsl */ `
uniform float uPixelRatio;

#ifdef USE_OCCLUDE
uniform vec3 uPlayerPos;
void occlude(vec3 wp) {
  vec3 ab = uPlayerPos - cameraPosition; float L = length(ab); vec3 dir = ab / L;
  float tp = dot(wp - cameraPosition, dir);
  if (tp > 0.0 && tp < L - 1.0) {
    float d = length(wp - (cameraPosition + dir * tp));
    float fade = 1.0 - smoothstep(1.8, 3.6, d);
    if (fade > 0.0) {
      vec2 hp2 = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (gl_FragCoord.xy / (4.0 * uPixelRatio));
      if (length(fract(hp2) - 0.5) < fade * 0.72) discard;
    }
  }
}
#endif

uniform vec3 uInk;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vPosW;
void main() {
#ifdef USE_OCCLUDE
  occlude(vPosW);
#endif
  float fog = smoothstep(uFogNear, uFogFar, length(cameraPosition - vPosW));
  gl_FragColor = vec4(mix(uInk, uFogColor, fog), 1.0);
}
`;

export interface ToonOpts {
  color?: THREE.ColorRepresentation;
  vertexColors?: boolean;
  rim?: number;
  halftone?: number;
  emissive?: number;
  anim?: { speed: number; amp: number };
  flash?: boolean;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  occlude?: boolean;
  glow?: number; // menyala di malam hari (jendela, lampu)
  sway?: number; // tinggi mulai bergoyang angin (aktifkan goyang daun)
}

export function makeToon(o: ToonOpts = {}): THREE.ShaderMaterial {
  const defines: Record<string, string> = {};
  if (o.anim) defines.USE_ANIM = '';
  if (o.flash) defines.USE_FLASH = '';
  if (o.occlude) defines.USE_OCCLUDE = '';
  if (o.sway !== undefined) defines.USE_SWAY = '';
  defines.NUM_PL = String(NUM_PL);
  const m = new THREE.ShaderMaterial({
    defines,
    uniforms: {
      uTime: G.uTime, uLightDir: G.uLightDir, uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
      uPixelRatio: G.uPixelRatio, uShadowTint: G.uShadowTint, uPlayerPos: G.uPlayerPos,
      uLightColor: G.uLightColor, uAmbient: G.uAmbient, uNight: G.uNight, uSnow: G.uSnow, uPL: G.uPL, uPLC: G.uPLC,
      uGlow: { value: o.glow ?? 0 }, uWind: G.uWind, uSwayBase: { value: o.sway ?? 0 },
      uColor: { value: new THREE.Color(o.color ?? '#ffffff') },
      uRim: { value: o.rim ?? 0 },
      uHalftone: { value: o.halftone ?? 1 },
      uEmissive: { value: o.emissive ?? 0 },
      uOpacity: { value: o.opacity ?? 1 },
      uAnimSpeed: { value: o.anim?.speed ?? 0 },
      uAnimAmp: { value: o.anim?.amp ?? 0 },
    },
    vertexShader: TOON_VERT,
    fragmentShader: TOON_FRAG,
    vertexColors: !!o.vertexColors,
    transparent: !!o.transparent,
    depthWrite: !o.transparent,
    side: o.side ?? THREE.FrontSide,
  });
  return m;
}

export function makeOutline(width = 2.2, anim?: { speed: number; amp: number }, ink = '#1b1210', occlude = false, sway?: number): THREE.ShaderMaterial {
  const defines: Record<string, string> = {};
  if (sway !== undefined) defines.USE_SWAY = '';
  if (anim) defines.USE_ANIM = '';
  if (occlude) defines.USE_OCCLUDE = '';
  return new THREE.ShaderMaterial({
    defines,
    uniforms: {
      uTime: G.uTime, uResolution: G.uResolution, uPixelRatio: G.uPixelRatio,
      uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar, uPlayerPos: G.uPlayerPos,
      uWidth: { value: width }, uInk: { value: new THREE.Color(ink) },
      uAnimSpeed: { value: anim?.speed ?? 0 }, uAnimAmp: { value: anim?.amp ?? 0 }, uWind: G.uWind, uSwayBase: { value: sway ?? 0 },
    },
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: THREE.BackSide,
  });
}

/** Tambahkan outline tinta (inverted hull) ke setiap mesh di dalam group. */
export function addOutlines(root: THREE.Object3D, width = 2.4) {
  const mat = makeOutline(width);
  const list: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.noOutline) list.push(o as THREE.Mesh); });
  for (const m of list) {
    const h = new THREE.Mesh(m.geometry, mat);
    h.userData.noOutline = true;
    h.renderOrder = -1;
    m.add(h);
  }
}
