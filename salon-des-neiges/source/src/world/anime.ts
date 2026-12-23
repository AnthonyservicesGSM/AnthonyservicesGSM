/** Dernière passe : traits fins autour des volumes, et grand-angle doux. */
import * as THREE from 'three';
import { Effect, EffectAttribute } from 'postprocessing';

/*
 * La profondeur brute varie comme 1/z : sur un plan, sa dérivée seconde à l'écran est nulle.
 * Elle ne ressort donc qu'aux contours et aux arêtes, jamais sur un mur vu de biais.
 */
const FRAG = /* glsl */ `
uniform float uInk, uLens, uPixel, uStep;
void mainUv( inout vec2 uv ) {
  if ( uLens > 0. ) { vec2 c = uv * 2. - 1., a = c * vec2( aspect, 1. ) / sqrt( aspect * aspect + 1. ); uv = c * ( 1. + uLens * dot( a, a ) ) / ( 1. + uLens ) * .5 + .5; }
}
void mainImage( const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor ) {
  vec2 e = texelSize * uStep;
  float l = readDepth( uv - vec2( e.x, 0. ) ), r = readDepth( uv + vec2( e.x, 0. ) ), u = readDepth( uv + vec2( 0., e.y ) ), b = readDepth( uv - vec2( 0., e.y ) );
  float near = max( 1. - depth, 1e-5 ), h = ( l + r - 2. * depth ) / near, v = ( u + b - 2. * depth ) / near;
  // positif : bord d'un objet devant le fond ; négatif : creux, tracé plus légèrement
  float k = max( h, v ) / uPixel, hollow = - min( h, v ) / uPixel;
  float line = smoothstep( .55, 1.5, k ) + .5 * smoothstep( .7, 1.6, hollow ) * ( 1. - smoothstep( 6., 14., hollow ) );
  float z = cameraNear / near;
  line = min( line, 1. ) * uInk * mix( 1., .38, smoothstep( 4., 13., z ) );
  outputColor = vec4( mix( inputColor.rgb, min( inputColor.rgb, vec3( 1. ) ) * vec3( .2, .17, .36 ), line ), inputColor.a );
}`;
export class AnimeEffect extends Effect {
  constructor() {
    super('AnimeEffect', FRAG, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([['uInk', new THREE.Uniform(0.62)], ['uLens', new THREE.Uniform(0)], ['uPixel', new THREE.Uniform(0.002)], ['uStep', new THREE.Uniform(1)]]),
    });
  }
  private set(k: string, v: number) { (this.uniforms.get(k) as THREE.Uniform<number>).value = v; }
  /** fov en degrés, h en pixels rendus, ratio = pixels rendus par pixel d'écran */
  size(fov: number, h: number, ratio: number) {
    const step = Math.max(1, ratio * 0.6);
    this.set('uStep', step);
    this.set('uPixel', (2 * Math.tan((fov * Math.PI) / 360) * step) / h);
  }
  lens(k: number) { this.set('uLens', k); }
}
