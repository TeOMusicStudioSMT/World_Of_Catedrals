// 📜🔮 ACH SQUER C: zagadki i wróżby Stada — walidacja paczki, cel rundy z zagadki, ta sama plansza, wróżby przed Kulą.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const A = await import(pathToFileURL(path.join(GRA, 'src/arena/zasady.ts')).href);
const S = await import(pathToFileURL(path.join(GRA, 'src/arena/stado.ts')).href);
const { nowaRunda, wykonaj, ruchBota } = A;
const { sprawdzZagadke, sprawdzWrozbe, czytajPaczke } = S;

const dobra = { tytul: 'Korona Źródła', tytulEn: 'Crown of the Spring', wiersz: 'Kto nosi wodę na czole, ten słyszy, jak śpiewa studnia pod Katedrą.', wierszEn: 'Who wears water on the brow hears the well sing beneath the Cathedral.', cel: { rodzaj: 'korona', material: 'srebro', zywiol: 'woda' } };
const gracze = { gracze: [{ id: 'ty', nazwa: 'Ty', postac: 'a' }, { id: 'bot', nazwa: 'Bot', postac: 'b', bot: true }] };

test('zagadka: dobra przechodzi, zła cecha i zdrada materiału odpadają', () => {
  assert.deepEqual(sprawdzZagadke(dobra, 'z1').zagadka.cel, dobra.cel);
  assert.match(sprawdzZagadke({ ...dobra, cel: { ...dobra.cel, rodzaj: 'topor' } }).bledy.join(), /rodzaj „topor”/);
  assert.match(sprawdzZagadke({ ...dobra, wiersz: 'Srebrna korona z wody, co lśni w ciemności nocy.' }).bledy.join(), /mówi o tworzywie/);
  assert.match(sprawdzZagadke({ ...dobra, wierszEn: 'A silver crown of water that shines in the dark.' }).bledy.join(), /mówi o tworzywie/);
  assert.ok(sprawdzZagadke({ ...dobra, wiersz: 'x' }).bledy.length);
  // znaczniki HTML zdjęte (tekst trafia do innerHTML sceny)
  assert.doesNotMatch(sprawdzZagadke({ ...dobra, tytul: 'Korona <b>Źródła</b>' }).zagadka.tytul, /[<>]/);
});

test('uszczelnienie: fałszywy trop tworzywa, liczby w wróżbie, id z ogonkami, bez fałszywych trafień', () => {
  // prawdziwe wpisy pierwszej paczki Budowniczego (2026-12-19)
  const klucz = { tytul: 'Klucz do Zapomnianej Bramy', tytulEn: 'Key to the Forgotten Gate', wiersz: 'Metalowe zęby pilnują dostępu; tylko właściwy kształt otworzy zardzewiałe bramy.', wierszEn: 'Metal teeth guard the entrance; only the right shape will unlock the rusted gates.', cel: { rodzaj: 'klucz', material: 'drewno', zywiol: 'ziemia' } };
  assert.match(sprawdzZagadke(klucz).bledy.join(), /tworzywie \(„metalowe”\)/);
  assert.match(sprawdzWrozbe({ rodzaj: 'skrot', pl: 'Cień gwałtownie się wydłuża i przenosi cię dwa pola.', en: 'The shadow stretches and moves you forward two spaces.' }).bledy.join(), /liczbę \(„dwa”\)/);
  assert.match(sprawdzWrozbe({ rodzaj: 'nagroda', pl: 'Twoje kroki stają się lżejsze o 3.', en: 'Your steps grow lighter.' }).bledy.join(), /liczbę \(„3”\)/);
  // id z ogonkami przyjęte (model pisał „kryształ”, „ogień”)
  const z = sprawdzZagadke({ ...dobra, cel: { rodzaj: 'Róża', material: 'kryształ', zywiol: 'ogień' } }).zagadka;
  assert.deepEqual(z.cel, { rodzaj: 'roza', material: 'krysztal', zywiol: 'ogien' });
  assert.equal(sprawdzWrozbe({ rodzaj: 'podpowiedź', pl: 'Słyszysz daleki dźwięk dzwonu.', en: 'A distant bell tolls.' }).wrozba.rodzaj, 'podpowiedz');
  // bez fałszywych trafień: „między”, „rdzeń”, „lead the way”, „Piec” (Piec Alchemiczny ≠ pięć)
  assert.ok(sprawdzZagadke({ ...dobra, wiersz: 'Między rdzeniem nocy a świtem studnia śpiewa ciszę.', wierszEn: 'Let the spring lead the way between dusk and dawn.' }).zagadka);
  assert.ok(sprawdzWrozbe({ rodzaj: 'przedmiot', pl: 'Piec wzdycha, a coś błyska w popiele.', en: 'Someone left a gift for you.' }).wrozba);
});

test('wróżba to obraz nastroju: etykiety i nazwy zdarzeń odpadają', () => {
  // prawdziwe wróżby drugiej paczki Budowniczego (2026-12-19) — przepisane objaśnienia z promptu
  for (const [rodzaj, pl, en] of [['podpowiedz', 'Szept o celu', 'A hint at your goal'], ['nagroda', 'Premia ruchu', 'A bonus movement'],
    ['pulapka', 'Utrata tury', 'Loss of a turn'], ['skrot', 'Przeniesienie', 'A relocation'], ['przedmiot', 'Znalezisko', 'A recent find']])
    assert.ok(sprawdzWrozbe({ rodzaj, pl, en }).bledy.length, `przeszło: ${pl}`);
  assert.match(sprawdzWrozbe({ rodzaj: 'pulapka', pl: 'Utrata tury', en: 'Loss of a turn' }).bledy.join(), /etykieta, nie zdanie/);
  assert.match(sprawdzWrozbe({ rodzaj: 'pulapka', pl: 'Posadzka zastawia na ciebie pułapkę.', en: 'The floor sets a quiet snare.' }).bledy.join(), /nazywa zdarzenie/);
  // dobre z pierwszej paczki przechodzą
  assert.ok(sprawdzWrozbe({ rodzaj: 'podpowiedz', pl: 'Słyszysz daleki dźwięk dzwonu', en: 'A distant bell tolls from afar' }).wrozba);
  assert.ok(sprawdzWrozbe({ rodzaj: 'nagroda', pl: 'Twoje kroki stają się lżejsze', en: 'Your steps grow lighter and faster' }).wrozba);
});

test('wróżba: rodzaj z listy, długość', () => {
  assert.ok(sprawdzWrozbe({ rodzaj: 'pulapka', pl: 'Posadzka pamięta twoje kroki.', en: 'The floor remembers your steps.' }).wrozba);
  assert.ok(sprawdzWrozbe({ rodzaj: 'nic', pl: 'Posadzka pamięta.', en: 'The floor remembers.' }).bledy.length);
  assert.ok(sprawdzWrozbe({ rodzaj: 'skrot', pl: 'krótko', en: 'x' }).bledy.length);
});

test('paczka: złe wpisy po cichu odpadają', () => {
  const p = czytajPaczke({ zagadki: [dobra, { tytul: 'zła' }], wrozby: [{ rodzaj: 'nagroda', pl: 'Kula uśmiecha się do ciebie.', en: 'The Orb smiles at you.' }, null] });
  assert.equal(p.zagadki.length, 1);
  assert.equal(p.wrozby.length, 1);
  assert.deepEqual(czytajPaczke(null), { zagadki: [], wrozby: [] });
});

test('runda z zagadką Stada: cel z zagadki, plansza i surowe przedmioty jak bez niej', () => {
  const paczka = czytajPaczke({ zagadki: [dobra] });
  for (const ziarno of [1, 42, 777]) {
    const bez = nowaRunda(ziarno, gracze), z = nowaRunda(ziarno, { ...gracze, stado: paczka });
    assert.deepEqual(z.cel, dobra.cel);
    assert.deepEqual(z.pieczecie, bez.pieczecie);
    assert.deepEqual(z.piec, bez.piec);
    assert.deepEqual(z.kule, bez.kule);
    assert.equal(z.los, bez.los);
    assert.deepEqual(z.gracze.map((g) => g.przedmiot), bez.gracze.map((g) => g.przedmiot));
    assert.equal(z.zagadka.tytul, 'Korona Źródła');
    assert.match(z.dziennik[0].tekst, /Zagadka Stada/);
    assert.equal(z.gracze[0].wie.rodzaj, 'korona');
  }
  // dwie zagadki: wybór haszem ziarna, deterministyczny
  const dwie = czytajPaczke({ zagadki: [dobra, { ...dobra, tytul: 'Lampa Wiatru', cel: { rodzaj: 'lampa', material: 'drewno', zywiol: 'powietrze' } }] });
  const wybory = new Set(Array.from({ length: 40 }, (_, i) => nowaRunda(i, { ...gracze, stado: dwie }).zagadka.tytul));
  assert.equal(wybory.size, 2);
  assert.equal(nowaRunda(9, { ...gracze, stado: dwie }).zagadka.tytul, nowaRunda(9, { ...gracze, stado: dwie }).zagadka.tytul);
});

test('wróżby: pojawiają się przed zdarzeniem Kuli, gra toczy się tak samo jak bez nich', () => {
  const wrozby = ['podpowiedz', 'nagroda', 'pulapka', 'skrot', 'przedmiot'].map((rodzaj) => ({ rodzaj, pl: `Wróżba ${rodzaj.length} szepcze dla Ciebie.`.replace(/\d+/, 'cicho'), en: 'An omen whispers softly for you.' }));
  const paczka = czytajPaczke({ wrozby });
  let widziane = 0;
  for (const zasady of ['adventure', 'ruch']) for (const ziarno of [3, 11, 29]) {
    let a = nowaRunda(ziarno, { ...gracze, zasady, gracze: gracze.gracze.map((g) => ({ ...g, bot: true })) });
    let b = nowaRunda(ziarno, { ...gracze, zasady, stado: paczka, gracze: gracze.gracze.map((g) => ({ ...g, bot: true })) });
    for (let i = 0; i < 3000 && a.faza !== 'koniec'; i++) {
      const r = ruchBota(a);
      const wa = wykonaj(a, r), wb = wykonaj(b, r);
      assert.equal(wa.ok, true); assert.equal(wb.ok, true);
      a = wa.stan; b = wb.stan;
      assert.deepEqual(b.gracze.map((g) => g.pole), a.gracze.map((g) => g.pole));
      widziane += wb.zdarzenia.filter((z) => /Wróżba/.test(z.tekst)).length;
    }
    assert.equal(b.zwyciezca, a.zwyciezca);
  }
  assert.ok(widziane > 0, 'żadna wróżba się nie pojawiła');
});
