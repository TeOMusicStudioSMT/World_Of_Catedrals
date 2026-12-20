import { defineConfig } from 'vite';
// base './' — gra działa pod /apki/swiaty-katedry/ na moście.
// W trybie dev (npm run dev) bryły Składnicy i muzyka idą przez most: ten sam origin, ta sama Straż.
// ♟️ D1: dwie strony jednej gry — RooM Companion (index.html) i ACH SQUER (ach-squer.html), wspólny kod i katalog.
const MOST = process.env.OTAKOS_MOST || 'http://127.0.0.1:3001';
export default defineConfig({
  base: './',
  server: { proxy: { '/api': MOST, '/music': MOST } },
  build: { rollupOptions: { input: { main: 'index.html', ach: 'ach-squer.html' } } },
});
