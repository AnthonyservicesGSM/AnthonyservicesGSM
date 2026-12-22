/**
 * Fabrique media/tex/{1k,2k}/*.ktx2, media/env/* à partir des sources CC0.
 *   npm run assets:sources   (une fois)
 *   npm run assets:textures
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import sharp from 'sharp';
import { rugSvg, sweaterSvg } from './patterns.ts';

const SRC = process.env.SALON_SOURCES ?? '/tmp/salon-sources';
const OUT = new URL('../../media/', import.meta.url).pathname;
const PH = `${SRC}/polyhaven-`;

type Img = { data: Buffer; w: number; h: number }; // RGBA
type Job = { out: string; size: number; make: () => Promise<Img>; kind: 'color' | 'normal' | 'data' };

const load = async (file: string, size?: number): Promise<Img> => {
  let s = sharp(file).ensureAlpha();
  if (size) s = s.resize(size, size, { fit: 'fill', kernel: 'lanczos3' });
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const solid = (w: number, h: number, c: number[]): Img => {
  const data = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(c, i * 4);
  return { data, w, h };
};
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const clamp = (v: number) => Math.max(0, Math.min(255, v));

/** Parquet : 16 lames de 0,18 m, un joint par tronçon, découpées dans le placage chêne. */
async function floor(kind: 'diff' | 'nor' | 'arm', size: number): Promise<Img> {
  const dir = `${PH}textures-wood-2/oak_veneer_01/2k/oak_veneer_01_`;
  const src = await load(`${dir}${kind === 'nor' ? 'nor_gl' : kind}_2k.jpg`);
  const out = solid(size, size, [0, 0, 0, 255]);
  const n = 16;
  const pw = size / n;
  const zoom = (2048 / size) * 1.0;
  for (let c = 0; c < n; c++) {
    const r = rng(977 + c * 131);
    r(); r();
    const cut = Math.floor((((c * 0.618) % 1) * 0.72 + r() * 0.12) * size);
    const len = Math.floor((0.42 + r() * 0.16) * size);
    const seg = [0, 1].map(() => ({ ox: Math.floor(r() * 2048), oy: Math.floor(r() * 2048), l: 0.8 + r() * 0.34, warm: (r() - 0.5) * 0.1, rough: (r() - 0.5) * 26, flip: r() > 0.5 }));
    for (let y = 0; y < size; y++) {
      const d = (y - cut + size) % size;
      const s = d < len ? 0 : 1;
      const p = seg[s];
      const edgeY = Math.min(d < len ? d : d - len, d < len ? len - 1 - d : size - 1 - d);
      for (let x = 0; x < pw; x++) {
        const edgeX = Math.min(x, pw - 1 - x);
        const u = size / 1024;
        const e = Math.min(edgeX, edgeY) / u;
        const sx = (p.ox + Math.floor((p.flip ? pw - 1 - x : x) * zoom * 1.4)) & 2047;
        const sy = (p.oy + Math.floor(y * zoom)) & 2047;
        const si = (sy * 2048 + sx) * 4;
        const oi = (y * size + Math.floor(c * pw) + x) * 4;
        const joint = e < 0.9 ? 1 : e < 1.6 ? 0.45 : 0;
        if (kind === 'diff') {
          const k = p.l * (1 - joint * 0.72);
          out.data[oi] = clamp(src.data[si] * k * (1 + p.warm));
          out.data[oi + 1] = clamp(src.data[si + 1] * k * 0.965);
          out.data[oi + 2] = clamp(src.data[si + 2] * k * (0.9 - p.warm));
        } else if (kind === 'nor') {
          let nx = (src.data[si] - 128) * 0.8 * (p.flip ? -1 : 1);
          let ny = (src.data[si + 1] - 128) * 0.8;
          if (e < 1.8) {
            if (edgeX <= edgeY) nx += x < pw / 2 ? 38 : -38;
            else ny += (d < len ? d : d - len) < 6 * u ? -38 : 38;
          }
          out.data[oi] = clamp(128 + nx);
          out.data[oi + 1] = clamp(128 + ny);
          out.data[oi + 2] = clamp(127 + Math.sqrt(Math.max(0, 1 - (nx / 127) ** 2 - (ny / 127) ** 2)) * 128);
        } else {
          out.data[oi] = 255 * (1 - joint * 0.6);
          out.data[oi + 1] = clamp(src.data[si + 1] * 0.62 + 34 + p.rough + joint * 80);
          out.data[oi + 2] = 0;
        }
      }
    }
  }
  return out;
}

/** Découpe sur fond noir : fabrique l'alpha et remplace le noir par la teinte moyenne. */
async function keyed(file: string, size: number, tint: number[], keep?: (u: number, v: number) => boolean): Promise<Img> {
  const im = await load(file, size);
  const d = im.data;
  for (let i = 0; i < size * size; i++) {
    const u = (i % size) / size;
    const v = Math.floor(i / size) / size;
    const m = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    let a = Math.max(0, Math.min(1, (m - 10) / 34));
    if (keep && !keep(u, v)) a = 0;
    a = a * a * (3 - 2 * a);
    for (let c = 0; c < 3; c++) d[i * 4 + c] = d[i * 4 + c] * a + tint[c] * (1 - a);
    d[i * 4 + 3] = a * 255;
  }
  return im;
}

const fromRough = async (file: string, size: number): Promise<Img> => {
  const im = await load(file, size);
  for (let i = 0; i < size * size; i++) {
    im.data[i * 4] = 255;
    im.data[i * 4 + 1] = Math.max(im.data[i * 4 + 1], im.data[i * 4]);
    im.data[i * 4 + 2] = 0;
  }
  // R servait de rugosité dans les fichiers gris
  return im;
};

const svg = async (s: string, w: number, h: number): Promise<Img> => {
  const { data, info } = await sharp(Buffer.from(s), { density: 72 }).resize(w, h).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};

const jobs: Job[] = [];
const add = (name: string, size: number, kind: Job['kind'], make: () => Promise<Img>, force1k = false) =>
  jobs.push({ out: `tex/${size >= 2048 && !force1k ? '2k' : '1k'}/${name}.ktx2`, size, make, kind });
const pbr = (name: string, base: (res: string) => string, sizes: number[], maps: { diff?: string; nor?: string; arm?: string; rough?: string }) => {
  for (const size of sizes) {
    const res = size >= 2048 ? '2k' : '1k';
    const f = (s: string) => `${base(res)}${s}_${res}.jpg`;
    if (maps.diff) add(`${name}_diff`, size, 'color', () => load(f(maps.diff!), size));
    if (maps.nor) add(`${name}_nor`, size, 'normal', () => load(f(maps.nor!), size));
    if (maps.arm) add(`${name}_arm`, size, 'data', () => (existsSync(f(maps.arm!)) ? load(f(maps.arm!), size) : fromRough(f('rough'), size)));
    if (maps.rough) add(`${name}_arm`, size, 'data', () => fromRough(f(maps.rough!), size));
  }
};
const std = { diff: 'diff', nor: 'nor_gl', arm: 'arm' };

for (const size of [1024, 2048]) for (const k of ['diff', 'nor', 'arm'] as const) add(`floor_${k}`, size, k === 'diff' ? 'color' : k === 'nor' ? 'normal' : 'data', () => floor(k, size));
pbr('wood', (r) => `${PH}textures-wood-3/walnut_veneer/${r}/walnut_veneer_`, [1024], std);
pbr('brick', (r) => `${PH}textures-brick-and-block-3/red_brick_03/${r}/red_brick_03_`, [1024, 2048], std);
pbr('plaster', (r) => `${PH}textures-concrete/beige_wall_001/${r}/beige_wall_001_`, [1024], { diff: 'diff', nor: 'nor_gl' });
pbr('velvet', (r) => `${PH}textures-textiles-and-leather-2/velour_velvet/${r}/velour_velvet_`, [512], std);
pbr('check', (r) => `${PH}textures-textiles-and-leather/fabric_pattern_07/${r}/fabric_pattern_07_`, [1024], { ...std, diff: existsSync(`${PH}textures-textiles-and-leather/fabric_pattern_07/1k/fabric_pattern_07_diff_1k.jpg`) ? 'diff' : 'col_1' });
pbr('wool', (r) => `${PH}textures-textiles-and-leather/curly_teddy_natural/${r}/curly_teddy_natural_`, [1024], std);
pbr('snow', (r) => `${PH}textures-ground-and-terrain-5/snow_02/${r}/snow_02_`, [1024], { diff: 'diff', nor: 'nor_gl' });
add('rug_diff', 1024, 'color', () => svg(rugSvg(), 1024, 1024));
add('sweater_diff', 512, 'color', () => svg(sweaterSvg(), 512, 512));

const twigs = (r: string) => `${PH}models-nature/fir_sapling_medium/${r}/textures/fir_sapling_medium_twigs_`;
const isTwig = (u: number, v: number) => u > 0.18 && u < 0.97 && v > 0.03 && v < 0.845 && !(u > 0.86 && v > 0.7);
for (const size of [1024, 2048]) {
  const r = size === 2048 ? '2k' : '1k';
  add('twig_diff', size, 'color', () => keyed(`${twigs(r)}diff_${r}.jpg`, size, [62, 78, 40], isTwig));
}

const M = `${PH}models-`;
const prop = (name: string, path: string, sizes: number[], maps: Parameters<typeof pbr>[3] = std) =>
  pbr(name, (r) => `${M}${path.replace('$', r)}_`, sizes, maps);
prop('sofa', 'furniture/Sofa_01/$/textures/Sofa_01', [1024, 2048]);
prop('ctable', 'furniture/modern_coffee_table_01/$/textures/modern_coffee_table_01', [1024]);
prop('cab_a', 'furniture/vintage_cabinet_01/$/textures/vintage_cabinet_01_a', [1024]);
prop('cab_b', 'furniture/vintage_cabinet_01/$/textures/vintage_cabinet_01_b', [1024], { diff: 'diff', nor: 'nor_gl', rough: 'rough' });
prop('stool', 'furniture/bar_chair_round_01/$/textures/bar_chair_round_01', [512]);
prop('chandelier', 'lighting/Chandelier_03/$/textures/Chandelier_03', [512]);
prop('candle1', 'lighting/brass_candleholders/$/textures/brass_candleholders_01', [512]);
prop('candle2', 'lighting/brass_candleholders/$/textures/brass_candleholders_02', [512]);
prop('wax', 'lighting/brass_candleholders/$/textures/brass_candleholders_candles', [512], { diff: 'diff' });
prop('pendant', 'lighting/modern_ceiling_lamp_01/$/textures/modern_ceiling_lamp_01', [512]);
prop('frame1', 'decor-and-art/fancy_picture_frame_01/$/textures/fancy_picture_frame_01', [512]);
prop('canvas1', 'decor-and-art/fancy_picture_frame_01/$/textures/fancy_picture_frame_01_canvas', [1024], { diff: 'diff' });
prop('frame2', 'decor-and-art/hanging_picture_frame_02/$/textures/hanging_picture_frame_02', [512], { diff: 'diff', arm: 'arm' });
// tableau : la même forêt, de jour, tirée du ciel panoramique (image retournée : v = 0 en haut du KTX2)
add('canvas2_diff', 512, 'color', async () => {
  const { HDRLoader } = await import('three/examples/jsm/loaders/HDRLoader.js');
  const { FloatType } = await import('three');
  const b = readFileSync(`${PH}hdris-forest-and-woodland/snowy_forest_path_01/snowy_forest_path_01_2k.hdr`);
  const h = new HDRLoader().setDataType(FloatType).parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer) as { width: number; height: number; data: Float32Array };
  const [cx, cy, cw, ch] = [1330, 230, 480, 320], o = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) for (let k = 0; k < 4; k++) {
    const v = h.data[((cy + y) * h.width + cx + x) * 4 + k] * [0.62, 0.58, 0.52, 1][k];
    o[(y * cw + x) * 4 + k] = k === 3 ? 255 : 255 * Math.min(1, v / (1 + v * 0.55)) ** (1 / 2.2);
  }
  const data = await sharp(o, { raw: { width: cw, height: ch, channels: 4 } }).resize(512, 512, { fit: 'fill' }).flip().raw().toBuffer();
  await sharp(data, { raw: { width: 512, height: 512, channels: 4 } }).flip().jpeg().toFile('/tmp/canvas2.jpg');
  return { data, w: 512, h: 512 };
});
prop('pot', 'nature-5/potted_plant_02/$/textures/potted_plant_02_pot', [512], { diff: 'diff', nor: 'nor_gl' });
add('leaves_diff', 1024, 'color', () => keyed(`${M}nature-5/potted_plant_02/1k/textures/potted_plant_02_leaves_diff_1k.jpg`, 1024, [60, 92, 40]));
prop('stove', 'electronics-and-appliances/electric_stove/$/textures/electric_stove', [512]);
prop('tea', 'food-and-kitchen/tea_set_01/$/textures/tea_set_01', [512]);
prop('basket', 'containers-and-storage/wicker_basket_01/$/textures/wicker_basket_01', [512]);
prop('pan', 'food-and-kitchen/brass_pot_01/$/textures/brass_pot_01', [512]);
prop('board', 'food-and-kitchen/wooden_cutting_board/$/textures/wooden_cutting_board', [512], { diff: 'diff' });

async function runJob(j: Job) {
  const { encodeToKTX2 } = await import('ktx2-encoder');
  const im = await j.make();
  const log = console.log;
  console.log = () => {};
  const out = await encodeToKTX2(new Uint8Array(4), {
    isUASTC: false,
    generateMipmap: true,
    qualityLevel: j.kind === 'color' ? 190 : j.kind === 'normal' ? 220 : 128,
    compressionLevel: 2,
    isNormalMap: j.kind === 'normal',
    isPerceptual: j.kind === 'color',
    isSetKTX2SRGBTransferFunc: j.kind === 'color',
    imageDecoder: async () => ({ data: new Uint8Array(im.data), width: im.w, height: im.h }),
  } as never);
  console.log = log;
  const file = join(OUT, j.out);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, out);
}

/** HDRI : lecture + réduction + écriture Radiance ; ciel de nuit étalonné. */
async function environment() {
  const { HDRLoader } = await import('three/examples/jsm/loaders/HDRLoader.js');
  const { FloatType } = await import('three');
  const read = (f: string) => {
    const b = readFileSync(f);
    const l = new HDRLoader();
    l.setDataType(FloatType);
    const t = l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer) as { width: number; height: number; data: Float32Array };
    return t;
  };
  mkdirSync(join(OUT, 'env'), { recursive: true });
  // intérieur -> 512x256, RGBE non compressé
  const h = read(`${PH}hdris-interiors-2/wooden_lounge/wooden_lounge_1k.hdr`);
  const W = 512, H = 256, k = h.width / W;
  const px = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = [0, 0, 0];
    for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) for (let i = 0; i < 3; i++) c[i] += h.data[((y * k + b) * h.width + x * k + a) * 4 + i] / (k * k);
    const m = Math.max(...c, 1e-9);
    const e = Math.ceil(Math.log2(m));
    const s = 256 / 2 ** e;
    px.set([Math.min(255, c[0] * s), Math.min(255, c[1] * s), Math.min(255, c[2] * s), e + 128], (y * W + x) * 4);
  }
  writeFileSync(join(OUT, 'env/interior.hdr'), Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`), px]));

  const s = read(`${PH}hdris-forest-and-woodland/snowy_forest_path_01/snowy_forest_path_01_2k.hdr`);
  const hh = Math.floor(s.height * 0.56);
  const o = Buffer.alloc(s.width * hh * 3);
  const r = rng(42);
  for (let y = 0; y < hh; y++) for (let x = 0; x < s.width; x++) {
    const i = (y * s.width + x) * 4;
    const [R, G, B] = [s.data[i], s.data[i + 1], s.data[i + 2]];
    const l = R * 0.3 + G * 0.59 + B * 0.11;
    const elev = 1 - y / (s.height * 0.5); // 1 zénith, 0 horizon
    const sky = Math.max(0, Math.min(1, (B / (R + 1e-4) - 1.02) * 4)) * Math.max(0, Math.min(1, elev * 2.2));
    const e = 0.3 * (1 - sky * 0.55 * Math.min(1, elev * 2));
    const c = [(R * 0.35 + l * 0.65) * e * 0.42, (G * 0.35 + l * 0.65) * e * 0.62, (B * 0.35 + l * 0.65) * e * 1.05];
    let star = 0;
    if (sky > 0.75 && elev > 0.3 && r() < 0.0011) star = 0.25 + r() ** 3 * 0.8;
    for (let n = 0; n < 3; n++) {
      const v = c[n] / (1 + c[n] * 0.9) + star;
      o[(y * s.width + x) * 3 + n] = 255 * Math.min(1, v) ** (1 / 2.2);
    }
  }
  await sharp(o, { raw: { width: s.width, height: hh, channels: 3 } }).webp({ quality: 82 }).toFile(join(OUT, 'env/night.webp'));
}

if (isMainThread) {
  const only = process.argv[2];
  const todo = jobs.map((_, i) => i).filter((i) => (only ? jobs[i].out.includes(only) : !existsSync(join(OUT, jobs[i].out))));
  console.log(`${todo.length} textures à fabriquer`);
  if (!only) await environment();
  await Promise.all([0, 1].map(() => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: true });
    const next = () => {
      const i = todo.shift();
      if (i === undefined) { w.terminate(); done(); } else w.postMessage(i);
    };
    w.on('message', (m: string) => { console.log(m); next(); });
    w.on('error', fail);
    next();
  })));
} else if (workerData) {
  parentPort!.on('message', async (i: number) => {
    await runJob(jobs[i]);
    parentPort!.postMessage(`${jobs[i].out} ${(statSync(join(OUT, jobs[i].out)).size / 1024).toFixed(0)} Ko`);
  });
}
