import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// base './' gera caminhos relativos: o build funciona na raiz de um domínio
// (Vercel/Netlify) e também em subpastas (GitHub Pages).
// Endereço público do site, para as prévias de link (Google, X, WhatsApp).
// A Netlify informa o endereço em URL durante o build; sem ele, os caminhos ficam relativos.
const SITE_URL = (process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');

export default defineConfig({
  base: './',
  plugins: [react(), { name: 'site-url', transformIndexHtml: (html) => html.split('__SITE_URL__').join(SITE_URL) }],
  build: { chunkSizeWarningLimit: 900 },
});
