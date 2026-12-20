// Okno stanu dla testów (puppeteer i przeglądarka czytają window.__gra). Nowe pola dopisuj TUTAJ.
export {};
declare global {
  interface Window {
    /** 🎼 muzyka meczu ACH SQUER (film zwycięstwa ją wstrzymuje) */
    __muzykaAch?: { wstrzymaj(tak: boolean): void };
    /** Tylko z ?test: n klatek po dt sekund, bez czekania na przeglądarkę. */
    __klatki?: (n: number, dt?: number) => { x: number; z: number };
    __gra: {
      /** `?znak=` z adresu (próba Stada Światów): most sprawdza, że zdjęcie robi ta gra z tym manifestem. */
      znak: string | null;
      stan: 'laduje' | 'gra' | 'blad' | 'start' | 'panel-ai' | 'wychodzi';
      swiat: string | null;
      pokoj: string | null;
      wersja: number | null;
      x: number;
      z: number;
      predkosc: number;
      blisko: string | null;
      dialog: string | null;
      skarby: { zebrane: number; wszystkie: number };
      bryly: { gotowe: number; wszystkie: number; bledy: string[] };
      muzyka: string;
      komunikat: string | null;
      bledy: string[];
      /** 🐾 ciało Towarzysza AI (id stworka) i 🔎 obiekt oglądany z bliska. */
      cialo?: string;
      ogledziny?: string | null;
      /** 📖 `ksiega-solo` = wejście z Księgi teostory.studio (tylko ten pokój, jako człowiek) */
      tryb?: 'ksiega-solo' | null;
      /** 🌙 bieg Towarzysza dla mostu (Nocny Bieg): kroki, koniec, Księga, wysłane odcinki */
      bieg?: { kroki: number; limit: number; koniec: string; final: string | null; nagrywa: boolean; samodzielny: boolean; odcinki: string[]; bledyOdcinkow: { pokoj: string; tekst: string }[]; status: string; pauza: boolean };
      zasieg?: number;
      /** 🗝️ Odkrycia gracza w tym świecie (flagi escape roomu) i otwarta karta wskazówki/zagadki (id obiektu). */
      flagi?: string[];
      karta?: string | null;
      /** 🎬 grająca scena (id filmu) i 🎧 stan odtwarzacza Spotify. */
      film?: string | null;
      spotify?: 'brak' | 'zwiniety' | 'otwarty';
      /** Tylko z ?test: odpowiedź w otwartej zagadce (true/false; null = żadna zagadka nie czeka). */
      odpowiedz?: (tekst: string) => boolean | null;
      /** Tylko z ?test: ustaw tarcze i wyznacz kurs w otwartej karcie astrolabium (null = żadna karta kursu). */
      kurs?: (ustawienia?: number[]) => { dobrze: boolean; trafione: number } | null;
      wiazki?: () => string[];
      warz?: (skladniki?: number[]) => { dobrze: boolean; trafione: number } | null;
      znicze?: () => Record<string, number>;
      brama?: (i: number) => string | null;
      paszport?: () => unknown;
      grajPokoj?: (p: import('./silnik/manifest.ts').ManifestPokoju) => Promise<void>;
      stworz?: (slowo: string) => Promise<unknown>;
      slowo?: () => string | null;
      /** Tylko z ?test: podejdź do rzeczy jak po kliknięciu (akcja w zasięgu) / zamknij kartę. */
      podejdz?: (id: string) => boolean;
      zamknijKarte?: () => void;
      idzNa?: (x: number, z: number) => void;
      /** Prostokąty brył po wczytaniu (świat, metry). */
      elementy?: { id: string; stan: string; min: number[]; max: number[] }[];
    };
  }
}
