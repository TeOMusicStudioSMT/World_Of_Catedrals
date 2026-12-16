// 🛒 Opcja B: Mini-Sklep Pokojów w grze — akcja `sklep_pokojow` w manifeście Mini Katedry, zakaz w pokoju gracza,
// mechaniki z akcji pokoju, kwota do zapłaty i metka twórcy (`od`) w „Moich pokojach”. Rozliczenia testuje most.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const pamiec = new Map();
// Node ma własny (eksperymentalny) localStorage bez pliku — zapis rzuca, więc podmieniamy na pamięć
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)), removeItem: (k) => pamiec.delete(k) } });
const { oczyscManifest } = await imp('src/silnik/manifest.ts');
const { generujPokoj, sprawdzPokojGracza } = await imp('src/silnik/generator.ts');
const { mojePokoje, zapiszMojPokoj } = await imp('src/silnik/udostepnianie.ts');
const { mechanikiPokoju, doZaplaty } = await imp('src/silnik/sklepPokojow.ts');

const mini = JSON.parse(fs.readFileSync(path.join(GRA, 'public/swiaty/one-jo-puso/pokoje/mini-katedra.json'), 'utf8'));

test('Mini Katedra ma ladę sklepu i przechodzi walidator', () => {
  const w = oczyscManifest(mini);
  assert.equal(w.ok, true, JSON.stringify(w.bledy));
  const lada = w.manifest.obiekty.find((o) => o.id === 'lada-sklepu');
  assert.deepEqual(lada.akcja, { rodzaj: 'sklep_pokojow' });
  const zle = structuredClone(mini);
  zle.obiekty.find((o) => o.id === 'lada-sklepu').akcja.cena = 5;
  assert.equal(oczyscManifest(zle).ok, false, 'akcja sklepu nie ma pól');
});

test('pokój gracza z ladą sklepu = odrzucony; zwykły pokój z Kreatora ma mechaniki', () => {
  const p = generujPokoj({ motyw: 'karczma', mechaniki: ['zagadka'], ziarno: 7 });
  assert.equal(p.ok, true, JSON.stringify(p.bledy));
  assert.equal(sprawdzPokojGracza(p.manifest).ok, true);
  assert.ok(mechanikiPokoju(p.manifest).some((m) => m.includes('zagadka')));
  const zly = structuredClone(p.manifest);
  zly.obiekty[0].akcja = { rodzaj: 'sklep_pokojow' };
  const w = sprawdzPokojGracza(zly);
  assert.equal(w.ok, false);
  assert.ok(w.bledy.some((b) => b.includes('sklep_pokojow')));
});

test('do zapłaty: cena + prowizja, wydawca bez prowizji', () => {
  assert.equal(doZaplaty({ cena: 120, prowizja: 12, wydawca: 'teo-mas' }, 'jan-gra'), 132);
  assert.equal(doZaplaty({ cena: 120, prowizja: 12, wydawca: 'teo-mas' }, 'teo-mas'), 120);
});

test('kupiony pokój ma metkę twórcy, ponowny zapis jej nie gubi, zły nick odpada', () => {
  const p = generujPokoj({ motyw: 'karczma', mechaniki: ['zagadka'], ziarno: 9 }).manifest;
  const z = zapiszMojPokoj(p, 'ola-pokoje');
  assert.equal(z.ok, true, z.komunikat + JSON.stringify(p?.id));
  assert.equal(mojePokoje()[0].od, 'ola-pokoje');
  assert.equal(zapiszMojPokoj(p).ok, true);
  assert.equal(mojePokoje()[0].od, 'ola-pokoje', 'poprawiony kupiony pokój zostaje z metką');
  const q = generujPokoj({ motyw: 'karczma', mechaniki: ['zagadka'], ziarno: 11 }).manifest;
  zapiszMojPokoj(q, '../zly nick');
  assert.equal(mojePokoje().find((x) => x.manifest.id === q.id).od, undefined);
});
