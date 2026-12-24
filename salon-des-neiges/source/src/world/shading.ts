/**
 * Éclairage : lumière indirecte précalculée + projecteur et feu en direct.
 * Tous les matériaux de la pièce passent par patch(), qui donne aussi le rendu
 * « anime » : ombres en aplats sur les objets, liseré clair sur les personnages.
 */
import * as THREE from 'three';
import { BAKE_MAX, LIGHTS } from './lighting-data.ts';
import { SALON } from './layout.ts';

/** Réglages partagés par tous les matériaux. */
export const shared = {
  uRoom: { value: 1 },
  /** lumière venue de la baie, par unité de ciel visible */
  uSky: { value: new THREE.Color() },
  /** 0 = nuit, 1 = plein jour */
  uDay: { value: 0 },
  uLightTex: { value: null as THREE.Texture | null },
  uStatic: { value: null as THREE.Texture | null },
  uStaticOn: { value: 0 },
  uTime: { value: 0 },
  /** temps qu'il fait : neige au sol, flaques, soleil, ciel couvert, pluie (0 à 1) */
  uCover: { value: 0.9 }, uWet: { value: 0 }, uSun: { value: 0 }, uGrey: { value: 0.5 }, uRain: { value: 0 },
};
export const SKY_NIGHT = new THREE.Color(0.26, 0.3, 0.52), SKY_DAY = new THREE.Color(1.0, 1.08, 1.2);
/** direction du soleil (et de la lune) : au nord, un peu à gauche de la baie */
export const SUN = new THREE.Vector3(-0.2877, 0.46, -0.84).normalize();
export type Probe = { up: { value: THREE.Color }; down: { value: THREE.Color }; /** soleil reçu dehors */ sun: { value: THREE.Color } };
export const makeProbe = (): Probe => ({ up: { value: new THREE.Color() }, down: { value: new THREE.Color() }, sun: { value: new THREE.Color(0, 0, 0) } });
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Lumière ambiante en un point, pour les objets mobiles et le sapin. */
export function probeAt(p: { x: number; y: number; z: number }, out: Probe, shade = 0) {
  // murs, sol et plafond clairs renvoient beaucoup de lumière ; les ombres tirent vers le lilas
  const up = [1.05, 1.03, 1.06], dn = [0.98, 0.93, 1.1];
  const inKitchen = p.x > SALON.x1 + 0.1;
  for (const l of LIGHTS) {
    if (l.live || (l.pos[0] > SALON.x1) !== inKitchen) continue;
    const dx = l.pos[0] - p.x, dy = l.pos[1] - p.y, dz = l.pos[2] - p.z;
    const r2 = dx * dx + dy * dy + dz * dz + l.radius * l.radius + 0.25;
    const e = l.power / r2, k = dy / Math.sqrt(r2);
    const u = e * (0.32 + 0.5 * Math.max(0, k)), d = e * (0.14 + 0.4 * Math.max(0, -k));
    for (let i = 0; i < 3; i++) { up[i] += u * l.color[i]; dn[i] += d * l.color[i]; }
  }
  // dehors : lumière du ciel et de la neige, selon l'heure et le temps ; passage en douceur sous le linteau
  const k = Math.min(1, Math.max(0, (-4.7 - p.z) / 1.6)), day = shared.uDay.value, grey = shared.uGrey.value, room = Math.max(0.2, shared.uRoom.value), sun = shared.uSun.value * (1 - shade) * k;
  if (k > 0) {
    const sky = [mix(0.3, 2.0, day), mix(0.36, 2.1, day), mix(0.78, 2.35, day)], snow = [mix(0.2, 1.7, day), mix(0.25, 1.8, day), mix(0.62, 2.2, day)], dim = 1 - grey * 0.22;
    for (let i = 0; i < 3; i++) { up[i] = mix(up[i], (sky[i] * dim) / room, k); dn[i] = mix(dn[i], (snow[i] * dim) / room, k); }
  }
  out.sun.value.setRGB(mix(0.18, 1.5, day) * sun, mix(0.22, 1.35, day) * sun, mix(0.42, 1.05, day) * sun);
  out.up.value.setRGB(up[0], up[1], up[2]);
  out.down.value.setRGB(dn[0], dn[1], dn[2]);
}

const FRAG_HEAD = /* glsl */ `
uniform float uRoom; uniform vec3 uSky; uniform float uStaticOn;
uniform sampler2D uStatic;
#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float softShadow( sampler2D map, vec2 size, float bias, float radius, vec4 coord ) {
  vec3 c = coord.xyz / coord.w;
  c.z += bias;
  if ( c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1. ) return 1.;
  float a = ign( gl_FragCoord.xy ) * 6.2831853, s = 0.;
  for ( int i = 0; i < TAPS; i ++ ) {
    float r = sqrt( ( float( i ) + .5 ) / float( TAPS ) ) * radius, t = float( i ) * 2.3999632 + a;
    s += step( c.z, unpackRGBAToDepth( texture2D( map, c.xy + vec2( cos( t ), sin( t ) ) * r / size ) ) );
  }
  return s / float( TAPS );
}
#endif
`;
const SHADOW_CALL = 'getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] )';
const AMBIENT = 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );';

/** ombre franche en deux paliers */
const CEL = 'float cel( float x ) { return .62 * smoothstep( .02, .09, x ) + .38 * smoothstep( .5, .58, x ); }';
/** pièce toujours claire : épaule douce vers le blanc, et ombres remontées vers le lilas */
const LIFT = 'float lum = dot( baked, vec3( .3, .59, .11 ) ) + 1e-4; baked = baked / lum * mix( 1.3, 3.2, uRoom ) * ( 1. - exp( - lum * .95 ) ) + vec3( .5, .49, .62 ) * exp( - lum * .8 ) * ( .25 + .75 * uRoom );';
const DOT = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';

export type Mode = 'vertex' | 'map' | Probe;
let TAPS = 6;
export const setTaps = (n: number) => { TAPS = n; };

export type PatchOptions = {
  vcolor?: boolean;
  /** GLSL ajouté dans le vertex shader après <begin_vertex> (variable : transformed) */
  move?: string;
  /** GLSL ajouté après <map_fragment> (variable : diffuseColor) */
  tint?: string;
  /** surface lumineuse : intensité */
  glow?: number;
  /** déclarations communes */
  head?: string;
  headVertex?: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** lumière traversant le feuillage */
  translucent?: number;
};
export function patch<T extends THREE.MeshStandardMaterial>(mat: T, mode: Mode, o: PatchOptions = {}): T {
  const kind = typeof mode === 'string' ? mode : 'probe';
  mat.onBeforeCompile = (s) => {
    if (!s.fragmentShader.includes('#include <lights_fragment_begin>')) return;
    Object.assign(s.uniforms, shared, o.uniforms ?? {});
    if (typeof mode !== 'string') Object.assign(s.uniforms, { uUp: mode.up, uDown: mode.down, uSunC: mode.sun });
    const flat = kind !== 'map', world = !!o.tint?.includes('vWorld');
    const vary = (world ? 'varying vec3 vWorld; varying vec3 vWn;' : '') + { vertex: 'centroid varying vec4 vLit;', map: 'centroid varying vec2 vLm;', probe: '' }[kind] + (o.vcolor ? 'centroid varying vec3 vTint;' : '');
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\n${vary}\n${{ vertex: 'attribute vec4 _light;', map: 'attribute vec2 uv1;', probe: '' }[kind]}\n${o.vcolor ? 'attribute vec4 _tint;' : ''}\n${o.headVertex ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${{ vertex: 'vLit = _light;', map: 'vLm = uv1;', probe: '' }[kind]}\n${o.vcolor ? 'vTint = _tint.rgb;' : ''}\n${o.move ?? ''}\n${world ? 'vWorld = ( modelMatrix * vec4( transformed, 1. ) ).xyz; vWn = normalize( mat3( modelMatrix ) * objectNormal );' : ''}`);
    const baked = {
      vertex: `vec4 lit = clamp( vLit, 0., 1. ); lit *= lit; vec3 baked = lit.rgb * ${BAKE_MAX.toFixed(1)} * uRoom + lit.a * PI * uSky;`,
      map: `vec3 lm = texture2D( uLightTex, vec2( vLm.x, vLm.y * .5 ) ).rgb; float lw = texture2D( uLightTex, vec2( vLm.x, vLm.y * .5 + .5 ) ).g;
        vec3 baked = lm * lm * ${BAKE_MAX.toFixed(1)} * uRoom + lw * lw * PI * uSky;`,
      probe: `vec3 wn = inverseTransformDirection( normal, viewMatrix );
        vec3 baked = mix( uDown, uUp, smoothstep( -.25, .3, wn.y ) ) * uRoom + uSky * .5 * saturate( .4 - wn.z * .6 );
        vec3 sunny = uSunC * cel( dot( wn, vec3( ${SUN.toArray().map((v) => v.toFixed(4)).join(', ')} ) ) );`,
    }[kind];
    const lights = THREE.ShaderChunk.lights_fragment_begin
      .replace(SHADOW_CALL, 'softShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) * ( uStaticOn > .5 ? softShadow( uStatic, spotLightShadow.shadowMapSize, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1. )')
      .replace(AMBIENT, `${AMBIENT}\n${baked}\n${LIFT}\n${kind === 'probe' ? 'baked += sunny;' : ''}\nirradiance += baked;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n#define TAPS ${TAPS}\n${flat ? CEL : ''}\nuniform float uTime;\n${vary}\n${kind === 'map' ? 'uniform sampler2D uLightTex;' : ''}${kind === 'probe' ? 'uniform vec3 uUp; uniform vec3 uDown; uniform vec3 uSunC;' : ''}\n${o.head ?? ''}`)
      .replace('void main() {', `${FRAG_HEAD}\nvoid main() {`)
      .replace('#include <lights_physical_pars_fragment>', flat ? THREE.ShaderChunk.lights_physical_pars_fragment.replace(DOT, 'float dotNL = cel( dot( geometryNormal, directLight.direction ) );') : '#include <lights_physical_pars_fragment>')
      .replace('#include <emissivemap_fragment>', o.glow ? `totalEmissiveRadiance = ${o.vcolor ? 'vTint * vTint' : 'diffuseColor.rgb'} * ${o.glow.toFixed(2)} * mix( .5, 1., uRoom ); diffuseColor.rgb *= .1;` : '#include <emissivemap_fragment>')
      .replace('#include <map_fragment>', `#include <map_fragment>\n${o.vcolor ? 'diffuseColor.rgb *= vTint * vTint;' : ''}\n${o.tint ?? ''}`)
      .replace('#include <lights_fragment_begin>', lights)
      // garde-fou : un point aberrant deviendrait une grosse tache avec le halo
      .replace('#include <opaque_fragment>', 'if ( ! ( dot( outgoingLight, vec3( 1. ) ) < 1e4 ) ) outgoingLight = vec3( 0. );\noutgoingLight = min( outgoingLight, vec3( 9. ) );\n#include <opaque_fragment>')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        iblIrradiance = vec3( 0. );
        radiance *= clamp( dot( baked, vec3( .3, .59, .11 ) ) * .55 + .1, 0., 1. ) * mix( .2, 1., uRoom );
        ${kind === 'probe' ? 'float rim = 1. - saturate( dot( normal, geometryViewDir ) ); reflectedLight.directDiffuse += diffuseColor.rgb * baked * .34 * smoothstep( .62, .72, rim ) * smoothstep( -.3, .4, wn.y );' : ''}
        ${o.translucent ? `reflectedLight.directDiffuse += diffuseColor.rgb * ${o.translucent.toFixed(2)} * baked;` : ''}`);
  };
  mat.customProgramCacheKey = () => `${kind}|${TAPS}|${o.vcolor ?? 0}|${o.glow ?? 0}|${o.move ?? ''}|${o.tint ?? ''}|${o.head ?? ''}|${o.translucent ?? 0}`;
  return mat;
}
/** Matériau simple pour un objet mobile éclairé par une sonde. */
export const probeMat = (p: THREE.MeshStandardMaterialParameters, probe: Probe, o: PatchOptions = {}) => patch(new THREE.MeshStandardMaterial(p), probe, o);
