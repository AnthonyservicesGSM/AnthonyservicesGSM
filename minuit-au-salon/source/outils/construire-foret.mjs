// Forêt derrière la baie : trois sapins enneigés composés à partir des vrais rameaux photographiés.
import sharp from 'sharp';
const { data: T, info } = await sharp('public/assets/textures/rameaux.webp').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const ZONES = [{ x0: 165, y0: 485, x1: 612, y1: 980, bx: 398 }, { x0: 616, y0: 10, x1: 998, y1: 446, bx: 824 }, { x0: 594, y0: 552, x1: 1022, y1: 1012, bx: 797 }, { x0: 8, y0: 18, x1: 332, y1: 372, bx: 166 }];
const L = 1536, H = 1024, C = 512, out = new Float32Array(L * H * 4);
let a = 99;
const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** pose un rameau : pied (bx,by), direction en radians (0 = droite, sens écran), longueur en pixels */
function poser(bx, by, dir, taille, ombre, neige, x0, x1) {
  const z = ZONES[Math.floor(r() * 4)], e = taille / (z.y1 - z.y0), c = Math.cos(dir), s = Math.sin(dir), R = taille * 1.1, mir = r() > 0.5 ? 1 : -1, plat = 0.5 + r() * 0.35;
  for (let y = Math.max(0, Math.floor(by - R)); y < Math.min(H, by + R); y++) for (let x = Math.max(x0, Math.floor(bx - R)); x < Math.min(x1, bx + R); x++) {
    const dx = x - bx, dy = y - by, l = dx * c + dy * s, t = (-dx * s + dy * c) / plat;
    if (l < 0 || l > taille) continue;
    const u = z.bx + (mir * t) / e, v = z.y1 - l / e;
    if (u < z.x0 || u > z.x1 || v < z.y0) continue;
    const i = (Math.floor(v) * info.width + Math.floor(u)) * 4, al = T[i + 3] / 255;
    if (al < 0.15) continue;
    // la neige se dépose sur le dessus des branches
    const n = Math.min(1, neige * (0.55 + 0.9 * (-t * Math.sign(c || 1) / (taille * 0.3))) * (0.5 + r() * 0.9));
    const o = (y * L + x) * 4;
    for (let k = 0; k < 3; k++) {
      const col = T[i + k] * ombre * [0.8, 0.95, 0.85][k], v2 = col + ([232, 240, 252][k] * (0.55 + 0.45 * ombre) - col) * Math.max(0, n);
      out[o + k] = out[o + k] * (1 - al) + v2 * al;
    }
    out[o + 3] = Math.max(out[o + 3], al * 255);
  }
}
for (let s = 0; s < 3; s++) {
  const cx = s * C + C / 2, larg = [0.2, 0.17, 0.225][s] * H, bas = H - 6, haut = 40;
  for (let y = bas - 95; y < bas; y++) for (let x = cx - 9; x < cx + 9; x++) { const o = (y * L + Math.round(x)) * 4; out.set([34, 26, 22, 255], o); }
  // étages de branches du bas vers le haut : chaque étage recouvre celui du dessous
  for (let y = bas - 46; y > haut + 14; y -= 13 + 15 * ((y - haut) / H)) {
    const k = (y - haut) / (bas - haut), w = larg * Math.pow(k, 0.86) * (0.8 + r() * 0.32);
    const n = Math.round(6 + 15 * k);
    for (let q = 0; q < n; q++) {
      const f = (q + 0.5) / n, cote = q % 2 ? 1 : -1, bord = (1 - f) ** 0.8;
      const lg = w * (0.82 + r() * 0.3) * (0.45 + 0.55 * bord);
      const dir = cote > 0 ? 0.22 + f * 1.28 + r() * 0.12 : Math.PI - 0.22 - f * 1.28 - r() * 0.12;
      // branche : deux ou trois rameaux à la suite, le dernier au bout
      const pas = Math.max(1, Math.round(lg / 62));
      for (let j = 0; j < pas; j++) {
        const d0 = (j / pas) * lg * 0.8, t = Math.max(17, Math.min(118, pas === 1 ? lg * 1.08 + 9 : lg * 0.55 + 12));
        for (const ec of j < pas - 1 ? [-0.5, 0.5] : [0]) poser(cx + Math.cos(dir) * d0 * 0.8 + (r() - 0.5) * 7, y + Math.sin(dir) * d0 * 0.55, dir + ec, t, (0.3 + 0.7 * f) * (0.72 + 0.28 * ((j + 1) / pas)), 0.42 + 0.4 * r(), s * C + 2, s * C + C - 2);
      }
    }
  }
  for (let i = 0; i < 5; i++) poser(cx + (r() - 0.5) * 5, haut + 60, -Math.PI / 2 + (i - 2) * 0.16, 52, 0.85, 0.75, s * C, s * C + C);
}
// les pixels vides prennent la couleur moyenne : pas de liseré clair autour des aiguilles
const b = Buffer.alloc(L * H * 4);
for (let i = 0; i < L * H; i++) { const al = out[i * 4 + 3]; for (let k = 0; k < 3; k++) b[i * 4 + k] = al ? out[i * 4 + k] : [92, 108, 104][k]; b[i * 4 + 3] = al; }
await sharp(b, { raw: { width: L, height: H, channels: 4 } }).webp({ quality: 74, alphaQuality: 80, exact: true }).toFile('public/assets/textures/foret.webp');
await sharp(b, { raw: { width: L, height: H, channels: 4 } }).flatten({ background: '#1a2748' }).png().toFile('/tmp/w/foret.png');
