import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const OUT = resolve(import.meta.dirname, '..');
const TYPES: Record<string, string> = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.json': 'application/json', '.wasm': 'application/wasm', '.js': 'text/javascript', '.ktx2': 'image/ktx2', '.hdr': 'application/octet-stream' };
/** En développement, sert ../media (les fichiers 3D publiés) à l'adresse /media. */
const media = (): Plugin => ({
  name: 'media',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = decodeURIComponent((req.url ?? '').split('?')[0]);
      const file = join(OUT, path);
      if (!path.startsWith('/media/') || !file.startsWith(join(OUT, 'media')) || !existsSync(file) || !statSync(file).isFile()) return next();
      res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
      createReadStream(file).pipe(res);
    });
  },
});
export default defineConfig({
  base: './',
  plugins: [media()],
  server: { allowedHosts: true },
  preview: { allowedHosts: true },
  // le site fini est écrit à côté du code source, là où GitHub Pages le sert
  build: { outDir: OUT, emptyOutDir: false, assetsDir: 'app', target: 'es2022', chunkSizeWarningLimit: 4000, rollupOptions: { output: { manualChunks: { three: ['three'], rapier: ['@dimforge/rapier3d-compat'] } } } },
});
