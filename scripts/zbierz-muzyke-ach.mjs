#!/usr/bin/env node
/**
 * 🎼 Muzyka ACH SQUER (D2): album Katedry `_OtakOs_Muzyka/ACH SQUER/NNN_<tytuł>/{original.mp3, meta.json}` → lekki katalog gry
 *   · public/katalog/muzyka/ach-squer/NN.mp3 — przekodowane do 128 kb/s (gość przez tunel nie dostanie /music/ bez klucza),
 *   · public/katalog/muzyka/ach-squer/lista.json — {menu, arena[]} z `meta.rola` (menu | arena; brak roli = arena),
 *   · to samo w dist/, gdy gra jest zbudowana (most serwuje dist bez przebudowy).
 * Pliki mp3 NIE idą do gita (public/katalog/ w .gitignore). Uruchom z katalogu gry: `node scripts/zbierz-muzyke-ach.mjs`.
 *   · public/katalog/filmy/ach-squer/{sala,zwiastun,piedestal}.mp4 — z Składnicy `Filmy/Ach_Squer` (ASq1, ASq2+3, druga połowa ASq2+3),
 * Album rośnie (D3: Pracownia Dźwięku dokłada utwory) — skrypt bierze wszystko, co w nim leży, po numerze.
 */
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const GRA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GENESIS = path.resolve(GRA, '..', '..', 'TeO_Genesis');
const ALBUM = path.join(process.env.OTAKOS_MUZYKA || path.join(GENESIS, '_OtakOs_Muzyka'), 'ACH SQUER');
const uruchom = promisify(execFile);
const KLIPY = path.join(process.env.OTAKOS_SKLADNICA || path.join(GENESIS, '_OtakOs_Assety'), 'Filmy', 'Ach_Squer');

// 🎬 filmy: 720p H.264 CRF 28 + faststart, AAC 96k (jak klipy RooM)
const FILMY = [['sala', 'ASq1.mp4', []], ['zwiastun', 'ASq2+3.mp4', []], ['piedestal', 'ASq2+3.mp4', ['-ss', '10']]];
const celeFilmow = ['public', 'dist'].map((b) => path.join(GRA, b, 'katalog', 'filmy', 'ach-squer')).filter((d, i) => i === 0 || fsSync.existsSync(path.join(GRA, 'dist')));
for (const d of celeFilmow) await fs.mkdir(d, { recursive: true });
let filmow = 0;
for (const [nazwa, zrodlo, ciecie] of FILMY) {
  const wej = path.join(KLIPY, zrodlo);
  if (!fsSync.existsSync(wej)) continue;
  const wyj = path.join(celeFilmow[0], `${nazwa}.mp4`);
  await uruchom('ffmpeg', ['-y', '-v', 'error', ...ciecie, '-i', wej, '-map_metadata', '-1', '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    ...(nazwa === 'sala' ? ['-an'] : ['-c:a', 'aac', '-b:a', '96k']), wyj]);
  for (const d of celeFilmow.slice(1)) await fs.copyFile(wyj, path.join(d, `${nazwa}.mp4`));
  filmow++;
}
console.log(`ACH SQUER: filmy ${filmow}/${FILMY.length} → ${celeFilmow.map((d) => path.relative(GRA, d)).join(', ')}`);

const katalogi = (await fs.readdir(ALBUM).catch(() => [])).filter((d) => /^\d{3}_/.test(d)).sort();
if (!katalogi.length) { console.log(`Album pusty albo go nie ma: ${ALBUM}`); process.exit(0); }
const lista = { menu: null, arena: [] };
const cele = ['public', 'dist'].map((b) => path.join(GRA, b, 'katalog', 'muzyka', 'ach-squer')).filter((d, i) => i === 0 || fsSync.existsSync(path.dirname(path.dirname(d))));
for (const d of cele) await fs.mkdir(d, { recursive: true });
let n = 0;
for (const k of katalogi) {
  const zrodlo = path.join(ALBUM, k, 'original.mp3');
  if (!fsSync.existsSync(zrodlo)) continue;
  const meta = JSON.parse(await fs.readFile(path.join(ALBUM, k, 'meta.json'), 'utf8').catch(() => '{}'));
  const plik = `${String(Number(k.slice(0, 3))).padStart(2, '0')}.mp3`;   // NN = numer albumu (tak samo nazywa most, D3)
  n++;
  const wyj = path.join(cele[0], plik);
  await uruchom('ffmpeg', ['-y', '-v', 'error', '-i', zrodlo, '-map_metadata', '-1', '-vn', '-c:a', 'libmp3lame', '-b:a', '128k', wyj]);
  for (const d of cele.slice(1)) await fs.copyFile(wyj, path.join(d, plik));
  const u = { plik, tytul: String(meta.tytulPokaz ?? meta.tytul ?? k.slice(4)).replace(/_/g, ' ').slice(0, 60) };
  if (meta.rola === 'menu' && !lista.menu) lista.menu = u; else lista.arena.push(u);
}
for (const d of cele) await fs.writeFile(path.join(d, 'lista.json'), `${JSON.stringify(lista, null, 2)}\n`);
console.log(`ACH SQUER: menu ${lista.menu ? `„${lista.menu.tytul}”` : '—'}, arena ${lista.arena.length} utworów → ${cele.map((d) => path.relative(GRA, d)).join(', ')}`);
