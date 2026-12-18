import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import svgr from 'vite-plugin-svgr';

export default defineConfig({
  plugins: [react(), svgr()],
  server: {
    host: '127.0.0.1',
    port: 5199,
    strictPort: true,
    proxy: {
      '/wails': {
        target: 'http://localhost:8311',
        ws: true,
        changeOrigin: true,
        headers: { origin: 'http://localhost:8311' },
      },
    },
  },
  define: { global: 'window' },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@components': path.resolve(import.meta.dirname, './src/components'),
      '@common': path.resolve(import.meta.dirname, './src/common'),
      '@wails': path.resolve(import.meta.dirname, './bindings'),
    },
  },
});
