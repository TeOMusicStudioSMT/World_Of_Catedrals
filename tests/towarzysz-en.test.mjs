// 🌐 RooM Companion po angielsku (ROOM_JEZYK=en): Towarzysz widzi, pisze i gra w EN — ten sam protokół, te same zasady.
// Osobny plik = osobny proces node --test, więc język ustawia się przed importem modułów gry.
process.env.ROOM_JEZYK = 'en';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
const { EN } = await imp('src/jezyk.ts');
const { czytajRuch, opiszRuch } = await imp('src/towarzysz/agent/ruchy.ts');
const { oczyscManifest } = await imp('src/silnik/manifest.ts');
const { utworzSymulator } = await imp('src/towarzysz/agent/symulator.ts');
const { utworzWyrocznie, bieg, krokBiegu } = await imp('src/towarzysz/agent/wyrocznia.ts');
const { opiszWidok } = await imp('src/towarzysz/agent/widok.ts');
const { nalozNaPokoj } = await imp('src/silnik/tlumaczenie.ts');
const czytaj = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);

const zDysku = () => {
  const pamiec = new Map();
  return {
    pokoj(s, p) {
      const k = `${s}/${p}`;
      if (!pamiec.has(k)) {
        // jak gra w EN: polski manifest + nakładka pokoje/<id>.en.json, potem walidator
        const f = path.join(GRA, 'public', 'swiaty', s, 'pokoje', `${p}.json`);
        const w = fs.existsSync(f) ? oczyscManifest(nalozNaPokoj(czytaj(f), czytaj(f.replace(/\.json$/, '.en.json')))) : null;
        pamiec.set(k, w?.ok ? w.manifest : null);
      }
      return pamiec.get(k);
    },
    dialogi(s) { const d = path.join(GRA, 'public', 'swiaty', s); return czytaj(path.join(d, 'dialogi.en.json')) ?? czytaj(path.join(d, 'dialogi.json')) ?? {}; },
  };
};

test('🌐 EN: ruchy i pola po angielsku sprowadzają się do tych samych ruchów', () => {
  assert.equal(EN, true);
  let r = czytajRuch('Sure! {"thought":"the counter","move":"use","target":"lada"}');
  assert.deepEqual(r, { ok: true, mysl: 'the counter', ruch: { ruch: 'uzyj', cel: 'lada' } });
  r = czytajRuch({ thought: 'corner', move: 'go', direction: 'north-east' });
  assert.deepEqual(r.ruch, { ruch: 'idz', kierunek: 'polnocny-wschod' });
  assert.deepEqual(czytajRuch({ move: 'walk', direction: 'SW' }).ruch, { ruch: 'idz', kierunek: 'poludniowy-zachod' });
  assert.deepEqual(czytajRuch({ move: 'pick up', target: 'b1' }).ruch, { ruch: 'uzyj', cel: 'b1' });
  assert.deepEqual(czytajRuch({ move: 'answer', answer: 'kolęda' }).ruch, { ruch: 'odpowiedz', tekst: 'kolęda' });
  assert.deepEqual(czytajRuch({ move: 'choose', option: '2' }).ruch, { ruch: 'wybierz', n: 2 });
  assert.deepEqual(czytajRuch({ move: 'brew', ingredients: [1, 'salt'] }).ruch, { ruch: 'warz', skladniki: [1, 'salt'] });
  assert.equal(opiszRuch({ ruch: 'idz', kierunek: 'srodek' }), 'go(centre)');
  const zly = czytajRuch({ move: 'dance' });
  assert.equal(zly.ok, false);
  assert.match(zly.blad, /the move must be one of: use, approach, go/);
});

test('🌐 EN: widok dla modelu ma angielskie nagłówki, czasowniki i ruchy', () => {
  const k = utworzSymulator(zDysku(), 'one-jo-puso', 'karczma');
  const tekst = opiszWidok(k.widok(), { krok: 1, z: 60 });
  assert.match(tekst, /^ROOM: /);
  assert.match(tekst, /YOU SEE \(\[id\] name — what “use” does\):/);
  assert.match(tekst, /— Talk/);
  assert.match(tekst, /MOVES: use, approach, go, note/);
  for (const pl of ['POKÓJ', 'WIDZISZ', 'RUCHY', 'Porozmawiaj', 'stoisz']) assert.ok(!tekst.includes(pl), `polskie „${pl}” w widoku EN`);
});

test('🌐 EN: Wyrocznia przechodzi Prolog po angielsku (stany rzeczy i czasowniki w EN)', async () => {
  const zrodlo = zDysku();
  const s = utworzSymulator(zrodlo, 'one-jo-puso', 'karczma');
  const w = await bieg(s, utworzWyrocznie(zrodlo), { limit: 250, bezPostepu: 60 });
  assert.equal(w.koniec, 'ukonczenie', w.dziennik.slice(-5).map((d) => `${d.ruch} → ${d.wynik.tekst}`).join('\n'));
  assert.equal(w.odmowy, 0);
  assert.ok(w.dziennik.some((d) => d.ruch.startsWith('use(')));
});

test('🌐 EN: mózg dostaje angielski system i prompt, poprawka i UWAGA po angielsku', async () => {
  globalThis.location = new URL('http://127.0.0.1:3001/apki/swiaty-katedry/');   // adresy.ts czyta location przy imporcie
  const { utworzMozg, SYSTEM_TOWARZYSZA, zbudujPrompt } = await imp('src/towarzysz/agent/model.ts');
  assert.match(SYSTEM_TOWARZYSZA, /You are the Companion/);
  assert.match(SYSTEM_TOWARZYSZA, /"thought": "a short thought in English/);
  const k = utworzSymulator(zDysku(), 'one-jo-puso', 'karczma');
  const systemy = [], prompty = [];
  const odp = (lista) => { let i = 0; return async (sys, p) => { systemy.push(sys); prompty.push(p); return lista[i++] ?? 'nothing'; }; };
  const d = await utworzMozg(odp(['no idea', '{"thought":"I will talk to the captain","move":"use","target":"kapitan"}']), { limit: 50 })(k.widok(), []);
  assert.deepEqual(d, { ruch: { ruch: 'uzyj', cel: 'kapitan' }, mysl: 'I will talk to the captain' });
  assert.ok(systemy.every((x) => x === SYSTEM_TOWARZYSZA));
  assert.match(prompty[0], /Your move \(one JSON object\):$/);
  assert.match(prompty[1], /Your answer was wrong/);
  const dziennik = [];
  await krokBiegu(k, utworzMozg(odp(['x', 'y']), { limit: 50 }), dziennik);
  await krokBiegu(k, utworzMozg(odp(['x', 'y']), { limit: 50 }), dziennik);
  assert.match(dziennik[0].wynik.tekst, /I did not understand the model’s answer/);
  assert.match(zbudujPrompt(k.widok(), dziennik, { krok: 3, limit: 50 }), /NOTE: the last two moves failed\. These make sense now: use, approach/);
});

test('🌐 EN: nakładki pokoi — każde id istnieje, listy mają tyle samo pozycji, walidator przechodzi, nie zostaje polski tekst', () => {
  const SWIATY = path.join(GRA, 'public', 'swiaty');
  const PL = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
  // polskie z założenia: imiona i słowa, które zna Ołtarz Słowa
  const WOLNO = new Set(['one-jo-puso/mini-katedra/tablica-slow']);
  let pokoi = 0;
  for (const s of fs.readdirSync(SWIATY)) for (const plik of fs.readdirSync(path.join(SWIATY, s, 'pokoje')).filter((x) => /^[a-z0-9-]+\.json$/.test(x))) {
    const id = plik.replace(/\.json$/, '');
    const pl = czytaj(path.join(SWIATY, s, 'pokoje', plik)), en = czytaj(path.join(SWIATY, s, 'pokoje', `${id}.en.json`));
    assert.ok(en, `brak nakładki EN: ${s}/${id}`);
    const elementy = new Map([...pl.obiekty, ...pl.skarby].map((o) => [o.id, o]));
    for (const [eid, n] of Object.entries(en.elementy ?? {})) {
      const o = elementy.get(eid);
      assert.ok(o, `${s}/${id}: nakładka zna „${eid}”, pokój nie`);
      for (const k of ['pozycje', 'skladniki', 'tarcze', 'cele']) if (n.akcja?.[k]) assert.equal(n.akcja[k].length, o.akcja[k].length, `${s}/${id}/${eid}.${k}`);
    }
    const w = oczyscManifest(nalozNaPokoj(pl, en));
    assert.equal(w.ok, true, `${s}/${id}: ${w.bledy?.join('; ')}`);
    // każdy nazwany element i każdy tekst akcji ma angielską wersję
    for (const o of [...w.manifest.obiekty, ...w.manifest.skarby]) {
      if (WOLNO.has(`${s}/${id}/${o.id}`)) continue;
      const teksty = [o.nazwa, o.podpowiedz, o.akcja?.tekst, o.akcja?.tytul, o.akcja?.pytanie, o.akcja?.podpowiedz, o.akcja?.po, o.akcja?.zamkniete,
        ...(o.akcja?.pozycje ?? []), ...(o.akcja?.skladniki ?? []), ...(o.akcja?.tarcze ?? []).flatMap((x) => [x.nazwa, ...x.pozycje]), ...(o.akcja?.cele ?? []).flatMap((c) => [c.nazwa, c.opis])];
      for (const x of teksty) if (x) assert.ok(!PL.test(x), `${s}/${id}/${o.id}: po polsku „${x.slice(0, 60)}”`);
    }
    assert.ok(!PL.test(w.manifest.nazwa), `${s}/${id}: nazwa pokoju po polsku`);
    pokoi++;
  }
  assert.equal(pokoi, 8);
});

test('🌐 EN: pokoje z Kreatora — po angielsku, bez polskich liter, Wyrocznia wychodzi', async () => {
  const G = await imp('src/silnik/generator.ts');
  const PL = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
  let n = 0;
  for (const motyw of G.ID_MOTYWOW) for (const a of G.MECHANIKI) for (const b of [null, ...G.MECHANIKI]) {
    if (a === b) continue;
    const z = { motyw, mechaniki: b ? [a, b] : [a], ziarno: 77 };
    const g = G.generujPokoj(z);
    assert.equal(g.ok, true, JSON.stringify(z));
    const m = g.manifest;
    const teksty = [m.nazwa, ...[...m.obiekty, ...m.skarby].flatMap((o) => [o.nazwa, o.podpowiedz, o.akcja?.tekst, o.akcja?.tytul, o.akcja?.pytanie, o.akcja?.podpowiedz, o.akcja?.po, o.akcja?.zamkniete,
      ...(o.akcja?.pozycje ?? []), ...(o.akcja?.skladniki ?? []), ...(o.akcja?.tarcze ?? []).flatMap((x) => [x.nazwa, ...x.pozycje])])];
    for (const x of teksty) if (x) assert.ok(!PL.test(x), `${JSON.stringify(z)}: po polsku „${x.slice(0, 60)}”`);
    const zrodlo = { pokoj: (s, p) => (s === G.SWIAT_GRACZA && p === m.id ? m : null) };
    const w = await bieg(utworzSymulator(zrodlo, G.SWIAT_GRACZA, m.id), utworzWyrocznie(zrodlo), { limit: 60, bezPostepu: 30 });
    assert.equal(w.koniec, 'wyjscie', JSON.stringify(z));
    n++;
  }
  assert.ok(n > 40);
});
