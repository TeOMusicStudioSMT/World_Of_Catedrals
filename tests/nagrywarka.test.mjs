// 🔴 Studio Eskapad AI, R1 (gra): warunek własnej Katedry, wybór kodeka i scenariusz events.json.
// Nagrywanie płótna i wysyłkę do Mostu sprawdza przeglądarka; trasy mostu — TeO_Genesis tests/eskapady.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const pamiec = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)), removeItem: (k) => pamiec.delete(k) } });
const { nagrywarkaDostepna, wybierzKodek, zlozScenariusz } = await imp('src/towarzysz/nagrywarka.ts');

test('🔴 lokalny po parowaniu albo silnik chmury', () => {
  assert.equal(nagrywarkaDostepna(), false, 'lokalny bez parowania');
  localStorage.setItem('room-companion:ustawienia', JSON.stringify({ silnik: 'gemini' }));
  assert.equal(nagrywarkaDostepna(), true, 'chmura (Skarbiec) też nagrywa — paczka i tak w moście');
  localStorage.setItem('room-companion:ustawienia', JSON.stringify({ silnik: 'groq' }));
  assert.equal(nagrywarkaDostepna(), true);
  localStorage.setItem('room-companion:ustawienia', JSON.stringify({ silnik: 'lokalny', sparowano: '2026-12-16T10:00:00.000Z' }));
  assert.equal(nagrywarkaDostepna(), true);
  localStorage.removeItem('room-companion:ustawienia');
});

test('kodek: vp9 → vp8 → webm, a bez WebM pusto', () => {
  assert.equal(wybierzKodek(() => true), 'video/webm;codecs=vp9');
  assert.equal(wybierzKodek((t) => !t.includes('vp9')), 'video/webm;codecs=vp8');
  assert.equal(wybierzKodek(() => false), '');
  // 🔊 z dźwiękiem gry: obraz + Opus; bez Opusa w przeglądarce zostaje ogólny webm
  assert.equal(wybierzKodek(() => true, true), 'video/webm;codecs=vp9,opus');
  assert.equal(wybierzKodek((t) => !t.includes('vp9'), true), 'video/webm;codecs=vp8,opus');
  assert.equal(wybierzKodek((t) => !t.includes('opus'), true), 'video/webm');
});

test('scenariusz: wersja 1, czas nigdy się nie cofa, wynik i bieg na miejscu', () => {
  const bieg = { swiat: 'one-jo-puso', pokoj: 'karczma', nazwaPokoju: 'Karczma', silnik: 'lokalny', model: 'gemma4:e4b', cialo: 'ziemiak' };
  const s = zlozScenariusz(bieg, '2026-12-16T13:00:00.000Z', [{ t: 0, typ: 'start' }, { t: 1500.6, typ: 'ruch', krok: 1, ruch: 'idź: północ' }, { t: 1499, typ: 'wynik', krok: 1, ok: true }], { powod: 'wyjscie', kroki: 1, odkrycia: 0, dlugoscMs: 1600, opis: 'drzwi' });
  assert.equal(s.wersja, 1);
  assert.deepEqual(s.zdarzenia.map((z) => z.t), [0, 1501, 1501]);
  assert.equal(s.bieg.cialo, 'ziemiak');
  assert.equal(s.bieg.jezyk, 'pl');
  assert.equal(s.wynik.powod, 'wyjscie');
});
