// ♟️ ACH SQUER (A0): zasady areny — ziarno, plansza, ruchy, pieczęcie po kolei, Piec, Kula, Piedestał, boty do końca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const A = await import(pathToFileURL(path.join(GRA, 'src/arena/zasady.ts')).href);
const { nowaRunda, wykonaj, dozwolone, ruchBota, osiagalne, aktywny, nazwaPola, pole, PIEDESTAL, STARTY, zablokowane, obok, opisStanu, czyPrzedmiot, tytulCelu, przedmiotZeSlowa, moznaWytworzyc, SLOWO_SCULTY, CECHY } = A;

const dwoch = (o = {}) => ({ gracze: [{ id: 'ty', nazwa: 'Ty', postac: 'miniziarna' }, { id: 'bot', nazwa: 'Bot', postac: 'babelmgla', bot: true }], ...o });
const k = (p) => nazwaPola(p);
const zrob = (s, r) => { const w = wykonaj(s, r); assert.equal(w.ok, true, w.blad); return w.stan; };

/** Wszyscy grają botem aż do końca (albo limitu kroków). */
function graj(s, max = 5000) {
  for (let i = 0; i < max && s.faza !== 'koniec'; i++) {
    const r = ruchBota(s);
    const jak = (d) => d.typ === 'wytworz' ? 'wytworz' : d.typ === 'budowla' ? `budowla${d.nr}` : JSON.stringify(d);
    assert.ok(dozwolone(s).some((d) => jak(d) === jak(r)), `bot chce niedozwolony ruch ${JSON.stringify(r)} w fazie ${s.faza}`);
    s = zrob(s, r);
  }
  return s;
}

test('pola: nazwy A1–H8 tam i z powrotem', () => {
  assert.deepEqual(pole('c1'), { k: 2, w: 0 });
  assert.equal(k({ k: 7, w: 7 }), 'H8');
  assert.equal(pole('I9'), null);
  assert.deepEqual(PIEDESTAL.map(k), ['D4', 'E4', 'D5', 'E5']);
});

test('to samo ziarno = ta sama runda; plansza poprawna dla 300 ziaren', () => {
  assert.deepEqual(nowaRunda(42, dwoch()), nowaRunda(42, dwoch()));
  assert.notDeepEqual(nowaRunda(42, dwoch()).pieczecie, nowaRunda(43, dwoch()).pieczecie);
  for (let z = 1; z <= 300; z++) {
    const s = nowaRunda(z, dwoch());
    const wszystkie = [...s.pieczecie, s.piec, ...s.kule, ...PIEDESTAL, ...STARTY].map(k);
    assert.equal(new Set(wszystkie).size, wszystkie.length, `ziarno ${z}: pola się nakładają ${wszystkie}`);
    assert.ok(czyPrzedmiot(s.cel));
    assert.ok(s.gracze.every((g) => czyPrzedmiot(g.przedmiot)));
    assert.deepEqual(s.gracze[0].wie, { rodzaj: s.cel.rodzaj, zywiol: s.cel.zywiol });   // materiał trzeba odkryć
    assert.ok(![...STARTY, ...s.pieczecie].some((p) => obok(p, s.piec)), `ziarno ${z}: piec obok startu/pieczęci`);
  }
});

test('adventure: rzut, ruch tylko w zasięgu, nie przez Piedestał ani Piec, zły ruch nie zmienia stanu', () => {
  let s = nowaRunda(7, dwoch());
  assert.deepEqual(dozwolone(s), [{ typ: 'rzut' }, { typ: 'wytworz', slowo: '' }]);
  assert.equal(wykonaj(s, { typ: 'idz', pole: 'C2' }).ok, false);
  s = zrob(s, { typ: 'rzut' });
  assert.ok(s.rzut >= 1 && s.rzut <= 6);
  for (const o of osiagalne(s)) {
    assert.ok(o.droga.length - 1 <= s.zostalo);
    assert.ok(!zablokowane(s, o.pole));
    assert.ok(o.droga.every((p) => !zablokowane(s, p)));
  }
  const przed = structuredClone(s);
  assert.equal(wykonaj(s, { typ: 'idz', pole: 'H8' }).ok, false);
  assert.deepEqual(s, przed);
  const cel = osiagalne(s)[0];
  s = zrob(s, { typ: 'idz', pole: k(cel.pole) });
  assert.equal(s.faza, 'akcja');
  s = zrob(s, { typ: 'koniec' });
  assert.equal(aktywny(s).id, 'bot');
});

test('pieczęcie tylko po kolei: druga przed pierwszą milczy; pierwsza zdradza materiał', () => {
  let s = nowaRunda(11, dwoch());
  const g = s.gracze[0];
  g.pole = s.pieczecie[1]; s.faza = 'ruch'; s.zostalo = 1;
  // wejście na pieczęć 2 z sąsiada
  const sasiad = osiagalne(s).find(() => true);
  s = zrob(s, { typ: 'idz', pole: k(sasiad.pole) });
  s.faza = 'ruch'; s.zostalo = 1;
  s = zrob(s, { typ: 'idz', pole: k(s.pieczecie[1]) });
  assert.equal(s.gracze[0].pieczecie, 0);
  assert.match(s.dziennik.at(-1).tekst + s.dziennik.at(-2)?.tekst, /milczy|silent/);
  s.gracze[0].pole = s.pieczecie[0]; s.faza = 'ruch'; s.zostalo = 1;
  const z1 = osiagalne(s)[0]; s = zrob(s, { typ: 'idz', pole: k(z1.pole) }); s.faza = 'ruch'; s.zostalo = 1;
  s = zrob(s, { typ: 'idz', pole: k(s.pieczecie[0]) });
  assert.equal(s.gracze[0].pieczecie, 1);
  assert.equal(s.gracze[0].wie.material, s.cel.material);
});

test('Piec: tylko obok, jedna cecha, kończy turę; Piedestał: zamknięty bez pieczęci, zły przedmiot odrzuca, dobry wygrywa', () => {
  let s = nowaRunda(5, dwoch());
  s.faza = 'akcja';
  assert.equal(wykonaj(s, { typ: 'piec', cecha: 'material', wartosc: 'drewno' }).ok, false);   // daleko
  const obokPieca = [-1, 0, 1].flatMap((dk) => [-1, 0, 1].map((dw) => ({ k: s.piec.k + dk, w: s.piec.w + dw }))).find((p) => (p.k !== s.piec.k || p.w !== s.piec.w) && !zablokowane(s, p));
  s.gracze[0].pole = obokPieca;
  const inna = ['zloto', 'srebro', 'krysztal', 'drewno'].find((m) => m !== s.gracze[0].przedmiot.material);
  s = zrob(s, { typ: 'piec', cecha: 'material', wartosc: inna });
  assert.equal(s.gracze[0].przedmiot.material, inna);
  assert.equal(aktywny(s).id, 'bot');

  let p = nowaRunda(5, dwoch());
  p.faza = 'akcja'; p.gracze[0].pole = pole('C4');   // obok D4
  assert.equal(wykonaj(p, { typ: 'poloz' }).ok, false);   // bez pieczęci
  p.gracze[0].pieczecie = 3;
  p.gracze[0].przedmiot = { ...p.cel, zywiol: p.cel.zywiol === 'woda' ? 'ogien' : 'woda' };
  const zle = zrob(p, { typ: 'poloz' });
  assert.equal(zle.faza !== 'koniec', true);
  assert.deepEqual(zle.gracze[0].sprawdzone, ['rodzaj', 'material']);
  p.gracze[0].przedmiot = { ...p.cel };
  const dobre = zrob(p, { typ: 'poloz' });
  assert.equal(dobre.faza, 'koniec'); assert.equal(dobre.zwyciezca, 'ty');
  assert.match(dobre.koniecPowod, new RegExp(tytulCelu(p.cel)));
});

test('Kula: pułapka zabiera turę, nagroda dokłada do rzutu — deterministycznie z ziarna', () => {
  // szukamy ziarna, w którym wejście na Kulę daje pułapkę / nagrodę, i sprawdzamy skutki
  const naKule = (z) => {
    let s = nowaRunda(z, dwoch());
    const kula = s.kule[0];
    const sasiad = [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([a, b]) => ({ k: kula.k + a, w: kula.w + b })).find((q) => q.k >= 0 && q.k < 8 && q.w >= 0 && q.w < 8 && !zablokowane(s, q) && !s.gracze.some((g) => g.pole.k === q.k && g.pole.w === q.w) && !s.pieczecie.some((p) => p.k === q.k && p.w === q.w));
    if (!sasiad) return null;
    s.gracze[0].pole = sasiad; s.faza = 'ruch'; s.zostalo = 1;
    return zrob(s, { typ: 'idz', pole: k(kula) });
  };
  let pulapka = null, nagroda = null;
  for (let z = 1; z < 400 && !(pulapka && nagroda); z++) {
    const s = naKule(z); if (!s) continue;
    const ost = s.dziennik.at(-1).tekst;
    if (!pulapka && /pułapka|trap/.test(ost)) pulapka = s;
    if (!nagroda && /\+2/.test(ost)) nagroda = s;
  }
  assert.ok(pulapka && nagroda, 'w 400 ziarnach Kula dała i pułapkę, i nagrodę');
  let s = zrob(pulapka, { typ: 'koniec' });       // tura bota
  s = graj1(s);                                   // bot kończy swoją turę → pułapka zabiera turę „ty”, znów bot
  assert.equal(aktywny(s).id, 'bot');
  assert.ok(s.dziennik.some((d) => d.rodzaj === 'czeka' && d.gracz === 'ty'));
  let n = zrob(nagroda, { typ: 'koniec' }); n = graj1(n);
  assert.equal(aktywny(n).id, 'ty');
  n = zrob(n, { typ: 'rzut' });
  assert.equal(n.zostalo, n.rzut + 2);
  // determinizm: to samo ziarno i te same ruchy = ten sam stan
  assert.deepEqual(naKule(9), naKule(9));
});
/** Jedna pełna tura aktywnego bota. */
function graj1(s) { for (;;) { const r = ruchBota(s); s = zrob(s, r); if (['koniec', 'piec', 'poloz'].includes(r.typ) || s.faza === 'koniec') return s; } }

test('boty grają do końca: adventure i 1 Ruch / Tura, 1–4 graczy, ktoś wygrywa (uczciwie, bez zaglądania w cel)', () => {
  for (const zasady of ['adventure', 'ruch']) {
    let wygrane = 0, remisy = 0, tury = 0;
    for (let z = 1; z <= 120; z++) {
      const n = 1 + (z % 4);
      const gracze = Array.from({ length: n }, (_, i) => ({ id: `b${i}`, nazwa: `Bot ${i}`, postac: 'miniziarna', bot: true }));
      const s = graj(nowaRunda(z, { gracze, zasady }));
      assert.equal(s.faza, 'koniec', `${zasady} ziarno ${z}: nie skończyło się`);
      if (s.zwyciezca) { wygrane++; tury += s.tura; } else remisy++;
    }
    assert.ok(wygrane >= 114, `${zasady}: wygrane ${wygrane}/120 (remisy ${remisy})`);
    console.log(`  ${zasady}: wygrane ${wygrane}/120, średnio ${(tury / wygrane).toFixed(1)} tur`);
  }
});

test('ruch bota nie zależy od celu, którego nie zna (podmiana materiału celu przed pieczęcią 1)', () => {
  const a = nowaRunda(3, dwoch());
  const b = structuredClone(a); b.cel.material = a.cel.material === 'zloto' ? 'drewno' : 'zloto';
  let x = a, y = b;
  for (let i = 0; i < 6; i++) { assert.deepEqual(ruchBota(x), ruchBota(y)); x = zrob(x, ruchBota(x)); y = zrob(y, ruchBota(y)); if (x.gracze.some((g) => g.pieczecie)) break; }
});

test('opis dla Towarzysza: zagadka, przedmiot, pola', () => {
  const s = nowaRunda(1, dwoch());
  const o = opisStanu(s, 'ty');
  assert.match(o, /materiał: \?/);
  assert.match(o, /Piedestał: D4–E5/);
  assert.match(o, new RegExp(`Stoisz na ${k(STARTY[0])}`));
});

// ── A2: Mini-Katedra: Słowo ──
const SUROWY = { rodzaj: 'klucz', material: 'drewno', zywiol: 'woda' };

test('słowo → cechy: PL z odmianą i ogonkami, EN, tytuły zagadek; milczące cechy zostają', () => {
  assert.deepEqual(przedmiotZeSlowa('srebrna lampa wiatru', SUROWY).przedmiot, { rodzaj: 'lampa', material: 'srebro', zywiol: 'powietrze' });
  assert.deepEqual(przedmiotZeSlowa('Złota Korona Płomienia', SUROWY).przedmiot, { rodzaj: 'korona', material: 'zloto', zywiol: 'ogien' });
  assert.deepEqual(przedmiotZeSlowa('Crystal Chalice of the Spring', SUROWY).przedmiot, { rodzaj: 'kielich', material: 'krysztal', zywiol: 'woda' });
  assert.deepEqual(przedmiotZeSlowa('kryształowa róża ziemi', SUROWY).przedmiot, { rodzaj: 'roza', material: 'krysztal', zywiol: 'ziemia' });
  assert.deepEqual(przedmiotZeSlowa('Miecz Nasiona', SUROWY), { przedmiot: { rodzaj: 'miecz', material: 'drewno', zywiol: 'ziemia' }, rozpoznane: ['rodzaj', 'zywiol'] });
  assert.deepEqual(przedmiotZeSlowa('nic tu nie ma', SUROWY).rozpoznane, []);
  // pierwsze trafienie w cesze wygrywa
  assert.equal(przedmiotZeSlowa('złoty srebrny klucz', SUROWY).przedmiot.material, 'zloto');
  // każde id cechy rozpoznaje samo siebie (bot mówi id) i każdy rodzaj ma słowo dla Sculty
  for (const c of ['rodzaj', 'material', 'zywiol']) for (const w of CECHY[c]) assert.equal(przedmiotZeSlowa(w, SUROWY).przedmiot[c], w, w);
  for (const r of CECHY.rodzaj) assert.ok(SLOWO_SCULTY[r]);
  // każdy tytuł zagadki wytwarza rodzaj i żywioł celu
  for (let z = 1; z <= 60; z++) { const s = nowaRunda(z, dwoch()); const p = przedmiotZeSlowa(tytulCelu(s.cel), SUROWY).przedmiot; assert.equal(p.rodzaj, s.cel.rodzaj); assert.equal(p.zywiol, s.cel.zywiol); }
});

test('wytwórz: raz na rundę, na początku tury, nie kończy tury; słowo bez cech odrzucone', () => {
  let s = nowaRunda(4, dwoch());
  assert.ok(moznaWytworzyc(s));
  assert.equal(wykonaj(s, { typ: 'wytworz', slowo: 'piękny dzień' }).ok, false);
  s = zrob(s, { typ: 'wytworz', slowo: 'srebrna lampa wiatru' });
  assert.deepEqual(s.gracze[0].przedmiot, { rodzaj: 'lampa', material: 'srebro', zywiol: 'powietrze' });
  assert.equal(s.gracze[0].slowo, 'srebrna lampa wiatru');
  assert.equal(aktywny(s).id, 'ty'); assert.equal(s.faza, 'rzut');
  assert.equal(wykonaj(s, { typ: 'wytworz', slowo: 'złoty klucz' }).ok, false);   // drugi raz
  s = zrob(s, { typ: 'rzut' });
  // adventure: po rzucie już nie (bot ma swoje — jego tura)
  let b = nowaRunda(4, dwoch()); b = zrob(b, { typ: 'rzut' });
  assert.equal(wykonaj(b, { typ: 'wytworz', slowo: 'złoty klucz' }).ok, false);
  // 1 Ruch / Tura: przed krokiem tak, po kroku nie
  let r = nowaRunda(4, dwoch({ zasady: 'ruch' }));
  assert.ok(moznaWytworzyc(r));
  r = zrob(r, { typ: 'idz', pole: k(osiagalne(r)[0].pole) });
  assert.equal(moznaWytworzyc(r), false);
});

test('przedmiot z Mini-Katedry: słowo z biegu daje startowy przedmiot, a plansza zostaje ta sama', () => {
  const bez = nowaRunda(9, dwoch());
  const z = nowaRunda(9, { gracze: [{ id: 'ty', nazwa: 'Ty', postac: 'miniziarna', slowo: 'złoty miecz' }, { id: 'bot', nazwa: 'Bot', postac: 'babelmgla', bot: true }] });
  assert.deepEqual(z.pieczecie, bez.pieczecie); assert.deepEqual(z.cel, bez.cel); assert.deepEqual(z.gracze[1].przedmiot, bez.gracze[1].przedmiot);
  assert.deepEqual(z.gracze[0].przedmiot, { ...bez.gracze[0].przedmiot, rodzaj: 'miecz', material: 'zloto' });
  assert.equal(z.gracze[0].slowo, 'złoty miecz'); assert.equal(z.gracze[0].wytworzyl, false);   // z biegu nie zjada słowa rundy
});

test('bot wytwarza przedmiot z tego, co wie (rodzaj i żywioł z tytułu)', () => {
  const s = nowaRunda(12, { gracze: [{ id: 'b', nazwa: 'B', postac: 'x', bot: true, przedmiot: { rodzaj: 'klucz', material: 'drewno', zywiol: 'woda' } }] });
  if (s.cel.rodzaj === 'klucz' && s.cel.zywiol === 'woda') return;
  const r = ruchBota(s);
  assert.equal(r.typ, 'wytworz');
  const po = zrob(s, r);
  assert.equal(po.gracze[0].przedmiot.rodzaj, s.cel.rodzaj); assert.equal(po.gracze[0].przedmiot.zywiol, s.cel.zywiol);
});

test('A4 poziomy bota: drabina łatwy < średni < trudny, łatwy bez słowa, trudny ze słowem dopiero po Runie Materiału', () => {
  const bilans = (poziom, zasady) => {
    let w = 0;
    for (let z = 1; z <= 120; z++) {
      const PA = { id: 'a', nazwa: 'A', postac: 'x', bot: true, poziom }, PB = { id: 'b', nazwa: 'B', postac: 'y', bot: true };
      let s = A.nowaRunda(z, { zasady, gracze: z % 2 ? [PA, PB] : [PB, PA] });
      for (let i = 0; i < 5000 && s.faza !== 'koniec'; i++) {
        const r = A.ruchBota(s), g = A.aktywny(s);
        if (r.typ === 'wytworz' && g.id === 'a') {
          assert.notEqual(poziom, 'latwy', 'łatwy nie wytwarza ze słowa');
          if (poziom === 'trudny') assert.ok(g.wie.material, 'trudny czeka na materiał');
        }
        s = A.wykonaj(s, r).stan;
      }
      assert.equal(s.faza, 'koniec');
      if (s.zwyciezca === 'a') w++;
    }
    return w;
  };
  for (const zasady of ['adventure', 'ruch']) {
    const l = bilans('latwy', zasady), sr = bilans('sredni', zasady), tr = bilans('trudny', zasady);
    assert.ok(l < 40 && l < sr && sr < tr, `${zasady}: ${l} < ${sr} < ${tr}`);
  }
  // średni = domyślny i nie zostawia śladu w stanie (stare rundy i testy A0–A3 bez zmian)
  const s = A.nowaRunda(3, { gracze: [{ id: 'a', nazwa: 'A', postac: 'x', bot: true, poziom: 'sredni' }, { id: 'b', nazwa: 'B', postac: 'y', bot: true, poziom: 'trudny' }, { id: 'c', nazwa: 'C', postac: 'z', poziom: 'trudny' }] });
  assert.equal(s.gracze[0].poziom, undefined); assert.equal(s.gracze[1].poziom, 'trudny'); assert.equal(s.gracze[2].poziom, undefined);
  assert.equal(A.czytajPoziom('cud'), 'sredni');
  assert.deepEqual(A.krokiGracza(s.gracze[0]), A.KROKI);
});

test('A4 rekordy Solo: lepszy wynik zastępuje, gorszy nie; 200 plansz, najstarsze wypadają; zepsuty zapis = brak', async () => {
  const R = await import(pathToFileURL(path.join(GRA, 'src/arena/rekordy.ts')).href);
  const pamiec = new Map(); const m = { getItem: (k) => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)) };
  assert.equal(R.najlepszy('adventure:5', m), null);
  assert.deepEqual(R.zapiszRekord('adventure:5', 12, m), { tury: 12, nowy: true });
  assert.deepEqual(R.zapiszRekord('adventure:5', 14, m), { tury: 12, nowy: false });
  assert.deepEqual(R.zapiszRekord('adventure:5', 9, m), { tury: 9, nowy: true });
  assert.equal(R.najlepszy('ruch:5', m), null);
  for (let i = 0; i < 205; i++) R.zapiszRekord(`ruch:${i}`, 20, m);
  assert.equal(Object.keys(JSON.parse(pamiec.get(R.KLUCZ_REKORDOW))).length, R.MAX_REKORDOW);
  assert.equal(R.najlepszy('adventure:5', m), null);   // najstarszy wypadł
  pamiec.set(R.KLUCZ_REKORDOW, '[1,2'); assert.equal(R.najlepszy('ruch:204', m), null);
  assert.deepEqual(R.zapiszRekord('x', 3, null), { tury: 3, nowy: true });   // bez magazynu: tylko na ekranie
});

test('A5a tryb taktyczny: wzorzec „3 z 9” z odbiciem, grywalność, losowe wzorce botów, 4 boty kończą rundy', () => {
  // siatka: 0 1 2 / 3 4 5 / 6 7 8, góra = w stronę 8. rzędu
  assert.deepEqual(A.krokPola(1), [0, 1]); assert.deepEqual(A.krokPola(6), [-1, -1]); assert.deepEqual(A.krokPola(4), [0, 0]);
  assert.deepEqual(A.krokiWzorca([1, 4, 5]), [[0, 1], [0, -1], [1, 0], [-1, 0]]);   // środek = zostań, odbicia dopisane
  assert.equal(A.krokiWzorca([1, 7, 4]).length, 2);                                  // góra + dół to jedna oś
  assert.deepEqual(A.czytajWzorzec('5,1 3'), [1, 3, 5]);
  for (const zle of [[1, 1, 2], [1, 2], [0, 4, 9], 'a,b,c', null]) assert.equal(A.czytajWzorzec(zle), null);
  assert.equal(A.czytajZasady('taktyczny'), 'taktyczny'); assert.equal(A.czytajZasady('x'), 'adventure');
  assert.equal(A.zKoscia('taktyczny'), true); assert.equal(A.zKoscia('ruch'), false);

  const gr = (wz) => [{ id: 'ty', nazwa: 'Ty', postac: 'x', ...(wz ? { wzorzec: wz } : {}) }, ...[1, 2, 3].map((i) => ({ id: 'b' + i, nazwa: 'B', postac: 'y', bot: true }))];
  const s = nowaRunda(5, { zasady: 'taktyczny', gracze: gr([1, 3, 5]) });
  assert.deepEqual(s.gracze[0].wzorzec, [1, 3, 5]);
  assert.equal(s.faza, 'rzut');
  for (const g of s.gracze.slice(1)) { assert.equal(g.wzorzec.length, 3); assert.ok(!g.wzorzec.includes(4)); assert.ok(A.wzorzecGrywalny(s, g.wzorzec, g.pole)); }
  // te same boty z tego samego ziarna; tryb Adventure bez wzorców
  assert.deepEqual(nowaRunda(5, { zasady: 'taktyczny', gracze: gr([1, 3, 5]) }).gracze.map((g) => g.wzorzec), s.gracze.map((g) => g.wzorzec));
  assert.equal(nowaRunda(5, { gracze: gr() }).gracze[0].wzorzec, undefined);
  // same skosy: figura nie zmieni koloru pól → nie każdą pieczęć da się osiągnąć na każdej planszy
  const skosNiegrywalny = Array.from({ length: 60 }, (_, z) => nowaRunda(z + 1, { gracze: gr() })).some((r) => !A.wzorzecGrywalny(r, [0, 2, 4], A.STARTY[0]));
  assert.ok(skosNiegrywalny);
  const zly = Array.from({ length: 60 }, (_, z) => z + 1).find((z) => !A.wzorzecGrywalny(nowaRunda(z, { gracze: gr() }), [0, 2, 4], A.STARTY[0]));
  assert.throws(() => nowaRunda(zly, { zasady: 'taktyczny', gracze: gr([0, 2, 4]) }), /nie dojdziesz/);
  assert.throws(() => nowaRunda(5, { zasady: 'taktyczny', gracze: gr([1, 1, 3]) }), /3 różne pola/);

  // ruch po wzorcu: osiągalne pola tylko krokami wzorca (z rzutem 1 — sąsiedzi wg wzorca)
  let r = nowaRunda(5, { zasady: 'taktyczny', gracze: gr([0, 3, 4]) });   // skos ↖↘ i poziomo ←→
  r = zrob(r, { typ: 'rzut' }); r.zostalo = 1;
  const start = r.gracze[0].pole;
  const delty = osiagalne(r).map((o) => [o.pole.k - start.k, o.pole.w - start.w].join(',')).sort();
  for (const d of delty) assert.ok(['-1,1', '1,-1', '-1,0', '1,0'].includes(d), d);

  // 4 boty w trybie taktycznym kończą rundy (wygraną)
  for (let z = 1; z <= 60; z++) {
    let t = nowaRunda(z, { zasady: 'taktyczny', gracze: [0, 1, 2, 3].map((i) => ({ id: 'b' + i, nazwa: 'B', postac: 'x', bot: true, poziom: ['latwy', 'sredni', 'trudny', 'sredni'][i] })) });
    for (let i = 0; i < 20000 && t.faza !== 'koniec'; i++) t = zrob(t, ruchBota(t));
    // A5b: koniec na Chwałę — remis przy równej możliwy, ale nie limit tur
    assert.equal(t.faza, 'koniec', `ziarno ${z}`);
    assert.doesNotMatch(t.koniecPowod, /Minęło/, `ziarno ${z}`);
  }
});

test('A5b Chwała, pułapki, wieżyczki, pomocnik (tylko tryb taktyczny)', () => {
  const gr = () => [{ id: 'ty', nazwa: 'Ty', postac: 'x', wzorzec: [1, 3, 5] }, { id: 'bot', nazwa: 'Bot', postac: 'y', bot: true, wzorzec: [1, 3, 5] }];
  const s0 = nowaRunda(5, { zasady: 'taktyczny', gracze: gr() });
  assert.deepEqual(s0.obiekty, []);
  assert.deepEqual(s0.gracze.map((g) => [g.chwala, g.zapas.pulapka, g.zapas.wiezyczka, g.pomocnik]), [[0, 1, 1, null], [0, 1, 1, null]]);
  // inne tryby: bez Chwały i bez akcji taktycznych
  const adv = nowaRunda(5, { gracze: gr().map(({ wzorzec, ...g }) => g) });
  assert.equal(adv.obiekty, undefined); assert.equal(adv.gracze[0].chwala, undefined);
  /** Ustaw stan: aktywny „ty” w fazie akcji na polu `na`, bot na `bot`. */
  const ustaw = (na, bot, faza = 'akcja') => { const s = structuredClone(s0); s.gracze[0].pole = pole(na); s.gracze[1].pole = pole(bot); s.faza = faza; s.kolej = 0; s.zostalo = 6; return s; };
  // wolne pole obok siebie, z dala od pieczęci/Kul/Piedestału
  const wolneObok = (s) => A.miejscaStawiania(s, 'pulapka')[0];
  let s = ustaw('A1', 'H8');
  const naW = A.miejscaStawiania(s, 'wiezyczka');
  assert.ok(naW.length);
  // jedna akcja taktyczna na turę, tura trwa
  s = zrob(s, { typ: 'postaw', co: 'wiezyczka', pole: k(naW[0]) });
  assert.equal(s.faza, 'akcja'); assert.equal(s.gracze[0].zapas.wiezyczka, 0); assert.equal(s.obiekty[0].ladunki, A.LADUNKI_WIEZYCZKI);
  assert.equal(wykonaj(s, { typ: 'postaw', co: 'pulapka', pole: k(wolneObok(s) ?? { k: 0, w: 1 }) }).ok, false);
  assert.ok(!dozwolone(s).some((r) => r.typ === 'postaw' || r.typ === 'pomocnik'));
  assert.equal(wykonaj(s, { typ: 'postaw', co: 'wiezyczka', pole: 'H1' }).ok, false);
  // wieżyczka blokuje drogę
  assert.ok(A.stoiObiekt(s, naW[0]));
  // dalej niż obok — odmowa; w Adventure — odmowa
  assert.equal(wykonaj(ustaw('A1', 'H8'), { typ: 'postaw', co: 'pulapka', pole: 'A4' }).ok, false);
  const a2 = structuredClone(adv); a2.faza = 'akcja';
  assert.equal(wykonaj(a2, { typ: 'postaw', co: 'pulapka', pole: 'B1' }).ok, false);

  // 🪤 pułapka bota na drodze: zatrzymuje, tura stracona, +1 Chwały dla bota
  s = ustaw('A1', 'H8', 'ruch');
  const droga = osiagalne(s).find((o) => o.droga.length >= 3 && !s.pieczecie.some((p) => o.droga.slice(1).some((q) => q.k === p.k && q.w === p.w)) && !s.kule.some((p) => o.droga.slice(1).some((q) => q.k === p.k && q.w === p.w)));
  const p1 = droga.droga[1];
  s.obiekty = [{ id: 1, typ: 'pulapka', wlasciciel: 'bot', pole: p1 }];
  s = zrob(s, { typ: 'idz', pole: k(droga.pole) });
  assert.deepEqual(s.gracze[0].pole, p1);
  assert.equal(s.gracze[0].czeka, 1); assert.equal(s.gracze[1].chwala, A.CHWALA.pulapka); assert.deepEqual(s.obiekty, []);
  // własna pułapka nie łapie
  s = ustaw('A1', 'H8', 'ruch');
  s.obiekty = [{ id: 1, typ: 'pulapka', wlasciciel: 'ty', pole: p1 }];
  s = zrob(s, { typ: 'idz', pole: k(droga.pole) });
  assert.deepEqual(s.gracze[0].pole, droga.pole); assert.equal(s.gracze[0].czeka, 0);

  // 🗼 wieżyczka bota obok pola końca ruchu: odpycha, +1, ładunek mniej; po ostatnim kruszy się
  s = ustaw('A1', 'H8', 'ruch');
  const cel = droga.pole;
  const wPole = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dk, dw]) => ({ k: cel.k + dk, w: cel.w + dw }))
    .find((q) => q.k >= 0 && q.w >= 0 && q.k < 8 && q.w < 8 && !zablokowane(s, q) && !droga.droga.some((d) => d.k === q.k && d.w === q.w) && !(q.k === 0 && q.w === 0));
  s.obiekty = [{ id: 1, typ: 'wiezyczka', wlasciciel: 'bot', pole: wPole, ladunki: 1 }];
  s = zrob(s, { typ: 'idz', pole: k(cel) });
  assert.equal(s.gracze[1].chwala, A.CHWALA.wiezyczka);
  assert.deepEqual(s.obiekty, [], 'ostatni ładunek → wieżyczka się kruszy');
  assert.ok(s.dziennik.some((d) => d.rodzaj === 'wiezyczka'));

  // nieOdcina: wieżyczka, która zamknęłaby jedyne wejście, jest zabroniona
  s = ustaw('A1', 'H8');
  const zamkniety = structuredClone(s);
  // otocz pieczęć 1 wieżyczkami z trzech stron, czwarta — kandydat
  const p0 = s.pieczecie[0];
  const wokol = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dk, dw]) => ({ k: p0.k + dk, w: p0.w + dw })).filter((q) => q.k >= 0 && q.w >= 0 && q.k < 8 && q.w < 8 && !zablokowane(s, q));
  zamkniety.obiekty = wokol.slice(1).map((q, i) => ({ id: i + 1, typ: 'wiezyczka', wlasciciel: 'bot', pole: q, ladunki: 3 }));
  assert.equal(A.nieOdcina(zamkniety, wokol[0]), false);
  assert.equal(A.nieOdcina(s, wokol[0]), true);

  // 🧚 pomocnik: wezwanie obok siebie, potem 1 pole; na Kuli budzi ją raz
  s = ustaw('A1', 'H8');
  const mp = A.miejscaPomocnika(s);
  s = zrob(s, { typ: 'pomocnik', pole: k(mp[0]) });
  assert.deepEqual(s.gracze[0].pomocnik, mp[0]); assert.equal(s.gracze[0].taktyka, true);
  s = zrob(s, { typ: 'koniec' });
  assert.equal(s.gracze[s.kolej].taktyka, false);
  // pomocnik postawiony tuż przy Kuli i przesunięty na nią
  s = ustaw('A1', 'H8');
  const kula = s.kule[0];
  const przy = [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dk, dw]) => ({ k: kula.k + dk, w: kula.w + dw }))
    .find((q) => q.k >= 0 && q.w >= 0 && q.k < 8 && q.w < 8 && A.miejscaTaktyki(s, q, true).some((x) => x.k === kula.k && x.w === kula.w) && !zablokowane(s, q));
  s.gracze[0].pomocnik = przy;
  const ile = s.dziennik.length;
  s = zrob(s, { typ: 'pomocnik', pole: k(kula) });
  assert.deepEqual(s.gracze[0].kulePomocnika, [0]);
  assert.ok(s.dziennik.slice(ile).some((d) => d.rodzaj === 'kula'), 'pomocnik na Kuli ją budzi');
  assert.ok(!s.dziennik.slice(ile).some((d) => /pułapka — tracisz/.test(d.tekst)), 'pomocnik budzi tylko dobre strony Kuli');

  // 🏅 próg Chwały kończy rundę, wygrywa najwięcej; Piedestał +5 i koniec
  s = ustaw('A1', 'H8', 'ruch');
  s.gracze[1].chwala = A.PROG_CHWALY - 1;
  s.obiekty = [{ id: 1, typ: 'pulapka', wlasciciel: 'bot', pole: p1 }];
  s = zrob(s, { typ: 'idz', pole: k(droga.pole) });
  assert.equal(s.faza, 'koniec'); assert.equal(s.zwyciezca, 'bot'); assert.match(s.koniecPowod, /Chwały/);
  s = ustaw('D3', 'H8'); s.gracze[0].pieczecie = 3; s.gracze[0].przedmiot = { ...s.cel }; s.gracze[1].chwala = 4;
  s = zrob(s, { typ: 'poloz' });
  assert.equal(s.faza, 'koniec'); assert.equal(s.gracze[0].chwala, A.CHWALA.piedestal); assert.equal(s.zwyciezca, 'ty');
  s = ustaw('D3', 'H8'); s.gracze[0].pieczecie = 3; s.gracze[0].przedmiot = { ...s.cel }; s.gracze[1].chwala = 5;
  s = zrob(s, { typ: 'poloz' });
  assert.equal(s.zwyciezca, null, 'równa Chwała = remis'); assert.match(s.koniecPowod, /Remis/);

  // bot: łatwy bez taktyki, trudny z nią; ruchy botów zawsze dozwolone (graj sprawdza)
  for (const [poziom, ma] of [['latwy', false], ['trudny', true]]) {
    let n = 0;
    for (let z = 1; z <= 20; z++) {
      const t = graj(nowaRunda(z, { zasady: 'taktyczny', gracze: [0, 1].map((i) => ({ id: 'b' + i, nazwa: 'B' + i, postac: 'x', bot: true, poziom })) }));
      n += t.dziennik.filter((d) => d.rodzaj === 'postaw' || d.rodzaj === 'pomocnik').length;
    }
    assert.equal(n > 0, ma, poziom);
  }
});

test('A5c budowle: rozstawienie, mini-gierka, ulepszenia, tarcza, raz na rundę', () => {
  const gr = () => [{ id: 'ty', nazwa: 'Ty', postac: 'x', wzorzec: [1, 3, 5] }, { id: 'bot', nazwa: 'Bot', postac: 'y', bot: true, wzorzec: [1, 3, 5] }];
  // budowle tylko w taktycznym, zawsze 3, nie na pieczęciach/Kulach/Piecu/mecie, z dala od siebie; blokują ruch jak Piec
  for (let z = 1; z <= 80; z++) {
    const s = nowaRunda(z, { zasady: 'taktyczny', gracze: gr() });
    assert.deepEqual(s.budowle.map((b) => b.rodzaj), A.BUDOWLE, `ziarno ${z}`);
    for (const b of s.budowle) {
      assert.ok(![...s.pieczecie, ...s.kule, s.piec, ...PIEDESTAL].some((q) => q.k === b.pole.k && q.w === b.pole.w));
      assert.ok(zablokowane(s, b.pole));
    }
  }
  assert.equal(nowaRunda(5, { gracze: gr().map(({ wzorzec, ...g }) => g) }).budowle, undefined);
  // ten sam los rundy co bez budowli (cel, pieczęcie, Piec, Kule)
  const t1 = nowaRunda(9, { zasady: 'taktyczny', gracze: gr() }), t2 = nowaRunda(9, { gracze: gr().map(({ wzorzec, ...g }) => g) });
  assert.deepEqual([t1.cel, t1.pieczecie, t1.piec, t1.kule], [t2.cel, t2.pieczecie, t2.piec, t2.kule]);

  const s0 = nowaRunda(5, { zasady: 'taktyczny', gracze: gr() });
  /** „ty” w fazie akcji obok budowli `nr`. */
  const przy = (nr) => {
    const s = structuredClone(s0); const b = s.budowle[nr];
    const q = [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dk, dw]) => ({ k: b.pole.k + dk, w: b.pole.w + dw }))
      .find((p) => p.k >= 0 && p.w >= 0 && p.k < 8 && p.w < 8 && !zablokowane(s, p) && !s.gracze.some((g) => g.pole.k === p.k && g.pole.w === p.w));
    s.gracze[0].pole = q; s.faza = 'akcja'; s.kolej = 0; return s;
  };
  // daleko — nie ma ruchu budowli; obok — jest
  const daleko = structuredClone(s0); daleko.faza = 'akcja'; daleko.gracze[0].pole = { k: 0, w: 0 };
  assert.ok(!dozwolone(daleko).some((r) => r.typ === 'budowla') || daleko.budowle.some((b) => obok(b.pole, { k: 0, w: 0 })));
  assert.equal(wykonaj(daleko, { typ: 'budowla', nr: daleko.budowle.findIndex((b) => !obok(b.pole, { k: 0, w: 0 })), udana: true }).ok, false);
  // 🔭 Astrolabium: +2 do rzutu, +2 Chwały, tura się kończy
  let s = przy(0);
  assert.ok(dozwolone(s).some((r) => r.typ === 'budowla' && r.nr === 0));
  s = zrob(s, { typ: 'budowla', nr: 0, udana: true });
  assert.equal(s.gracze[0].bonus, 2); assert.equal(s.gracze[0].chwala, A.CHWALA.budowla); assert.equal(aktywny(s).id, 'bot');
  // raz na rundę — nawet po nieudanej
  s.kolej = 0; s.faza = 'akcja';
  assert.equal(wykonaj(s, { typ: 'budowla', nr: 0, udana: true }).ok, false);
  let n = zrob(przy(1), { typ: 'budowla', nr: 1, udana: false });
  assert.equal(n.gracze[0].chwala, 0); assert.deepEqual(n.gracze[0].budowle, [1]);
  // 🧪 Kociołek: +1 wieżyczka, +1 pułapka, własne wieżyczki +2 strzały
  s = przy(1); s.obiekty = [{ id: 1, typ: 'wiezyczka', wlasciciel: 'ty', pole: { k: 7, w: 0 }, ladunki: 1 }];
  s = zrob(s, { typ: 'budowla', nr: 1, udana: true });
  assert.deepEqual(s.gracze[0].zapas, { pulapka: 2, wiezyczka: 2 }); assert.equal(s.obiekty[0].ladunki, 3);
  // 🛡️ Postument: tarcza odbija pułapkę (bez straty tury, bez Chwały dla właściciela)
  s = zrob(przy(2), { typ: 'budowla', nr: 2, udana: true });
  assert.equal(s.gracze[0].tarcza, true);
  s.kolej = 0; s.faza = 'ruch'; s.zostalo = 6;
  const droga = osiagalne(s).find((o) => o.droga.length >= 3 && !o.droga.slice(1).some((q) => [...s.pieczecie, ...s.kule].some((p) => p.k === q.k && p.w === q.w)));
  s.obiekty = [{ id: 1, typ: 'pulapka', wlasciciel: 'bot', pole: droga.droga[1] }];
  s = zrob(s, { typ: 'idz', pole: k(droga.pole) });
  assert.equal(s.gracze[0].czeka, 0); assert.equal(s.gracze[0].tarcza, false); assert.equal(s.gracze[1].chwala, 0); assert.deepEqual(s.obiekty, []);
  // 🎲 szansa bota z poziomu, deterministycznie
  const ile = (poziom) => Array.from({ length: 400 }, (_, i) => { const x = structuredClone(s0); x.tura = i + 1; return A.probaBudowli(x, i % 3, poziom); }).filter(Boolean).length;
  assert.ok(ile('latwy') < ile('sredni') && ile('sredni') < ile('trudny'));
  assert.equal(A.probaBudowli(s0, 1, 'sredni'), A.probaBudowli(structuredClone(s0), 1, 'sredni'));
});

test('B2 sojusze: oferta, odpowiedź na początku tury, wspólna wiedza, swoje pułapki, zamiana, zerwanie z karą, wspólna wygrana', async () => {
  const Z = await import(pathToFileURL(path.join(GRA, 'src/arena/zasady.ts')).href);
  const gr = [{ id: 'a', nazwa: 'A', postac: 'x' }, { id: 'b', nazwa: 'B', postac: 'x' }, { id: 'c', nazwa: 'C', postac: 'x' }];
  // bez flagi albo przy 2 graczach — brak sojuszy
  assert.equal(Z.nowaRunda(3, { gracze: gr }).sojusze, undefined);
  assert.equal(Z.nowaRunda(3, { sojusze: true, gracze: gr.slice(0, 2) }).sojusze, undefined);
  let s = Z.nowaRunda(3, { sojusze: true, zasady: 'taktyczny', gracze: gr });
  const krok = (r) => { const w = Z.wykonaj(s, r); assert.ok(w.ok, `${JSON.stringify(r)}: ${w.blad}`); s = w.stan; return w; };
  // A: rzut, stoi, propozycja (tura trwa) — druga propozycja w tej turze niedozwolona
  krok({ typ: 'rzut' }); krok({ typ: 'stoj' });
  assert.deepEqual(Z.dozwolone(s).filter((r) => r.typ === 'sojusz').map((r) => r.z), ['b', 'c']);
  krok({ typ: 'sojusz', z: 'B' });   // także po nazwie
  assert.equal(s.gracze[1].oferta, 'a');
  assert.equal(Z.dozwolone(s).some((r) => r.typ === 'sojusz'), false);
  krok({ typ: 'koniec' });
  // B: na początku tury musi odpowiedzieć
  assert.deepEqual(Z.dozwolone(s).map((r) => r.typ), ['odpowiedz', 'odpowiedz']);
  assert.equal(Z.wykonaj(s, { typ: 'rzut' }).ok, false);
  krok({ typ: 'odpowiedz', tak: true });
  assert.equal(s.gracze[0].sojusznik, 'b'); assert.equal(s.gracze[1].sojusznik, 'a');
  assert.ok(Z.swoi(s, 'a', 'b') && !Z.swoi(s, 'a', 'c'));
  // wspólna wiedza: A poznaje materiał → B też (po najbliższym ruchu)
  s.gracze[0].wie.material = s.cel.material;
  krok({ typ: 'rzut' });
  assert.equal(s.gracze[1].wie.material, s.cel.material);
  // pułapka sojusznika nie zatrzymuje; zamiana przedmiotów obok
  s.faza = 'akcja';
  s.gracze[0].pole = { k: 3, w: 1 }; s.gracze[1].pole = { k: 2, w: 1 };
  const pa = { ...s.gracze[0].przedmiot }, pb = { ...s.gracze[1].przedmiot };
  s.kolej = 1;
  assert.ok(Z.dozwolone(s).some((r) => r.typ === 'przekaz'));
  krok({ typ: 'przekaz' });
  assert.deepEqual(s.gracze[0].przedmiot, pb); assert.deepEqual(s.gracze[1].przedmiot, pa);
  // zerwanie: kara tury, sojusz znika
  s.kolej = 0; s.faza = 'akcja';
  krok({ typ: 'zerwij' });
  assert.equal(s.gracze[0].sojusznik, null); assert.equal(s.gracze[1].sojusznik, null); assert.equal(s.gracze[0].czeka, 1);
  // wspólna wygrana (Adventure): sojusznik zwycięzcy też wygrywa
  let w = Z.nowaRunda(4, { sojusze: true, gracze: gr });
  w.gracze[0].sojusznik = 'c'; w.gracze[2].sojusznik = 'a';
  Object.assign(w.gracze[0], { pieczecie: 3, przedmiot: { ...w.cel }, pole: { k: 2, w: 3 } }); w.faza = 'akcja';
  w = Z.wykonaj(w, { typ: 'poloz' }).stan;
  assert.equal(w.zwyciezca, 'a'); assert.deepEqual(w.zwyciezcy, ['a', 'c']);
  assert.match(w.koniecPowod, /Wspólna wygrana|shared victory/);
  // taktyczny: równa Chwała dwóch sojuszników na szczycie to wspólna wygrana, nie remis
  let tk = Z.nowaRunda(5, { sojusze: true, zasady: 'taktyczny', gracze: gr });
  tk.gracze[0].sojusznik = 'b'; tk.gracze[1].sojusznik = 'a'; tk.gracze[0].chwala = 4; tk.gracze[1].chwala = 4;
  tk.tura = 60; tk.kolej = 2; tk.faza = 'akcja';
  tk = Z.wykonaj(tk, { typ: 'koniec' }).stan;
  assert.equal(tk.faza, 'koniec'); assert.ok(tk.zwyciezca); assert.equal(tk.zwyciezcy.length, 2);
});

test('B2 sojusze: boty 3–4 naraz kończą rundy bez błędów i limitu tur, koalicja przeciw liderowi', async () => {
  const Z = await import(pathToFileURL(path.join(GRA, 'src/arena/zasady.ts')).href);
  let sojuszy = 0, wspolnych = 0;
  for (const zasady of ['adventure', 'ruch', 'taktyczny']) for (const n of [3, 4]) for (let z = 1; z <= 25; z++) {
    let s = Z.nowaRunda(z, { zasady, sojusze: true, gracze: Array.from({ length: n }, (_, i) => ({ id: 'b' + i, nazwa: 'B' + i, postac: 'x', bot: true, poziom: ['sredni', 'trudny', 'latwy', 'sredni'][i] })) });
    for (let i = 0; i < 5000 && s.faza !== 'koniec'; i++) {
      const w = Z.wykonaj(s, Z.ruchBota(s));
      assert.ok(w.ok, w.blad);
      if (w.zdarzenia.some((e) => e.rodzaj === 'sojusz' && /zawieraj/.test(e.tekst))) sojuszy++;
      s = w.stan;
    }
    assert.equal(s.faza, 'koniec');
    assert.doesNotMatch(s.koniecPowod ?? '', /Minęło/);
    if (s.zwyciezcy?.length > 1) wspolnych++;
  }
  assert.ok(sojuszy > 100, `sojuszy ${sojuszy}`);
  assert.ok(wspolnych > 5 && wspolnych < 100, `wspólnych ${wspolnych}`);
});
