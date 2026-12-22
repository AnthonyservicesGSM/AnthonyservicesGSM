// Matières : l'éclairage est précalculé (lightmaps + couleurs de sommets), les reflets sont calculés en direct.
import * as THREE from 'three';

/** Uniformes partagés par toutes les matières. */
export const U = {
  uCam: { value: new THREE.Vector3() },
  uExpo: { value: 1 },
  uBal: { value: new THREE.Vector3(1, 1, 1) },   // balance des blancs : lumière chaude corrigée à l'intérieur
  uSat: { value: 1.16 },
  uLin: { value: 0 },            // 1 : sortie linéaire (sondes et reflet du sol), 0 : image finale
  uEnv: { value: 0 },            // 0 : reflets coupés pendant la capture des sondes
  uLod: { value: 6 },
  uDehors: { value: 1 },         // caméra dehors (1) ou dedans (0)
  tExt: { value: null }, tBar: { value: null }, tSal: { value: null }, tGal: { value: null },
  tSol: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uSol: { value: 0 },
};

const COMMUN = /* glsl */`
uniform vec3 uCam, uBal; uniform float uExpo, uLin, uEnv, uLod, uDehors, uSat;
uniform samplerCube tExt, tBar, tSal, tGal;
vec3 versLin(vec3 c){ return pow(c, vec3(2.2)); }

vec3 boite(vec3 p, vec3 r, vec3 mn, vec3 mx, vec3 c){
  vec3 k = max((mx - p) / r, (mn - p) / r);
  return p + r * min(min(k.x, k.y), k.z) - c;
}
// Reflet de la pièce où se trouve le point, corrigé de la parallaxe
vec3 reflet(vec3 p, vec3 r, float lod){
  if (uEnv < .5) return vec3(0.);
  r += vec3(1e-5);
  if (p.z > -.25) return textureLod(tExt, r, lod).rgb;
  if (p.x > 5.15 && p.z > -6.3) return textureLod(tBar, boite(p, r, vec3(5.3, 0., -6.2), vec3(11.6, 2.95, -.4), vec3(8.2, 1.55, -2.3)), lod).rgb;
  if (p.z < -6.35) return textureLod(tGal, boite(p, r, vec3(.35, 0., -12.4), vec3(4.9, 2.95, -6.5), vec3(2.4, 1.55, -9.4)), lod).rgb;
  return textureLod(tSal, boite(p, r, vec3(.35, 0., -6.2), vec3(5., 2.95, -.4), vec3(2.5, 1.55, -3.3)), lod).rgb;
}
// Courbe AgX avec un contraste légèrement relevé
vec3 courbe(vec3 c){
  c = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956) * (c * uBal) * uExpo;
  c = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859) * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.);
  vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
  c = pow(max(c, 0.), vec3(1.26));
  c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, uSat);
  c = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405) * c;
  c = pow(max(c, 0.), vec3(2.2));
  c = mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187) * c;
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}
float bruit(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 sortie(vec3 c, float a){
  if (uLin > .5) return vec4(min(c, vec3(24.)), a);
  return vec4(courbe(c) + (bruit(gl_FragCoord.xy) - .5) / 220., a);
}
`;

const VERT = /* glsl */`
#ifdef COUL
attribute vec4 color; varying vec4 vC;
#endif
#ifdef LM
attribute vec2 uv1; varying vec2 vU1;
#endif
#ifdef UV0
varying vec2 vU0;
#endif
varying vec3 vP, vN;
uniform float uVC;
void main(){
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
  M = modelMatrix * instanceMatrix;
  #endif
  vec4 p = M * vec4(position, 1.); vP = p.xyz; vN = normalize(mat3(M) * normal);
  #ifdef UV0
  vU0 = uv;
  #endif
  #ifdef LM
  vU1 = uv1;
  #endif
  #ifdef COUL
    #ifdef DEC
    vC = pow(color, vec4(2.2)) * uVC;
    #else
    vC = color;
    #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

// Lumière des lightmaps : les écarts de teinte y sont amplifiés (voir scene3d/lightmaps.py), on les ramène ici à la normale
const LUMIERE = /* glsl */`
uniform sampler2D tLM; uniform float uEch, uEcart; uniform vec3 uTon;
vec3 lumiere(vec2 uv){ vec3 c = texture2D(tLM, uv).rgb; float m = dot(c, vec3(.299, .587, .114)); return pow(max(m * uTon + (c - m) / uEcart, 0.), vec3(2.2)) * uEch; }
`;
const unifLumiere = (l) => ({ tLM: l.lm, uEch: { value: l.echelle }, uEcart: { value: l.ecart }, uTon: { value: new THREE.Vector3(...l.ton) } });

/**
 * Efface les carrés laissés par la compression WebP sur les murs unis : moyenne des points voisins de teinte presque égale, donc sans toucher aux ombres.
 * Deux passes (pas de 1 puis de 3), résultat sur 10 bits par couleur. Renvoie la cible à garder.
 */
export function lisserLumiere(rendu, tex) {
  const n = tex.image.width, cible = () => new THREE.WebGLRenderTarget(n, n, { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', depthBuffer: false });
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: tex }, pas: { value: 1 } }, depthTest: false, depthWrite: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy * 2., 0., 1.); }',
    fragmentShader: /* glsl */`
uniform sampler2D t; uniform int pas; const vec3 LUM = vec3(.299, .587, .114);
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), fin = textureSize(t, 0) - 1; vec3 c = texelFetch(t, p, 0).rgb, s = vec3(0.); float w = 0.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec3 q = texelFetch(t, clamp(p + ivec2(x, y) * pas, ivec2(0), fin), 0).rgb, d = (q - c) * 255.; float l = dot(d, LUM); d = abs(d - l);
    float r = max(d.r, max(d.g, d.b)), k = exp(-l * l / 9. - r * r / 36.) * exp2(-float(x * x + y * y) * .62); s += q * k; w += k;
  }
  gl_FragColor = vec4(s / w, 1.);
}`,
  }), carre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat), cam = new THREE.Camera(), a = cible(), b = cible(); carre.frustumCulled = false;
  rendu.setRenderTarget(a); rendu.render(carre, cam); mat.uniforms.t.value = a.texture; mat.uniforms.pas.value = 3; rendu.setRenderTarget(b); rendu.render(carre, cam); rendu.setRenderTarget(null);
  a.dispose(); tex.dispose(); mat.dispose(); carre.geometry.dispose(); return b;
}

function matiere(defs, frag, unif = {}, opt = {}) {
  const m = new THREE.ShaderMaterial({
    defines: defs, vertexShader: VERT, uniforms: { ...U, uVC: { value: 5 }, ...unif },
    fragmentShader: COMMUN + `
#ifdef COUL
varying vec4 vC;
#endif
#ifdef LM
varying vec2 vU1;
#endif
#ifdef UV0
varying vec2 vU0;
#endif
varying vec3 vP, vN;
` + frag, ...opt,
  });
  m.toneMapped = false;
  return m;
}

const RELIEF = /* glsl */`
// Relief déduit de la luminosité de la texture
vec3 relief(sampler2D t, vec2 uv, vec3 N, float f){
  vec2 e = vec2(1. / 1024., 0.);
  float a = texture2D(t, uv).g, b = texture2D(t, uv + e.xy).g, c = texture2D(t, uv + e.yx).g;
  vec3 T = abs(N.y) > .5 ? vec3(1., 0., 0.) : normalize(vec3(-N.z, 0., N.x) + 1e-5);
  vec3 B = cross(N, T);
  return normalize(N - f * ((b - a) * T + (c - a) * (abs(N.y) > .5 ? -B : B) * -1.));
}`;

/** Surfaces planes éclairées par lightmap ; texture facultative. */
export function matLM({ lumiere, tex = null, uvK = 64, rug = .5, teinte = 1, bump = 0, relief = null }) {
  const d = { LM: 1, UV0: 1 }; if (tex) d.TEX = 1; else d.COUL = 1; if (bump) d.BUMP = 1;
  return matiere(d, LUMIERE + RELIEF + /* glsl */`
uniform sampler2D tTex, tPeint; uniform float uK, uRug, uBump; uniform vec3 uTeinte;
void main(){
  vec3 N = normalize(vN), V = normalize(uCam - vP);
  vec3 L = lumiere(vU1), alb; float rg; vec2 uv = vU0 * uK - uK * .5;
  #ifdef TEX
    vec3 t = texture2D(tTex, uv).rgb; alb = versLin(t) * uTeinte; rg = clamp(uRug + (.55 - t.g) * .45, .12, 1.);
  #else
    float pt = texture2D(tPeint, uv * .7).r; alb = versLin(vC.rgb) * mix(.82, 1.12, pt); rg = vC.a;
  #endif
  #ifdef BUMP
    N = relief(tTex, uv, N, uBump);
  #endif
  float nv = clamp(dot(N, V), 0., 1.), F = .04 + (max(1. - rg, .04) - .04) * pow(1. - nv, 5.);
  float occ = clamp(dot(L, vec3(.333)) * 2.2, .12, 1.);
  vec3 S = reflet(vP, reflect(-V, N), rg * uLod) * F * occ;
  gl_FragColor = sortie(alb * L + S, 1.);
}`, {
    ...unifLumiere(lumiere), tTex: { value: tex }, tPeint: { value: relief }, uK: { value: uvK }, uRug: { value: rug }, uBump: { value: bump },
    uTeinte: { value: new THREE.Vector3().setScalar(teinte) },
  });
}

/** Chaussée et trottoir mouillés : reflet de la façade, plus net dans les flaques. */
export function matSol({ lumiere, tex, flaques, uvK = 64, teinte = 1, humide = 1 }) {
  return matiere({ LM: 1, UV0: 1 }, LUMIERE + /* glsl */`
uniform sampler2D tTex, tFlaq, tSol; uniform float uK, uHum, uSol; uniform vec3 uTeinte; uniform vec2 uRes;
void main(){
  vec3 V = normalize(uCam - vP); vec2 uv = vU0 * uK - uK * .5;
  vec3 L = lumiere(vU1), t = texture2D(tTex, uv).rgb;
  float r = texture2D(tFlaq, vP.xz * .085).r, r2 = texture2D(tFlaq, vP.xz * .31 + .37).r;
  float eau = clamp(1.15 - r * 1.25 + (.5 - r2) * .5, 0., 1.) * uHum;
  vec3 alb = versLin(t) * uTeinte * mix(1., .5, eau);
  float d = length(uCam - vP), nv = clamp(V.y, 0., 1.), F = .03 + .97 * pow(1. - nv, 5.);
  vec3 S = vec3(0.);
  if (uSol > .5) {
    vec2 s = gl_FragCoord.xy / uRes; float g = (t.g - .22) * mix(.10, .012, eau);
    float lod = mix(4.2, .6, eau), et = mix(.055, .008, eau);
    for (int i = 0; i < 5; i++) { float k = float(i) - 2.; S += texture2DLodEXT(tSol, clamp(s + vec2(g * .35, g + k * et * .5), .002, .998), lod).rgb; }
    S /= 5.;
  } else S = reflet(vP, vec3(-V.x, V.y, -V.z), 5.);
  gl_FragColor = sortie(alb * L + S * F * mix(.30, .95, eau), 1.);
}`.replace('texture2DLodEXT', 'textureLod'), {
    ...unifLumiere(lumiere), tTex: { value: tex }, tFlaq: { value: flaques }, uK: { value: uvK }, uHum: { value: humide }, uTeinte: { value: new THREE.Vector3().setScalar(teinte) },
  });
}

/** Mobilier et moulures éclairés aux sommets. Sans texture : uv = (rugosité, métal). */
export function matVC({ tex = null, uvK = 64, rug = .5, teinte = 1 }) {
  const T = Array.isArray(teinte) ? teinte : [teinte, teinte, teinte], d = { COUL: 1, DEC: 1, UV0: 1 }; if (tex) d.TEX = 1;
  return matiere(d, /* glsl */`
uniform sampler2D tTex; uniform float uK, uRug; uniform vec3 uTeinte;
void main(){
  vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N;
  float nv = clamp(dot(N, V), 0., 1.), rg, me; vec3 dif, F0;
  #ifdef TEX
    vec3 t = texture2D(tTex, vU0 * uK - uK * .5).rgb; dif = versLin(t) * uTeinte * vC.rgb; rg = clamp(uRug + (.45 - t.g) * .5, .15, 1.); me = 0.; F0 = vec3(.04);
  #else
    rg = vU0.x; me = vU0.y; dif = vC.rgb * (1. - me); F0 = mix(vec3(.04), vC.rgb / max(vC.a, .04), me);
  #endif
  vec3 F = F0 + (max(vec3(1. - rg), F0) - F0) * pow(1. - nv, 5.);
  float occ = clamp(vC.a * mix(2., 1.3, me), .06, 1.);
  gl_FragColor = sortie(dif + reflet(vP, reflect(-V, N), rg * uLod) * F * occ, 1.);
}`, { tTex: { value: tex }, uK: { value: uvK }, uRug: { value: rug }, uTeinte: { value: new THREE.Vector3(...T) } }, { side: THREE.DoubleSide });
}

/** Source lumineuse visible. */
export const matLampe = (c, f) => matiere({}, /* glsl */`uniform vec3 uC; void main(){ gl_FragColor = sortie(uC, 1.); }`, { uC: { value: new THREE.Vector3(...c).multiplyScalar(f) } }, { side: THREE.DoubleSide });

/** Image (tableau, carte) éclairée par la pièce. */
export const matImage = (tex, lum = 1) => matiere({ UV0: 1 }, /* glsl */`uniform sampler2D tTex; uniform float uL;
void main(){ gl_FragColor = sortie(versLin(texture2D(tTex, vU0).rgb) * vec3(1., .93, .82) * uL, 1.); }`, { tTex: { value: tex }, uL: { value: lum } });

/** Photo du client : couleurs d'origine, sans étalonnage. */
export const matPhoto = (tex) => matiere({ UV0: 1 }, /* glsl */`uniform sampler2D tTex; uniform float uVis;
void main(){ vec3 c = texture2D(tTex, vU0).rgb; c = mix(vec3(.07, .085, .17), c, uVis); gl_FragColor = uLin > .5 ? vec4(versLin(c), 1.) : vec4(c * .97, 1.); }`, { tTex: { value: tex }, uVis: { value: tex ? 1 : 0 } });

export const matCiel = (tex) => matiere({}, /* glsl */`uniform sampler2D tTex;
void main(){ vec3 d = normalize(vP - vec3(6., 0., -4.)); vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.14159265 + .5);
gl_FragColor = sortie(versLin(textureLod(tTex, uv, 0.).rgb) * .62, 1.); }`, { tTex: { value: tex } }, { side: THREE.BackSide, depthWrite: false });

/** Miroir : reflet net de la salle. */
export const matMiroir = () => matiere({}, /* glsl */`void main(){ vec3 V = normalize(uCam - vP);
gl_FragColor = sortie(reflet(vP + vec3(0., 0., .05), reflect(-V, vec3(0., 0., 1.)), 0.) * vec3(.86, .88, .88) + .004, 1.); }`);

const TRANSP = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export const matVitre = (zone) => matiere({}, /* glsl */`uniform float uZone; void main(){
  vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float nv = clamp(dot(N, V), 0., 1.), F = .035 + .965 * pow(1. - nv, 5.); vec3 R = reflect(-V, N), c;
  if (uEnv < .5) c = vec3(0.); else if (uZone > .5 && uDehors > .5) c = textureLod(tExt, R, .5).rgb; else c = reflet(vP + N * .5, R, .5);
  vec4 o = sortie(c * F, 1.); gl_FragColor = vec4(uLin > .5 ? o.rgb : max(o.rgb - .012, 0.), F * .7 + .03); }`, { uZone: { value: zone } }, TRANSP);

/** Verres : bords marqués, reflets vifs. */
export const matVerre = () => matiere({}, /* glsl */`void main(){
  vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float nv = clamp(dot(N, V), 0., 1.), b = pow(1. - nv, 2.6), F = .05 + .95 * pow(1. - nv, 4.);
  vec3 R = reflect(-V, N), T = refract(-V, N, .74); vec3 c = reflet(vP, R, .6) * F * 1.5 + reflet(vP, T, 2.) * b * .42; c = mix(c, vec3(dot(c, vec3(.33))), .6);
  float a = clamp(b * .62 + .035, 0., .8); vec4 o = sortie(c, 1.); gl_FragColor = vec4(uLin > .5 ? o.rgb : max(o.rgb - .015, 0.) * (.35 + a), a); }`, {}, TRANSP);

/** Halos autour des lampes. */
export function halos(liste) {
  const g = new THREE.BufferGeometry(), p = [], s = [], c = [];
  for (const h of liste) { p.push(...h.p); s.push(h.s); c.push(...h.c); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('taille', new THREE.Float32BufferAttribute(s, 1)); g.setAttribute('teinte', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uH: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `attribute float taille; attribute vec3 teinte; varying vec3 vT; uniform float uH; void main(){ vT = teinte; vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(taille * uH * projectionMatrix[1][1] / max(-v.z, .1), 480.) * step(.25, -v.z); }`,
    fragmentShader: `varying vec3 vT; uniform float uExpo; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(1. - d, 0.), 2.6) * .55 + pow(max(1. - d * 3.2, 0.), 2.) * .5; gl_FragColor = vec4(vT * a, 0.); }`,
  });
  m.toneMapped = false; const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; return o;
}
