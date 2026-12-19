#!/usr/bin/env node
/**
 * 📦 Lekki katalog dla gości (Mini Katedra v3, Suweren 2026-12-15: „Tak, lekki katalog”).
 *
 * Gość przez tunel nie dostanie plików Składnicy ani biblioteki muzyki (Straż: tylko maszyna), więc pokoje
 * z Kreatora korzystają WYŁĄCZNIE z tego katalogu:
 *   · public/katalog/bryly/<id>.glb   — kopie wybranych brył (wszystkie < 1 MB),
 *   · public/katalog/muzyka/<nr>.mp3  — 7 utworów 0.00G Christmas przekodowanych do 96 kb/s,
 *   · public/katalog/filmy/<nazwa>.mp4 — klipy RooM Companion (Składnica Filmy/Start Room Comp) przekodowane lżej,
 *   · public/katalog/pliki.json       — adres w manifeście → plik w katalogu (gra pyta go na starcie),
 *   · src/silnik/katalogObrysow.ts    — obrys każdej bryły przy wysokości 1 (generator stawia rzeczy bez wczytywania GLB).
 *
 * Pliki brył i muzyki NIE idą do gita (.gitignore) — leżą w dist gry i jadą przez most. Obrysy idą (to dane generatora).
 * Uruchom z katalogu gry: `node scripts/zbierz-katalog.mjs` (OTAKOS_SKLADNICA / OTAKOS_MUZYKA wskazują inne miejsca).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GENESIS = path.resolve(GRA, '..', '..', 'TeO_Genesis');
const SKLADNICA = process.env.OTAKOS_SKLADNICA || path.join(GENESIS, '_OtakOs_Assety');
const MUZYKA = process.env.OTAKOS_MUZYKA || path.join(GENESIS, '_OtakOs_Muzyka');
const { obrysGlb } = await import(pathToFileURL(path.join(GENESIS, 'services', 'GlbTekstury.js')).href);
const uruchom = promisify(execFile);

/** Bryły katalogu: każda z pokojów wyglądu B, każda poniżej 1 MB. */
const BRYLY = [
  'okragly-podest', 'kolumna-z-kula', 'postument-z-krysztalem', 'drzwi-alchemiczne', 'drzwi-mosiezne-z-zebatkami',
  'drzwi-grodziowe-z-kolem-sterowym', 'pancerny-wlaz-skarbca', 'skrzynia', 'lustro-obrotowe', 'latarnia-fresnela',
  'astrolabium-nawigatora', 'kociolek-alchemika', 'regal-z-eliksirami', 'regal-archiwisty-z-krysztalami', 'okno-oszronione',
  'mosiezny-dzwon', 'postument-obrotowy', 'oltarz-z-ksiega', 'piec-z-alembikiem', 'postument-z-lodowa-pieczecia',
];
const ALBUM = 'Spotify_Releases/0.00G Christmas';
const UTWORY = ['01_The Simple Light', '02_Silent Cathedral', '03_Wiwu-Wiwu in the Snow', '04_Golden Pause at Midnight',
  '05_The Lighthouse in December', '06_Seven Sparks Around the Fire', '07_Simply Home'];

const KATALOG = path.join(GRA, 'public', 'katalog');
/** 🎬 Klipy RooM Companion: plik w Składnicy → nazwa w katalogu. */
const FILMY = { '1.mp4': 'intro.mp4', '2.mp4': 'oltarz.mp4', '3.mp4': 'portal.mp4', '4.mp4': 'towarzysz.mp4', '5.mp4': 'drzewo.mp4', '6.mp4': 'kreator.mp4' };
const KLIPY = path.join(SKLADNICA, 'Filmy', 'Start Room Comp');
await fs.mkdir(path.join(KATALOG, 'bryly'), { recursive: true });
await fs.mkdir(path.join(KATALOG, 'muzyka'), { recursive: true });

const pliki = { bryly: {}, muzyka: {} };
const obrysy = {};
let bajtow = 0;
for (const id of BRYLY) {
  const zrodlo = path.join(SKLADNICA, 'bryly', id, 'model.glb');
  const glb = await fs.readFile(zrodlo);
  const o = obrysGlb(glb);
  if (!o) throw new Error(`${id}: GLB bez min/max — nie umiem policzyć obrysu`);
  const wys = o.max[1] - o.min[1];
  if (!(wys > 1e-6)) throw new Error(`${id}: płaska bryła`);
  const r3 = (n) => Math.round(n * 1000) / 1000;
  obrysy[`skladnica:bryly/${id}/model.glb`] = [r3((o.max[0] - o.min[0]) / wys), r3((o.max[2] - o.min[2]) / wys)];
  await fs.writeFile(path.join(KATALOG, 'bryly', `${id}.glb`), glb);
  pliki.bryly[`skladnica:bryly/${id}/model.glb`] = `bryly/${id}.glb`;
  bajtow += glb.length;
}
for (const [i, u] of UTWORY.entries()) {
  const wyj = path.join(KATALOG, 'muzyka', `${String(i + 1).padStart(2, '0')}.mp3`);
  await uruchom('ffmpeg', ['-y', '-v', 'error', '-i', path.join(MUZYKA, ALBUM, u, 'original.mp3'), '-map_metadata', '-1', '-vn', '-c:a', 'libmp3lame', '-b:a', '96k', wyj]);
  pliki.muzyka[`muzyka:${ALBUM}/${u}/original.mp3`] = `muzyka/${path.basename(wyj)}`;
  bajtow += (await fs.stat(wyj)).size;
}
// 720p H.264 (CRF 28, faststart = gra startuje przed końcem pobierania) + AAC 96k: ~1/3 rozmiaru, bez widocznej straty
await fs.mkdir(path.join(KATALOG, 'filmy'), { recursive: true });
for (const [zrodlo, nazwa] of Object.entries(FILMY)) {
  await uruchom('ffmpeg', ['-y', '-v', 'error', '-i', path.join(KLIPY, zrodlo), '-map_metadata', '-1', '-c:v', 'libx264', '-preset', 'slow', '-crf', '28',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '96k', path.join(KATALOG, 'filmy', nazwa)]);
}
// NPC skierowane na lekkie postacie (scripts/zbierz-postaci.mjs) i bryły światów (scripts/zbierz-swiaty.mjs) zostają w spisie
try {
  const stary = JSON.parse(await fs.readFile(path.join(KATALOG, 'pliki.json'), 'utf8'));
  for (const [k, v] of Object.entries(stary.bryly ?? {})) if (typeof v === 'string' && (v.startsWith('postaci/') || v.startsWith('swiaty/'))) pliki.bryly[k] = v;
  // 🎼 utwory sztafety (album RooM Companion) dokłada most (services/MuzykaFlash.js) — zostają w spisie
  for (const [k, v] of Object.entries(stary.muzyka ?? {})) if (typeof v === 'string' && v.startsWith('muzyka/room-companion/')) pliki.muzyka[k] = v;
} catch { /* pierwszy raz */ }
await fs.writeFile(path.join(KATALOG, 'pliki.json'), `${JSON.stringify(pliki, null, 2)}\n`);
const ts = `/**
 * 📐 Obrysy brył lekkiego katalogu [szerokość x, głębokość z] przy wysokości 1 — z GLB (\`obrysGlb\` mostu).
 * PLIK GENEROWANY: \`node scripts/zbierz-katalog.mjs\`. Nie poprawiaj ręcznie.
 */
export const OBRYSY_KATALOGU: Readonly<Record<string, readonly [number, number]>> = {
${Object.entries(obrysy).map(([k, v]) => `  '${k}': [${v.join(', ')}],`).join('\n')}
};
`;
await fs.writeFile(path.join(GRA, 'src', 'silnik', 'katalogObrysow.ts'), ts);
console.log(`katalog: ${BRYLY.length} brył, ${UTWORY.length} utworów, ${(bajtow / 1048576).toFixed(1)} MB`);
