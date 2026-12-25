// 📻 Radio Latarni w RooM: lista z Drzewa Katedry (muzyka/radio/radio.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { zRadia } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src/silnik/muzyka.ts')).href);

test('utwory dnia: tylko nazwy plików obok gry', () => {
  assert.deepEqual(zRadia({ utwory: [{ plik: '2026-12-25-swit.mp3' }, { plik: '../x.mp3' }, { plik: 'https://zly/x.mp3' }, {}] }), ['muzyka/radio/2026-12-25-swit.mp3']);
  assert.deepEqual(zRadia({}), []); assert.deepEqual(zRadia(null), []);
});
