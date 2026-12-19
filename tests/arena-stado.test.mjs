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
  assert.match(sprawdzZagadke({ ...dobra, wiersz: 'Srebrna korona z wody, co lśni w ciemności nocy.' }).bledy.join(), /zdradza materiał/);
  assert.match(sprawdzZagadke({ ...dobra, wierszEn: 'A silver crown of water that shines in the dark.' }).bledy.join(), /zdradza materiał/);
  assert.ok(sprawdzZagadke({ ...dobra, wiersz: 'x' }).bledy.length);
  // znaczniki HTML zdjęte (tekst trafia do innerHTML sceny)
  assert.doesNotMatch(sprawdzZagadke({ ...dobra, tytul: 'Korona <b>Źródła</b>' }).zagadka.tytul, /[<>]/);
});

test('wróżba: rodzaj z listy, długość', () => {
  assert.ok(sprawdzWrozbe({ rodzaj: 'pulapka', pl: 'Posadzka pamięta twoje kroki.', en: 'The floor remembers your steps.' }).wrozba);
  assert.ok(sprawdzWrozbe({ rodzaj: 'nic', pl: 'Posadzka pamięta.', en: 'The floor remembers.' }).bledy.length);
  assert.ok(sprawdzWrozbe({ rodzaj: 'skrot', pl: 'krótko', en: 'x' }).bledy.length);
});

test('paczka: złe wpisy po cichu odpadają', () => {
  const p = czytajPaczke({ zagadki: [dobra, { tytul: 'zła' }], wrozby: [{ rodzaj: 'nagroda', pl: 'Kula się uśmiecha.', en: 'The Orb smiles.' }, null] });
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
  const wrozby = ['podpowiedz', 'nagroda', 'pulapka', 'skrot', 'przedmiot'].map((rodzaj) => ({ rodzaj, pl: `Wróżba ${rodzaj} dla Ciebie.`, en: `Omen ${rodzaj} for you.` }));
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
