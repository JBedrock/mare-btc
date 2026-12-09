import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// base './' gera caminhos relativos: o build funciona na raiz de um domínio
// (Vercel/Netlify) e também em subpastas (GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 900 },
});
