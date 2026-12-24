/** Filtres des photos : Anime net, Fête, Neige. Le même calcul sert à l'aperçu et à l'image finale. */
import * as THREE from 'three';
import { Effect } from 'postprocessing';

export const FILTERS = ['aucun', 'anime', 'fete', 'neige'] as const;
export type Filter = (typeof FILTERS)[number];
const FRAG = /* glsl */ `
uniform float uMode, uWide; uniform vec4 uFrame;
float h1( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
/** semis de ronds doux : x intensité, y teinte */
vec2 dots( vec2 p, float s, float keep, float soft ) { p *= s; vec2 i = floor( p ), r = vec2( 0. );
  for ( int y = -1; y < 2; y ++ ) for ( int x = -1; x < 2; x ++ ) { vec2 c = i + vec2( float( x ), float( y ) ); float h = h1( c ); if ( h > keep ) continue;
    vec2 o = c + .2 + .6 * vec2( h1( c + 3.1 ), h1( c + 8.7 ) ); float z = .16 + .3 * h1( c + 5.5 ), d = length( p - o ), a = ( 1. - smoothstep( z * ( 1. - soft ), z, d ) ) * ( .35 + .65 * h1( c + 1.7 ) );
    if ( a > r.x ) r = vec2( a, h1( c + 11.3 ) ); } return r; }
void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
  outputColor = inputColor; if ( uMode < .5 ) return;
  vec3 c = clamp( inputColor.rgb, 0., 1. ); vec2 f = ( uv - uFrame.xy ) / uFrame.zw, g = ( f - .5 ) * vec2( uWide, 1. ); float l = dot( c, vec3( .2126, .7152, .0722 ) ), edge = length( f - .5 ) * 1.42;
  if ( uMode < 1.5 ) {
    // contours plus francs, couleurs plus vives, contraste
    vec2 e = uFrame.zw * .0011 * vec2( 1. / uWide, 1. ); vec3 b = ( texture2D( inputBuffer, uv + vec2( e.x, 0. ) ).rgb + texture2D( inputBuffer, uv - vec2( e.x, 0. ) ).rgb + texture2D( inputBuffer, uv + vec2( 0., e.y ) ).rgb + texture2D( inputBuffer, uv - vec2( 0., e.y ) ).rgb ) * .25;
    c += clamp( min( texture2D( inputBuffer, uv ).rgb, vec3( 1. ) ) - min( b, vec3( 1. ) ), -.25, .25 ) * .8;
    c = max( mix( vec3( l ), c, 1.28 ), 0. ); vec3 s = sqrt( min( c, 1. ) ); s = mix( s, s * s * ( 3. - 2. * s ), .45 ); c = s * s;
  } else if ( uMode < 2.5 ) {
    c = mix( vec3( l ), c, 1.14 ) * vec3( 1.06, .97, .93 ); c = mix( c, c * vec3( 1.05, .72, .86 ), smoothstep( .45, 1.05, edge ) * .7 );
    vec2 a = dots( g + 3., 7., .5, .3 ), b = dots( g + 9., 13., .42, .5 ); float k = smoothstep( .42, .95, edge );
    vec3 p = a.y < .33 ? vec3( 1., .32, .56 ) : a.y < .66 ? vec3( 1., .72, .2 ) : vec3( .32, .45, 1. ), q = b.y < .5 ? vec3( 1., .82, .4 ) : vec3( 1., .5, .72 );
    c = 1. - ( 1. - c ) * ( 1. - p * a.x * k * .5 ) * ( 1. - q * b.x * k * .55 );
  } else {
    c = mix( vec3( l ), c, .9 ) * vec3( .93, .985, 1.07 ); c = mix( c, vec3( .8, .9, 1. ), smoothstep( .55, 1.12, edge + ( h1( floor( g * 90. ) ) - .5 ) * .02 ) * .72 );
    float n = max( dots( g + 5., 9., .36, .75 ).x * .85, max( dots( g + 1., 19., .34, .6 ).x, dots( g + 7., 4., .2, .95 ).x * .55 ) ); c = mix( c, vec3( 1. ), n * mix( .12, .95, smoothstep( .3, .85, edge ) ) );
  }
  outputColor = vec4( clamp( c, 0., 1. ), inputColor.a );
}`;
export class LookEffect extends Effect {
  constructor() { super('LookEffect', FRAG, { uniforms: new Map<string, THREE.Uniform>([['uMode', new THREE.Uniform(0)], ['uWide', new THREE.Uniform(1)], ['uFrame', new THREE.Uniform(new THREE.Vector4(0, 0, 1, 1))]]) }); }
  private v<T>(k: string) { return this.uniforms.get(k) as THREE.Uniform<T>; }
  /** cadre : position (bas gauche) et taille de la photo dans l'image calculée, de 0 à 1 */
  use(f: Filter, wide = 1, x = 0, y = 0, w = 1, h = 1) { this.v<number>('uMode').value = FILTERS.indexOf(f); this.v<number>('uWide').value = wide; this.v<THREE.Vector4>('uFrame').value.set(x, y, w, h); }
}
