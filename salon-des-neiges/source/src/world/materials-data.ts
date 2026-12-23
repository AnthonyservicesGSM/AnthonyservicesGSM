/** Matériaux : partagé entre la fabrication (tools/) et le site (src/). Aucune photo : tout est couleur et motif calculé. */
export type MatDef = {
  color?: number;
  rough?: number;
  metal?: number;
  /** réflectance moyenne (linéaire) utilisée par le précalcul de lumière */
  alb: [number, number, number];
  double?: boolean;
  /** couleur portée par chaque sommet */
  vcolor?: boolean;
  /** surface lumineuse : la couleur du sommet multipliée par cette intensité */
  glow?: number;
  /** motif GLSL (variables : diffuseColor, vWorld, vWn) */
  tint?: string;
};
/** trait fin et net, à distance d de son axe (mètres) ; a : coordonnée continue, pour l'épaisseur d'un pixel */
export const PATTERN_HEAD = /* glsl */ `
float seam( float d, float w, float a ) { float f = fwidth( a ) + 1e-5; return ( 1. - smoothstep( w, w + f * 1.2, d ) ) * min( 1., w * 2.5 / f ); }
float ph( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float pn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( ph( i ), ph( i + vec2( 1, 0 ) ), f.x ), mix( ph( i + vec2( 0, 1 ) ), ph( i + 1. ), f.x ), f.y ); }`;

export const MATERIALS: Record<string, MatDef> = {
  // grands panneaux clairs : joints creux tous les 1,5 m, et une ligne à 2,75 m dans le salon
  wall: {
    color: 0xfafafa, rough: 0.85, alb: [0.86, 0.86, 0.87],
    tint: `if ( abs( vWn.y ) < .5 ) { float a = abs( vWn.x ) > .5 ? vWorld.z - .25 : vWorld.x; float d = abs( fract( a / 1.5 + .5 ) - .5 ) * 1.5;
      float s = seam( d, .006, a ); if ( vWorld.x < 6.1 ) s = max( s, seam( abs( vWorld.y - 2.75 ), .006, vWorld.y ) ); diffuseColor.rgb *= mix( vec3( 1. ), vec3( .62, .63, .72 ), s ); }`,
  },
  // moquette épaisse : touffes fines et larges traces de passage
  carpet: {
    color: 0xedeaf6, rough: 1, alb: [0.8, 0.78, 0.88],
    tint: `vec2 c = vWorld.xz; float far = clamp( fwidth( c.x + c.y ) * 26., 0., 1. );
      float tuft = mix( pn( c * 95. ) * .6 + pn( c * 47. + 9. ) * .4, .5, far ), wide = pn( c * 1.7 ) * .6 + pn( c * vec2( 5., 2. ) + 4. ) * .4;
      diffuseColor.rgb *= ( .86 + .24 * tuft ) * ( .965 + .06 * wide );`,
  },
  tile: {
    color: 0xf3f4f8, rough: 0.35, alb: [0.82, 0.82, 0.84],
    tint: `vec2 g = abs( fract( vWorld.xz / .75 ) - .5 ) * .75; diffuseColor.rgb *= mix( vec3( 1. ), vec3( .74, .76, .84 ), max( seam( .375 - g.x, .0035, vWorld.x ), seam( .375 - g.y, .0035, vWorld.z ) ) );`,
  },
  paint: { vcolor: true, rough: 0.62, alb: [0.6, 0.6, 0.6] },
  gloss: { vcolor: true, rough: 0.2, alb: [0.6, 0.6, 0.6] },
  soft: { vcolor: true, rough: 1, alb: [0.6, 0.6, 0.6], double: true },
  glow: { vcolor: true, rough: 1, glow: 1.7, alb: [0.9, 0.9, 0.9] },
};
