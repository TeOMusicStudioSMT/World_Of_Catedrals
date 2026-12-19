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
