// Okno stanu dla testów (puppeteer i przeglądarka czytają window.__gra). Nowe pola dopisuj TUTAJ.
export {};
declare global {
  interface Window {
    /** Tylko z ?test: n klatek po dt sekund, bez czekania na przeglądarkę. */
    __klatki?: (n: number, dt?: number) => { x: number; z: number };
    __gra: {
      /** `?znak=` z adresu (próba Stada Światów): most sprawdza, że zdjęcie robi ta gra z tym manifestem. */
      znak: string | null;
      stan: 'laduje' | 'gra' | 'blad';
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
      zasieg?: number;
      /** Prostokąty brył po wczytaniu (świat, metry). */
      elementy?: { id: string; stan: string; min: number[]; max: number[] }[];
    };
  }
}
