/**
 * 🗝️ Flagi escape roomu: co gracz już odkrył (wskazówka obejrzana, zagadka rozwiązana, klucz podniesiony).
 * Żyją w ŚWIECIE, nie w pokoju — łańcuch idzie przez pokoje. Pamięta je przeglądarka (`swiaty-katedry:flagi:<swiat>`),
 * jak skarby. „Zacznij od nowa” czyści flagi i skarby świata.
 */
import { kluczSkarbow } from './skarby.ts';
import { kluczPokretel } from './pokretla.ts';
import { kluczFilmow } from './media.ts';

const klucz = (swiat: string) => `swiaty-katedry:flagi:${swiat}`;

export interface Flagi {
  ma(f: string): boolean;
  /** Puste / brak warunków = otwarte. */
  spelnia(wymaga: string[] | undefined): boolean;
  /** true = nowa flaga (pierwszy raz). */
  daj(f: string | undefined): boolean;
  /** Pokrętło obrócone z dobrego położenia oddaje flagę. true = była. */
  zabierz(f: string | undefined): boolean;
  lista(): string[];
}

export function utworzFlagi(swiat: string): Flagi {
  const zbior = new Set<string>();
  try {
    const l: unknown = JSON.parse(localStorage.getItem(klucz(swiat)) ?? '[]');
    if (Array.isArray(l)) for (const x of l) if (typeof x === 'string') zbior.add(x);
  } catch { /* zaczynamy od zera */ }
  return {
    ma: (f) => zbior.has(f),
    spelnia: (wymaga) => (wymaga ?? []).every((f) => zbior.has(f)),
    daj(f) {
      if (!f || zbior.has(f)) return false;
      zbior.add(f);
      localStorage.setItem(klucz(swiat), JSON.stringify([...zbior]));
      return true;
    },
    zabierz(f) {
      if (!f || !zbior.delete(f)) return false;
      localStorage.setItem(klucz(swiat), JSON.stringify([...zbior]));
      return true;
    },
    lista: () => [...zbior],
  };
}

/** Świat od początku: bez flag, zebranych skarbów, ustawionych pokręteł i obejrzanych scen. */
export function zacznijOdNowa(swiat: string) {
  localStorage.removeItem(klucz(swiat));
  localStorage.removeItem(kluczSkarbow(swiat));
  localStorage.removeItem(kluczPokretel(swiat));
  localStorage.removeItem(kluczFilmow(swiat));   // 🎬 obejrzane sceny też od nowa
}
