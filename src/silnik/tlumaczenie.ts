/**
 * 🌐 Treść pokoi po angielsku (PL | EN, etap E3): nakładka `pokoje/<id>.en.json` obok polskiego manifestu.
 *
 * Nakładka niesie TYLKO teksty, po tych samych id co manifest — liczby, pozycje w pokoju, flagi i dobre odpowiedzi
 * (indeksy) zostają z polskiego pliku, więc zagadki działają tak samo. Brak pola = zostaje polski tekst.
 *
 *   { "nazwa": "…",
 *     "elementy": { "<id obiektu albo skarbu>": { "nazwa": "…", "podpowiedz": "…",
 *                   "akcja": { "tekst", "tytul", "pytanie", "podpowiedz", "po", "zamkniete": "…",
 *                              "odpowiedzi": ["…"],            ← DOKLEJANE przed polskimi (oba języki przechodzą)
 *                              "pozycje" / "skladniki": ["…"], ← po kolei, tyle samo co w manifeście
 *                              "tarcze": [{ "nazwa", "pozycje" }], "cele": [{ "nazwa", "opis", "zalazek" }] } } },
 *     "filmy": { "<id filmu>": "tytuł" } }
 *
 * Nakładamy na surowy JSON PRZED walidatorem — długości tekstów sprawdza ten sam `oczyscManifest`.
 * `swiat.en.json` (nazwa, opis) i `dialogi.en.json` (cały plik dialogów) leżą obok polskich.
 */
const ODPOWIEDZI_MAX = 5;   // = LIMITY.odpowiedzi w manifest.ts

type Obj = Record<string, unknown>;
const obiekt = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const napis = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** Teksty pola po polu: napis zastępuje napis, lista napisów zastępuje po kolei (tyle, ile było), lista obiektów — rekurencyjnie. */
function nakladaj(cel: Obj, nak: Obj): void {
  for (const [k, v] of Object.entries(nak)) {
    const stary = cel[k];
    if (k === 'odpowiedzi' && Array.isArray(v) && Array.isArray(stary)) {
      const en = v.filter(napis);
      cel[k] = [...new Set([...en, ...stary])].slice(0, Math.max(ODPOWIEDZI_MAX, en.length));
    } else if (napis(v) && typeof stary === 'string') cel[k] = v;
    else if (Array.isArray(v) && Array.isArray(stary)) {
      cel[k] = stary.map((s, i) => (napis(v[i]) && typeof s === 'string' ? v[i] : obiekt(v[i]) && obiekt(s) ? (nakladaj(s, v[i] as Obj), s) : s));
    } else if (obiekt(v) && obiekt(stary)) nakladaj(stary, v);
  }
}

/** Kopia surowego manifestu z angielskimi tekstami (oryginał nietknięty). */
export function nalozNaPokoj(surowy: unknown, nakladka: unknown): unknown {
  if (!obiekt(surowy) || !obiekt(nakladka)) return surowy;
  const m = structuredClone(surowy) as Obj;
  if (napis(nakladka.nazwa)) m.nazwa = nakladka.nazwa;
  const el = obiekt(nakladka.elementy) ? nakladka.elementy : {};
  for (const lista of ['obiekty', 'skarby'] as const) {
    if (!Array.isArray(m[lista])) continue;
    for (const o of m[lista] as unknown[]) {
      if (!obiekt(o) || typeof o.id !== 'string' || !obiekt(el[o.id])) continue;
      const n = el[o.id] as Obj;
      for (const k of ['nazwa', 'podpowiedz'] as const) if (napis(n[k]) && typeof o[k] === 'string') o[k] = n[k];
      if (obiekt(n.akcja) && obiekt(o.akcja)) nakladaj(o.akcja, n.akcja);
    }
  }
  const filmy = obiekt(nakladka.filmy) ? nakladka.filmy : {};
  if (Array.isArray(m.filmy)) for (const f of m.filmy as unknown[]) if (obiekt(f) && typeof f.id === 'string' && napis(filmy[f.id])) f.tytul = filmy[f.id];
  return m;
}

/** Świat: nazwa i opis z `swiat.en.json`. */
export function nalozNaSwiat<T extends { nazwa: string; opis?: string }>(swiat: T, nakladka: unknown): T {
  if (!obiekt(nakladka)) return swiat;
  return { ...swiat, ...(napis(nakladka.nazwa) ? { nazwa: nakladka.nazwa } : {}), ...(napis(nakladka.opis) ? { opis: nakladka.opis } : {}) };
}
