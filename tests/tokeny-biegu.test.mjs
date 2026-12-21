// 🧮 Tokeny biegu: każda droga do modelu (Ollama przez most, most-Skarbiec, Gemini i OpenAI-zgodny wprost) zgłasza zużycie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
globalThis.location ??= { search: '', hash: '', pathname: '/' };
const pamiec = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)), removeItem: (k) => pamiec.delete(k) } });
const { zapytajModel } = await imp('src/towarzysz/agent/model.ts');

const odpowiedz = (cialo) => new Response(JSON.stringify(cialo), { status: 200, headers: { 'content-type': 'application/json' } });
async function zlap(silnik, cialo, klucz = 'k') {
  const zgl = [];
  globalThis.fetch = async () => odpowiedz(cialo);
  const tekst = await zapytajModel({ u: { silnik, model: 'm', adres: '' }, klucz, naZuzycie: (z) => zgl.push(z) }, 's', 'p');
  return { tekst, zgl };
}

test('lokalny (Ollama przez most): wejście / wyjście z prompt_eval_count / eval_count', async () => {
  const { zgl } = await zlap('lokalny', { success: true, tekst: '{}', zuzycie: { wejscie: 900, wyjscie: 60, razem: 960, znane: true, darmowy: true } }, '');
  assert.deepEqual(zgl, [{ wejscie: 900, wyjscie: 60, razem: 960, znane: true, darmowy: true }]);
});

test('starszy most bez zuzycie = brak zgłoszenia (nic nie zmyślamy)', async () => {
  const { zgl } = await zlap('lokalny', { success: true, tekst: '{}', tokeny: 960 }, '');
  assert.deepEqual(zgl, []);
});

test('Gemini wprost: usageMetadata z myśleniem; Groq wprost: usage', async () => {
  const g = await zlap('gemini', { candidates: [{ content: { parts: [{ text: '{}' }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 30 } });
  assert.deepEqual(g.zgl, [{ wejscie: 100, wyjscie: 50, razem: 150, znane: true, darmowy: false }]);
  const q = await zlap('groq', { choices: [{ message: { content: '{}' } }], usage: { prompt_tokens: 7, completion_tokens: 3 } });
  assert.deepEqual(q.zgl, [{ wejscie: 7, wyjscie: 3, razem: 10, znane: true, darmowy: false }]);
});

test('licznik, który rzuca, nie psuje ruchu', async () => {
  globalThis.fetch = async () => odpowiedz({ choices: [{ message: { content: '{"ok":1}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
  const t = await zapytajModel({ u: { silnik: 'groq', model: 'm' }, klucz: 'k', naZuzycie: () => { throw new Error('x'); } }, 's', 'p');
  assert.equal(t, '{"ok":1}');
});
