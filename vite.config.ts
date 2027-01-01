import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './', // the same build runs in the APK and under /FlightDuel/ on GitHub Pages
  build: { assetsInlineLimit: 50000 },
  plugins: [react()],
  server: {
    port: 5173,
    host: true
  }
});
