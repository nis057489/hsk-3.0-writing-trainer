import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function offlineAssets(): Plugin {
  let output = '';
  let root = '';
  let files: string[] = [];
  return {
    name: 'offline-assets',
    apply: 'build',
    configResolved(config) { root = config.root; output = resolve(root, config.build.outDir); },
    generateBundle(_, bundle) {
      // Precache code, the character index and the stroke groups for levels 1–3.
      // Higher-level stroke groups are cached when first fetched; the app
      // prefetches them up to the learner's goal, so they also work offline.
      files = Object.keys(bundle).filter(file => /\.(?:js|css|json)$/.test(file) && file.startsWith('assets/') && !/strokes-[4-7]-/.test(file)).sort();
    },
    closeBundle() {
      const worker = readFileSync(resolve(root, 'public/sw.js'), 'utf8');
      const revision = createHash('sha256').update(JSON.stringify(files) + worker).digest('hex').slice(0, 12);
      writeFileSync(resolve(output, 'sw.js'), `const PRECACHE_ASSETS = ${JSON.stringify(files)};\nconst BUILD_REVISION = ${JSON.stringify(revision)};\n${worker}`);
    },
  };
}
export default defineConfig({
  base: '/hsk-3.0-writing-trainer/',
  plugins: [react(), offlineAssets()],
  build: { target: 'es2020' },
  server: { strictPort: true },
});
