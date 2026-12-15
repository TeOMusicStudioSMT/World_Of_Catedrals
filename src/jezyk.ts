/**
 * 🌐 Język gry: PL (domyślnie) albo EN, zapamiętany w localStorage `room-companion:jezyk`.
 *
 * Słownik jest „na miejscu”: `t('Polski tekst', 'English text')` — oba teksty stoją obok siebie w kodzie, więc nie ma
 * kluczy do pilnowania, a brak tłumaczenia widać od razu. Zmiana języka przeładowuje stronę (nic nie trzeba przerysowywać).
 * `?jezyk=en` w adresie wybiera język na tę wizytę (testy, udostępniony link) bez zmiany zapisanego wyboru.
 */
export type Jezyk = 'pl' | 'en';

const KLUCZ = 'room-companion:jezyk';

function wybrany(): Jezyk {
  // testy w Node: ROOM_JEZYK=en (bez przeglądarki nie ma adresu ani localStorage)
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.ROOM_JEZYK;
  if (typeof location === 'undefined' && (env === 'pl' || env === 'en')) return env;
  const z = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('jezyk');
  if (z === 'pl' || z === 'en') return z;
  try {
    const s = typeof localStorage === 'undefined' ? null : localStorage.getItem(KLUCZ);
    if (s === 'pl' || s === 'en') return s;
  } catch { /* prywatne okno */ }
  return 'pl';
}

export const JEZYK: Jezyk = wybrany();
export const EN = JEZYK === 'en';

/** Tekst w bieżącym języku. */
export function t(pl: string, en: string): string {
  return EN ? en : pl;
}

/** Zapamiętuje wybór i przeładowuje stronę (bez `?jezyk=`, żeby zapisany wybór wygrał). */
export function ustawJezyk(j: Jezyk): void {
  try { localStorage.setItem(KLUCZ, j); } catch { /* prywatne okno — zostaje na tę wizytę */ }
  const u = new URL(location.href);
  u.searchParams.delete('jezyk');
  if (u.href === location.href) location.reload(); else location.href = u.href;
}

/** Liczebniki: „1 skarb / 2 skarby / 5 skarbów” po polsku, „1 treasure / 2 treasures” po angielsku. */
export function liczba(n: number, pl: [string, string, string], en: [string, string]): string {
  if (EN) return `${n} ${n === 1 ? en[0] : en[1]}`;
  const d = n % 10, s = n % 100;
  return `${n} ${n === 1 ? pl[0] : d >= 2 && d <= 4 && (s < 12 || s > 14) ? pl[1] : pl[2]}`;
}

if (typeof document !== 'undefined') document.documentElement.lang = JEZYK;
