/**
 * 🎵 Muzyka pokoju: jeden utwór z biblioteki Katedry w pętli. Przeglądarka nie pozwala grać przed pierwszym
 * gestem gracza, więc stan „czeka” jest prawdziwy, a nie usterką. M wycisza (zapamiętane w przeglądarce).
 */
import { zarejestruj } from './szynaDzwieku.ts';

const KLUCZ_CISZY = 'swiaty-katedry:cisza';

export type StanMuzyki = 'brak' | 'czeka' | 'gra' | 'cisza' | 'blad';

export interface Muzyka {
  stan(): StanMuzyki;
  przelaczCisze(): void;
  /** 🎧 Gra coś innego (Spotify, scena z YouTube): true = przycisz nasz utwór, false = wróć, jeśli grał. */
  ustap(tak: boolean): void;
}

export function utworzMuzyke(adres: string | null, glosnosc: number): Muzyka {
  if (!adres) return { stan: () => 'brak', przelaczCisze() {}, ustap() {} };
  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'none';
  audio.src = adres;
  audio.volume = 0;
  zarejestruj(audio);   // 🔊 muzyka pokoju trafia też do nagrania eskapady
  let stan: StanMuzyki = localStorage.getItem(KLUCZ_CISZY) === '1' ? 'cisza' : 'czeka';
  let wejscie: number | null = null;
  audio.addEventListener('error', () => { stan = 'blad'; });

  const wlacz = () => {
    if (stan !== 'czeka') return;
    audio.play().then(() => {
      stan = 'gra';
      // płynne wejście w 2 s
      const t0 = performance.now();
      if (wejscie) clearInterval(wejscie);
      wejscie = window.setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / 2000);
        audio.volume = glosnosc * k;
        if (k >= 1 && wejscie) { clearInterval(wejscie); wejscie = null; }
      }, 50);
    }, () => { /* gest się nie liczył (np. klawisz modyfikatora); spróbujemy przy następnym */ });
  };
  let ustapione = false;
  addEventListener('pointerdown', () => { if (!ustapione) wlacz(); });
  addEventListener('keydown', () => { if (!ustapione) wlacz(); });

  return {
    stan: () => stan,
    przelaczCisze() {
      if (stan === 'blad') return;
      if (stan === 'cisza') { localStorage.removeItem(KLUCZ_CISZY); stan = 'czeka'; wlacz(); }
      else { localStorage.setItem(KLUCZ_CISZY, '1'); audio.pause(); stan = 'cisza'; }
    },
    ustap(tak) {
      ustapione = tak;
      if (tak) audio.pause();
      else if (stan === 'gra') void audio.play().catch(() => { stan = 'czeka'; });
    },
  };
}
