import { defineConfig } from 'vite';

// base './' lets the built game run from any folder (itch.io, GitHub Pages, Netlify)
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1200 }
});
