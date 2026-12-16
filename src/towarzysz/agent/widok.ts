/**
 * 👁️ Widok Towarzysza (RooM Companion Faza 2a): to, co gracz widzi na ekranie i co już przeczytał — nic więcej.
 * Bez odpowiedzi zagadek, dobrych położeń, kolejności kul i receptur. Ten sam kształt daje symulator w Node
 * i świat gry w przeglądarce; `opiszWidok` robi z niego krótki tekst dla modelu.
 */
import { nazwaRuchu, type NazwaRuchu } from './ruchy.ts';
import { EN, t } from '../../jezyk.ts';
import type { Akcja } from '../../silnik/manifest.ts';

/** Co zrobi „użyj” — jak podpowiedź [E] w grze. */
export const CZASOWNIK: Record<Akcja['rodzaj'], string> = EN ? {
  dialog: 'Talk', opis: 'Examine', wskazowka: 'Read', zagadka: 'Solve', pokretlo: 'Turn', kurs: 'Plot course',
  receptura: 'Brew', znicz: 'Light', brama: 'Enter', stworz_ze_slowa: 'Speak a word', kreator: 'Create room', sklep_pokojow: 'Browse rooms', przejscie: 'Go through',
} : {
  dialog: 'Porozmawiaj', opis: 'Obejrzyj', wskazowka: 'Przeczytaj', zagadka: 'Rozwiąż', pokretlo: 'Obróć', kurs: 'Wyznacz kurs',
  receptura: 'Warz', znicz: 'Zapal', brama: 'Wejdź', stworz_ze_slowa: 'Wypowiedz słowo', kreator: 'Stwórz pokój', sklep_pokojow: 'Przejrzyj pokoje', przejscie: 'Przejdź',
};

/** Czasownik skarbu i stany rzeczy — te same napisy czyta Wyrocznia. */
export const ZABIERZ = t('Zabierz', 'Take');
export const STAN = {
  rozwiazana: t('rozwiązana', 'solved'), plonie: t('płonie', 'burning'), zgaszona: t('zgaszona', 'unlit'), przeczytana: t('przeczytana', 'read'),
  patrzy: (p: string) => t(`patrzy: ${p}`, `faces: ${p}`),
} as const;

/** Co gracz WIDZI przy rzeczy (bez dobrych odpowiedzi): rozwiązana, położenie pokrętła, płonąca kula, przeczytany tekst. */
export function stanRzeczy(a: Akcja, s: { ma(f: string): boolean; polozenie(): number; plonie(): number; przeczytana: boolean }): string | undefined {
  if ((a.rodzaj === 'zagadka' || a.rodzaj === 'kurs' || a.rodzaj === 'receptura') && a.daje && s.ma(a.daje)) return STAN.rozwiazana;
  if (a.rodzaj === 'pokretlo') return STAN.patrzy(a.pozycje[s.polozenie()]);
  if (a.rodzaj === 'znicz') return s.plonie() >= a.kolejnosc ? STAN.plonie : STAN.zgaszona;
  if ((a.rodzaj === 'wskazowka' || a.rodzaj === 'opis' || a.rodzaj === 'dialog') && s.przeczytana) return STAN.przeczytana;
  return undefined;
}

/** Ruchy, które mają sens przy danym oknie. */
export function ruchyDla(okno: OknoWidoku | null): NazwaRuchu[] {
  const ruchy: NazwaRuchu[] = ['uzyj', 'podejdz', 'idz'];
  if (okno?.rodzaj === 'zagadka' && !okno.rozwiazana) ruchy.push('odpowiedz', ...(okno.maPodpowiedz && !okno.podpowiedz ? ['podpowiedz' as const] : []));
  if (okno?.rodzaj === 'kurs' && !okno.rozwiazana) ruchy.push('ustaw_tarcze');
  if (okno?.rodzaj === 'receptura' && !okno.rozwiazana) ruchy.push('warz');
  if ((okno?.rodzaj === 'dialog' && okno.opcje.length) || okno?.rodzaj === 'brama') ruchy.push('wybierz');
  ruchy.push('zanotuj');
  if (okno) ruchy.push('zamknij');
  return ruchy;
}

export interface RzeczWidoku {
  id: string;
  nazwa: string;
  /** Co zrobi „użyj”, jak podpowiedź [E] w grze: „Rozwiąż”, „Przejdź”, „Zabierz”… */
  czasownik: string;
  /** Zamknięta: gracz widzi 🔒, zanim spróbuje. */
  zamknieta?: boolean;
  /** Gdzie stoi: „pod ścianą wschodnią”, „w kącie płn.-zach.”. */
  gdzie?: string;
  /** Co już widać: „rozwiązana”, „płonie”, „patrzy: Północ”, „przeczytana”. */
  stan?: string;
}

export type OknoWidoku =
  | { rodzaj: 'wskazowka'; id: string; tytul: string; tekst: string; obraz: boolean }
  | { rodzaj: 'zagadka'; id: string; pytanie: string; rozwiazana: boolean; wynik: string; podpowiedz: string | null; maPodpowiedz: boolean }
  | { rodzaj: 'kurs'; id: string; tarcze: { nazwa: string; pozycje: string[]; ustawienie: number }[]; rozwiazana: boolean; wynik: string }
  | { rodzaj: 'receptura'; id: string; skladniki: string[]; ile: number; rozwiazana: boolean; wynik: string }
  | { rodzaj: 'dialog'; id: string; kto: string; tekst: string; opcje: string[] }
  | { rodzaj: 'brama'; id: string; tytul: string; cele: string[]; wynik: string };

export interface Widok {
  swiat: string;
  pokoj: string;
  nazwa: string;
  rzeczy: RzeczWidoku[];
  okno: OknoWidoku | null;
  /** Rzeczy bez akcji, które mają nazwę (beczka, regał): tylko `podejdz` — kryjówki skarbów odwołują się do nich. */
  otoczenie: { id: string; nazwa: string; gdzie: string }[];
  /** Podpowiedź ukrytego skarbu w zasięgu szeptu. */
  szept: string | null;
  /** Wskazówki i opisy przeczytane w tym biegu (najnowsze na końcu). */
  przeczytane: { id: string; tekst: string }[];
  notatki: string[];
  odkrycia: number;
  /** Gdzie stoi Towarzysz. */
  gdzie?: string;
  /** Ruchy, które teraz mają sens (reszta i tak przejdzie przez `wykonaj`, ale dostanie odmowę). */
  ruchy: NazwaRuchu[];
}

export interface SwiatAgenta {
  widok(): Widok;
  wykonaj(r: import('./ruchy.ts').Ruch): import('./ruchy.ts').WynikRuchu | Promise<import('./ruchy.ts').WynikRuchu>;
}

const cytat = (s: string, max = 400) => (EN ? `“${s.length > max ? `${s.slice(0, max - 1)}…` : s}”` : `„${s.length > max ? `${s.slice(0, max - 1)}…` : s}”`);
const ponumeruj = (l: string[]) => l.map((x, i) => `${i + 1}. ${x}`).join(' · ');

function opiszOkno(o: OknoWidoku): string {
  switch (o.rodzaj) {
    case 'wskazowka': return `📜 ${o.tytul || t('Wskazówka', 'Clue')}: ${cytat(o.tekst)}${o.obraz ? t(' (jest też obraz, którego nie widzisz)', ' (there is also a picture you cannot see)') : ''}`;
    case 'zagadka': return `🧩 ${t('Zagadka', 'Puzzle')}: ${cytat(o.pytanie)}${o.rozwiazana ? ` — ${o.wynik}` : `${o.wynik ? ` — ${t('ostatnio', 'last')}: ${o.wynik}` : ''}${o.podpowiedz ? ` · 💡 ${o.podpowiedz}` : o.maPodpowiedz ? t(' · (jest podpowiedź)', ' · (a hint is available)') : ''}`}`;
    case 'kurs': return `🧭 ${t('Astrolabium', 'Astrolabe')}: ${o.tarcze.map((d, i) => t(`tarcza ${i + 1} „${d.nazwa}” [${ponumeruj(d.pozycje)}] teraz: ${d.pozycje[d.ustawienie]}`, `dial ${i + 1} “${d.nazwa}” [${ponumeruj(d.pozycje)}] now: ${d.pozycje[d.ustawienie]}`)).join('; ')}${o.wynik ? ` — ${o.wynik}` : ''}`;
    case 'receptura': return `⚗️ ${t(`Kociołek: wrzuć ${o.ile} składników po kolei z`, `Cauldron: add ${o.ile} ingredients in order from`)}: ${ponumeruj(o.skladniki)}${o.wynik ? ` — ${o.wynik}` : ''}`;
    case 'dialog': return `💬 ${o.kto}: ${cytat(o.tekst)}${o.opcje.length ? ` — ${t('opcje', 'options')}: ${ponumeruj(o.opcje)}` : ''}`;
    case 'brama': return `🌀 ${o.tytul}: ${t('cele', 'destinations')}: ${ponumeruj(o.cele)}${o.wynik ? ` — ${o.wynik}` : ''}`;
  }
}

/** 📝 Tekst dla modelu: krótki, stały układ, bez identyfikatorów, których agent nie może użyć. */
export function opiszWidok(w: Widok, o: { krok?: number; z?: number; ostatnio?: string[] } = {}): string {
  const linie = [t(`POKÓJ: ${w.nazwa}${w.gdzie ? ` · stoisz ${w.gdzie}` : ''} · odkrycia: ${w.odkrycia}${o.krok !== undefined ? ` · krok ${o.krok}${o.z ? `/${o.z}` : ''}` : ''}`,
    `ROOM: ${w.nazwa}${w.gdzie ? ` · you stand ${w.gdzie}` : ''} · discoveries: ${w.odkrycia}${o.krok !== undefined ? ` · step ${o.krok}${o.z ? `/${o.z}` : ''}` : ''}`)];
  if (w.okno) linie.push(`${t('OKNO', 'WINDOW')}: ${opiszOkno(w.okno)}`);
  linie.push(t('WIDZISZ ([id] nazwa — co zrobi „uzyj”):', 'YOU SEE ([id] name — what “use” does):'), ...(w.rzeczy.length ? w.rzeczy.map((r) => `- [${r.id}] ${r.nazwa} — ${r.zamknieta ? '🔒 ' : ''}${r.czasownik}${r.gdzie || r.stan ? ` (${[r.gdzie, r.stan].filter(Boolean).join(', ')})` : ''}`) : [t('- nic, z czym da się coś zrobić', '- nothing you can do anything with')]));
  if (w.otoczenie.length) linie.push(`${t('OTOCZENIE (tylko podejdz)', 'SURROUNDINGS (approach only)')}: ${w.otoczenie.map((r) => `[${r.id}] ${r.nazwa} (${r.gdzie})`).join(' · ')}`);
  if (w.szept) linie.push(`${t('SZEPT', 'WHISPER')}: ${cytat(w.szept, 200)}`);
  if (w.przeczytane.length) linie.push(t('PRZECZYTANE:', 'READ SO FAR:'), ...w.przeczytane.slice(-8).map((p) => `- ${p.id}: ${cytat(p.tekst, 300)}`));
  if (o.ostatnio?.length) linie.push(t('OSTATNIO:', 'RECENTLY:'), ...o.ostatnio.map((l) => `- ${l}`));
  if (w.notatki.length) linie.push(t('NOTATKI:', 'NOTES:'), ...w.notatki.slice(-10).map((n) => `- ${n}`));
  linie.push(`${t('RUCHY', 'MOVES')}: ${w.ruchy.map(nazwaRuchu).join(', ')}`);
  return linie.join('\n');
}
