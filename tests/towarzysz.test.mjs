// 🤖 RooM Companion Faza 2a: zasady, trasa, ruchy, uczciwy widok i Wyrocznia (Prolog + pokoje z Kreatora).
// Uruchom: npm test (node --test; Node ≥ 23 czyta .ts sam).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
const Z = await imp('src/silnik/zasady.ts');
const D = await imp('src/silnik/dojscie.ts');
const G = await imp('src/silnik/generator.ts');
const { oczyscManifest } = await imp('src/silnik/manifest.ts');
const { czytajRuch, opiszRuch } = await imp('src/towarzysz/agent/ruchy.ts');
const { opiszWidok } = await imp('src/towarzysz/agent/widok.ts');
const { czytajKierunek, stronaPunktu } = await imp('src/towarzysz/agent/miejsca.ts');
const { utworzSymulator } = await imp('src/towarzysz/agent/symulator.ts');
const { utworzWyrocznie, bieg } = await imp('src/towarzysz/agent/wyrocznia.ts');

/** Pokoje i dialogi z dysku gry (te same pliki, które serwuje most). */
const zDysku = () => {
  const pamiec = new Map();
  return {
    pokoj(s, p) {
      const k = `${s}/${p}`;
      if (!pamiec.has(k)) {
        const f = path.join(GRA, 'public', 'swiaty', s, 'pokoje', `${p}.json`);
        const w = fs.existsSync(f) ? oczyscManifest(JSON.parse(fs.readFileSync(f, 'utf8'))) : null;
        pamiec.set(k, w?.ok ? w.manifest : null);
      }
      return pamiec.get(k);
    },
    dialogi(s) { const f = path.join(GRA, 'public', 'swiaty', s, 'dialogi.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; },
  };
};
const PROLOG = [['one-jo-puso', 'karczma'], ['katedra-000g', 'zimowa-nawa'], ['teogochi', 'komnata-skladnicy'], ['one-jo-puso', 'ladownia-statku'],
  ['one-jo-puso', 'latarnia-w-grudniu'], ['one-jo-puso', 'pracownia-alchemika'], ['one-jo-puso', 'sala-portalu']];

test('⚖️ zasady: hasło bez polskich znaków, tarcze zawinięte, receptura liczy dobry początek, kule gasną przy złej kolejności', () => {
  assert.equal(Z.dobreHaslo({ odpowiedzi: ['Kolęda'] }, '  KOLEDA '), true);
  assert.equal(Z.dobreHaslo({ odpowiedzi: ['Kolęda'] }, ''), false);
  const kurs = { tarcze: [{ nazwa: 'a', pozycje: ['x', 'y', 'z'], dobra: 2 }, { nazwa: 'b', pozycje: ['p', 'q'], dobra: 0 }], po: '' };
  assert.deepEqual(Z.ocenKurs(kurs, [-1, 2]), { dobrze: true, trafione: 2 });
  assert.equal(Z.opisKursu(Z.ocenKurs(kurs, [0, 1]), kurs), 'Igła ani drgnie: żadna tarcza nie wskazuje kursu.');
  const rec = { kolejnosc: [2, 0, 1], po: 'Gotowe.' };
  assert.deepEqual(Z.ocenWywar(rec, [2, 1, 0]), { dobrze: false, trafione: 1, zaMalo: false });
  assert.equal(Z.ocenWywar(rec, [2]).zaMalo, true);
  assert.equal(Z.opisWywaru(Z.ocenWywar(rec, [2, 0, 1]), rec), '✓ Gotowe.');
  let s = { zapalone: 0 };
  for (const [k, w] of [[1, 'zapalony'], [2, 'zapalony'], [1, 'juz'], [3, 'gotowe']]) { s = Z.zapalKule(s.zapalone, 3, k); assert.equal(s.wynik, w); }
  assert.deepEqual(Z.zapalKule(1, 3, 3), { zapalone: 0, wynik: 'zgasly' });
  assert.equal(Z.obrocPokretlo(3, { pozycje: ['a', 'b', 'c', 'd'] }), 0);
});

test('🧭 trasa: obchodzi przeszkodę, [] gdy już sięga, null gdy cel zamurowany', () => {
  const sciana = { x0: -0.2, x1: 0.2, z0: -3, z1: 2.5 };   // od północnej ściany prawie do południowej
  const s = D.zbudujSiatke({ x: 8, z: 8 }, [sciana]);
  const t = D.trasa(s, { x: -2, z: 0 }, { x: 2, z: 0 });
  assert.ok(t && t.length >= 2, 'trasa z załamaniem');
  const pelna = [{ x: -2, z: 0 }, ...t];
  for (let i = 1; i < pelna.length; i++) {
    const [a, b] = [pelna[i - 1], pelna[i]];
    for (let k = 0; k <= 20; k++) {
      const x = a.x + ((b.x - a.x) * k) / 20, z = a.z + ((b.z - a.z) * k) / 20;
      assert.ok(!(x > sciana.x0 - 0.3 && x < sciana.x1 + 0.3 && z > sciana.z0 - 0.3 && z < sciana.z1 + 0.3), `odcinek ${i} przechodzi przez ścianę (${x}, ${z})`);
    }
  }
  assert.ok(Math.abs(t.at(-1).x - 2) < 0.15 && Math.abs(t.at(-1).z) < 0.15);
  assert.deepEqual(D.trasa(s, { x: -1, z: 0 }, { x0: -0.6, x1: -0.4, z0: -0.1, z1: 0.1 }), []);
  const klatka = [{ x0: 1, x1: 3, z0: -1.1, z1: -1 }, { x0: 1, x1: 3, z0: 1, z1: 1.1 }, { x0: 1, x1: 1.1, z0: -1.1, z1: 1.1 }, { x0: 2.9, x1: 3, z0: -1.1, z1: 1.1 }];
  assert.equal(D.trasa(D.zbudujSiatke({ x: 8, z: 8 }, klatka), { x: -2, z: 0 }, { x0: 1.95, x1: 2.05, z0: -0.05, z1: 0.05 }, 0.5), null);
});

test('🔍 ruchy: JSON z gadaniną dookoła, biała lista, limity, strony świata po polsku', () => {
  const r = czytajRuch('Myślę… ```json\n{"mysl": "Pulpit {z klamrą}", "ruch": "uzyj", "cel": "lada"}\n``` i tyle.');
  assert.deepEqual(r, { ok: true, mysl: 'Pulpit {z klamrą}', ruch: { ruch: 'uzyj', cel: 'lada' } });
  assert.equal(opiszRuch(r.ruch), 'uzyj(lada)');
  for (const zly of ['nic', '{"ruch":"usun_wszystko"}', '{"ruch":"eval","kod":"x"}', '{"ruch":"odpowiedz","tekst":""}', `{"ruch":"odpowiedz","tekst":"${'a'.repeat(121)}"}`,
    '{"ruch":"wybierz","n":0}', '{"ruch":"warz","skladniki":[]}', '{"ruch":"idz","kierunek":"w górę"}', '[1,2]']) {
    assert.equal(czytajRuch(zly).ok, false, zly);
  }
  assert.deepEqual(czytajRuch({ ruch: 'idz', kierunek: 'Północny wschód' }).ruch, { ruch: 'idz', kierunek: 'polnocny-wschod' });
  assert.equal(czytajKierunek('pd-zach'), 'poludniowy-zachod');
  assert.equal(czytajKierunek('wschodnia ściana'), null);
  assert.equal(czytajKierunek('Zachód'), 'zachod');
  assert.equal(stronaPunktu({ x: 10, z: 10 }, 4, -4), 'polnocny-wschod');
  assert.deepEqual(czytajRuch('{"ruch":"ustaw_tarcze","pozycje":[2,"Wschód"]}').ruch, { ruch: 'ustaw_tarcze', pozycje: [2, 'Wschód'] });
});

test('🙈 uczciwy widok: przy wejściu do każdego pokoju Prologu nie widać odpowiedzi, dobrych położeń ani receptury', () => {
  const zrodlo = zDysku();
  for (const [s, p] of PROLOG) {
    const m = zrodlo.pokoj(s, p);
    const w = utworzSymulator(zrodlo, s, p).widok();
    const tekst = opiszWidok(w);
    for (const o of m.obiekty) {
      const a = o.akcja;
      if (a?.rodzaj === 'zagadka') for (const odp of a.odpowiedzi) assert.ok(!tekst.includes(odp), `${p}: widać odpowiedź „${odp}”`);
      if (a?.rodzaj === 'pokretlo') assert.equal(w.rzeczy.find((r) => r.id === o.id).stan, `patrzy: ${a.pozycje[a.start]}`, `${p}/${o.id}: widać więcej niż bieżące położenie`);
    }
    assert.ok(!/odpowiedzi|kolejnosc|dobra/.test(tekst), `${p}: w widoku są pola manifestu`);
  }
});

test('🚫 agent nie wychodzi poza listę: zły cel, ozdoba, apka z Bramy, Ołtarz bez Imienia — odmowa albo nic', () => {
  const zrodlo = zDysku();
  const k = utworzSymulator(zrodlo, 'one-jo-puso', 'karczma');
  assert.equal(k.wykonaj({ ruch: 'uzyj', cel: 'nie-ma' }).ok, false);
  assert.equal(k.wykonaj({ ruch: 'uzyj', cel: 'beczka-1' }).ok, false, 'ozdoby się nie używa');
  assert.equal(k.wykonaj({ ruch: 'podejdz', cel: 'beczka-1' }).ok, true);
  assert.match(k.wykonaj({ ruch: 'uzyj', cel: 'drzwi-poklad' }).tekst, /^🔒/);
  assert.equal(k.wykonaj({ ruch: 'odpowiedz', tekst: 'x' }).ok, false, 'bez otwartej zagadki');
  const mk = utworzSymulator(zrodlo, 'one-jo-puso', 'mini-katedra');
  assert.match(mk.wykonaj({ ruch: 'uzyj', cel: 'oltarz-slowa' }).tekst, /nie zna jeszcze Imienia/);
  assert.equal(mk.podglad().flagi.length, 0);
  // Brama z celem-apką: odmowa (agent chodzi tylko po pokojach)
  const m = structuredClone(zrodlo.pokoj('one-jo-puso', 'sala-portalu'));
  const portal = m.obiekty.find((o) => o.id === 'portal');
  portal.akcja = { ...portal.akcja, wymaga: undefined, cele: [{ nazwa: 'Inna apka', opis: '', apka: 'teogochi' }] };
  const s = utworzSymulator({ pokoj: (sw, p) => (p === 'sala-portalu' ? m : null) }, 'one-jo-puso', 'sala-portalu');
  s.wykonaj({ ruch: 'uzyj', cel: 'portal' });
  assert.equal(s.wykonaj({ ruch: 'wybierz', n: 1 }).ok, false);
  assert.equal(s.podglad().pokoj, 'sala-portalu');
});

test('🔮 Wyrocznia przechodzi Prolog wyłącznie przez API: 7 pokoi, 3 światy, wszystkie skarby, bez odmów', async () => {
  const zrodlo = zDysku();
  const s = utworzSymulator(zrodlo, 'one-jo-puso', 'karczma');
  const w = await bieg(s, utworzWyrocznie(zrodlo), { limit: 250, bezPostepu: 60 });
  assert.equal(w.koniec, 'ukonczenie', w.dziennik.slice(-5).map((d) => `${d.ruch} → ${d.wynik.tekst}`).join('\n'));
  assert.equal(w.odmowy, 0);
  assert.deepEqual(s.podglad().odwiedzone, PROLOG.map(([sw, p]) => `${sw}/${p}`));
  const skarby = PROLOG.flatMap(([sw, p]) => zrodlo.pokoj(sw, p).skarby).length;
  assert.equal(w.dziennik.filter((d) => d.wynik.tekst.startsWith('💎')).length, skarby);
  assert.ok(w.kroki < 200, `kroków: ${w.kroki}`);
});

test('🎲 Wyrocznia przechodzi pokoje z Kreatora: każdy motyw × każda mechanika i para mechanik × 3 ziarna', async () => {
  let n = 0;
  for (const motyw of G.ID_MOTYWOW) for (const a of G.MECHANIKI) for (const b of [null, ...G.MECHANIKI]) {
    if (a === b) continue;
    for (const ziarno of [1, 77, 4242]) {
      const z = { motyw, mechaniki: b ? [a, b] : [a], ziarno };
      const g = G.generujPokoj(z);
      assert.equal(g.ok, true, JSON.stringify(z));
      const zrodlo = { pokoj: (s, p) => (s === G.SWIAT_GRACZA && p === g.manifest.id ? g.manifest : null) };
      const w = await bieg(utworzSymulator(zrodlo, G.SWIAT_GRACZA, g.manifest.id), utworzWyrocznie(zrodlo), { limit: 60, bezPostepu: 30 });
      assert.equal(w.koniec, 'wyjscie', `${JSON.stringify(z)}: ${w.dziennik.slice(-3).map((d) => `${d.ruch} → ${d.wynik.tekst}`).join(' | ')}`);
      assert.equal(w.odmowy, 0, JSON.stringify(z));
      n++;
    }
  }
  assert.equal(n, G.ID_MOTYWOW.length * G.MECHANIKI.length * G.MECHANIKI.length * 3);
});

test('mózg: gadatliwy JSON, poprawka, odmowa, UWAGA i brak odpowiedzi w prompcie', async () => {
  globalThis.location ??= new URL('http://127.0.0.1:3001/apki/swiaty-katedry/');   // adresy.ts czyta location przy imporcie
  const { utworzMozg, zbudujPrompt } = await imp('src/towarzysz/agent/model.ts');
  const { krokBiegu } = await imp('src/towarzysz/agent/wyrocznia.ts');
  const { rozpoznajCel } = await imp('src/towarzysz/agent/ruchy.ts');
  const k = utworzSymulator(zDysku(), 'one-jo-puso', 'karczma');
  const w = k.widok();
  const prompty = [];
  const odp = (lista) => { let i = 0; return async (_s, p) => { prompty.push(p); return lista[i++] ?? 'nic'; }; };

  // gadatliwa odpowiedź z JSON-em w środku i polem pod synonimem
  let d = await utworzMozg(odp(['Hmm, myślę… {"mysl":"lada","ruch":"podejdz","id":"lada"} ok']), { limit: 50 })(w, []);
  assert.deepEqual(d.ruch, { ruch: 'podejdz', cel: 'lada' });
  // zła, potem dobra: jedna poprawka z powodem
  prompty.length = 0;
  d = await utworzMozg(odp(['tak sobie', '{"ruch":"zamknij"}']), { limit: 50 })(w, []);
  assert.equal(d.ruch.ruch, 'zamknij');
  assert.match(prompty[1], /Twoja odpowiedź była zła/);
  // dwie złe: blad → krok liczy się jako odmowa
  const dziennik = [];
  await krokBiegu(k, utworzMozg(odp(['x', 'y']), { limit: 50 }), dziennik);
  assert.equal(dziennik[0].ruch, '?');
  assert.equal(dziennik[0].wynik.ok, false);
  // po dwóch nieudanych UWAGA z ruchami, które mają sens
  await krokBiegu(k, utworzMozg(odp(['x', 'y']), { limit: 50 }), dziennik);
  assert.match(zbudujPrompt(k.widok(), dziennik, { krok: 3, limit: 50 }), /UWAGA: dwa ostatnie ruchy/);
  // uczciwość: prompt nie zawiera odpowiedzi zagadek pokoju
  const m = JSON.parse(fs.readFileSync(path.join(GRA, 'public/swiaty/one-jo-puso/pokoje/karczma.json'), 'utf8'));
  const hasla = m.obiekty.flatMap((o) => (o.akcja?.rodzaj === 'zagadka' ? o.akcja.odpowiedzi ?? [o.akcja.odpowiedz] : [])).filter(Boolean);
  assert.ok(hasla.length > 0);
  for (const p of prompty) for (const h of hasla) assert.ok(!p.includes(h), `prompt zdradza hasło ${h}`);
  // cel jak klik: id z doklejoną nazwą albo sama nazwa
  const rz = [{ id: 'kapitan', nazwa: 'Kapitan Arkadiusz' }, { id: 'lada', nazwa: 'Lada' }, { id: 'b1', nazwa: 'Beczka' }, { id: 'b2', nazwa: 'Beczka' }];
  assert.equal(rozpoznajCel('kapitan "Kapitan Arkadiusz"', rz), 'kapitan');
  assert.equal(rozpoznajCel('[lada] Lada', rz), 'lada');
  assert.equal(rozpoznajCel('Kapitan Arkadiusz', rz), 'kapitan');
  assert.equal(rozpoznajCel('Beczka', rz), null);
});

test('🌐 Kreator EN: każdy motyw ma angielskie teksty o tych samych długościach list, hasła A–Z', async () => {
  const { MOTYWY_EN } = await imp('src/silnik/generatorEn.ts');
  for (const id of G.ID_MOTYWOW) {
    const pl = G.MOTYWY[id], en = MOTYWY_EN[id];
    assert.ok(en, `brak EN dla motywu ${id}`);
    for (const k of ['dekory', 'hasla', 'symbole', 'skladniki', 'kule', 'tarcze']) assert.equal(en[k].length, pl[k].length, `${id}.${k}`);
    for (const k of ['przed', 'po']) assert.equal(en.nazwy[k].length, pl.nazwy[k].length, `${id}.nazwy.${k}`);
    en.tarcze.forEach((x, i) => assert.equal(x.pozycje.length, pl.tarcze[i].pozycje.length, `${id}.tarcze[${i}]`));
    for (const h of en.hasla) assert.match(h, /^[A-Z]{3,12}$/, `${id}: hasło ${h}`);
  }
});
