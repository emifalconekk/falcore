// Builds /widgets.js: the drawings that Scriptable downloads. It runs after the app's build, so the service worker doesn't cache it.
import { fileURLToPath } from 'node:url';
import { BUNDLE_GLOBAL, BUNDLE_NAME } from '@panel/scriptable';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    emptyOutDir: false,
    lib: { entry: fileURLToPath(new URL('../packages/scriptable/src/widget.ts', import.meta.url)), formats: ['iife'], name: BUNDLE_GLOBAL, fileName: () => BUNDLE_NAME },
    rollupOptions: { output: { footer: `module.exports = ${BUNDLE_GLOBAL};` } },
  },
});
