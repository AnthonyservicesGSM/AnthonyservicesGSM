import * as THREE from 'three';
import { COMPTE } from '../noyau/plan';
import { anneeFetee, type Horloge, type Reste } from '../noyau/horloge';
import { amortir } from '../noyau/outils';

const FIN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const NB = 10; // 4 grands chiffres + 6 petits

/** Compte à rebours 3D : médaillon bleu nuit, anneau doré, chiffres qui défilent. */
export class CompteARebours {
  readonly groupe = new THREE.Group();
  private p = new Float32Array(NB); // valeur affichée (glisse vers la cible)
  private but = new Float32Array(NB);
  private aPos = new THREE.InstancedBufferAttribute(new Float32Array(NB * 4), 4);
  private aVal = new THREE.InstancedBufferAttribute(new Float32Array(NB * 2), 2);
  private uAnneau = { k: { value: 0 }, t: { value: 0 }, f: { value: 1 } };
  private uChiffres = { map: { value: null as THREE.Texture | null }, f: { value: 1 } };
  private fond = document.createElement('canvas');
  private texFond: THREE.CanvasTexture;
  private etatFond = '';
  private premier = true;
  private particules: THREE.Points;

  constructor(private horloge: Horloge) {
    const g = this.groupe;
    g.position.set(COMPTE.x + 0.035, COMPTE.y, COMPTE.z);
    g.rotation.y = Math.PI / 2;
    // support
    const dos = new THREE.Mesh(new THREE.CylinderGeometry(0.775, 0.785, 0.05, 72).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5b3b16', metalness: 1, roughness: 0.38 }));
    dos.position.z = -0.01;
    g.add(dos);
    this.fond.width = this.fond.height = 1024;
    this.texFond = new THREE.CanvasTexture(this.fond);
    this.texFond.colorSpace = THREE.SRGBColorSpace;
    this.texFond.anisotropy = 4;
    const disque = new THREE.Mesh(new THREE.CircleGeometry(0.735, 72), new THREE.MeshStandardMaterial({ map: this.texFond, emissiveMap: this.texFond, emissive: '#ffffff', emissiveIntensity: 0.55, metalness: 0.2, roughness: 0.3 }));
    disque.position.z = 0.017;
    g.add(disque);

    // anneau : la partie écoulée s'illumine
    const mat = new THREE.MeshStandardMaterial({ color: '#8d6428', metalness: 1, roughness: 0.3 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uAnneau);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = position.xy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vA; uniform float k, t, f;').replace(
        '#include <emissivemap_fragment>',
        `float a = atan( vA.x, vA.y ) / 6.2831853; a = fract( a + 1.0 );
         float plein = 1.0 - smoothstep( k - 0.0015, k + 0.0015, a ); if ( k >= 1.0 ) plein = 1.0;
         float tete = k < 1.0 ? exp( -abs( a - k ) * 90.0 ) : 0.0;
         float onde = 0.85 + 0.15 * sin( a * 50.0 - t * 1.4 );
         totalEmissiveRadiance += vec3( 1.0, 0.55, 0.16 ) * ( plein * onde * 0.85 + tete * 2.4 ) * f;`,
      );
    };
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.752, 0.03, 16, 160), mat);
    anneau.position.z = 0.03;
    g.add(anneau);

    // chiffres : une bande 0–9 défile derrière chaque fenêtre, un seul ordre de dessin
    const q = new THREE.InstancedBufferGeometry();
    const base = new THREE.PlaneGeometry(1, 1);
    q.setAttribute('position', base.attributes.position);
    q.setAttribute('uv', base.attributes.uv);
    q.setIndex(base.index);
    q.setAttribute('boite', this.aPos);
    q.setAttribute('val', this.aVal);
    q.instanceCount = NB;
    this.uChiffres.map.value = this.bande();
    const mc = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uChiffres,
      vertexShader: 'attribute vec4 boite; attribute vec2 val; varying vec2 u; varying vec2 v; void main(){ u = uv; v = val; gl_Position = projectionMatrix * modelViewMatrix * vec4( position.xy * boite.zw + boite.xy, 0.0, 1.0 ); }',
      fragmentShader: `varying vec2 u; varying vec2 v; uniform sampler2D map; uniform float f; void main(){
        float y = mod( v.x + 0.5 - u.y, 10.0 ); vec2 g = vec2( u.x, u.y / 11.0 ); vec4 c = textureGrad( map, vec2( u.x, 1.0 - ( y + 0.5 ) / 11.0 ), dFdx( g ), dFdy( g ) );
        float bord = smoothstep( 0.0, 0.14, u.y ) * smoothstep( 1.0, 0.86, u.y );
        vec3 or = mix( vec3( 1.0, 0.6, 0.2 ), vec3( 1.0, 0.86, 0.6 ), u.y ); gl_FragColor = vec4( or * 1.12 * f, c.r * bord * v.y ); ${FIN} }`,
    });
    const chiffres = new THREE.Mesh(q, mc);
    chiffres.position.z = 0.03;
    chiffres.frustumCulled = false;
    chiffres.renderOrder = 3;
    g.add(chiffres);

    // particules dorées en orbite
    const n = 70, al = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) al[i] = Math.abs(Math.sin(i * 91.7) * 43758.5) % 1;
    const gp = new THREE.BufferGeometry();
    gp.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    gp.setAttribute('a', new THREE.BufferAttribute(al, 3));
    this.particules = new THREE.Points(gp, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.uAnneau,
      vertexShader: `attribute vec3 a; uniform float t; varying float o; void main(){ float k = fract( t * ( 0.05 + 0.05 * a.y ) + a.z ); float g = a.x * 6.283 + t * 0.08 * ( a.y + 0.4 ); float r = 0.74 + k * 0.17 * ( 0.4 + a.y );
        vec4 q = modelViewMatrix * vec4( sin( g ) * r, cos( g ) * r + k * 0.07, 0.05 + a.y * 0.1, 1.0 ); o = sin( k * 3.1416 ) * ( 0.5 + 0.5 * sin( t * 3.0 + a.x * 50.0 ) ); gl_Position = projectionMatrix * q; gl_PointSize = ( 10.0 + 18.0 * a.y ) / -q.z; }`,
      fragmentShader: `varying float o; uniform float f; void main(){ float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vec3( 1.0, 0.66, 0.26 ) * 1.8 * f, o * smoothstep( 0.5, 0.0, d ) ); ${FIN} }`,
    }));
    this.particules.frustumCulled = false;
    this.particules.renderOrder = 4;
    g.add(this.particules);
  }

  private bande(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 11 * 200;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff';
    x.font = '200px Chiffres, Marcellus, serif';
    x.textAlign = 'center';
    for (let i = 0; i < 11; i++) x.fillText(String(i % 10), 80, i * 200 + 171);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }

  private dessinerFond(fini: boolean, unJour: boolean): void {
    const cle = `${fini}${unJour}`;
    if (cle === this.etatFond) return;
    this.etatFond = cle;
    const x = this.fond.getContext('2d')!, C = 512;
    const gr = x.createRadialGradient(C, C * 0.8, 40, C, C, 520);
    gr.addColorStop(0, '#16265a');
    gr.addColorStop(0.65, '#0b1436');
    gr.addColorStop(1, '#060a1e');
    x.fillStyle = gr;
    x.fillRect(0, 0, 1024, 1024);
    // étoiles gravées
    for (let i = 0; i < 90; i++) {
      const a = (i * 2.39996) % (Math.PI * 2), q = 130 + ((i * 97) % 340);
      x.fillStyle = `rgba(233,205,148,${0.12 + ((i * 37) % 50) / 160})`;
      x.beginPath();
      x.arc(C + Math.cos(a) * q, C + Math.sin(a) * q, 1 + (i % 3) * 0.9, 0, 7);
      x.fill();
    }
    // graduations : 31 jours de décembre
    for (let i = 0; i < 31; i++) {
      const a = (i / 31) * Math.PI * 2;
      x.save();
      x.translate(C, C);
      x.rotate(a);
      x.fillStyle = i ? 'rgba(226,184,104,.75)' : '#ffe3a6';
      x.fillRect(i ? -1.6 : -3.5, -488, i ? 3.2 : 7, i % 5 ? 15 : 27);
      x.restore();
    }
    x.strokeStyle = 'rgba(226,184,104,.4)';
    x.lineWidth = 2;
    x.beginPath();
    x.arc(C, C, 450, 0, 7);
    x.stroke();
    x.textAlign = 'center';
    x.fillStyle = '#e9cd94';
    x.letterSpacing = '12px';
    x.font = '50px Marcellus, serif';
    if (fini) {
      x.font = '64px Marcellus, serif';
      x.fillText('BONNE ANNÉE', C + 6, 700);
    } else {
      x.fillText(unJour ? 'JOUR' : 'JOURS', C + 6, 640);
      x.letterSpacing = '5px';
      x.font = '34px Marcellus, serif';
      x.fillText('HEURES', C - 228, 842);
      x.fillText('MIN', C + 2, 842);
      x.fillText('SEC', C + 230, 842);
      x.fillStyle = 'rgba(233,205,148,.7)';
      for (const d of [-115, 115]) for (const y of [728, 760]) {
        x.beginPath();
        x.arc(C + d, y, 5, 0, 7);
        x.fill();
      }
    }
    this.texFond.needsUpdate = true;
  }

  private placer(r: Reste): void {
    const annee = r.termine ? String(anneeFetee(this.horloge.cible)) : '';
    const grands = r.termine ? annee : String(r.jours).padStart(2, '0').slice(-4);
    const n = grands.length, h = n > 3 ? 0.34 : n > 2 ? 0.42 : 0.52, l = h * 0.8, pas = l * 0.74;
    for (let i = 0; i < 4; i++) {
      const v = i < n;
      this.but[i] = v ? Number(grands[i]) : this.but[i];
      this.aPos.setXYZW(i, (i - (n - 1) / 2) * pas, r.termine ? 0.06 : 0.15, l, h);
      this.aVal.setY(i, v ? 1 : 0);
    }
    const petits = [r.heures, r.minutes, r.secondes].map((v) => String(v).padStart(2, '0')).join('');
    for (let i = 0; i < 6; i++) {
      this.but[4 + i] = Number(petits[i]);
      const c = (Math.floor(i / 2) - 1) * 0.329;
      this.aPos.setXYZW(4 + i, c + (i % 2 ? 0.054 : -0.054), -0.335, 0.152, 0.19);
      this.aVal.setY(4 + i, r.termine ? 0 : 1);
    }
    this.aPos.needsUpdate = true;
  }

  maj(t: number, dt: number, variateur: number): void {
    const r = this.horloge.reste();
    this.dessinerFond(r.termine, r.jours === 1);
    this.placer(r);
    for (let i = 0; i < NB; i++) {
      // chemin le plus court sur la roue des chiffres (0 → 9 passe par le bas)
      const d = ((((this.but[i] - this.p[i]) % 10) + 15) % 10) - 5;
      this.p[i] = this.premier || Math.abs(d) < 0.002 ? this.but[i] : (this.p[i] + (amortir(0, d, 9, dt) + 10)) % 10;
      this.aVal.setX(i, this.p[i]);
    }
    this.premier = false;
    this.aVal.needsUpdate = true;
    this.uAnneau.k.value = r.progression;
    this.uAnneau.t.value = t;
    this.uAnneau.f.value = this.uChiffres.f.value = 0.55 + 0.45 * variateur;
  }
}
