/**
 * 🎵 Muzyka pokoju: jeden utwór z biblioteki Katedry w pętli. Gdy na Drzewie Katedry Radio Latarni jest połączone z tą grą,
 * najpierw grają utwory dnia, potem utwór pokoju i od nowa. Przejście do innego pokoju nie zaczyna radia od początku. Przeglądarka nie pozwala grać przed pierwszym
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
  /** 🌙 Bez gestu gracza (Nocny Bieg: przeglądarka mostu ma `--autoplay-policy=no-user-gesture-required`). */
  zagrajBezGestu(): void;
}

/** 📻 `muzyka/radio/radio.json` kładzie most Katedry (services/DrzewoKatedry.js). Zły wpis odpada — czyste (test). */
export function zRadia(j: unknown): string[] {
  const l = (j as { utwory?: unknown } | null)?.utwory;
  return (Array.isArray(l) ? l : []).map((u) => String(u?.plik)).filter((p) => /^[a-z0-9][a-z0-9-]{0,80}\.mp3$/.test(p)).slice(0, 12).map((p) => `muzyka/radio/${p}`);
}
export async function wczytajRadio(): Promise<string[]> {
  try { const r = await fetch('muzyka/radio/radio.json', { cache: 'no-cache' }); if (r.ok) return zRadia(await r.json()); } catch { /* bez radia gra utwór pokoju */ }
  return [];
}
const KLUCZ_RADIA = 'swiaty-katedry:radio';

export function utworzMuzyke(adres: string | null, glosnosc: number, radio: string[] = []): Muzyka {
  if (!adres) return { stan: () => 'brak', przelaczCisze() {}, ustap() {}, zagrajBezGestu() {} };
  const audio = new Audio();
  const kolejka = [...radio, adres];
  let nr = 0, pudla = 0;
  audio.loop = kolejka.length === 1;
  audio.preload = 'none';
  if (radio.length) {
    let od = 0;
    try { const z = JSON.parse(sessionStorage.getItem(KLUCZ_RADIA) ?? 'null'); nr = Math.max(0, radio.indexOf(z?.adres)); if (radio[nr] === z?.adres) od = Number(z.czas) || 0; } catch { /* zaczynamy od najnowszego */ }
    if (od > 0) audio.addEventListener('loadedmetadata', () => { if (od < audio.duration - 5) audio.currentTime = od; }, { once: true });
    addEventListener('pagehide', () => { try { if (audio.currentTime > 0) sessionStorage.setItem(KLUCZ_RADIA, JSON.stringify({ adres: kolejka[nr], czas: audio.currentTime })); } catch { /* bez pamięci */ } });
  }
  const nastepny = () => { nr = (nr + 1) % kolejka.length; audio.src = kolejka[nr]; if (stan === 'gra' && !ustapione) void audio.play().catch((e: Error) => { if (e.name === 'NotAllowedError') stan = 'czeka'; }); };   // zły plik obsłuży `error`
  audio.addEventListener('ended', nastepny);
  audio.addEventListener('playing', () => { pudla = 0; });
  audio.src = kolejka[nr];
  audio.volume = 0;
  zarejestruj(audio);   // 🔊 muzyka pokoju trafia też do nagrania eskapady
  let stan: StanMuzyki = localStorage.getItem(KLUCZ_CISZY) === '1' ? 'cisza' : 'czeka';
  let wejscie: number | null = null, ustapione = false;
  audio.addEventListener('error', () => { if (++pudla < kolejka.length) nastepny(); else stan = 'blad'; });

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
  addEventListener('pointerdown', () => { if (!ustapione) wlacz(); });
  addEventListener('keydown', () => { if (!ustapione) wlacz(); });

  return {
    stan: () => stan,
    przelaczCisze() {
      if (stan === 'blad') return;
      if (stan === 'cisza') { localStorage.removeItem(KLUCZ_CISZY); stan = 'czeka'; wlacz(); }
      else { localStorage.setItem(KLUCZ_CISZY, '1'); audio.pause(); stan = 'cisza'; }
    },
    // 🔇 2026-12-19 (Suweren: „nagrała się bez dźwięku”): w Nocnym Biegu nikt nie klika, więc utwór stał w „czeka” przez
    // cały bieg i pełne nagranie wychodziło ciche. Przeglądarka biegu pozwala grać bez gestu — próbujemy od razu.
    zagrajBezGestu() { if (!ustapione) wlacz(); },
    ustap(tak) {
      ustapione = tak;
      if (tak) audio.pause();
      else if (stan === 'gra') void audio.play().catch(() => { stan = 'czeka'; });
    },
  };
}
