import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' lets the built site open from any folder or sub-path (e.g. GitHub Pages, a USB stick served locally).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { chunkSizeWarningLimit: 1200 },
});
