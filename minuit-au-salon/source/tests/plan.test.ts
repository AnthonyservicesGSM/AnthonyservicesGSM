import { describe, expect, it } from 'vitest';
import { construireRects, ATLAS } from '../src/monde/architecture';
import { BAIE, CHEMINEE, COMPTE, DEPART, JOUEUR, PORTE, SALON, SAPIN, seChevauchent, VOLUMES, distanceVolume, volume, CUISINE, TRAIN, OUVERTURE, MURS } from '../src/noyau/plan';

const solides = VOLUMES.filter((v) => v.type === 'solide');
/** Un point (centre du joueur) est-il accessible ? marge = demi-passage */
const libre = (x: number, z: number, marge: number, liste = solides) => {
  if (MURS.some(([x0, x1, z0, z1, y0, y1]) => y0 < 1.7 && y1 > 0.05 && x > x0 - marge && x < x1 + marge && z > z0 - marge && z < z1 + marge)) return false;
  return !liste.some((v) => distanceVolume(v, x, z) < marge);
};
/** Remplissage depuis le départ avec un couloir de 0,70 m (rayon 0,35). */
function atteint(liste = solides, marge = 0.35): Set<string> {
  const P = 0.05, cle = (i: number, j: number) => `${i},${j}`, vus = new Set<string>(), file: [number, number][] = [[Math.round(DEPART.x / P), Math.round(DEPART.z / P)]];
  vus.add(cle(...file[0]));
  while (file.length) {
    const [i, j] = file.pop()!;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = cle(i + a, j + b);
      if (vus.has(k) || !libre((i + a) * P, (j + b) * P, marge - 1e-6, liste)) continue;
      vus.add(k);
      file.push([i + a, j + b]);
    }
  }
  return vus;
}
const proche = (vus: Set<string>, x: number, z: number, d: number) => [...vus].some((k) => { const [i, j] = k.split(',').map(Number); return Math.hypot(i * 0.05 - x, j * 0.05 - z) <= d; });

describe('plan de la maison vu de dessus', () => {
  it('aucun volume ne chevauche un autre', () => {
    const chocs: string[] = [];
    VOLUMES.forEach((a, i) => VOLUMES.slice(i + 1).forEach((b) => seChevauchent(a, b) && chocs.push(`${a.id} / ${b.id}`)));
    expect(chocs).toEqual([]);
  });
  it('aucun volume ne traverse un mur', () => {
    for (const v of VOLUMES) {
      const dx = v.forme === 'boite' ? v.lx / 2 : v.lx, dz = v.forme === 'boite' ? v.lz / 2 : v.lz;
      const c = v.x > SALON.x1 ? CUISINE : SALON;
      expect(v.x - dx, v.id).toBeGreaterThanOrEqual(c.x0 - 0.011);
      expect(v.x + dx, v.id).toBeLessThanOrEqual(c.x1 + 0.011);
      expect(v.z - dz, v.id).toBeGreaterThanOrEqual(c.z0 - 0.011);
      expect(v.z + dz, v.id).toBeLessThanOrEqual(c.z1 + 0.011);
    }
  });
  it('dimensions demandées', () => {
    expect([SALON.x0, SALON.x1, SALON.z0, SALON.z1, SALON.h]).toEqual([-6, 6, -5, 5, 5.5]);
    expect([SAPIN.x, SAPIN.z, SAPIN.h, SAPIN.r, TRAIN.r]).toEqual([-3.5, -2.5, 4.2, 1.2, 1.6]);
    expect([BAIE.x0, BAIE.x1, BAIE.h, BAIE.porteX0, BAIE.porteX1]).toEqual([-4, 4, 4.3, 2.6, 4]);
    expect([CHEMINEE.zc, CHEMINEE.manteau, COMPTE.y, COMPTE.taille]).toEqual([1, 1.3, 2.7, 1.6]);
    expect([PORTE.x, PORTE.l, OUVERTURE.z0, OUVERTURE.z1]).toEqual([0, 1.1, 0, 3]);
    expect(volume('canape')).toMatchObject({ x: -1.8, z: 1.2, lx: 1, lz: 2.6 });
    expect(volume('table-basse')).toMatchObject({ x: -3.4, z: 1.2, lx: 0.7, lz: 1.2, h: 0.45 });
    expect(JOUEUR).toEqual({ rayon: 0.3, hauteur: 1.7 });
  });
  it('la voie du train ne touche aucun meuble', () => {
    for (const v of VOLUMES) if (v.id !== 'sapin') for (let a = 0; a < 360; a += 2) {
      const x = TRAIN.x + Math.cos((a * Math.PI) / 180) * TRAIN.r, z = TRAIN.z + Math.sin((a * Math.PI) / 180) * TRAIN.r;
      expect(distanceVolume(v, x, z), v.id).toBeGreaterThan(0.08);
    }
    expect(TRAIN.z - TRAIN.r - 0.1).toBeGreaterThan(SALON.z0);
  });
  it('des passages de 0,70 m mènent à tous les objets', () => {
    const v = atteint();
    const buts: [string, number, number, number][] = [
      ['sapin', SAPIN.x, SAPIN.z, 1.2 + 1.19], ['cuisine', 7.0, 1.5, 0.2], ['porte', 0, 4.6, 0.6], ['commande du train', -1.85, -1.35, 0.9],
      ['baie', 1, -4.4, 0.4], ['table basse', -3.4, 1.2, 1.1], ['fauteuil', 3.85, -2.05, 1.1], ['cheminée', -5.2, 1, 1.1], ['fond de la cuisine', 8.9, 4.4, 0.4],
    ];
    for (const [nom, x, z, d] of buts) expect(proche(v, x, z, d), nom).toBe(true);
  });
  it('les places réservées aux parties 2 et 3 ne bloquent rien', () => {
    const v = atteint(VOLUMES);
    expect(proche(v, 0, 4.6, 0.6)).toBe(true);
    expect(proche(v, -3.4, 1.2, 1.1)).toBe(true);
  });
  it('l’atlas de lumière range tout sans superposition', () => {
    const R = construireRects(), occ = new Uint8Array(ATLAS * ATLAS);
    for (const r of R) for (let y = r.py - 1; y < r.py + r.ph + 1; y++) for (let x = r.px - 1; x < r.px + r.pw + 1; x++) {
      expect(x >= 0 && y >= 0 && x < ATLAS && y < ATLAS && !occ[y * ATLAS + x]).toBe(true);
      occ[y * ATLAS + x] = 1;
    }
  });
});
