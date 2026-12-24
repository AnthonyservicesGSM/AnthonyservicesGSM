/** Cadre, taille et nom des photos. */
export type Rect = { x: number; y: number; w: number; h: number };
/** le plus grand cadre au bon format dans la place libre */
export function frameIn(r: Rect, tall: boolean): Rect { const a = tall ? 9 / 16 : 16 / 9, w = Math.min(r.w, r.h * a), h = w / a; return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }; }
/** taille de l'image finale */
export const photoSize = (tall: boolean, big: boolean) => { const [a, b] = big ? [3840, 2160] : [1920, 1080]; return tall ? { w: b, h: a } : { w: a, h: b }; };
export const photoName = (d: Date) => `salon-des-neiges-${d.getFullYear()}-${[d.getMonth() + 1, d.getDate()].map((v) => String(v).padStart(2, '0')).join('-')}-${[d.getHours(), d.getMinutes(), d.getSeconds()].map((v) => String(v).padStart(2, '0')).join('')}.jpg`;
