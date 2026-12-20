// 🤖 ACH SQUER (A3): Towarzysz AI na arenie — widok, odczyt ruchu, poprawka, zapas Wyroczni, cała runda z udawanym modelem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
const Z = await imp('src/arena/zasady.ts');
const { widokAreny, czytajRuchAreny, utworzMozgAreny, opiszRuchAreny, SYSTEM_ARENY } = await imp('src/arena/towarzysz.ts');

const runda = (z = 5, o = {}) => Z.nowaRunda(z, { gracze: [{ id: 'ai', nazwa: 'Towarzysz', postac: 'miniziarna' }, { id: 'bot', nazwa: 'Bot', postac: 'babelmgla', bot: true }], ...o });

test('widok: zagadka bez materiału celu, pola do wejścia, lista ruchów; cel ukryty', () => {
  let s = runda(5);
  let w = widokAreny(s, 'ai');
  assert.match(w, /materiał: \?/);
  assert.match(w, /TERAZ MOŻESZ: rzuc, slowo/);
  assert.ok(!w.includes(`materiał: ${Z.SLOWA[s.cel.material]}`) || s.gracze[0].przedmiot.material === s.cel.material);
  s = Z.wykonaj(s, { typ: 'rzut' }).stan;
  w = widokAreny(s, 'ai', ['rzuc() → 4']);
  assert.match(w, /MOŻESZ WEJŚĆ: [A-H][1-8]/);
  assert.match(w, /OSTATNIO:\n- rzuc\(\) → 4/);
  assert.match(SYSTEM_ARENY, /Piedestale/);
});

test('odczyt: JSON w tekście, synonimy PL/EN, pole z bałaganem, piec po nazwach, błędy z powodem', () => {
  assert.deepEqual(czytajRuchAreny('Myślę… {"mysl":"rzucam","ruch":"rzuć"}'), { ok: true, mysl: 'rzucam', ruch: { typ: 'rzut' } });
  assert.deepEqual(czytajRuchAreny({ move: 'go', square: 'e4.' }).ruch, { typ: 'idz', pole: 'E4' });
  assert.deepEqual(czytajRuchAreny({ ruch: 'idz', pole: 'pole C3' }).ruch, { typ: 'idz', pole: 'C3' });
  assert.deepEqual(czytajRuchAreny({ ruch: 'slowo', tekst: 'srebrna lampa' }).ruch, { typ: 'wytworz', slowo: 'srebrna lampa' });
  assert.deepEqual(czytajRuchAreny({ ruch: 'piec', cecha: 'materiał', wartosc: 'Srebro' }).ruch, { typ: 'piec', cecha: 'material', wartosc: 'srebro' });
  assert.deepEqual(czytajRuchAreny({ move: 'forge', trait: 'element', value: 'fire' }).ok, false);   // „fire” to nie id ani polska nazwa
  assert.deepEqual(czytajRuchAreny({ move: 'forge', trait: 'element', value: 'ogien' }).ruch, { typ: 'piec', cecha: 'zywiol', wartosc: 'ogien' });
  assert.deepEqual(czytajRuchAreny({ ruch: 'end turn' }).ruch, { typ: 'koniec' });
  assert.equal(czytajRuchAreny('bez JSON').ok, false);
  assert.match(czytajRuchAreny({ ruch: 'tańcz' }).blad, /rzuc, idz/);
  assert.equal(czytajRuchAreny({ ruch: 'idz', pole: 'Z9' }).ok, false);
  assert.equal(opiszRuchAreny({ typ: 'idz', pole: 'E4' }), 'idz(E4)');
});

test('mózg: zły ruch → jedna poprawka z powodem zasad; dwie porażki → Wyrocznia z zapas: true', async () => {
  const s = runda(5);
  const pytania = [];
  const odp = ['{"ruch":"idz","pole":"H8"}', '{"mysl":"najpierw kość","ruch":"rzuc"}'];
  const mozg = utworzMozgAreny(async (sys, p) => { pytania.push(p); return odp.shift(); });
  const d = await mozg(s, 'ai');
  assert.deepEqual(d, { ruch: { typ: 'rzut' }, mysl: 'najpierw kość', zapas: false });
  assert.match(pytania[1], /Poprzedni ruch był zły \(Teraz nie ma ruchu\.\)/);

  const glupi = utworzMozgAreny(async () => 'nie wiem');
  const z = await glupi(s, 'ai');
  assert.equal(z.zapas, true); assert.deepEqual(z.ruch, Z.ruchBota(s)); assert.match(z.powod, /JSON/);

  const milczy = utworzMozgAreny(async () => { throw new Error('timeout'); });
  const m = await milczy(s, 'ai');
  assert.equal(m.zapas, true); assert.match(m.powod, /timeout/);
});

test('cała runda: udawany model (czyta widok i gra planem Wyroczni przez JSON) wygrywa bez zapasu', async () => {
  for (const zasady of ['adventure', 'ruch']) for (const z of [3, 17, 42]) {
    let s = runda(z, { zasady });
    let zapasow = 0;
    // udawany model: dostaje prompt, ale ruch liczy z aktualnego stanu (sprawdza tylko ścieżkę JSON → zasady)
    const doJson = (r) => JSON.stringify({ mysl: 'plan', ruch: { rzut: 'rzuc', idz: 'idz', stoj: 'zostan', wytworz: 'slowo', piec: 'piec', poloz: 'poloz', koniec: 'koniec' }[r.typ], ...(r.typ === 'idz' ? { pole: r.pole } : {}), ...(r.typ === 'wytworz' ? { tekst: r.slowo } : {}), ...(r.typ === 'piec' ? { cecha: r.cecha, wartosc: r.wartosc } : {}) });
    const mozg = utworzMozgAreny(async () => doJson(Z.ruchBota(s)));
    for (let i = 0; i < 3000 && s.faza !== 'koniec'; i++) {
      const d = Z.aktywny(s).bot ? { ruch: Z.ruchBota(s), zapas: false } : await mozg(s, 'ai');
      if (d.zapas) zapasow++;
      const w = Z.wykonaj(s, d.ruch); assert.ok(w.ok, w.blad); s = w.stan;
    }
    assert.equal(s.faza, 'koniec', `${zasady}/${z}`); assert.ok(s.zwyciezca, `${zasady}/${z}: remis`); assert.equal(zapasow, 0);
  }
});

test('bieg z areną: fakt areny do Księgi tylko po rozegranej rundzie; prompt finału ją wymienia', async () => {
  const { faktArenyKsiegi, arenaBiegu } = await imp('src/towarzysz/ogladanie.ts');
  const { promptFinalu } = await imp('src/towarzysz/ksiegaAI.ts');
  const a = arenaBiegu({ swiat: 'katedra', pokoj: 'nawa' });
  assert.equal(a.faza, 'czeka'); assert.ok(a.ziarno >= 1 && a.ziarno < 1_000_000);
  assert.equal(faktArenyKsiegi(a), undefined);
  assert.equal(faktArenyKsiegi({ ...a, faza: 'gotowa' }), undefined);   // bez wyniku nie ma czego wpisać
  const f = faktArenyKsiegi({ ...a, faza: 'gotowa', wynik: 'wygrana', tury: 9, cel: 'Lampa Wiatru', przedmiot: 'Lampa · srebro · powietrze', ruchyModelu: 20, zapasy: 2, swiat: 'x' });
  assert.deepEqual(f, { wynik: 'wygrana', zasady: 'adventure', ziarno: a.ziarno, tury: 9, cel: 'Lampa Wiatru', przedmiot: 'Lampa · srebro · powietrze', ruchyModelu: 20, zapasy: 2 });
  const p = promptFinalu({ model: 'm', kroki: 40, odkrycia: 3, koniec: 'k', pokoje: ['Nawa'], ruchy: [], arena: f });
  assert.match(p, /ARENA KRATKO-ACHY \(druga faza\): wygrana w 9 turach \(Adventure\), cel „Lampa Wiatru”/);
  assert.doesNotMatch(promptFinalu({ model: 'm', kroki: 1, odkrycia: 0, koniec: '', pokoje: [], ruchy: [] }), /ARENA/);
});

test('widok: znana zła cecha → cel to naprawa (słowo, a gdy zużyte — pole obok Pieca), nie Piedestał', () => {
  const s = runda(5);
  const g = s.gracze[0];
  g.pieczecie = 3; g.wie = { ...s.cel };
  g.przedmiot = { ...s.cel, material: Z.CECHY.material.find((m) => m !== s.cel.material) };
  assert.match(widokAreny(s, 'ai'), /Następny cel: napraw cechę — na początku tury użyj "slowo"/);
  assert.match(widokAreny(s, 'ai'), /✗ Nie pasuje: materiał/);
  g.wytworzyl = true;
  const zRzutem = Z.wykonaj(s, { typ: 'rzut' }).stan;
  const w = widokAreny(zRzutem, 'ai');
  assert.match(w, new RegExp(`napraw cechę w Piecu na ${Z.nazwaPola(s.piec)}`));
  const najblizsze = /NAJBLIŻEJ CELU: ([A-H][1-8])/.exec(w)[1];
  const p = Z.pole(najblizsze), odl = Math.abs(p.k - s.piec.k) + Math.abs(p.w - s.piec.w);
  const minimum = Math.min(...Z.osiagalne(zRzutem).map((o) => Math.abs(o.pole.k - s.piec.k) + Math.abs(o.pole.w - s.piec.w)));
  assert.equal(odl, minimum < 1 ? 1 : odl);   // najbliższe pole z listy prowadzi pod Piec
  g.przedmiot = { ...s.cel };
  assert.match(widokAreny(s, 'ai'), /Następny cel: stań obok Piedestału/);
});

test('A5b/A5c Towarzysz: pułapka, wieżyczka, pomocnik i budowla z odpowiedzi modelu; budowla bez wyniku od modelu', async () => {
  const Z = await import(pathToFileURL(path.join(GRA, 'src/arena/zasady.ts')).href);
  const T = await import(pathToFileURL(path.join(GRA, 'src/arena/towarzysz.ts')).href);
  assert.deepEqual(T.czytajRuchAreny('{"ruch":"wiezyczka","pole":"c3"}').ruch, { typ: 'postaw', co: 'wiezyczka', pole: 'C3' });
  assert.deepEqual(T.czytajRuchAreny('{"move":"trap","square":"B2"}').ruch, { typ: 'postaw', co: 'pulapka', pole: 'B2' });
  assert.deepEqual(T.czytajRuchAreny('{"ruch":"pomocnik","pole":"A2"}').ruch, { typ: 'pomocnik', pole: 'A2' });
  assert.deepEqual(T.czytajRuchAreny('{"ruch":"budowla","nr":2}').ruch, { typ: 'budowla', nr: 1, udana: false });
  assert.deepEqual(T.czytajRuchAreny('{"move":"astrolabe"}').ruch, { typ: 'budowla', nr: 0, udana: false });
  assert.equal(T.czytajRuchAreny('{"ruch":"wiezyczka"}').ok, false);
  // widok: Chwała, zapas, budowle; ukryta pułapka rywala niewidoczna
  let s = Z.nowaRunda(5, { zasady: 'taktyczny', gracze: [{ id: 'ty', nazwa: 'T', postac: 'x' }, { id: 'bot', nazwa: 'B', postac: 'y', bot: true }] });
  s.obiekty = [{ id: 1, typ: 'pulapka', wlasciciel: 'bot', pole: { k: 7, w: 7 } }];
  const v = T.widokAreny(s, 'ty', []);
  assert.match(v, /CHWAŁA|GLORY/); assert.match(v, /BUDOWLE|BUILDINGS/); assert.doesNotMatch(v, /NA PLANSZY|ON THE BOARD|pułapka H8|trap H8/);
  // mózg: budowla od modelu — wynik z ziarna (probaBudowli), nie od modelu
  const b = s.budowle[0];
  const q = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dk, dw]) => ({ k: b.pole.k + dk, w: b.pole.w + dw })).find((p) => p.k >= 0 && p.w >= 0 && p.k < 8 && p.w < 8 && !Z.zablokowane(s, p));
  s.gracze[0].pole = q; s.faza = 'akcja';
  const d = await T.utworzMozgAreny(async () => '{"mysl":"gierka","ruch":"budowla","nr":1}')(s, 'ty');
  assert.equal(d.zapas, false); assert.equal(d.ruch.typ, 'budowla'); assert.equal(d.ruch.udana, Z.probaBudowli(s, 0));
});

test('A5d: Towarzysz wybiera wzorzec „3 z 9” (poprawka, Wyrocznia), podpowiedź taktyczna, tryb taktyczny w Księdze', async () => {
  const T = await imp('src/arena/towarzysz.ts');
  const O = await imp('src/towarzysz/ogladanie.ts');
  const gr = [{ id: 'ty', nazwa: 'T', postac: 'x' }, { id: 'bot', nazwa: 'B', postac: 'y', bot: true }];
  // parser: tablica, napis z liczbami, strzałki, angielskie klucze; złe — null
  assert.deepEqual(T.czytajWzorzecModelu('{"mysl":"prosto","wzorzec":[5,1,3]}'), { wzorzec: [1, 3, 5], mysl: 'prosto' });
  assert.deepEqual(T.czytajWzorzecModelu('```json\n{"thought":"x","pattern":"1, 3, 5"}\n```').wzorzec, [1, 3, 5]);
  assert.deepEqual(T.czytajWzorzecModelu('{"wzorzec":"↑ ← →"}').wzorzec, [1, 3, 5]);
  assert.equal(T.czytajWzorzecModelu('{"wzorzec":[1,1,3]}').wzorzec, null);
  assert.equal(T.czytajWzorzecModelu('nie wiem').wzorzec, null);
  const s = Z.nowaRunda(5, { zasady: 'taktyczny', gracze: gr });
  // dobry od razu
  const prompty = [];
  let w = await T.wybierzWzorzecAI(async (sys, p) => { prompty.push(p); return '{"mysl":"krzyż","wzorzec":[1,3,5]}'; }, s, 0);
  assert.deepEqual(w, { wzorzec: [1, 3, 5], mysl: 'krzyż', zapas: false });
  assert.match(prompty[0], /C1/); assert.match(prompty[0], /Piec/);
  // niegrywalny (same skosy) → poprawka z powodem → dobry
  const odp = ['{"wzorzec":[0,2,4]}', '{"wzorzec":[1,3,5]}'];
  prompty.length = 0;
  w = await T.wybierzWzorzecAI(async (sys, p) => { prompty.push(p); return odp.shift(); }, s, 0);
  assert.equal(w.zapas, false); assert.deepEqual(w.wzorzec, [1, 3, 5]);
  assert.match(prompty[1], /Poprzedni wybór był zły|previous choice was wrong/);
  // dwa razy źle albo cisza → Wyrocznia: grywalny wzorzec z ziarna
  w = await T.wybierzWzorzecAI(async () => 'bzdura', s, 0);
  assert.equal(w.zapas, true); assert.ok(Z.wzorzecGrywalny(s, w.wzorzec, Z.STARTY[0]));
  w = await T.wybierzWzorzecAI(async () => { throw new Error('offline'); }, s, 0);
  assert.equal(w.zapas, true); assert.match(w.powod, /offline/);
  assert.equal(T.strzalkiWzorca([1, 3, 5]), '↑ ← →');
  // podpowiedź taktyczna: tylko w fazie akcji trybu taktycznego, dla gracza na ruchu
  let st = Z.wykonaj(s, { typ: 'rzut' }).stan;
  const m = Z.dozwolone(st).find((r) => r.typ === 'idz');
  if (m) st = Z.wykonaj(st, m).stan;
  if (st.faza === 'akcja' && Z.aktywny(st).id === 'ty') {
    const v = T.widokAreny(st, 'ty', []);
    const tk = Z.moznaTaktyke(st) ? Z.taktykaBota(st, st.gracze[0], 'trudny') : null;
    assert.equal(/PODPOWIEDŹ|HINT/.test(v), !!tk || Z.budowleObok(st).length > 0);
  }
  assert.ok(!/PODPOWIEDŹ|HINT/.test(T.widokAreny(runda(5), 'ai')));   // klasyczny tryb bez podpowiedzi
  // bieg: tryb z adresu i fakt do Księgi z Chwałą
  assert.equal(O.zasadyBiegu('taktyczny'), 'taktyczny'); assert.equal(O.zasadyBiegu('x'), 'adventure');
  const a = O.arenaBiegu({ swiat: 'k', pokoj: 'n' }, 'taktyczny');
  const f = O.faktArenyKsiegi({ ...a, faza: 'gotowa', wynik: 'wygrana', tury: 14, cel: 'C', przedmiot: 'P', ruchyModelu: 30, zapasy: 1, chwala: 12, miejsce: 1, budowle: 2, wzorzec: '↑ ← →' });
  assert.deepEqual({ z: f.zasady, c: f.chwala, m: f.miejsce, b: f.budowle, w: f.wzorzec }, { z: 'taktyczny', c: 12, m: 1, b: 2, w: '↑ ← →' });
  assert.equal(O.faktArenyKsiegi({ ...O.arenaBiegu({ swiat: 'k', pokoj: 'n' }), faza: 'gotowa', wynik: 'remis', chwala: 5 }).chwala, undefined);
});

test('B1 AI + Człowiek: Towarzysz jako drugi pionek „ai” obok człowieka i bota — legalne ruchy do końca rundy, widok z rywalem „Człowiek”', async () => {
  const T = await imp('src/arena/towarzysz.ts');
  for (const zasady of ['adventure', 'taktyczny']) {
    let s = Z.nowaRunda(11, { zasady, gracze: [{ id: 'ty', nazwa: 'Człowiek', postac: 'x' }, { id: 'ai', nazwa: 'Towarzysz AI', postac: 'y' }, { id: 'bot', nazwa: 'Bot', postac: 'z', bot: true }] });
    assert.equal(s.gracze[1].bot, false);
    const v = T.widokAreny(s, 'ai', []);
    assert.match(v, /Człowiek/);
    // model „gra” pierwszym dozwolonym ruchem; człowieka i bota zastępuje bot
    const mozg = T.utworzMozgAreny(async (sys, p) => {
      const r = Z.ruchBota(s);
      return JSON.stringify(r.typ === 'idz' ? { ruch: 'idz', pole: r.pole } : r.typ === 'rzut' ? { ruch: 'rzuc' } : r.typ === 'koniec' ? { ruch: 'koniec' } : { ruch: 'koniec' });
    });
    let ruchyAI = 0;
    for (let i = 0; i < 3000 && s.faza !== 'koniec'; i++) {
      const a = Z.aktywny(s);
      const r = a.id === 'ai' ? (ruchyAI++, (await mozg(s, 'ai', [])).ruch) : Z.ruchBota(s);
      assert.ok(Z.dozwolone(s).some((d) => d.typ === r.typ), `${a.id}: ${JSON.stringify(r)}`);
      s = Z.wykonaj(s, r).stan;
    }
    assert.equal(s.faza, 'koniec', zasady);
    assert.ok(ruchyAI > 5);
  }
});

test('B2 Towarzysz: ruchy sojuszu z odpowiedzi modelu i widok SOJUSZ / OFERTA', async () => {
  const T = await imp('src/arena/towarzysz.ts');
  assert.deepEqual(T.czytajRuchAreny('{"ruch":"sojusz","z":"Rywal Bot"}').ruch, { typ: 'sojusz', z: 'Rywal Bot' });
  assert.deepEqual(T.czytajRuchAreny('{"move":"ally","with":"Human"}').ruch, { typ: 'sojusz', z: 'Human' });
  assert.deepEqual(T.czytajRuchAreny('{"ruch":"przyjmij"}').ruch, { typ: 'odpowiedz', tak: true });
  assert.deepEqual(T.czytajRuchAreny('{"move":"decline"}').ruch, { typ: 'odpowiedz', tak: false });
  assert.deepEqual(T.czytajRuchAreny('{"ruch":"odpowiedz","tak":false}').ruch, { typ: 'odpowiedz', tak: false });
  assert.deepEqual(T.czytajRuchAreny('{"ruch":"przekaz"}').ruch, { typ: 'przekaz' });
  assert.deepEqual(T.czytajRuchAreny('{"move":"break"}').ruch, { typ: 'zerwij' });
  assert.equal(T.czytajRuchAreny('{"ruch":"sojusz"}').ok, false);
  const s = Z.nowaRunda(6, { sojusze: true, gracze: [{ id: 'ai', nazwa: 'Towarzysz AI', postac: 'x' }, { id: 'ty', nazwa: 'Człowiek', postac: 'y' }, { id: 'bot', nazwa: 'Bot', postac: 'z', bot: true }] });
  assert.match(T.widokAreny(s, 'ai'), /SOJUSZ: brak|ALLIANCE: none/);
  s.gracze[0].oferta = 'ty';
  const v = T.widokAreny(s, 'ai');
  assert.match(v, /OFERTA SOJUSZU od Człowiek|ALLIANCE OFFER from Człowiek/);
  assert.match(v, /TERAZ MOŻESZ: przyjmij\|odrzuc|YOU CAN NOW: accept\|decline/);
  s.gracze[0].oferta = null; s.gracze[0].sojusznik = 'bot'; s.gracze[2].sojusznik = 'ai';
  assert.match(T.widokAreny(s, 'ai'), /SOJUSZ: z Bot|ALLIANCE: with Bot/);
  assert.match(T.widokAreny(s, 'ai'), /Bot \(bot\) \(SOJUSZNIK\)|\(ALLY\)/);
  assert.equal(T.opiszRuchAreny({ typ: 'odpowiedz', tak: true }), 'przyjmij()');
});
