import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Same-origin stand-in for the public sleigh-ride scores. The API only allows the organizer site's origin.
const ssoProxy = {
  '/sso-game': {
    target: 'https://api.secretsantaorganizer.com',
    changeOrigin: true,
    secure: true,
    rewrite: () => '/en/api/participant/58lzpvxtaeck08sc00soscc8wk808kg/game',
  },
};

// base './' lets the built site open from any folder or sub-path (e.g. GitHub Pages, a USB stick served locally).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { chunkSizeWarningLimit: 1200 },
  server: { proxy: ssoProxy },
  preview: { proxy: ssoProxy },
});
