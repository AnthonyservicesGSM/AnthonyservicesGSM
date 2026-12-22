import { defineConfig } from 'vitest/config';

// Le site construit est déposé dans le dossier parent (minuit-au-salon/), publié par GitHub Pages.
export default defineConfig({
  base: './',
  build: { outDir: '../', emptyOutDir: false, assetsDir: 'app', chunkSizeWarningLimit: 4000, target: 'es2022' },
  server: { allowedHosts: true },
  preview: { allowedHosts: true },
  test: { include: ['tests/**/*.test.ts'] },
});
