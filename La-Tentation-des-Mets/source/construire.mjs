// Assemble app.js, monde.js et chunk.js à partir de source/ : npm run build
import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const ICI = import.meta.dirname, SITE = path.join(ICI, '..');
for (const f of fs.readdirSync(SITE)) if (/^(app|monde.*|chunk.*)\.js$/.test(f)) fs.unlinkSync(path.join(SITE, f));
const r = await esbuild.build({
  entryPoints: [path.join(ICI, 'app.js')], outdir: SITE, bundle: true, splitting: true, format: 'esm', minify: true, target: ['es2020', 'safari15'],
  chunkNames: '[name]', legalComments: 'none', metafile: true, logLevel: 'warning',
  banner: { js: '/* La Tentation des Mets. Code lisible dans source/. Moteur 3D : Three.js 0.171.0, licence MIT. */' },
});
for (const [k, v] of Object.entries(r.metafile.outputs)) console.log(path.basename(k), (v.bytes / 1024).toFixed(0), 'Ko');
