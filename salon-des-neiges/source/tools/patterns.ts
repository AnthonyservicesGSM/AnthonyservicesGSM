/** Motifs dessinés pour ce projet : tapis et pull nordiques. */
const P = { red: '#7d1f25', deep: '#4f1218', cream: '#e6dac2', gold: '#b98a3f', green: '#2f4a38' };

const flake = (x: number, y: number, s: number, c: string) => {
  let o = '';
  for (let a = 0; a < 8; a++) {
    o += `<g transform="translate(${x} ${y}) rotate(${a * 45}) scale(${s})"><path d="M-5 -10L0 -4L5 -10L9 -40L0 -58L-9 -40Z" fill="${c}"/>${a % 2 ? '' : `<path d="M-4 -62h8v16h-8zM-16 -52l6 -6l8 10l-4 6z M16 -52l-6 -6l-8 10l4 6z" fill="${c}"/>`}</g>`;
  }
  return o;
};
const diamond = (x: number, y: number, r: number, c: string) => `<path d="M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z" fill="${c}"/>`;

export function rugSvg(): string {
  const N = 1024;
  let s = `<rect width="${N}" height="${N}" fill="${P.deep}"/><rect x="22" y="22" width="980" height="980" fill="${P.cream}"/><rect x="36" y="36" width="952" height="952" fill="${P.red}"/>`;
  for (let i = 0; i < 24; i++) {
    const p = 72 + i * 38.26;
    for (const [x, y] of [[p, 74], [p, 950], [74, p], [950, p]]) s += diamond(x, y, 17, P.cream) + diamond(x, y, 8, P.green);
  }
  s += `<rect x="112" y="112" width="800" height="800" fill="${P.cream}"/><rect x="122" y="122" width="780" height="780" fill="${P.deep}"/><rect x="138" y="138" width="748" height="748" fill="${P.red}"/>`;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = 138 + 93.5 + i * 187, y = 138 + 93.5 + j * 187;
    s += flake(x, y, 1.12, (i + j) % 2 ? P.cream : '#d9c394');
    if (i < 3 && j < 3) s += diamond(x + 93.5, y + 93.5, 24, P.gold) + diamond(x + 93.5, y + 93.5, 14, P.deep) + diamond(x + 93.5, y + 93.5, 6, P.cream);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}" viewBox="0 0 ${N} ${N}">${s}</svg>`;
}

/** Tuile 512 : bandes jacquard ; v=0 en haut de l'épaule. */
export function sweaterSvg(): string {
  const base = '#8f2027';
  let s = `<rect width="512" height="512" fill="${base}"/>`;
  const px = (x: number, y: number, c: string, w = 8, h = 8) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  for (let x = 0; x < 512; x += 16) for (let y = 0; y < 512; y += 32) s += px(x + (y % 64 ? 8 : 0), y, '#a33138', 4, 6);
  const band = (y: number) => {
    s += `<rect y="${y}" width="512" height="112" fill="${P.cream}"/>`;
    for (let x = 0; x < 512; x += 16) s += px(x, y + 8, P.green) + px(x + 8, y + 16, P.green) + px(x, y + 96, P.green) + px(x + 8, y + 88, P.green);
    for (let x = 32; x < 512; x += 64) s += flake(x, y + 56, 0.46, base);
  };
  band(72);
  band(328);
  // mailles
  for (let y = 0; y < 512; y += 8) s += `<rect y="${y}" width="512" height="1.4" fill="#000" opacity=".16"/>`;
  for (let x = 0; x < 512; x += 8) s += `<rect x="${x}" width="1" height="512" fill="#000" opacity=".1"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${s}</svg>`;
}
