/**
 * 👁️ Widok Towarzysza (RooM Companion Faza 2a): to, co gracz widzi na ekranie i co już przeczytał — nic więcej.
 * Bez odpowiedzi zagadek, dobrych położeń, kolejności kul i receptur. Ten sam kształt daje symulator w Node
 * i świat gry w przeglądarce; `opiszWidok` robi z niego krótki tekst dla modelu.
 */
import type { NazwaRuchu } from './ruchy.ts';
import type { Akcja } from '../../silnik/manifest.ts';

/** Co zrobi „użyj” — jak podpowiedź [E] w grze. */
export const CZASOWNIK: Record<Akcja['rodzaj'], string> = {
  dialog: 'Porozmawiaj', opis: 'Obejrzyj', wskazowka: 'Przeczytaj', zagadka: 'Rozwiąż', pokretlo: 'Obróć', kurs: 'Wyznacz kurs',
  receptura: 'Warz', znicz: 'Zapal', brama: 'Wejdź', stworz_ze_slowa: 'Wypowiedz słowo', kreator: 'Stwórz pokój', przejscie: 'Przejdź',
};

/** Co gracz WIDZI przy rzeczy (bez dobrych odpowiedzi): rozwiązana, położenie pokrętła, płonąca kula, przeczytany tekst. */
export function stanRzeczy(a: Akcja, s: { ma(f: string): boolean; polozenie(): number; plonie(): number; przeczytana: boolean }): string | undefined {
  if ((a.rodzaj === 'zagadka' || a.rodzaj === 'kurs' || a.rodzaj === 'receptura') && a.daje && s.ma(a.daje)) return 'rozwiązana';
  if (a.rodzaj === 'pokretlo') return `patrzy: ${a.pozycje[s.polozenie()]}`;
  if (a.rodzaj === 'znicz') return s.plonie() >= a.kolejnosc ? 'płonie' : 'zgaszona';
  if ((a.rodzaj === 'wskazowka' || a.rodzaj === 'opis' || a.rodzaj === 'dialog') && s.przeczytana) return 'przeczytana';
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

const cytat = (t: string, max = 400) => `„${t.length > max ? `${t.slice(0, max - 1)}…` : t}”`;
const ponumeruj = (l: string[]) => l.map((x, i) => `${i + 1}. ${x}`).join(' · ');

function opiszOkno(o: OknoWidoku): string {
  switch (o.rodzaj) {
    case 'wskazowka': return `📜 ${o.tytul || 'Wskazówka'}: ${cytat(o.tekst)}${o.obraz ? ' (jest też obraz, którego nie widzisz)' : ''}`;
    case 'zagadka': return `🧩 Zagadka: ${cytat(o.pytanie)}${o.rozwiazana ? ` — ${o.wynik}` : `${o.wynik ? ` — ostatnio: ${o.wynik}` : ''}${o.podpowiedz ? ` · 💡 ${o.podpowiedz}` : o.maPodpowiedz ? ' · (jest podpowiedź)' : ''}`}`;
    case 'kurs': return `🧭 Astrolabium: ${o.tarcze.map((t, i) => `tarcza ${i + 1} „${t.nazwa}” [${ponumeruj(t.pozycje)}] teraz: ${t.pozycje[t.ustawienie]}`).join('; ')}${o.wynik ? ` — ${o.wynik}` : ''}`;
    case 'receptura': return `⚗️ Kociołek: wrzuć ${o.ile} składników po kolei z: ${ponumeruj(o.skladniki)}${o.wynik ? ` — ${o.wynik}` : ''}`;
    case 'dialog': return `💬 ${o.kto}: ${cytat(o.tekst)}${o.opcje.length ? ` — opcje: ${ponumeruj(o.opcje)}` : ''}`;
    case 'brama': return `🌀 ${o.tytul}: cele: ${ponumeruj(o.cele)}${o.wynik ? ` — ${o.wynik}` : ''}`;
  }
}

/** 📝 Tekst dla modelu: krótki, stały układ, bez identyfikatorów, których agent nie może użyć. */
export function opiszWidok(w: Widok, o: { krok?: number; z?: number; ostatnio?: string[] } = {}): string {
  const linie = [`POKÓJ: ${w.nazwa}${w.gdzie ? ` · stoisz ${w.gdzie}` : ''} · odkrycia: ${w.odkrycia}${o.krok !== undefined ? ` · krok ${o.krok}${o.z ? `/${o.z}` : ''}` : ''}`];
  if (w.okno) linie.push(`OKNO: ${opiszOkno(w.okno)}`);
  linie.push('WIDZISZ ([id] nazwa — co zrobi „uzyj”):', ...(w.rzeczy.length ? w.rzeczy.map((r) => `- [${r.id}] ${r.nazwa} — ${r.zamknieta ? '🔒 ' : ''}${r.czasownik}${r.gdzie || r.stan ? ` (${[r.gdzie, r.stan].filter(Boolean).join(', ')})` : ''}`) : ['- nic, z czym da się coś zrobić']));
  if (w.otoczenie.length) linie.push(`OTOCZENIE (tylko podejdz): ${w.otoczenie.map((r) => `[${r.id}] ${r.nazwa} (${r.gdzie})`).join(' · ')}`);
  if (w.szept) linie.push(`SZEPT: ${cytat(w.szept, 200)}`);
  if (w.przeczytane.length) linie.push('PRZECZYTANE:', ...w.przeczytane.slice(-8).map((p) => `- ${p.id}: ${cytat(p.tekst, 300)}`));
  if (o.ostatnio?.length) linie.push('OSTATNIO:', ...o.ostatnio.map((l) => `- ${l}`));
  if (w.notatki.length) linie.push('NOTATKI:', ...w.notatki.slice(-10).map((n) => `- ${n}`));
  linie.push(`RUCHY: ${w.ruchy.join(', ')}`);
  return linie.join('\n');
}
