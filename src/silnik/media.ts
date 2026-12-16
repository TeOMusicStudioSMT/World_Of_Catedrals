/**
 * 🎧 Spotify i 🎬 sceny z YouTube — dodatki multimedialne pokoju (pola `spotify` i `filmy` manifestu).
 *
 * Nic obcego nie ładuje się samo: odtwarzacz Spotify wstaje dopiero po kliknięciu 🎧, a scena dopiero, gdy ruszy.
 * Adresy osadzeń składamy tu z kanonicznych postaci, które przepuścił walidator (open.spotify.com/<rodzaj>/<id>,
 * 11-znakowe ID filmu) — do iframe nie trafi żaden adres wprost z manifestu. Filmy idą z youtube-nocookie.com.
 *
 * Scena rusza raz na świat: przy wejściu do pokoju (`gdy: "wejscie"`) albo gdy gracz ma flagę `gdy` (także zdobytą
 * wcześniej, a sceny jeszcze nie widział). Obejrzane sceny pamięta przeglądarka; „↺ Od nowa” je zapomina.
 */
import { t } from '../jezyk.ts';
import type { Film } from './manifest.ts';
import type { Muzyka } from './muzyka.ts';
import { zarejestruj } from './szynaDzwieku.ts';

export const kluczFilmow = (swiat: string) => `swiaty-katedry:filmy:${swiat}`;

const SPOTIFY = /^https:\/\/open\.spotify\.com\/(track|album|playlist)\/([A-Za-z0-9]{22})$/;
const YT = /^[A-Za-z0-9_-]{11}$/;

/** Kanoniczny link Spotify → adres osadzenia i wysokość odtwarzacza; null = nie nasz link. */
export function osadzenieSpotify(link: string): { adres: string; wysokosc: number } | null {
  const r = link.match(SPOTIFY);
  return r ? { adres: `https://open.spotify.com/embed/${r[1]}/${r[2]}?theme=0`, wysokosc: r[1] === 'track' ? 80 : 152 } : null;
}

/** Klip z lekkiego katalogu: katalog:filmy/<nazwa>.mp4 → katalog/filmy/<nazwa>.mp4 (obok gry). */
export const adresKlipu = (plik: string) => /^katalog:filmy\/[a-z0-9][a-z0-9-]{0,40}\.mp4$/.test(plik) ? plik.replace(/^katalog:/, 'katalog/') : null;
export const osadzenieFilmu = (yt: string) => YT.test(yt) ? `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0&playsinline=1` : null;

export interface Spotify { otwarty(): boolean; stan(): 'brak' | 'zwiniety' | 'otwarty' }

/** 🎧 Przycisk w rogu HUD-u; pierwszy klik wczytuje odtwarzacz, następne go zwijają i rozwijają (gra dalej po zwinięciu). */
export function utworzSpotify(przycisk: HTMLElement, ramka: HTMLElement, link: string | undefined, muzyka: Muzyka): Spotify {
  const o = link ? osadzenieSpotify(link) : null;
  przycisk.hidden = !o;
  if (!o) return { otwarty: () => false, stan: () => 'brak' };
  let otwarty = false;
  const pokaz = (tak: boolean) => {
    otwarty = tak;
    if (tak && !ramka.firstChild) {
      const f = document.createElement('iframe');
      f.src = o.adres;
      f.height = String(o.wysokosc);
      f.title = t('Muzyka pokoju na Spotify', 'Room music on Spotify');
      f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      ramka.append(f);
    }
    ramka.hidden = !tak;
    przycisk.classList.toggle('wlaczony', tak);
    przycisk.title = tak ? t('Zwiń odtwarzacz Spotify', 'Collapse the Spotify player') : t('Muzyka na Spotify', 'Music on Spotify');
    // nasz utwór milknie, gdy odtwarzacz jest wczytany — inaczej grałyby dwa naraz
    muzyka.ustap(!!ramka.firstChild);
  };
  przycisk.addEventListener('click', () => pokaz(!otwarty));
  return { otwarty: () => otwarty, stan: () => !ramka.firstChild ? 'zwiniety' : otwarty ? 'otwarty' : 'zwiniety' };
}

export interface Filmy {
  /** Puszcza pierwszą nieobejrzaną scenę, której warunek jest spełniony. */
  sprawdz(): void;
  /** Puszcza scenę od razu, także obejrzaną („▶ Film” w menu). */
  odtworz(id: string): void;
  /** Scena przed akcją obiektu: true = gra (a `akcja` ruszy po niej); false = rób akcję od razu. */
  przed(obiekt: string, akcja: () => void): boolean;
  otwarty(): string | null;
  zamknij(): void;
}

/**
 * 🎬 Jedna nakładka na wszystkie sceny: duża ramka 16:9, „⏭ Pomiń / Wróć do gry” i Esc. Źródło to film z YouTube
 * (iframe youtube-nocookie) albo klip z lekkiego katalogu gry (natywne <video>, kończy się sam). Zamknięcie usuwa
 * odtwarzacz i odpala `po` — np. okno Ołtarza Słowa albo Bramę Wymiarów, przed którymi scena stała.
 * Przeglądarka nie puści dźwięku bez gestu gracza: wtedy klip gra wyciszony z przyciskiem „🔊 Włącz dźwięk”.
 */
export function utworzFilmy(el: HTMLElement, filmy: Film[], swiat: string, ma: (flaga: string) => boolean, muzyka: Muzyka, wlaczone: boolean): Filmy {
  const klucz = kluczFilmow(swiat);
  const obejrzane = new Set<string>();
  try { const l: unknown = JSON.parse(localStorage.getItem(klucz) ?? '[]'); if (Array.isArray(l)) for (const x of l) if (typeof x === 'string') obejrzane.add(x); } catch { /* od zera */ }
  let biezacy: string | null = null;
  let po: (() => void) | null = null;

  const zamknij = () => {
    if (!biezacy) return;
    biezacy = null;
    el.querySelector('video')?.pause();
    el.hidden = true;
    el.innerHTML = '';
    muzyka.ustap(false);
    const dalej = po;
    po = null;
    if (dalej) dalej(); else sprawdz();   // akcja, przed którą stała scena — albo następna scena, jeśli czeka
  };
  const przycisk = (napis: string, klasa: string, akcja: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = klasa;
    b.textContent = napis;
    b.addEventListener('click', akcja);
    return b;
  };
  const pokaz = (f: Film, potem: (() => void) | null = null): boolean => {
    const adres = f.yt ? osadzenieFilmu(f.yt) : f.plik ? adresKlipu(f.plik) : null;
    if (!adres) return false;
    biezacy = f.id;
    po = potem;
    obejrzane.add(f.id);
    localStorage.setItem(klucz, JSON.stringify([...obejrzane]));
    muzyka.ustap(true);
    el.innerHTML = '';
    if (f.tytul) { const t = document.createElement('b'); t.textContent = `🎬 ${f.tytul}`; el.append(t); }
    const kadr = document.createElement('div');
    kadr.className = 'kadr';
    const dol = document.createElement('div');
    dol.className = 'dol-filmu';
    if (f.yt) {
      const i = document.createElement('iframe');
      i.src = adres;
      i.title = f.tytul || 'Scena';
      i.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      i.allowFullscreen = true;
      i.referrerPolicy = 'strict-origin-when-cross-origin';
      kadr.append(i);
    } else {
      const v = document.createElement('video');
      v.src = adres;
      v.playsInline = true;
      v.preload = 'auto';
      zarejestruj(v);   // 🔊 dźwięk sceny trafia też do nagrania eskapady
      v.addEventListener('ended', zamknij);
      v.addEventListener('error', zamknij);   // brak klipu (świeży klon bez katalogu) = scena po cichu znika
      kadr.append(v);
      const dzwiek = przycisk(t('🔊 Włącz dźwięk', '🔊 Sound on'), 'drugi', () => { v.muted = false; dzwiek.remove(); void v.play(); });
      v.play().catch(() => {
        // bez gestu gracza (np. intro na starcie) dźwięk jest zablokowany — gramy wyciszeni
        v.muted = true;
        dol.prepend(dzwiek);
        void v.play().catch(() => { /* zostaje przycisk Pomiń */ });
      });
    }
    const pomin = przycisk(t('⏭ Pomiń / Wróć do gry', '⏭ Skip / Back to the game'), '', zamknij);
    dol.append(pomin);
    el.append(kadr, dol);
    el.hidden = false;
    pomin.focus();
    return true;
  };
  function sprawdz() {
    if (!wlaczone || biezacy) return;
    const f = filmy.find((x) => !obejrzane.has(x.id) && !!x.gdy && (x.gdy === 'wejscie' || ma(x.gdy)));
    if (f) pokaz(f);
  }
  addEventListener('keydown', (e) => { if (biezacy && e.key === 'Escape') { zamknij(); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  return {
    sprawdz, zamknij, otwarty: () => biezacy,
    odtworz(id) { const f = filmy.find((x) => x.id === id); if (f && !biezacy) pokaz(f); },
    przed(obiekt, akcja) {
      if (!wlaczone || biezacy) return false;
      const f = filmy.find((x) => x.przed === obiekt && !obejrzane.has(x.id));
      return !!f && pokaz(f, akcja);
    },
  };
}
