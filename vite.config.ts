import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json';

export default defineConfig({
  plugins: [react()],
  // The version shown at the bottom of every page. Change it in package.json.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { outDir: 'dist/client', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
});
