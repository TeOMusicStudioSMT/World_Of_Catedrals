/** 🌀 Relikty z TeoQuest w Pokojach: stopnie z listy, opisy PL i EN, kula wybacza tyle pomyłek, ile daje Krzemik. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { policzMoce, opisMocy } = await import('../src/silnik/mocReliktow.ts');
const r = (postac, n = 1, z = 'teoquest') => Array.from({ length: n }, (_, i) => ({ id: `${postac}-${i}`, z, przedmiot: { postac } }));

test('stopnie: 1, 3 i 5 reliktów, komplet drużyny podnosi wszystkich, obce i niepełne wpisy nie liczą się', () => {
  assert.deepEqual(policzMoce([]), { krzemik: 0, ksiezycak: 0, morzyk: 0, klepsydrak: 0 }); assert.deepEqual(opisMocy(policzMoce([])), []);
  assert.deepEqual(policzMoce([...r('krzemik'), ...r('ksiezycak', 3), ...r('morzyk', 8), ...r('klepsydrak', 9, 'inna-gra'), { id: 'x', z: 'teoquest', przedmiot: null }]), { krzemik: 1, ksiezycak: 2, morzyk: 3, klepsydrak: 0 });
  const z = policzMoce([...r('krzemik'), ...r('druzyna', 2), ...r('morzyk', 6)]); assert.deepEqual(z, { krzemik: 2, ksiezycak: 1, morzyk: 3, klepsydrak: 1 });
  const o = opisMocy(z); assert.equal(o.length, 4); for (const x of o) { assert.ok(x.pl && x.en && x.pl !== x.en); assert.ok(!/undefined|NaN/.test(x.pl + x.en)); }
});

test('talizman wzmacnia stworka, do którego należy jego cecha, a rzadszy liczy się za więcej', () => {
  const t = (rzadkosc, ...cechy) => ({ id: `t-${rzadkosc}`, z: 'teoquest', przedmiot: { rodzaj: 'talizman', rzadkosc, cechy } });
  assert.deepEqual(policzMoce([t('pospolity', 'tempo')]), { krzemik: 0, ksiezycak: 0, morzyk: 0, klepsydrak: 1 }); assert.deepEqual(policzMoce([t('legendarny', 'sila', 'krytyk', 'odnowa')]), { krzemik: 2, ksiezycak: 2, morzyk: 2, klepsydrak: 0 });
  assert.equal(policzMoce([t('epicki', 'leczenie', 'odnowa'), ...r('morzyk')]).morzyk, 2, 'dwie cechy jednego stworka liczą się raz'); assert.deepEqual(policzMoce([t('dziwny', 'nieznana')]), policzMoce([]));
});
