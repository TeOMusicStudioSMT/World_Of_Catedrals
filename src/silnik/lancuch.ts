/**
 * 🗝️ Czy łańcuch zagadek świata da się przejść (§3). BLIŹNIAK `sprawdzLancuch` z TeO_Genesis/services/SwiatyKatedry.js —
 * test mostu (tests/swiaty-katedry.test.mjs) porównuje oba na tych samych wejściach. Zmieniasz jedno, zmień drugie.
 * Gra potrzebuje go sama (Kreator i pokoje z linku sprawdza przeglądarka gracza, bez mostu).
 *
 * Czysta: `pokoje` = Map(id → kanoniczny manifest) jednego świata, `start` = pokój startowy. Gracz zaczyna bez flag;
 * zdobywa je z akcji, których `wymaga` już ma (`daje`), i ze skarbów w pokojach, do których doszedł.
 * `problemy` = akcje, których warunków NIE DA się spełnić, `nieosiagalne` = pokoje, do których się nie dojdzie.
 * `wejscia` = pokoje, do których prowadzą drzwi z innego świata (liczą się jak drugi start).
 */
import type { ManifestPokoju } from './manifest.ts';

export interface WynikLancucha { flagi: string[]; osiagalne: string[]; nieosiagalne: string[]; problemy: string[] }

export function sprawdzLancuch({ start, pokoje, wejscia = [] }: { start: string; pokoje: Map<string, ManifestPokoju>; wejscia?: string[] }): WynikLancucha {
  const flagi = new Set<string>(), osiagalne = new Set([start, ...wejscia].filter((p) => pokoje.has(p)));
  for (let zmiana = true; zmiana;) {
    zmiana = false;
    const dodaj = (zbior: Set<string>, x: string | null | undefined) => { if (x && !zbior.has(x)) { zbior.add(x); zmiana = true; } };
    for (const id of [...osiagalne]) {
      const m = pokoje.get(id)!;
      for (const s of m.skarby) dodaj(flagi, s.daje);
      for (const o of m.obiekty) {
        const a = o.akcja;
        if (!a || !(a.wymaga ?? []).every((f) => flagi.has(f))) continue;
        dodaj(flagi, a.daje);
        if (a.rodzaj === 'przejscie' && (a.swiat ?? m.swiat) === m.swiat && pokoje.has(a.pokoj)) dodaj(osiagalne, a.pokoj);
        if (a.rodzaj === 'brama') for (const c of a.cele) if ('pokoj' in c && (c.swiat ?? m.swiat) === m.swiat && pokoje.has(c.pokoj)) dodaj(osiagalne, c.pokoj);
      }
    }
  }
  const dawane = new Set([...pokoje.values()].flatMap((m) => [...m.skarby.map((s) => s.daje), ...m.obiekty.map((o) => o.akcja?.daje)]).filter(Boolean));
  const problemy: string[] = [];
  for (const [id, m] of pokoje) for (const o of m.obiekty) {
    const brak = (o.akcja?.wymaga ?? []).filter((f) => !flagi.has(f));
    if (!brak.length) continue;
    const nigdzie = brak.filter((f) => !dawane.has(f));
    problemy.push(`${id}/${o.id}: wymaga ${brak.map((f) => `„${f}”`).join(', ')}, a tego nie da się zdobyć${nigdzie.length ? ` (${nigdzie.map((f) => `„${f}”`).join(', ')} nic nie daje)` : ' (daje to coś, do czego gracz nie dojdzie)'}`);
  }
  // 🔁 flagę pokrętła obrót zabiera — gdyby dawało ją też coś innego, gracz traciłby ją obracając gałkę
  const zPokretla = new Map<string | undefined, string>();
  for (const [id, m] of pokoje) for (const o of m.obiekty) if (o.akcja?.rodzaj === 'pokretlo') {
    if (zPokretla.has(o.akcja.daje)) problemy.push(`${id}/${o.id}: flagę „${o.akcja.daje}” daje już pokrętło ${zPokretla.get(o.akcja.daje)}`);
    else zPokretla.set(o.akcja.daje, `${id}/${o.id}`);
  }
  for (const [id, m] of pokoje) {
    for (const o of m.obiekty) if (o.akcja?.daje && o.akcja.rodzaj !== 'pokretlo' && zPokretla.has(o.akcja.daje)) problemy.push(`${id}/${o.id}: daje „${o.akcja.daje}”, a tę flagę zabiera obrót pokrętła ${zPokretla.get(o.akcja.daje)}`);
    for (const s of m.skarby) if (s.daje && zPokretla.has(s.daje)) problemy.push(`${id}/${s.id}: daje „${s.daje}”, a tę flagę zabiera obrót pokrętła ${zPokretla.get(s.daje)}`);
  }
  // 🔆 wiązka z flagą, której nie da się zdobyć, nigdy nie zaświeci
  for (const [id, m] of pokoje) for (const w of m.wiazki ?? []) {
    const brak = (w.wymaga ?? []).filter((f) => !flagi.has(f));
    if (brak.length) problemy.push(`${id}/wiązka ${w.id}: świeci po ${brak.map((f) => `„${f}”`).join(', ')}, a tego nie da się zdobyć — nigdy nie zaświeci`);
  }
  // `znikaPo` flagą, której nic nie daje = rzecz nigdy nie zniknie
  for (const [id, m] of pokoje) for (const o of m.obiekty) {
    if (o.znikaPo && !dawane.has(o.znikaPo)) problemy.push(`${id}/${o.id}: znika po „${o.znikaPo}”, a tej flagi nic w świecie nie daje`);
  }
  // 🎬 scena na flagę, której nie da się zdobyć, nigdy nie ruszy
  for (const [id, m] of pokoje) for (const f of m.filmy ?? []) {
    if (f.gdy && f.gdy !== 'wejscie' && !flagi.has(f.gdy)) problemy.push(`${id}/film ${f.id}: rusza po „${f.gdy}”, a tego nie da się zdobyć — nigdy nie ruszy`);
  }
  return { flagi: [...flagi].sort(), osiagalne: [...osiagalne].sort(), nieosiagalne: [...pokoje.keys()].filter((id) => !osiagalne.has(id)).sort(), problemy };
}
