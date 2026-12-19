// 📜 Księga Wpisów i Projektów AI: odczyt finału modelu (wpis + blueprint), ziarno z gry, budowa pokoju z blueprintu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const pamiec = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)), removeItem: (k) => pamiec.delete(k) } });
const { czytajFinal, czytajMuzyke, dopasujId, ziarnoZ, zbudujZBlueprintu, finalBiegu, promptFinalu, SWIAT_PROJEKTOW } = await imp('src/towarzysz/ksiegaAI.ts');
const { oczyscManifest } = await imp('src/silnik/manifest.ts');

const dobry = {
  wrazenia: 'Zimowa Nawa była cicha, a lustra długo nie chciały mi się poddać.', najciekawsze: 'Promień w lustrach.', najtrudniejsze: 'Kolejność kul.',
  blueprint: { tytul: 'Komnata Szronu', opis: 'Lodowe kolumny i ciepła lampa.', motyw: 'karczma', mechaniki: ['lustra', 'znicz'] },
};
const fakty = { model: 'gemma4', kroki: 42, odkrycia: 3, koniec: 'ukonczenie', pokoje: ['Zimowa Nawa'], ruchy: ['idź do lustra → ok'] };

test('czytajFinal: dobra odpowiedź (także w ```json) → wpis i blueprint', () => {
  const w = czytajFinal('Oto:\n```json\n' + JSON.stringify(dobry) + '\n```');
  assert.equal(w.ok, true);
  assert.equal(w.blueprint.motyw, 'karczma');
  assert.deepEqual(w.blueprint.mechaniki, ['lustra', 'znicz']);
  assert.equal(w.uwagaBlueprintu, null);
});

test('czytajFinal: zły blueprint nie kasuje wpisu, mówi czemu', () => {
  for (const [bp, slowo] of [[{ ...dobry.blueprint, motyw: 'kosmos' }, 'kosmos'], [{ ...dobry.blueprint, mechaniki: ['lustra', 'lustra'] }, 'powtarzają'],
    [{ ...dobry.blueprint, mechaniki: ['a', 'b', 'c'] }, '1–2'], [{ ...dobry.blueprint, tytul: 'x' }, 'krótki']]) {
    const w = czytajFinal(JSON.stringify({ ...dobry, blueprint: bp }));
    assert.equal(w.ok, true); assert.equal(w.blueprint, null); assert.match(w.uwagaBlueprintu, new RegExp(slowo));
  }
  assert.equal(czytajFinal('to nie json').ok, false);
  assert.equal(czytajFinal(JSON.stringify({ wrazenia: 'krótko' })).ok, false);
});

test('czytajFinal: etykieta zamiast id (gemma 17.12) → id z listy; obce słowo dalej odpada', () => {
  const bp = { ...dobry.blueprint, motyw: '📚 składnica', mechaniki: ['💎 ukryty klucz', '<0xf0><0x9f><0x94><0xa4> zagadka z hasłem'] };
  const w = czytajFinal(JSON.stringify({ ...dobry, blueprint: bp }));
  assert.equal(w.uwagaBlueprintu, null);
  assert.equal(w.blueprint.motyw, 'skladnica');
  assert.deepEqual(w.blueprint.mechaniki, ['skarb', 'zagadka']);
  assert.equal(dopasujId('skarb (💎 Ukryty klucz)', ['skarb'], { skarb: 'Ukryty klucz' }), 'skarb');
  assert.equal(dopasujId('klucz', ['skarb'], { skarb: 'Ukryty klucz' }), null);
  assert.equal(czytajFinal(JSON.stringify({ ...dobry, blueprint: { ...dobry.blueprint, motyw: '🚀 kosmos' } })).blueprint, null);
});

test('ziarnoZ: deterministyczne, 32 bity', () => {
  assert.equal(ziarnoZ('abc'), ziarnoZ('abc'));
  assert.notEqual(ziarnoZ('abc'), ziarnoZ('abd'));
  assert.ok(ziarnoZ('x') >= 0 && ziarnoZ('x') <= 0xffffffff);
});

test('zbudujZBlueprintu: pokój świata projektów, z tytułem AI, przechodzi walidator; ten sam blueprint = ten sam pokój', () => {
  const bp = czytajFinal(JSON.stringify(dobry)).blueprint;
  const a = zbudujZBlueprintu(bp, ziarnoZ('bieg-1'), 'p-test');
  assert.equal(a.ok, true, JSON.stringify(a.bledy));
  assert.equal(a.manifest.swiat, SWIAT_PROJEKTOW);
  assert.equal(a.manifest.id, 'p-test');
  assert.equal(a.manifest.nazwa, 'Komnata Szronu');
  assert.ok(a.manifest.obiekty.some((o) => o.akcja?.rodzaj === 'wskazowka' && o.akcja.tekst.startsWith('Lodowe kolumny')));
  assert.equal(oczyscManifest(a.manifest).ok, true);
  assert.deepEqual(zbudujZBlueprintu(bp, ziarnoZ('bieg-1'), 'p-test').manifest, a.manifest);
});

test('finalBiegu: zły blueprint → jedna poprawka z powodem; model nie zostawił blueprintu → bez poprawki', async () => {
  const pytania = [];
  const odp = [JSON.stringify({ ...dobry, blueprint: { ...dobry.blueprint, motyw: 'kosmos' } }), JSON.stringify(dobry)];
  const w = await finalBiegu(async (_s, p) => { pytania.push(p); return odp.shift(); }, fakty);
  assert.equal(pytania.length, 2); assert.match(pytania[1], /kosmos/);
  assert.equal(w.blueprint.tytul, 'Komnata Szronu');
  let n = 0;
  const bez = await finalBiegu(async () => { n++; return JSON.stringify({ wrazenia: dobry.wrazenia }); }, fakty);
  assert.equal(n, 1); assert.equal(bez.ok, true); assert.equal(bez.blueprint, null);
  assert.match(promptFinalu(fakty), /karczma/);
});

test('🎼 muzyka: nieobowiązkowa, krótki opis odpada, nie rusza wpisu ani blueprintu', () => {
  assert.equal(czytajFinal(JSON.stringify(dobry)).muzyka, null);
  const w = czytajFinal(JSON.stringify({ ...dobry, muzyka: { tytul: 'Echo Nawy', opis: '  dark ambient,   choir pads, 60 bpm ' } }));
  assert.deepEqual(w.muzyka, { tytul: 'Echo Nawy', opis: 'dark ambient, choir pads, 60 bpm' });
  assert.ok(w.blueprint);
  assert.equal(czytajMuzyke({ opis: 'lofi' }), null);
  assert.equal(czytajMuzyke('dark ambient choir'), null);
  assert.equal(czytajMuzyke({ opis: 'x'.repeat(500) }).opis.length, 300);
  const zly = czytajFinal(JSON.stringify({ ...dobry, blueprint: { ...dobry.blueprint, motyw: 'kosmos' }, muzyka: { opis: 'calm harp and strings' } }));
  assert.equal(zly.blueprint, null); assert.equal(zly.muzyka.opis, 'calm harp and strings');
});
