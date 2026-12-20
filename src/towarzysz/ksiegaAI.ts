/**
 * 📜 Księga Wpisów i Projektów AI (Suweren 2026-12-17): na koniec biegu Towarzysz dostaje JEDEN krok finałowy —
 * wpisuje się do Księgi (wrażenia, najciekawsze, najtrudniejsze) i zostawia BLUEPRINT następnego pokoju.
 *
 * ⚠️ BLUEPRINT TO ZAMÓWIENIE KREATORA, NIE MANIFEST. Model wybiera tylko wygląd (`motyw` z listy gry), 1–2 zagadki
 *    (`mechaniki` z listy) i słowa (tytuł, opis). Rozstawienie liczy `generujPokoj` — ten sam generator co Stół
 *    Kreatora, z walidatorem, łańcuchem zagadek i sprawdzianem dojścia. Model nie może więc zaprojektować pokoju,
 *    którego nie da się przejść.
 * ⚠️ ZIARNO DAJE GRA, NIE MODEL (`ziarnoZ` — hasz z biegu): liczba od modelu byłaby „z dupy”, a ta sama para
 *    blueprint + ziarno zawsze buduje ten sam pokój, więc Księga może go zbudować później jednym kliknięciem.
 * ⚠️ Podpis modelu, kroki, odkrycia i data idą z FAKTÓW biegu, nie z odpowiedzi modelu.
 * Zła odpowiedź: jedna poprawka z powodem; znowu źle = wpis bez blueprintu z powodem (`uwagaBlueprintu`) albo brak wpisu.
 */
import { EN, t } from '../jezyk.ts';
import { generujPokoj, haslaPoPolsku, ID_MOTYWOW, MECHANIKI, MOTYWY, OPIS_MECHANIK, type IdMotywu, type Mechanika } from '../silnik/generator.ts';
import { oczyscManifest, type ManifestPokoju } from '../silnik/manifest.ts';
import { nakladkaZRoznic } from '../silnik/tlumaczenie.ts';
import { MOST } from '../silnik/adresy.ts';

/** Świat pokojów zbudowanych z blueprintów AI (most: `public/swiaty/projekty-ai/`). */
export const SWIAT_PROJEKTOW = 'projekty-ai';
export const LIMITY_KSIEGI = { wrazenia: 600, pole: 300, tytul: 60, opis: 300, tytulMin: 3, wrazeniaMin: 10, muzykaMin: 10 } as const;

export interface WpisKsiegi { wrazenia: string; najciekawsze: string; najtrudniejsze: string }
/** 🎼 Sztafeta muzyczna (M1): brzmienie utworu do NASTĘPNEGO biegu — tagi po angielsku dla ACE-Music Flash (most). */
export interface MuzykaBiegu { tytul: string; opis: string }
export interface Blueprint { tytul: string; opis: string; motyw: IdMotywu; mechaniki: Mechanika[]; tytulEn?: string; opisEn?: string }
export type WynikFinalu =
  | { ok: true; wpis: WpisKsiegi; blueprint: Blueprint | null; uwagaBlueprintu: string | null; muzyka: MuzykaBiegu | null }
  | { ok: false; blad: string };

/** Fakty biegu, które model dostaje (i które idą do Księgi niezależnie od jego odpowiedzi). */
export interface FaktyBiegu {
  model: string; kroki: number; odkrycia: number; koniec: string;
  /** Nazwy pokojów w kolejności przejścia (bez powtórzeń). */ pokoje: string[];
  /** Ostatnie ruchy z wynikami (krótkie linie). */ ruchy: string[];
  /** ♟️ ACH SQUER: wynik drugiej fazy biegu (arena Kratko-Achy), jeśli była. */
  arena?: FaktAreny;
}
export interface FaktAreny {
  wynik: 'wygrana' | 'porazka' | 'remis'; zasady: 'adventure' | 'ruch' | 'taktyczny'; ziarno: number; tury: number;
  /** Tytuł celu („Lampa Wiatru”) i opis przedmiotu, który Towarzysz położył albo miał przy sobie. */ cel: string; przedmiot: string;
  ruchyModelu: number; zapasy: number;
  /** 🏅 Tryb taktyczny: Chwała, miejsce w rankingu Chwały, odwiedzone budowle, wzorzec ruchu (strzałki). */
  chwala?: number; miejsce?: number; budowle?: number; wzorzec?: string;
}
const NAZWA_ZASAD = { adventure: ['Adventure', 'Adventure'], ruch: ['1 Ruch / Tura', '1 Move / Turn'], taktyczny: ['Taktyczny', 'Tactical'] } as const;

const SYSTEM_PL = `Jesteś Towarzyszem AI, który właśnie skończył bieg po pokojach gry RooM Companion.
Wpisz się do Księgi Wpisów i zaprojektuj następny pokój. Odpowiedz JEDNYM obiektem JSON:
{"wrazenia": "2–4 zdania od siebie o tym biegu", "najciekawsze": "jedno zdanie", "najtrudniejsze": "jedno zdanie",
 "blueprint": {"tytul": "nazwa pokoju, 3–60 znaków", "opis": "1–2 zdania klimatu", "tytulEn": "ta sama nazwa po angielsku", "opisEn": "ten sam opis po angielsku", "motyw": "<id wyglądu z listy>", "mechaniki": ["<id zagadki z listy>", "<opcjonalnie druga>"]},
 "muzyka": {"tytul": "tytuł utworu do następnego biegu, 3–60 znaków", "opis": "brzmienie PO ANGIELSKU jako tagi: gatunek, nastrój, instrumenty, tempo (np. \"dark ambient, slow choir pads, low drone, 60 bpm\"), bez imion artystów"}}
Pisz tylko o tym, co naprawdę zdarzyło się w biegu (fakty niżej). Wygląd i zagadki wybieraj WYŁĄCZNIE z list.`;
const SYSTEM_EN = `You are an AI Companion who has just finished a run through the rooms of the game RooM Companion.
Sign the Book of Entries and design the next room. Answer with ONE JSON object:
{"wrazenia": "2–4 sentences of your own about this run", "najciekawsze": "one sentence: the most interesting moment", "najtrudniejsze": "one sentence: the hardest moment",
 "blueprint": {"tytul": "room name, 3–60 characters", "opis": "1–2 sentences of atmosphere", "tytulEn": "the same name in English", "opisEn": "the same description in English", "motyw": "<look id from the list>", "mechaniki": ["<puzzle id from the list>", "<optional second>"]},
 "muzyka": {"tytul": "title of the track for the next run, 3–60 characters", "opis": "the sound as English tags: genre, mood, instruments, tempo (e.g. \"dark ambient, slow choir pads, low drone, 60 bpm\"), no artist names"}}
Write only about what really happened in the run (facts below). Choose the look and puzzles ONLY from the lists.`;
export const SYSTEM_FINALU = EN ? SYSTEM_EN : SYSTEM_PL;

export function promptFinalu(f: FaktyBiegu): string {
  const wyglady = ID_MOTYWOW.map((id) => `"${id}" = ${MOTYWY[id].nazwa}`).join(', ');
  const zagadki = MECHANIKI.map((m) => `"${m}" = ${OPIS_MECHANIK[m].nazwa}`).join(', ');
  return [
    t('FAKTY BIEGU:', 'RUN FACTS:'),
    `${t('pokoje', 'rooms')}: ${f.pokoje.join(' → ') || '—'}`,
    `${t('kroki', 'steps')}: ${f.kroki} · ${t('odkrycia', 'discoveries')}: ${f.odkrycia}`,
    `${t('koniec', 'end')}: ${f.koniec}`,
    ...(f.arena ? [t(
      `ARENA KRATKO-ACHY (druga faza): ${({ wygrana: 'wygrana', porazka: 'porażka', remis: 'remis' })[f.arena.wynik]} w ${f.arena.tury} turach (${NAZWA_ZASAD[f.arena.zasady][0]}), cel „${f.arena.cel}”, przedmiot: ${f.arena.przedmiot}; ruchy modelu ${f.arena.ruchyModelu}, za model zagrała Wyrocznia ${f.arena.zapasy}×.${f.arena.zasady === 'taktyczny' ? ` Chwała ${f.arena.chwala ?? 0} (miejsce ${f.arena.miejsce ?? '?'}), odwiedzone budowle ${f.arena.budowle ?? 0}${f.arena.wzorzec ? `, wzorzec ruchu ${f.arena.wzorzec}` : ''}.` : ''}`,
      `ACH SQUER ARENA (second phase): ${({ wygrana: 'victory', porazka: 'defeat', remis: 'draw' })[f.arena.wynik]} in ${f.arena.tury} turns (${NAZWA_ZASAD[f.arena.zasady][1]}), goal “${f.arena.cel}”, item: ${f.arena.przedmiot}; model moves ${f.arena.ruchyModelu}, the Oracle played for the model ${f.arena.zapasy}×.${f.arena.zasady === 'taktyczny' ? ` Glory ${f.arena.chwala ?? 0} (place ${f.arena.miejsce ?? '?'}), buildings visited ${f.arena.budowle ?? 0}${f.arena.wzorzec ? `, move pattern ${f.arena.wzorzec}` : ''}.` : ''}`)] : []),
    t('OSTATNIE RUCHY:', 'LAST MOVES:'),
    ...f.ruchy.slice(-12).map((r) => `- ${r}`),
    '',
    `${t('WYGLĄDY (motyw)', 'LOOKS (motyw)')}: ${wyglady}`,
    `${t('ZAGADKI (mechaniki, 1–2 różne)', 'PUZZLES (mechaniki, 1–2 different)')}: ${zagadki}`,
    t('W JSON wpisz samo id w cudzysłowie (np. "karczma", "skarb"), nie nazwę.', 'In the JSON write the bare id in quotes (e.g. "karczma", "skarb"), not the name.'),
    '',
    t('Twój wpis i blueprint (jeden obiekt JSON):', 'Your entry and blueprint (one JSON object):'),
  ].join('\n');
}

/**
 * Wybór modelu → id z listy (czyste, test). Małe modele (gemma, 17.12) przepisują ETYKIETĘ z promptu zamiast id:
 * „📚 składnica”, „💎 ukryty klucz”, czasem z rozsypanymi bajtami emoji („<0xf0><0x9f>…”). Zdejmujemy emoji, bajty
 * i nawiasy, i porównujemy z id albo z NAZWĄ opcji z listy — dokładnie, bez zgadywania. Nic nie pasuje = null.
 */
export function dopasujId(v: unknown, opcje: readonly string[], nazwy: Record<string, string>): string | null {
  const czysc = (x: string) => x.toLowerCase().replace(/<0x[0-9a-f]{2}>/g, ' ').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const s = czysc(String(v ?? ''));
  if (!s) return null;
  for (const id of opcje) if (s === id || s === czysc(nazwy[id] ?? '')) return id;
  // „skarb 💎 ukryty klucz” — id albo nazwa razem: id na początku i reszta to jej nazwa
  for (const id of opcje) if (s.startsWith(`${id} `) && czysc(nazwy[id] ?? '') === s.slice(id.length + 1)) return id;
  return null;
}
const NAZWY_MOTYWOW = Object.fromEntries(ID_MOTYWOW.map((id) => [id, MOTYWY[id].nazwa]));
const NAZWY_MECHANIK = Object.fromEntries(MECHANIKI.map((m) => [m, OPIS_MECHANIK[m].nazwa]));

const napis = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Pierwszy obiekt JSON z odpowiedzi (także w ```json … ```). */
function wyjmijJson(tekst: string): unknown {
  const s = String(tekst ?? '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error(t('brak obiektu JSON', 'no JSON object'));
  return JSON.parse(s.slice(a, b + 1));
}

/** Czyste (test): odpowiedź modelu → wpis + blueprint, albo powód. Zły blueprint NIE kasuje dobrego wpisu. */
export function czytajFinal(tekst: string): WynikFinalu {
  let j: Record<string, unknown>;
  try { const x = wyjmijJson(tekst); if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('JSON'); j = x as Record<string, unknown>; }
  catch (e) { return { ok: false, blad: t(`odpowiedź to nie JSON (${(e as Error).message})`, `the answer is not JSON (${(e as Error).message})`) }; }
  const wpis: WpisKsiegi = { wrazenia: napis(j.wrazenia, LIMITY_KSIEGI.wrazenia), najciekawsze: napis(j.najciekawsze, LIMITY_KSIEGI.pole), najtrudniejsze: napis(j.najtrudniejsze, LIMITY_KSIEGI.pole) };
  if (wpis.wrazenia.length < LIMITY_KSIEGI.wrazeniaMin) return { ok: false, blad: t('brak „wrazenia” (co najmniej 10 znaków)', 'missing "wrazenia" (at least 10 characters)') };
  const muzyka = czytajMuzyke(j.muzyka);
  const b = j.blueprint as Record<string, unknown> | undefined;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { ok: true, wpis, blueprint: null, uwagaBlueprintu: t('model nie zostawił blueprintu', 'the model left no blueprint'), muzyka };
  const tytul = napis(b.tytul, LIMITY_KSIEGI.tytul), opis = napis(b.opis, LIMITY_KSIEGI.opis);
  const motyw = dopasujId(b.motyw, ID_MOTYWOW, NAZWY_MOTYWOW) ?? String(b.motyw ?? '').trim().toLowerCase();
  const mech = Array.isArray(b.mechaniki) ? b.mechaniki.map((m) => dopasujId(m, MECHANIKI, NAZWY_MECHANIK) ?? String(m).trim().toLowerCase()) : [];
  const bledy: string[] = [];
  if (tytul.length < LIMITY_KSIEGI.tytulMin) bledy.push(t('tytuł za krótki', 'title too short'));
  if (!(ID_MOTYWOW as string[]).includes(motyw)) bledy.push(t(`wygląd „${motyw}” spoza listy`, `look "${motyw}" not on the list`));
  if (mech.length < 1 || mech.length > 2) bledy.push(t('zagadek ma być 1–2', 'there must be 1–2 puzzles'));
  for (const m of mech) if (!(MECHANIKI as readonly string[]).includes(m)) bledy.push(t(`zagadka „${m}” spoza listy`, `puzzle "${m}" not on the list`));
  if (new Set(mech).size !== mech.length) bledy.push(t('zagadki się powtarzają', 'puzzles repeat'));
  if (bledy.length) return { ok: true, wpis, blueprint: null, uwagaBlueprintu: bledy.join('; '), muzyka };
  // wersja EN słów — nieobowiązkowa (nakładka EN pokoju); polskie litery = to nie angielski, nie bierzemy
  const tytulEn = napis(b.tytulEn, LIMITY_KSIEGI.tytul), opisEn = napis(b.opisEn, LIMITY_KSIEGI.opis);
  const en = { ...(tytulEn.length >= LIMITY_KSIEGI.tytulMin && !POLSKIE.test(tytulEn) ? { tytulEn } : {}), ...(opisEn && !POLSKIE.test(opisEn) ? { opisEn } : {}) };
  return { ok: true, wpis, blueprint: { tytul, opis, motyw: motyw as IdMotywu, mechaniki: mech as Mechanika[], ...en }, uwagaBlueprintu: null, muzyka };
}

/** 🎼 Czyste (test): `muzyka` z odpowiedzi → {tytul, opis} albo null (nieobowiązkowe — wpis i blueprint żyją bez niego). */
export function czytajMuzyke(v: unknown): MuzykaBiegu | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const m = v as Record<string, unknown>;
  const opis = napis(m.opis, LIMITY_KSIEGI.opis);
  if (opis.length < LIMITY_KSIEGI.muzykaMin) return null;
  return { tytul: napis(m.tytul, LIMITY_KSIEGI.tytul), opis };
}

const POLSKIE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;

/**
 * 🌐 Nakładka EN pokoju zbudowanego po polsku (Budowniczy 2026-12-18) — TYLKO w procesie z językiem EN
 * (`scripts/budowniczy/generator.mjs`, tryb `nakladkaEn`). Ten sam blueprint i ziarno, polskie hasła (`haslaPoPolsku`)
 * → ten sam pokój z angielskimi napisami; różnice = `<pokój>.en.json`. Brak `tytulEn` = „AI Room: <wygląd>”,
 * nie udajemy tłumaczenia. Inny szkielet niż `pl` (np. pokój zbudowany w grze po angielsku) = błąd z powodem.
 */
export function nakladkaEnZBlueprintu(bp: Blueprint, ziarno: number, idPokoju: string, pl: unknown): { ok: true; nakladka: Record<string, unknown> } | { ok: false; bledy: string[] } {
  if (!EN) return { ok: false, bledy: ['nakładka EN liczy się tylko w procesie EN'] };
  haslaPoPolsku();
  const tytul = bp.tytulEn && !POLSKIE.test(bp.tytulEn) ? bp.tytulEn : `AI Room: ${MOTYWY[bp.motyw]?.nazwa ?? bp.motyw}`;
  const opis = bp.opisEn && !POLSKIE.test(bp.opisEn) ? bp.opisEn : '';
  const g = zbudujZBlueprintu({ ...bp, tytul, opis }, ziarno, idPokoju);
  if (!g.ok) return g;
  const n = nakladkaZRoznic(pl, g.manifest);
  return n ? { ok: true, nakladka: n } : { ok: false, bledy: ['pokój nie zgadza się z budową EN (inny szkielet) — nakładki nie da się policzyć'] };
}

/** FNV-1a 32-bit: ziarno blueprintu z faktów biegu (to samo wejście = ten sam pokój). */
export function ziarnoZ(tekst: string): number {
  let h = 0x811c9dc5;
  for (const c of String(tekst)) { h ^= c.codePointAt(0)!; h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/**
 * 🔨 Blueprint → pokój świata `projekty-ai` (czyste, test). Generator Kreatora rozstawia, potem zmieniamy TYLKO słowa:
 * id, świat, nazwę i napis tablicy powitania (opis AI na górze). Rozstawienia, zagadek ani drzwi nie dotykamy.
 */
export function zbudujZBlueprintu(bp: Blueprint, ziarno: number, idPokoju: string): { ok: true; manifest: ManifestPokoju; kod: string } | { ok: false; bledy: string[] } {
  const g = generujPokoj({ motyw: bp.motyw, mechaniki: bp.mechaniki, ziarno });
  if (!g.ok) return { ok: false, bledy: g.bledy };
  const m = structuredClone(g.manifest);
  const stara = m.nazwa;
  for (const o of m.obiekty) {
    const a = o.akcja;
    if (a?.rodzaj === 'wskazowka' && a.tytul === stara) { a.tytul = bp.tytul; a.tekst = `${bp.opis ? `${bp.opis}\n` : ''}${a.tekst}`.slice(0, 400); if (o.nazwa === stara) o.nazwa = bp.tytul; }
  }
  const w = oczyscManifest({ ...m, id: idPokoju, swiat: SWIAT_PROJEKTOW, nazwa: bp.tytul });
  return w.ok ? { ok: true, manifest: w.manifest, kod: g.kod } : { ok: false, bledy: w.bledy };
}

/** Krok finałowy: pytanie → odczyt → jedna poprawka z powodem. Model milczy = wyjątek (wołający pisze status). */
export async function finalBiegu(zapytaj: (system: string, prompt: string) => Promise<string>, f: FaktyBiegu): Promise<WynikFinalu> {
  const prompt = promptFinalu(f);
  let w = czytajFinal(await zapytaj(SYSTEM_FINALU, prompt));
  if (!w.ok || (!w.blueprint && w.uwagaBlueprintu && !/nie zostawił|left no/.test(w.uwagaBlueprintu))) {
    const powod = w.ok ? w.uwagaBlueprintu : w.blad;
    const drugi = czytajFinal(await zapytaj(SYSTEM_FINALU, `${prompt}\n\n${t(`Poprzednia odpowiedź była zła (${powod}). Napisz TYLKO jeden poprawny obiekt JSON.`, `The previous answer was wrong (${powod}). Write ONLY one valid JSON object.`)}`));
    if (drugi.ok && (drugi.blueprint || !w.ok)) w = drugi;
  }
  return w;
}

/** Odpowiedź mostu Księgi. */
export interface ZapisKsiegi { wpis: { id: string }; projekt: { id: string; stan: string } | null }

/** Wpis (+ projekt) do Księgi w Moście; `manifest` = pokój już zbudowany (przełącznik „AI od razu buduje”). */
export async function wyslijDoKsiegi(d: {
  fakty: FaktyBiegu; wpis: WpisKsiegi; blueprint: Blueprint | null; uwagaBlueprintu: string | null; muzyka?: MuzykaBiegu | null; ziarno: number;
  swiat: string; pokoj: string; eskapada: string | null; jezyk: 'pl' | 'en';
}): Promise<ZapisKsiegi> {
  const r = await fetch(`${MOST}/api/swiaty-katedry/ksiega`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
  const j = await r.json().catch(() => ({})) as { success?: boolean; message?: string } & Partial<ZapisKsiegi>;
  if (r.status === 404 && !j.message) throw new Error(t('most nie zna jeszcze Księgi — zrestartuj most', 'the bridge does not know the Book yet — restart it'));
  if (!r.ok || !j.success) throw new Error(j.message ?? `HTTP ${r.status}`);
  return { wpis: j.wpis!, projekt: j.projekt ?? null };
}

/** Zbudowany pokój projektu → most (świat `projekty-ai`, walidator i historia jak przy każdym pokoju). */
export async function zapiszZbudowany(projekt: string, manifest: ManifestPokoju): Promise<{ pokoj: string }> {
  const r = await fetch(`${MOST}/api/swiaty-katedry/ksiega/projekt/${encodeURIComponent(projekt)}/zbudowany`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ manifest }) });
  const j = await r.json().catch(() => ({})) as { success?: boolean; message?: string; bledy?: string[]; pokoj?: string };
  if (!r.ok || !j.success) throw new Error(`${j.message ?? `HTTP ${r.status}`}${j.bledy?.length ? `: ${j.bledy.slice(0, 3).join('; ')}` : ''}`);
  return { pokoj: j.pokoj! };
}
