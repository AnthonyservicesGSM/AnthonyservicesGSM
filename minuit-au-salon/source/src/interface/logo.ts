/** LOGO : l'anneau du compte à rebours, un sapin dont la pointe est l'aiguille de l'horloge, l'étoile à minuit. */
const etoile = (cx: number, cy: number, R: number, r: number) => {
  const p: string[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2, q = i % 2 ? r : R;
    p.push(`${(cx + Math.cos(a) * q).toFixed(1)},${(cy + Math.sin(a) * q).toFixed(1)}`);
  }
  return `<path d="M${p.join('L')}Z"/>`;
};
const arc = (R: number, vide: number) => {
  const a = (vide * Math.PI) / 180, x = Math.sin(a) * R, y = Math.cos(a) * R;
  return `<path d="M${(256 + x).toFixed(1)} ${(262 - y).toFixed(1)}A${R} ${R} 0 1 1 ${(256 - x).toFixed(1)} ${(262 - y).toFixed(1)}" fill="none" stroke="C" stroke-width="15" stroke-linecap="round"/>`;
};
/** couleur : une couleur CSS, ou 'or' pour le dégradé doré */
export function emblemeInterieur(couleur = 'or', id = 'or'): string {
  const c = couleur === 'or' ? `url(#${id})` : couleur;
  const etage = (y: number, h: number, l: number) => `<path d="M256 ${y}C${256 + l * 0.2} ${y + h * 0.5} ${256 + l * 0.55} ${y + h * 0.8} ${256 + l} ${y + h}C${256 + l * 0.45} ${y + h * 0.94} ${256 + l * 0.2} ${y + h * 0.88} 256 ${y + h * 0.88}C${256 - l * 0.2} ${y + h * 0.88} ${256 - l * 0.45} ${y + h * 0.94} ${256 - l} ${y + h}C${256 - l * 0.55} ${y + h * 0.8} ${256 - l * 0.2} ${y + h * 0.5} 256 ${y}Z"/>`;
  const trait = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4.5"/>`;
  const grad = couleur === 'or' ? `<defs><linearGradient id="${id}" x1="90" y1="40" x2="420" y2="480" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe9b8"/><stop offset=".48" stop-color="#e3b96a"/><stop offset="1" stop-color="#b4823a"/></linearGradient></defs>` : '';
  return `${grad}<g fill="${c}">${arc(204, 17).replace('"C"', `"${c}"`)}${etoile(256, 58, 50, 15)}${trait(251.5, 112, 9, 60)}${etage(150, 92, 62)}${etage(212, 104, 88)}${etage(280, 112, 114)}${trait(247, 386, 18, 34)}${trait(82, 257.5, 26, 9)}${trait(404, 257.5, 26, 9)}</g>`;
}
export const embleme = (couleur = 'or', id = 'or'): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" aria-hidden="true">${emblemeInterieur(couleur, id)}</svg>`;

/** Version dessinée sur un canvas, pour les objets 3D. */
export async function emblemeCanvas(couleur: string, taille = 256): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = c.height = taille;
  const im = new Image();
  im.src = 'data:image/svg+xml,' + encodeURIComponent(embleme(couleur).replace('<svg ', `<svg width="${taille}" height="${taille}" `));
  await im.decode();
  c.getContext('2d')!.drawImage(im, 0, 0, taille, taille);
  return c;
}
