import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hasard, matierePeinte, place, teinter } from '../noyau/outils';
import { temps } from './exterieur';
import { canaux } from './lumiere';

const FIN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const BRUIT = `float h2( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float n2( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f*f*(3.0-2.0*f); return mix( mix( h2(i), h2(i+vec2(1,0)), f.x ), mix( h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x ), f.y ); }
float fb( vec2 p ){ return n2( p ) * 0.55 + n2( p * 2.1 + 3.0 ) * 0.3 + n2( p * 4.3 + 9.0 ) * 0.15; }`;

/** Feu de cheminée : bûches, braises, flammes, étincelles, lumière vacillante, pare-feu. */
export class Cheminee {
  readonly groupe = new THREE.Group();
  readonly lumiere = new THREE.PointLight('#ff7a2a', 9, 9, 1.8);
  private vigueur = { value: 1 };
  private poussee = 0;
  constructor(noir: THREE.Material) {
    const r = hasard(5);
    const fx = -5.66, fz = 1.0;
    // bûches (bois brûlé dessous, braise en émission)
    const buches: THREE.BufferGeometry[] = [];
    const b = (x: number, y: number, z: number, l: number, ray: number, ry: number, rz: number) => {
      const g = new THREE.CylinderGeometry(ray, ray * 1.08, l, 10, 5).rotateX(Math.PI / 2);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setXY(i, p.getX(i) * (0.9 + r() * 0.2), p.getY(i) * (0.9 + r() * 0.2));
      g.computeVertexNormals();
      buches.push(place(g, x, y, z, rz, ry, 0));
    };
    b(fx - 0.08, 0.15, fz, 0.92, 0.065, 0.08, 0);
    b(fx + 0.1, 0.15, fz + 0.02, 0.88, 0.07, -0.1, 0);
    b(fx + 0.0, 0.26, fz - 0.08, 0.72, 0.06, 0.55, 0.1);
    b(fx + 0.02, 0.35, fz + 0.1, 0.6, 0.05, -0.6, -0.12);
    const mb = new THREE.ShaderMaterial({
      uniforms: { t: temps, v: this.vigueur },
      vertexShader: 'varying vec3 w; varying vec3 n; void main(){ w = position; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec3 w; varying vec3 n; uniform float t, v; ${BRUIT}
        void main(){ float e = fb( vec2( w.z * 14.0, w.y * 22.0 + w.x * 18.0 ) );
        float br = smoothstep( 0.42, 0.72, e + 0.1 * sin( t * 1.7 + w.z * 9.0 ) - n.y * 0.16 );
        vec3 c = mix( vec3( 0.03, 0.02, 0.016 ), vec3( 0.11, 0.07, 0.045 ), e ) * ( 0.7 + 0.5 * v );
        c += vec3( 2.6, 0.52, 0.06 ) * br * ( 0.5 + 0.7 * v ); gl_FragColor = vec4( c, 1.0 ); ${FIN} }`,
    });
    this.groupe.add(new THREE.Mesh(mergeGeometries(buches.map((g) => g.toNonIndexed()))!, mb));
    // lit de braises
    const lit = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
    lit.scale(0.21, 1, 0.5).translate(fx, 0.075, fz);
    this.groupe.add(new THREE.Mesh(lit, new THREE.ShaderMaterial({
      uniforms: { t: temps, v: this.vigueur },
      vertexShader: 'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec3 w; uniform float t, v; ${BRUIT} void main(){ float e = fb( w.xz * 30.0 ) ; float p = smoothstep( 0.35, 0.8, e + 0.12 * n2( w.xz * 9.0 + t * 0.4 ) );
        gl_FragColor = vec4( mix( vec3( 0.05, 0.03, 0.025 ), vec3( 3.0, 0.7, 0.08 ), p * ( 0.6 + 0.5 * v ) ), 1.0 ); ${FIN} }`,
    })));
    // chenets et grille
    const fer: THREE.BufferGeometry[] = [];
    for (const z of [fz - 0.33, fz + 0.33]) {
      fer.push(place(new THREE.BoxGeometry(0.4, 0.02, 0.025), fx + 0.02, 0.085, z));
      fer.push(place(new THREE.CylinderGeometry(0.014, 0.018, 0.3, 8), fx + 0.2, 0.2, z), place(new THREE.SphereGeometry(0.03, 10, 8), fx + 0.2, 0.37, z));
    }
    // flammes : cinq nappes croisées, un seul maillage
    const nappes: THREE.BufferGeometry[] = [];
    const nappe = (x: number, z: number, l: number, h: number, ry: number, d: number) => {
      const g = new THREE.PlaneGeometry(l, h);
      g.translate(0, h / 2, 0).rotateY(ry).translate(x, 0.12, z);
      g.setAttribute('d', new THREE.Float32BufferAttribute(new Array(4).fill(d), 1));
      nappes.push(g);
    };
    nappe(fx - 0.06, fz, 0.95, 0.74, Math.PI / 2, 0);
    nappe(fx + 0.07, fz + 0.03, 0.85, 0.6, Math.PI / 2 + 0.1, 3.1);
    nappe(fx + 0.15, fz - 0.06, 0.62, 0.42, Math.PI / 2 - 0.12, 7.7);
    nappe(fx, fz - 0.17, 0.4, 0.56, 0.35, 11.3);
    nappe(fx, fz + 0.17, 0.4, 0.5, -0.3, 17.9);
    const mf = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { t: temps, v: this.vigueur },
      vertexShader: 'attribute float d; varying float D; varying vec2 u; void main(){ u = uv; D = d; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec2 u; varying float D; uniform float t, v; ${BRUIT}
        void main(){ vec2 p = u; float x = ( p.x - 0.5 ) * 2.0; float y = p.y / ( 0.62 + 0.4 * v );
        float n = fb( vec2( x * 2.2 + D, y * 2.4 - t * 1.9 + D ) ); float m = n2( vec2( x * 1.3 + D * 2.0, t * 0.8 ) );
        x += ( n - 0.5 ) * 0.9 * y;
        float langues = 0.55 + 0.45 * sin( x * 5.0 + D + m * 3.0 );
        float f = ( 1.0 - y / ( 0.42 + 0.6 * langues * m + 0.18 ) ) - pow( abs( x ), 2.4 ) * 0.9 + ( n - 0.5 ) * 0.9;
        f *= smoothstep( 0.0, 0.07, p.y ) * smoothstep( 1.0, 0.75, abs( ( p.x - 0.5 ) * 2.0 ) ) * smoothstep( 1.0, 0.8, p.y );
        f = clamp( f * 1.5, 0.0, 1.0 );
        vec3 c = mix( vec3( 1.0, 0.13, 0.01 ), vec3( 1.0, 0.5, 0.08 ), smoothstep( 0.1, 0.55, f ) ); c = mix( c, vec3( 1.0, 0.86, 0.5 ), smoothstep( 0.55, 1.0, f ) );
        gl_FragColor = vec4( c * f * 1.15, f ); ${FIN} }`,
    });
    const flammes = new THREE.Mesh(mergeGeometries(nappes)!, mf);
    flammes.renderOrder = 6;
    this.groupe.add(flammes);
    // étincelles
    const n = 46, pos = new Float32Array(n * 3), al = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([fx + (r() - 0.5) * 0.25, 0, fz + (r() - 0.5) * 0.75], i * 3);
      al[i] = r();
    }
    const ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    ge.setAttribute('a', new THREE.BufferAttribute(al, 1));
    const et = new THREE.Points(ge, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: temps, v: this.vigueur },
      vertexShader: `attribute float a; uniform float t, v; varying float o; void main(){ float k = fract( t * ( 0.25 + a * 0.3 ) + a * 13.0 ); vec3 p = position;
        p.y = 0.15 + k * 0.78; p.x += sin( k * 9.0 + a * 50.0 ) * 0.05; p.z += sin( k * 7.0 + a * 30.0 ) * 0.09;
        o = ( 1.0 - k ) * step( a, 0.25 + 0.55 * v ); vec4 q = modelViewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * q; gl_PointSize = 22.0 * ( 0.5 + a ) / -q.z; }`,
      fragmentShader: `varying float o; void main(){ float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vec3( 2.4, 0.9, 0.2 ), o * smoothstep( 0.5, 0.0, d ) ); ${FIN} }`,
    }));
    et.frustumCulled = false;
    et.renderOrder = 7;
    this.groupe.add(et);

    // pare-feu : cadre en fer forgé et fine grille
    const px = -5.22, hz = 0.58, hp = 0.74;
    const tige = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, e = 0.011) => {
      const a = new THREE.Vector3(x0, y0, z0), c = new THREE.Vector3(x1, y1, z1);
      const g = new THREE.CylinderGeometry(e, e, a.distanceTo(c), 6);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize()));
      const mi = a.add(c).multiplyScalar(0.5);
      fer.push(g.translate(mi.x, mi.y, mi.z));
    };
    tige(px, 0.09, fz - hz, px, 0.09, fz + hz);
    tige(px, 0.09, fz - hz, px, hp - 0.12, fz - hz);
    tige(px, 0.09, fz + hz, px, hp - 0.12, fz + hz);
    let pz = fz - hz, py = hp - 0.12;
    for (let i = 1; i <= 12; i++) {
      const a = i / 12, z = fz - hz + 2 * hz * a, y = hp - 0.12 + Math.sin(a * Math.PI) * 0.12;
      tige(px, py, pz, px, y, z);
      pz = z;
      py = y;
    }
    for (const z of [fz - 0.42, fz + 0.42]) tige(px - 0.06, 0.05, z, px + 0.07, 0.05, z, 0.014), tige(px, 0.05, z, px, 0.1, z, 0.014);
    for (const z of [fz - 0.29, fz, fz + 0.29]) tige(px, 0.09, z, px, hp - 0.12 + Math.sin(((z - fz + hz) / (2 * hz)) * Math.PI) * 0.12, z, 0.006);
    this.groupe.add(new THREE.Mesh(mergeGeometries(fer.map((g) => { const k = g.toNonIndexed(); k.deleteAttribute('uv'); return k; }))!, noir));
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(2 * hz, hp - 0.12 - 0.09).rotateY(Math.PI / 2).translate(px, (hp - 0.12 + 0.09) / 2, fz), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'varying vec3 w; void main(){ vec2 g = abs( fract( vec2( w.z + w.y, w.z - w.y ) * 48.0 ) - 0.5 ); float l = 1.0 - smoothstep( 0.05, 0.16, min( g.x, g.y ) ); gl_FragColor = vec4( 0.01, 0.008, 0.007, 0.12 + 0.36 * l ); }',
    }));
    grille.renderOrder = 8;
    this.groupe.add(grille);

    this.lumiere.position.set(-5.05, 0.62, fz);
    this.groupe.add(this.lumiere);

    // panier à bûches : rondins posés dans le panier
    const rondins: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const k = [[-0.1, 0.12], [0.02, 0.11], [0.13, 0.12], [-0.04, 0.21], [0.08, 0.21], [-0.12, 0.2], [0.02, 0.3]][i];
      const c = place(new THREE.CylinderGeometry(0.05, 0.052, 0.36, 9), 0, 0, 0, Math.PI / 2, 0, 0);
      rondins.push(place(teinter(c, i % 2 ? '#3d2c20' : '#4a3626', 0, 0.95), -5.7 + k[0], k[1], 2.5, 0, (i % 3) * 0.05 - 0.05, 0));
    }
    this.groupe.add(new THREE.Mesh(mergeGeometries(rondins)!, matierePeinte()));
  }
  /** Le bouton « Attiser » : les flammes montent puis se calment. */
  attiser(): void {
    this.poussee = 1;
  }
  maj(t: number, dt: number): void {
    this.poussee = Math.max(0, this.poussee - dt / 9);
    const v = 0.86 + Math.sin(t * 7.3) * 0.05 + Math.sin(t * 12.7 + 1) * 0.05 + Math.sin(t * 3.1 + 2) * 0.06 + (Math.sin(t * 23) > 0.93 ? 0.07 : 0);
    this.vigueur.value = 1 + this.poussee * 0.55;
    canaux.feu.force = v * (0.95 + this.poussee * 0.6);
    this.lumiere.intensity = 7.5 * canaux.feu.force;
    this.lumiere.position.y = 0.62 + Math.sin(t * 9) * 0.012;
  }
}
