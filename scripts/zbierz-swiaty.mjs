#!/usr/bin/env node
/**
 * 🌍 Bryły gotowych światów do lekkiego katalogu (Suweren 2026-12-19, test Księgi „Sala Portalu”: „Zagraj w ten pokój”
 * przez tunel → 6 brył `401` od Straży). Gość przez tunel nie dostaje plików Składnicy, a `zbierz-katalog.mjs` zbiera
 * tylko stałą listę brył wyglądu B dla Kreatora. Ten skrypt przechodzi pokoje światów leżących obok gry
 * (`public/swiaty/<świat>/`, bez `projekty-ai`) i każdą bryłę Składnicy, której katalog jeszcze nie zna, kopiuje do
 * `public/katalog/swiaty/<id>.glb`:
 *   · ≤ 1 MB — kopia 1:1,
 *   · większa — `odchudzBryle` mostu (te same reguły co paczka gry dla telefonu: ≤ 60 tys. ścian bez riga, tekstury ≤ 1024),
 *     do `swiaty/lekkie/` (gra bierze je tylko u gościa — na tej maszynie pełna bryła ze Składnicy),
 *     a gdy i tak zostaje > LIMIT_MB — pominięta z powodem (gość zobaczy błąd tej jednej bryły, nie 80 MB przez tunel).
 * Bryły skierowane na lekkie postacie (`postaci/…`, scripts/zbierz-postaci.mjs) zostają przy postaciach.
 * Wpisy dopisuje do `public/katalog/pliki.json` (zbierz-katalog.mjs je zachowuje). Potem `npm run build`.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GENESIS = path.resolve(GRA, '..', '..', 'TeO_Genesis');
const SKLADNICA = process.env.OTAKOS_SKLADNICA || path.join(GENESIS, '_OtakOs_Assety');
const { odchudzBryle } = await import(pathToFileURL(path.join(GENESIS, 'services', 'LekkieBryly.js')).href);
const uruchom = promisify(execFile);
const LIMIT_MB = Number(process.env.OTAKOS_SWIATY_LIMIT_MB || 6);
const KATALOG = path.join(GRA, 'public', 'katalog');
const SPIS = path.join(KATALOG, 'pliki.json');

async function* jsony(kat) {
  for (const w of await fs.readdir(kat, { withFileTypes: true })) {
    const p = path.join(kat, w.name);
    if (w.isDirectory()) yield* jsony(p);
    else if (w.name.endsWith('.json')) yield p;
  }
}

const spis = JSON.parse(await fs.readFile(SPIS, 'utf8'));
const adresy = new Set();
for (const s of await fs.readdir(path.join(GRA, 'public', 'swiaty'), { withFileTypes: true })) {
  if (!s.isDirectory() || s.name === 'projekty-ai') continue;
  for await (const p of jsony(path.join(GRA, 'public', 'swiaty', s.name))) {
    for (const m of (await fs.readFile(p, 'utf8')).matchAll(/skladnica:bryly\/[^/"]+\/[^"]+\.glb/g)) adresy.add(m[0]);
  }
}
await fs.mkdir(path.join(KATALOG, 'swiaty', 'lekkie'), { recursive: true });
let nowe = 0, bajtow = 0;
const pominiete = [];
for (const adres of [...adresy].sort()) {
  const stary = spis.bryly[adres];
  if (stary && !stary.startsWith('swiaty/')) continue; // stała lista albo lekka postać
  const [, id, plik] = adres.match(/^skladnica:bryly\/([^/]+)\/(.+)$/);
  const zrodlo = path.join(SKLADNICA, 'bryly', id, plik);
  let glb;
  try { glb = await fs.readFile(zrodlo); } catch { pominiete.push(`${adres}: brak pliku w Składnicy`); continue; }
  let opis = 'kopia', podkatalog = '';
  if (glb.length > 1048576) {
    const o = await odchudzBryle(glb, { ffmpeg: 'ffmpeg', uruchom });
    opis = `odchudzona ${(o.przed / 1048576).toFixed(1)} → ${(o.po / 1048576).toFixed(1)} MB, ${o.trojkaty.z} → ${o.trojkaty.na} trójkątów${o.rig ? ' (rig: siatka nietknięta)' : ''}`;
    glb = o.glb;
    podkatalog = 'lekkie/'; // gra bierze je TYLKO poza tą maszyną (adresy.ts) — u Suwerena zostaje pełna ze Składnicy
  }
  if (glb.length > LIMIT_MB * 1048576) { pominiete.push(`${adres}: ${(glb.length / 1048576).toFixed(1)} MB po odchudzeniu > ${LIMIT_MB} MB`); continue; }
  const nazwa = `${id}${plik === 'model.glb' ? '' : `--${path.basename(plik, '.glb')}`}.glb`;
  await fs.writeFile(path.join(KATALOG, 'swiaty', podkatalog, nazwa), glb);
  spis.bryly[adres] = `swiaty/${podkatalog}${nazwa}`;
  nowe++; bajtow += glb.length;
  console.log(`  ${id}: ${opis}`);
}
await fs.writeFile(SPIS, `${JSON.stringify(spis, null, 2)}\n`);
console.log(`światy: ${adresy.size} brył w pokojach, ${nowe} w katalogu/swiaty (${(bajtow / 1048576).toFixed(1)} MB)`);
for (const p of pominiete) console.log(`  ⚠ pominięta ${p}`);
