// 🌙 Nocny Bieg (gra): bieg bez człowieka — limit kroków, pauzy, które nie czekają, nowy bieg z `?nocny=1`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const pamiec = new Map();
const magazyn = { getItem: (k) => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)), removeItem: (k) => pamiec.delete(k) };
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: magazyn });
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: magazyn });
const { limitNocny, pauzaSamodzielna, nowyBieg, LIMIT_BIEGU } = await imp('src/towarzysz/ogladanie.ts');

test('limit Nocnego Biegu: domyślnie 120, w granicach 10…LIMIT_BIEGU', () => {
    assert.equal(limitNocny(undefined), 120);
    assert.equal(limitNocny(''), 120);
    assert.equal(limitNocny('abc'), 120);
    assert.equal(limitNocny(3), 10);
    assert.equal(limitNocny(80), 80);
    assert.equal(limitNocny(9999), LIMIT_BIEGU);
});

test('pauzy bez człowieka: pokój i cisza grają dalej, model 3× = koniec', () => {
    assert.equal(pauzaSamodzielna('pokoj').dalej, true);
    assert.equal(pauzaSamodzielna('cisza').dalej, true);
    assert.equal(pauzaSamodzielna('model', 1).dalej, true);
    assert.equal(pauzaSamodzielna('model', 2).dalej, true);
    const k = pauzaSamodzielna('model', 3);
    assert.equal(k.dalej, false);
    assert.match(k.koniec, /3/);
});

test('nowy bieg: zwykły bez nocnych pól, nocny nagrywa sam i ma limit', () => {
    const zwykly = nowyBieg({ swiat: 'one-jo-puso', pokoj: 'mini-katedra' });
    assert.equal(zwykly.samodzielny, undefined);
    assert.equal(zwykly.nagrywaj, undefined);
    const nocny = nowyBieg({ swiat: 'one-jo-puso', pokoj: 'mini-katedra' }, { limit: 60 });
    assert.equal(nocny.samodzielny, true);
    assert.equal(nocny.nagrywaj, true);
    assert.equal(nocny.limit, 60);
    assert.deepEqual(nocny.odcinki, []);
});
