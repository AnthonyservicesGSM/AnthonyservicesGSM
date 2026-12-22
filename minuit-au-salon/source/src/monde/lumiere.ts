import * as THREE from 'three';
/**
 * LUMIÈRE. Quatre sources pré-calculées (rebonds et ombres compris), stockées dans un seul atlas RGBA :
 *   R = lustre et cuisine, G = feu, B = ciel, A = sapin.
 * Chacune est multipliée en direct par sa couleur : le feu vacille, minuit baisse la lumière,
 * les feux d'artifice éclairent la pièce, sans coût supplémentaire.
 */
export interface Canal {
  couleur: THREE.Color;
  force: number;
}
export const canaux = {
  maison: { couleur: new THREE.Color(1, 0.7, 0.4), force: 1 } as Canal,
  feu: { couleur: new THREE.Color(1, 0.4, 0.12), force: 1 } as Canal,
  ciel: { couleur: new THREE.Color(0.3, 0.45, 1), force: 1 } as Canal,
  sapin: { couleur: new THREE.Color(1, 0.64, 0.32), force: 1 } as Canal,
};
export const uniformes = {
  lmAtlas: { value: null as THREE.Texture | null },
  lmMaison: { value: new THREE.Vector3() },
  lmFeu: { value: new THREE.Vector3() },
  lmCiel: { value: new THREE.Vector3() },
  lmSapin: { value: new THREE.Vector3() },
  envCentre: { value: new THREE.Vector3(-0.5, 1.7, 0.3) },
};
/** Valeur maximale représentée par 255 pour chaque canal (identique dans l'outil de cuisson). */
export const ECHELLE = new THREE.Vector4(6, 6, 2, 3);

function pousser(v: THREE.Vector3, c: Canal, echelle: number) {
  v.set(c.couleur.r, c.couleur.g, c.couleur.b).multiplyScalar(c.force * echelle);
}
export function majUniformes(): void {
  pousser(uniformes.lmMaison.value, canaux.maison, ECHELLE.x);
  pousser(uniformes.lmFeu.value, canaux.feu, ECHELLE.y);
  pousser(uniformes.lmCiel.value, canaux.ciel, ECHELLE.z);
  pousser(uniformes.lmSapin.value, canaux.sapin, ECHELLE.w);
}

/** Lit les 4 images grises de l'atlas et les réunit en une texture RGBA (sans prémultiplication). */
export async function chargerAtlas(base: string): Promise<void> {
  const noms = ['maison', 'feu', 'ciel', 'sapin'];
  try {
    const images = await Promise.all(noms.map(async (n) => {
      const r = await fetch(`${base}lumiere/${n}.webp`);
      if (!r.ok) throw new Error(n);
      return createImageBitmap(await r.blob());
    }));
    const { width: w, height: h } = images[0];
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    const d = new Uint8Array(w * h * 4);
    images.forEach((im, k) => {
      x.drawImage(im, 0, 0);
      const p = x.getImageData(0, 0, w, h).data;
      for (let i = 0; i < w * h; i++) d[i * 4 + k] = p[i * 4];
      im.close();
    });
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    uniformes.lmAtlas.value = t;
  } catch {
    // Atlas absent (première cuisson) : lumière uniforme.
    const t = new THREE.DataTexture(new Uint8Array([90, 70, 70, 60]), 1, 1, THREE.RGBAFormat);
    t.needsUpdate = true;
    uniformes.lmAtlas.value = t;
  }
}

/** Adapte une matière standard : lumière pré-calculée + ombre du joueur + reflets recalés sur la pièce. */
export function matiereArchitecture(p: THREE.MeshStandardMaterialParameters & { reflet?: number }): THREE.MeshStandardMaterial {
  const { reflet = 1, ...params } = p;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...params });
  const uReflet = { value: reflet };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniformes, { uReflet });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1; varying vec2 vLm; varying vec3 vPosMonde;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLm = uv1; vPosMonde = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    const debut = THREE.ShaderChunk.lights_fragment_begin.replace(/#if \( NUM_(POINT|SPOT|DIR|SUN)_LIGHTS > 0 \) && defined\( RE_Direct \)/g, '#if 0');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D lmAtlas; uniform vec3 lmMaison, lmFeu, lmCiel, lmSapin, envCentre; uniform float uReflet;
        varying vec2 vLm; varying vec3 vPosMonde;
        // Le reflet est recalé sur les murs de la pièce (projection en boîte).
        vec3 recaler( vec3 d ) {
          vec3 a = vec3( -6.0, 0.0, -5.0 ), b = vec3( 6.0, 5.5, 5.0 );
          vec3 p = clamp( vPosMonde, a + 0.01, b - 0.01 );
          vec3 t = max( ( a - p ) / d, ( b - p ) / d );
          return p + d * min( min( t.x, t.y ), t.z ) - envCentre;
        }`,
      )
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace(
        '#include <envmap_physical_pars_fragment>',
        THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
          'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );',
          'vec4 envMapColor = textureLod( envMap, envMapRotation * normalize( recaler( reflectVec ) ), roughnessToMip( roughness ) );',
        ),
      )
      .replace('#include <lights_fragment_begin>', debut)
      .replace(
        '#include <lights_fragment_maps>',
        `vec4 lm = texture2D( lmAtlas, vLm ); lm *= lm;
        float ombreJoueur = mix( 0.35, 1.0, getShadowMask() );
        vec3 bake = lm.r * lmMaison * ombreJoueur + lm.g * lmFeu + lm.b * lmCiel + lm.a * lmSapin;
        irradiance += bake;
        // les reflets s'éteignent dans les recoins sombres
        float vis = clamp( dot( bake, vec3( 0.33 ) ) * 1.6, 0.0, 1.0 );
        radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * uReflet * ( 0.25 + 0.75 * vis );`,
      );
  };
  m.customProgramCacheKey = () => 'architecture';
  return m;
}
