// 🐾 Postacie: ludzie dla gracza, stworki Mini-TeOgochi dla Towarzysza AI (AI wybiera / los), 🔎 oględziny z bliska
// (fakty bez rozwiązań zagadek) i 🎬 filmy 4–6 w manifestach. Suweren 2026-12-16.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const magazyn = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: magazyn() });
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: magazyn() });
const { POSTACI } = await imp('src/silnik/bohater.ts');
const { POSTACIE, STWORKI, czytajUstawienia } = await imp('src/towarzysz/ustawienia.ts');
const { czytajCialo, wybierzCialo, losujCialo, promptCiala } = await imp('src/towarzysz/cialo.ts');
const { faktyObiektu, promptOgledzin, czytajOdpowiedz } = await imp('src/silnik/ogledziny.ts');
const { oczyscManifest } = await imp('src/silnik/manifest.ts');

test('ludzie są dla gracza, stworki dla Towarzysza — bez pomyłek', () => {
  for (const p of POSTACIE.filter((x) => x !== 'pionek')) assert.equal(POSTACI[p].rodzaj, 'czlowiek', p);
  for (const s of STWORKI) { assert.equal(POSTACI[s].rodzaj, 'stworek', s); assert.ok(POSTACI[s].opis, `${s}: opis dla modelu`); }
  assert.equal(Object.keys(POSTACI).length, POSTACIE.length - 1 + STWORKI.length, 'każda postać w dokładnie jednej grupie');
  const skrypt = fs.readFileSync(path.join(GRA, 'scripts/zbierz-postaci.mjs'), 'utf8');
  for (const id of Object.keys(POSTACI)) assert.match(skrypt, new RegExp(`\\b${id}: \\{ zrodlo:`), `${id} w zbierz-postaci.mjs`);
});

test('ustawienie ciała AI: domyślnie los, śmieci odrzucone', () => {
  assert.equal(czytajUstawienia().cialoAI, 'los');
  localStorage.setItem('room-companion:ustawienia', JSON.stringify({ cialoAI: 'kapitan' }));
  assert.equal(czytajUstawienia().cialoAI, 'los', 'człowiek nie jest ciałem AI');
  localStorage.setItem('room-companion:ustawienia', JSON.stringify({ cialoAI: 'fungibulba' }));
  assert.equal(czytajUstawienia().cialoAI, 'fungibulba');
  localStorage.removeItem('room-companion:ustawienia');
});

test('wybór ciała: model, los z powodem, pamięć na sesję', async () => {
  assert.deepEqual(czytajCialo('{"cialo":"pecherzik","dlaczego":"jest silny"}'), { cialo: 'pecherzik', dlaczego: 'jest silny' });
  assert.equal(czytajCialo('{"cialo":"kapitan"}'), null);
  assert.equal(czytajCialo('Wybieram babelmgla!').cialo, 'babelmgla');
  assert.ok(STWORKI.includes(losujCialo(() => 0.999)));
  assert.match(promptCiala(), /miniziarna/);
  assert.equal((await wybierzCialo('koralburba', async () => { throw new Error('nie pytaj'); })).skad, 'panel');
  const ai = await wybierzCialo('ai', async () => '{"cialo":"fungibulba","dlaczego":"skacze"}');
  assert.deepEqual([ai.cialo, ai.skad], ['fungibulba', 'ai']);
  assert.equal((await wybierzCialo('ai', async () => '{"cialo":"miniziarna"}')).cialo, 'fungibulba', 'ta sama sesja — to samo ciało');
  sessionStorage.removeItem('room-companion:cialo-ai');
  const zly = await wybierzCialo('ai', async () => { throw new Error('brak klucza'); });
  assert.equal(zly.skad, 'los');
  assert.match(zly.dlaczego, /brak klucza/);
});

test('oględziny: fakty bez rozwiązań, prompt z rozmową, odpowiedź z JSON-u', () => {
  const zagadka = { rodzaj: 'obiekt', def: { id: 'sfinks', nazwa: 'Sfinks', ksztalt: 'posag', kolor: '#ccaa66', wysokosc: 1.2, akcja: { rodzaj: 'zagadka', pytanie: 'Co ma cztery nogi?', odpowiedz: 'czlowiek', podpowiedz: 'rano' } } };
  const f = faktyObiektu(zagadka).join('\n');
  assert.match(f, /Sfinks/);
  assert.match(f, /duży/, 'domyślnie obiekt nie jest w rękach');
  assert.match(faktyObiektu({ rodzaj: 'skarb', def: { id: 'k', nazwa: 'Klucz' } }).join('\n'), /w rękach/);
  assert.doesNotMatch(f, /czlowiek|rano/, 'odpowiedź i podpowiedź zagadki nie idą do modelu');
  const tablica = { rodzaj: 'obiekt', def: { id: 't', nazwa: 'Tablica', akcja: { rodzaj: 'wskazowka', tytul: 'Mapa', tekst: 'Idź na północ' } } };
  assert.match(faktyObiektu(tablica).join('\n'), /Idź na północ/, 'napis, który gracz i tak czyta');
  const p = promptOgledzin(['nazwa: Sfinks'], 'Co to za ryski?', [{ kto: 'ja', tekst: 'Opisz' }, { kto: 'on', tekst: 'Kamienny sfinks.' }]);
  assert.match(p, /Kamienny sfinks\.[\s\S]*Co to za ryski\?/);
  assert.equal(czytajOdpowiedz('```json\n{"tekst":"Widzę ryski."}\n```'), 'Widzę ryski.');
  assert.equal(czytajOdpowiedz('Zwykły tekst'), 'Zwykły tekst');
});

test('filmy 4–6: Mini Katedra ma Drzewo Światła na wejściu i Kreator przed stołem', () => {
  const mini = JSON.parse(fs.readFileSync(path.join(GRA, 'public/swiaty/one-jo-puso/pokoje/mini-katedra.json'), 'utf8'));
  const w = oczyscManifest(mini);
  assert.equal(w.ok, true, JSON.stringify(w.bledy));
  const f = Object.fromEntries(w.manifest.filmy.map((x) => [x.id, x]));
  assert.equal(f['drzewo-swiatla'].plik, 'katalog:filmy/drzewo.mp4');
  assert.equal(f['kreator-pokojow'].przed, 'stol-kreatora');
  const kat = fs.readFileSync(path.join(GRA, 'scripts/zbierz-katalog.mjs'), 'utf8');
  for (const [z, na] of [['4.mp4', 'towarzysz.mp4'], ['5.mp4', 'drzewo.mp4'], ['6.mp4', 'kreator.mp4']]) assert.ok(kat.includes(`'${z}': '${na}'`), z);
});
