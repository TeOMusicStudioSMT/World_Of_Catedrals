// ✨ Fala 1 F1b: wolne słowo na Ołtarzu — polecenie dla modelu, odczyt odpowiedzi i przepływ gry z mostem
// (udawany fetch i udawany model: 404 nowe → model → 422 → poprawka → zapis; dwie porażki → zalążek; model milczy → zalążek).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
globalThis.location ??= { search: '', hash: '', pathname: '/' };   // oltarzSlowa → pokoj → adresy czyta ?most=
const P = await imp('src/silnik/przepisSlowa.ts');
const { utworzOltarzSlowa } = await imp('src/silnik/oltarzSlowa.ts');
const THREE = await import('three');

test('czytajPrzepis: JSON w bloku ```, z gadaniem i <think>; bzdura = null', () => {
  assert.deepEqual(P.czytajPrzepis('```json\n{"czesci":[1]}\n```'), { czesci: [1] });
  assert.deepEqual(P.czytajPrzepis('<think>{zle}</think>Oto: {"czesci": []} gotowe'), { czesci: [] });
  for (const zle of ['', 'nie wiem', '[1,2]', '{nie json}']) assert.equal(P.czytajPrzepis(zle), null, zle);
});

test('pytanieOPrzepis: słowo gracza i powody poprawki', () => {
  assert.match(P.pytanieOPrzepis('  złoty smok '), /„złoty smok”/);
  assert.match(P.pytanieOPrzepis('smok', ['czesci[0].wym: zła']), /odrzucono: czesci\[0\]\.wym: zła/);
  assert.ok(P.SYSTEM_RZEZBIARZA.includes('"czesci"'));
});

const MOST = path.resolve(GRA, '..', '..', 'TeO_Genesis', 'services', 'PrzepisSlowa.js');
test('przykład z polecenia przechodzi walidator mostu', { skip: fs.existsSync(MOST) ? false : `nie ma mostu (${MOST})` }, async () => {
  const { sprawdzPrzepis } = await import(pathToFileURL(MOST).href);
  const w = sprawdzPrzepis(P.PRZYKLAD_PRZEPISU);
  assert.equal(w.ok, true, w.bledy.join('; '));
});

/** Udawany most: odpowiedzi po kolei, zapis wysłanych ciał. */
function udawanyMost(odpowiedzi) {
  const wyslane = [];
  globalThis.fetch = async (_url, o) => {
    wyslane.push(JSON.parse(o.body));
    const [status, j] = odpowiedzi.shift();
    return { status, ok: status < 400, json: async () => j };
  };
  return wyslane;
}
const GOTOWE = (zrodlo) => [200, { adres: '/x.glb', slowo: 'zloty-smok', zrodlo }];
const stworz = (model, postep = []) => utworzOltarzSlowa(new THREE.Scene()).stworz('złoty smok', [0, 0, 0], 1, { model, postep: (x) => postep.push(x) });

test('przepływ: nieznane słowo → model → 422 → poprawka z powodami → most rzeźbi', async () => {
  const wyslane = udawanyMost([[404, { nowe: true, slowa: [] }], [422, { bledy: ['czesci[0].ksztalt: zły'] }], GOTOWE('model')]);
  const pytania = [];
  const model = async (_s, p) => { pytania.push(p); return '{"czesci":[{"ksztalt":"box"}]}'; };
  const postep = [];
  const w = await stworz(model, postep);
  assert.deepEqual(wyslane.map((b) => Object.keys(b).sort().join(',')), ['slowo', 'opis,przepis,slowo', 'czesciowo,opis,przepis,slowo'], 'poprawka przyjmie dobre części');
  assert.equal(pytania.length, 2);
  assert.match(pytania[1], /czesci\[0\]\.ksztalt: zły/, 'poprawka niesie powód mostu');
  assert.ok(postep.some((x) => /Sculta/.test(x)));
  // GLB „/x.glb” nie istnieje w Node — ważne, że przepływ doszedł do wczytania bryły
  assert.match(w.komunikat, /nie dała się wczytać/);
});

test('przepływ: dwie złe odpowiedzi → zalążek z uczciwym powodem', async () => {
  const wyslane = udawanyMost([[404, { nowe: true }], [200, { adres: '/z.glb', slowo: 'zloty-smok', zrodlo: 'zalazek' }]]);
  await stworz(async () => 'nie umiem');
  assert.deepEqual(wyslane.at(-1), { slowo: 'złoty smok', zalazek: true });
  assert.equal(wyslane.length, 2, 'bzdura modelu nie idzie do mostu');
});

test('przepływ: model milczy → zalążek; bez modelu → zwykła odmowa 404', async () => {
  const wyslane = udawanyMost([[404, { nowe: true }], [200, { adres: '/m.glb', slowo: 'zloty-smok', zrodlo: 'zalazek' }]]);
  let pytan = 0;
  await stworz(async () => { pytan++; throw new Error('brak klucza API w Panelu'); });
  assert.equal(pytan, 1, 'model, który nie odpowiada, pytany raz');
  assert.equal(wyslane.at(-1).zalazek, true);
  udawanyMost([[404, { nowe: true, message: 'Nie znam słowa „zloty-smok”.', slowa: ['klucz'] }]]);
  const w = await stworz(undefined);
  assert.equal(w.ok, false);
  assert.deepEqual(w.slowa, ['klucz']);
});

test('przepływ: most milczy = komunikat, nic nie udajemy', async () => {
  globalThis.fetch = async () => { throw new Error('ECONNREFUSED'); };
  const w = await stworz(async () => '{}');
  assert.equal(w.ok, false);
  assert.match(w.komunikat, /most Katedry nie odpowiada/);
});
