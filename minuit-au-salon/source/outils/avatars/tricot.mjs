// Pull de Noël : jacquard et mailles peints dans la texture à partir de la position sur le corps.
import * as G from './geo.mjs';
import { couture, mel, rvb } from './reperes.mjs';

const FLOCON = ['...x.x.x...', '..xx.x.xx..', '.xx..x..xx.', 'x...x.x...x', '..x..x..x..', 'xxxx.x.xxxx', '..x..x..x..', 'x...x.x...x', '.xx..x..xx.', '..xx.x.xx..', '...x.x.x...'];
const SAPIN = ['.....x.....', '....xxx....', '...xxxxx...', '....xxx....', '...xxxxx...', '..xxxxxxx..', '...xxxxx...', '..xxxxxxx..', '.xxxxxxxxx.', '.....x.....', '.....x.....'];
export async function peindreNoel(g, teintes, os, ktx, sharp) {
  G.normales(g);
  const ou = couture(os), [fond, clair, sombre] = teintes.map(rvb), C = 0.0092, T = 1024;
  const col = os('Neck').y - 0.015, bas = Math.min(...Array.from({ length: G.nb(g) }, (_, i) => g.pos[i * 3 + 1]).filter((_, i) => Math.abs(g.pos[i * 3]) < 0.15));
  const poitrine = os('Spine2').y;
  const img = G.cuire(g, T, (P) => {
    const q = ou(P), i = Math.floor(q.u / C + 1000 * 12), v = q.bras ? q.s - 0.1 : poitrine + 0.075 - q.s, j = Math.floor(v / C);
    let c = fond;
    const x = ((i % 12) + 12) % 12, motif = Math.floor(i / 12) % 2 ? FLOCON : SAPIN;
    if (j >= 0 && j < 19) {
      c = sombre;
      if (j === 0 || j === 18) c = clair;
      else if (j === 1 || j === 17) c = (i + j) % 2 ? clair : fond;
      else if (j === 2 || j === 16) c = fond;
      else if (j >= 4 && j <= 14 && x < 11 && motif[j - 4][x] === 'x') c = clair;
    } else if (j === -3 || j === 21) c = i % 3 === 0 ? clair : fond;
    else if (j > 21 && (i + (j % 8 === 0 ? 0 : 3)) % 6 === 0 && j % 4 === 0) c = clair;
    // bords côtelés
    const cote = q.bras ? q.s > q.fin - 0.055 : q.s < bas + 0.06 || q.s > col;
    const fx = q.u / (C / 2), fy = v / (C * 0.62);
    let h;
    if (cote) { c = mel(fond, sombre, 0.25); h = 0.5 + 0.5 * Math.cos(fx * Math.PI); }
    else { const a = fx - Math.floor(fx), y = fy + Math.abs(a - 0.5) * 1.1; h = (0.5 + 0.5 * Math.cos((y - Math.floor(y) - 0.5) * 6.283)) * Math.pow(Math.sin(a * Math.PI), 0.6); }
    const o = 0.74 + 0.3 * h;
    return [...c.map((k) => k * o), h];
  });
  const nor = G.relief(img, 2.2), cle = 'noel' + teintes.join();
  return {
    carte: () => ktx(cle, async () => sharp(img.rgb, { raw: { width: T, height: T, channels: 3 } }), { qualite: 225 }),
    normale: () => ktx(cle + 'n', async () => sharp(nor, { raw: { width: T, height: T, channels: 3 } }), { normale: true }),
  };
}
