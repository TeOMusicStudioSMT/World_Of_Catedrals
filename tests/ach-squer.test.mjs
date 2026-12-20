// ♟️ ACH SQUER jako osobna gra (D1 + D2): adres meczu z menu, lista muzyki z pliku, start rotacji z ziarna, strona w buildzie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const { adresMeczu } = await import(pathToFileURL(path.join(GRA, 'src/ach/adres.ts')).href);
const { czytajListe, pierwszyUtwor } = await import(pathToFileURL(path.join(GRA, 'src/ach/muzyka.ts')).href);
const { czytajZasady, czytajPoziom } = await import(pathToFileURL(path.join(GRA, 'src/arena/zasady.ts')).href);

const o = { tryb: 'boty', zasady: 'taktyczny', boty: 2, bot: 'trudny', sojusze: true };

test('adres meczu: menu składa ten sam adres areny, który zna RooM (?arena=1…)', () => {
  const p = new URLSearchParams(adresMeczu(o, '?most=x&jezyk=en&smieci=1', 42));
  assert.equal(p.get('arena'), '1'); assert.equal(p.get('ziarno'), '42'); assert.equal(p.get('gracze'), 'bot');
  assert.equal(p.get('boty'), '2'); assert.equal(p.get('bot'), 'trudny'); assert.equal(p.get('sojusze'), '1');
  assert.equal(p.get('most'), 'x'); assert.equal(p.get('jezyk'), 'en'); assert.equal(p.has('smieci'), false);
  assert.equal(czytajZasady(p.get('zasady')), 'taktyczny'); assert.equal(czytajPoziom(p.get('bot')), 'trudny');
  const razem = new URLSearchParams(adresMeczu({ ...o, tryb: 'razem', boty: 9 }, '', 1));
  assert.equal(razem.get('gracze'), 'ai'); assert.equal(razem.get('boty'), '2', 'z Towarzyszem najwyżej 2 boty');
  const solo = new URLSearchParams(adresMeczu({ ...o, tryb: 'solo' }, '', 1));
  assert.equal(solo.get('gracze'), 'solo'); assert.equal(solo.has('boty'), false); assert.equal(solo.has('sojusze'), false);
  const siec = new URLSearchParams(adresMeczu({ ...o, tryb: 'siec', boty: 0 }, '', 1));
  assert.equal(siec.get('siec'), '1'); assert.equal(siec.has('ziarno'), false, 'ziarno sali daje gospodarz');
  assert.equal(new URLSearchParams(adresMeczu({ ...o, boty: 0 }, '', 1)).get('boty'), '1', 'z botami = co najmniej 1');
});

test('lista muzyki: tylko poprawne pliki, menu osobno, tytuły oczyszczone', () => {
  const l = czytajListe({ menu: { plik: '01.mp3', tytul: 'Lobby <b>Areny</b>' }, arena: [{ plik: '02.mp3', tytul: 'Kość i Kamień' }, { plik: '../x.mp3' }, { plik: 'a.wav' }, null, { plik: '03.mp3' }] });
  assert.deepEqual(l.menu, { plik: '01.mp3', tytul: 'Lobby bAreny/b' });
  assert.deepEqual(l.arena.map((u) => u.plik), ['02.mp3', '03.mp3']); assert.equal(l.arena[1].tytul, '');
  assert.deepEqual(czytajListe(null), { menu: null, arena: [] });
  assert.deepEqual(czytajListe({ menu: 'x', arena: 'y' }), { menu: null, arena: [] });
});

test('rotacja areny: start z ziarna — w zakresie, powtarzalny, różne rundy zaczynają różnie', () => {
  assert.equal(pierwszyUtwor(0, 5), 0);
  const starty = new Set();
  for (let z = 0; z < 50; z++) { const s = pierwszyUtwor(3, z); assert.ok(s >= 0 && s < 3); assert.equal(s, pierwszyUtwor(3, z)); starty.add(s); }
  assert.equal(starty.size, 3);
});

test('strona ACH SQUER: osobne wejście w buildzie, ten sam silnik i elementy co RooM', () => {
  const ach = fs.readFileSync(path.join(GRA, 'ach-squer.html'), 'utf8'), room = fs.readFileSync(path.join(GRA, 'index.html'), 'utf8');
  assert.match(ach, /<body data-gra="ach">/); assert.match(ach, /src\/main\.ts/); assert.match(ach, /href="\.\/ach-squer\.html"/);
  const idki = (s) => [...s.matchAll(/ id="([a-z-]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(idki(ach), idki(room), 'main.ts szuka tych samych elementów na obu stronach');
  assert.match(fs.readFileSync(path.join(GRA, 'vite.config.ts'), 'utf8'), /ach: 'ach-squer\.html'/);
});
