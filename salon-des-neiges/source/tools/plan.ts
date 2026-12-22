/** Dessine docs/plan.svg (vu de dessus) et vérifie qu'aucun volume n'en chevauche un autre. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { FOOTPRINTS, PANES, START, WALLS } from '../src/world/layout.ts';
import { checkPlan } from './plan-check.ts';

const r = checkPlan();
const S = 60;
const X = (x: number) => (x + 6.6) * S;
const Z = (z: number) => (z + 5.7) * S;
const box = (x0: number, z0: number, x1: number, z1: number, css: string) =>
  `<rect x="${X(x0)}" y="${Z(z0)}" width="${(x1 - x0) * S}" height="${(z1 - z0) * S}" ${css}/>`;
const out: string[] = [];
for (const w of WALLS) if (w[2] < 0.1) out.push(box(w[0], w[4], w[1], w[5], 'fill="#3a4152"'));
for (const w of PANES) out.push(box(w[0], w[4], w[1], w[5], 'fill="#6fb7e8"'));
for (const f of [...FOOTPRINTS].sort((a, b) => Number(!!b.under) - Number(!!a.under))) {
  const css = f.under
    ? 'fill="none" stroke="#b98a35" stroke-width="3" stroke-dasharray="6 5"'
    : f.reserved ? 'fill="#fff" stroke="#9aa3b5" stroke-dasharray="4 4"' : 'fill="#dfe7dd" stroke="#4d6b57"';
  out.push(f.shape === 'cyl' ? `<circle cx="${X(f.x)}" cy="${Z(f.z)}" r="${(f.w / 2) * S}" ${css}/>` : box(f.x - f.w / 2, f.z - f.d / 2, f.x + f.w / 2, f.z + f.d / 2, css));
  if (!f.under) out.push(`<text x="${X(f.x)}" y="${Z(f.z) + 4}" text-anchor="middle">${f.label}</text>`);
}
out.push(`<circle cx="${X(START.x)}" cy="${Z(START.z)}" r="${0.3 * S}" fill="#c8413b"/><text x="${X(START.x)}" y="${Z(START.z) + 34}" text-anchor="middle">Départ</text>`);
out.push(`<text x="${X(0)}" y="${Z(-5.35)}" text-anchor="middle">Nord : baie vitrée</text>`);
mkdirSync(new URL('../../docs/', import.meta.url), { recursive: true });
writeFileSync(new URL('../docs/plan.svg', import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${17.2 * S} ${11.4 * S}" font-family="sans-serif" font-size="12" fill="#222"><rect width="100%" height="100%" fill="#f6f4ee"/>${out.join('')}</svg>\n`);

console.log('Chevauchements :', r.overlaps.length ? r.overlaps.join(', ') : 'aucun');
console.log('Hors des pièces :', r.outside.length ? r.outside.join(', ') : 'aucun');
const no = [...r.reachable].filter(([, ok]) => !ok).map(([id]) => id);
console.log('Inaccessibles avec un passage de 0,70 m :', no.length ? no.join(', ') : 'aucun');
if (r.overlaps.length || r.outside.length || no.length) process.exit(1);
