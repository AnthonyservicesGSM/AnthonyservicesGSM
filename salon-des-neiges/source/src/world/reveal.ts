/** Apparition de la maison : un nuage de points de lumière qui se densifie du cœur vers l'extérieur, en 3 s. */
import * as THREE from 'three';
import { Effect, EffectAttribute } from 'postprocessing';

export const REVEAL = 3;
/** cœur : le sapin */
const CORE = new THREE.Vector3(-3.2, 1.5, -2.2);
const ease = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
/** rayons du nuage et de la matière, en mètres, à l'instant t */
export const waves = (t: number) => ({ cloud: 0.6 + 13.5 * Math.sqrt(Math.min(1, Math.max(0, t / 2))) * Math.min(1, t / 0.5) + ease((t - 1.5) / 1) * 10, solid: -0.8 + 11.8 * Math.min(1, Math.max(0, (t - 0.55) / 1.95)) ** 1.25 + ease((t - 2.3) / (REVEAL - 2.3)) * 10 });

const FRAG = /* glsl */ `
uniform mat4 uBack; uniform float uCloud, uSolid, uClock;
float h3( vec3 p ) { p = fract( p * vec3( .1031, .11369, .13787 ) ); p += dot( p, p.yzx + 19.19 ); return fract( ( p.x + p.y ) * p.z ); }
/** points posés sur les volumes, tirés au sort dans une grille de l'espace */
float specks( vec3 w, float s, float fill, float px ) { vec3 q = w / s, i = floor( q ); float h = h3( i + 7. ); if ( h > fill ) return 0.;
  vec3 o = i + .3 + .4 * vec3( h3( i + 1.3 ), h3( i + 2.7 ), h3( i + 4.1 ) ); vec3 d = ( q - o ) * s; float r = max( s * .13, px * 1.1 );
  // le point suit la surface : on ne garde que l'écart vu de face
  vec3 v = normalize( w - uEye ); d -= v * dot( d, v ); float l = length( d ); return ( 1. - smoothstep( r * .35, r, l ) ) * ( .45 + .55 * h3( i + 9.2 ) ) * ( .75 + .25 * sin( uClock * 9. + h * 90. ) ); }
void mainImage( const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor ) {
  vec4 p = uBack * vec4( uv * 2. - 1., depth * 2. - 1., 1. ); vec3 w = p.xyz / p.w; float far = length( w - uEye );
  // le jardin et le ciel, très loin, sont ramenés près de la maison
  float m = length( w - vec3( ${CORE.toArray().map((v) => v.toFixed(2)).join(', ')} ) ); m = m < 12. ? m : 12. + 6. * ( 1. - exp( ( 12. - m ) / 16. ) );
  m += ( sin( w.x * 3.1 + w.y * 2.3 ) + sin( w.z * 2.7 - w.y * 3.4 + 1. ) + sin( w.x * 6.3 - w.z * 5.1 ) * .5 ) * .16;
  float solid = smoothstep( uSolid, uSolid - 1.4, m ), rim = exp( - pow( ( m - uSolid ) / .42, 2. ) ), dens = clamp( ( uCloud - m ) / 4.5, 0., 1. );
  vec3 blue = vec3( .1, .28, 1.25 ), rose = vec3( 1.3, .16, .72 ), tint = mix( blue, rose, smoothstep( -.7, .7, sin( w.x * .7 + w.y * 1.1 - w.z * .6 + uClock * 1.6 ) ) );
  float px = far * .0011, dots = max( specks( w, .15, dens * .8, px ), max( specks( w + 3.3, .075, dens * dens, px ) * .85, specks( w + 8.1, .34, dens, px ) ) );
  vec3 night = mix( vec3( .012, .014, .05 ), vec3( .05, .03, .12 ), uv.y ), c = night + dots * mix( tint * 1.5, vec3( 1.5 ), .25 ) + min( inputColor.rgb, vec3( 1. ) ) * dens * dens * .1;
  c = mix( c, inputColor.rgb, solid ) + rim * tint * ( .55 + dots * 1.6 ) * step( .01, uSolid + .6 );
  outputColor = vec4( c, 1. );
}`;
export class RevealEffect extends Effect {
  private eye = new THREE.Uniform(new THREE.Vector3());
  private back = new THREE.Uniform(new THREE.Matrix4());
  constructor() {
    const u = new Map<string, THREE.Uniform>([['uCloud', new THREE.Uniform(0)], ['uSolid', new THREE.Uniform(0)], ['uClock', new THREE.Uniform(0)]]);
    super('RevealEffect', 'uniform vec3 uEye;\n' + FRAG, { attributes: EffectAttribute.DEPTH, uniforms: u });
    this.uniforms.set('uEye', this.eye); this.uniforms.set('uBack', this.back);
  }
  at(t: number, c: THREE.PerspectiveCamera) {
    const w = waves(t), set = (k: string, v: number) => { (this.uniforms.get(k) as THREE.Uniform<number>).value = v; };
    set('uCloud', w.cloud); set('uSolid', w.solid); set('uClock', t); c.updateMatrixWorld();
    this.eye.value.setFromMatrixPosition(c.matrixWorld); this.back.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
  }
}
/** vol de drone : il part du sapin, tourne en s'élevant, puis descend derrière le personnage */
const PATH = new THREE.CatmullRomCurve3([[1.2, 1.0, 1.6], [3.9, 2.3, -1.2], [4.9, 3.9, 1.6], [3.2, 3.5, 4.1], [0.9, 2.5, 4.5]].map((p) => new THREE.Vector3(...(p as [number, number, number]))), false, 'centripetal');
const LOOK = new THREE.CatmullRomCurve3([[-3.3, 1.5, -2.4], [-3.0, 1.7, -1.6], [-2.4, 1.4, -0.6], [-1.6, 1.3, -1.4], [-0.6, 1.35, -1.6]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
export const FLIGHT = 4;
export function drone(t: number) { const k = ease(t / FLIGHT) * 0.6 + Math.min(1, Math.max(0, t / FLIGHT)) * 0.4; return { pos: PATH.getPoint(k).toArray() as [number, number, number], look: LOOK.getPoint(k).toArray() as [number, number, number] }; }
