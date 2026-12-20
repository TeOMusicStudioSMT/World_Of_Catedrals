/**
 * 🎼 Muzyka ACH SQUER (D2, Suweren 2026-12-20: „niech ma inny podkład muzyczny… menu jak i kilka zmieniających się
 * utworów głównej areny”). Własny album gry, osobny od RooM Companion:
 *   · `katalog/muzyka/ach-squer/lista.json` — {menu: Utwor|null, arena: Utwor[]} — pisze `scripts/zbierz-muzyke-ach.mjs`
 *     z albumu Katedry `_OtakOs_Muzyka/ACH SQUER/NNN_<tytuł>/` (utwory ACE-Music Flash, lokalnie, 0 kredytów),
 *   · menu gra swój utwór w pętli, arena gra utwory PO KOLEI (koniec utworu = następny), start zależy od ziarna rundy,
 *     więc każda runda zaczyna się od innego.
 * Przeglądarka nie gra przed pierwszym gestem — stan „czeka” jest prawdziwy. M i 🔈 wyciszają (wspólny zapis z RooM).
 * Brak listy albo pusty album = cisza bez błędu (świeży klon gry nie ma katalogu).
 */
import { zarejestruj } from '../silnik/szynaDzwieku.ts';

export interface Utwor { plik: string; tytul: string }
export interface ListaMuzyki { menu: Utwor | null; arena: Utwor[] }
export type StanMuzykiAch = 'brak' | 'czeka' | 'gra' | 'cisza' | 'blad';

const KLUCZ_CISZY = 'swiaty-katedry:cisza';
export const ADRES_LISTY = 'katalog/muzyka/ach-squer/lista.json';
const PLIK = /^[a-z0-9][a-z0-9._-]{0,63}\.mp3$/;

/** Lista z pliku → tylko poprawne wpisy (nazwa pliku bez ścieżek) — czyste (test). */
export function czytajListe(j: unknown): ListaMuzyki {
  const u = (x: unknown): Utwor | null => {
    const o = x as { plik?: unknown; tytul?: unknown } | null;
    if (!o || typeof o.plik !== 'string' || !PLIK.test(o.plik)) return null;
    return { plik: o.plik, tytul: typeof o.tytul === 'string' ? o.tytul.replace(/[<>\u0000-\u001f]/g, '').slice(0, 60) : '' };
  };
  const l = (j ?? {}) as { menu?: unknown; arena?: unknown };
  return { menu: u(l.menu), arena: (Array.isArray(l.arena) ? l.arena : []).map(u).filter((x): x is Utwor => !!x).slice(0, 24) };
}

/** Od którego utworu areny zaczyna runda — czyste (test): różne ziarna = różne starty, to samo ziarno = ten sam. */
export function pierwszyUtwor(ile: number, ziarno: number): number {
  return ile > 0 ? (Math.abs(Math.trunc(ziarno)) * 2654435761 >>> 0) % ile : 0;
}

export async function wczytajListe(): Promise<ListaMuzyki> {
  try { const r = await fetch(ADRES_LISTY, { cache: 'no-cache' }); if (r.ok) return czytajListe(await r.json()); } catch { /* brak katalogu */ }
  return { menu: null, arena: [] };
}

export interface MuzykaAch {
  stan(): StanMuzykiAch;
  tytul(): string;
  przelaczCisze(): void;
  /** 🎬 film na ekranie: wstrzymaj (true) / wznów (false) — bez ruszania zapisu ciszy */
  wstrzymaj(tak: boolean): void;
  /** callback przy każdej zmianie utworu / stanu (napis „🎵 …”) */
  naZmiane(f: () => void): void;
}

/** Odtwarzacz: jeden utwór w pętli (menu) albo lista po kolei od `start` (arena). */
export function utworzMuzykeAch(utwory: Utwor[], { petla = false, start = 0, glosnosc = 0.45 } = {}): MuzykaAch {
  let sluchacz: () => void = () => {};
  if (!utwory.length) return { stan: () => 'brak', tytul: () => '', przelaczCisze() {}, wstrzymaj() {}, naZmiane() {} };
  const audio = new Audio();
  audio.preload = 'auto';
  audio.loop = petla && utwory.length === 1;
  audio.volume = 0;
  zarejestruj(audio);   // 🔴 muzyka trafia do nagrania meczu (D4)
  let nr = ((start % utwory.length) + utwory.length) % utwory.length;
  let stan: StanMuzykiAch = localStorage.getItem(KLUCZ_CISZY) === '1' ? 'cisza' : 'czeka';
  const zaladuj = () => { audio.src = `katalog/muzyka/ach-squer/${encodeURIComponent(utwory[nr].plik)}`; };
  zaladuj();
  audio.addEventListener('error', () => {
    if (utwory.length > 1 && !petla) { nr = (nr + 1) % utwory.length; zaladuj(); if (stan === 'gra') void audio.play().catch(() => {}); }
    else stan = 'blad';
    sluchacz();
  });
  audio.addEventListener('ended', () => {
    nr = (nr + 1) % utwory.length;
    zaladuj();
    if (stan === 'gra') void audio.play().catch(() => {});
    sluchacz();
  });
  let wejscie: number | null = null;
  const wlacz = () => {
    if (stan !== 'czeka') return;
    audio.play().then(() => {
      stan = 'gra'; sluchacz();
      const t0 = performance.now();
      if (wejscie) clearInterval(wejscie);
      wejscie = window.setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / 2000);
        audio.volume = glosnosc * k;
        if (k >= 1 && wejscie) { clearInterval(wejscie); wejscie = null; }
      }, 50);
    }, () => { /* gest się nie liczył — spróbujemy przy następnym */ });
  };
  addEventListener('pointerdown', wlacz);
  addEventListener('keydown', wlacz);
  wlacz();   // przeglądarka biegu/nagrania pozwala grać bez gestu — wtedy rusza od razu
  return {
    stan: () => stan,
    tytul: () => utwory[nr].tytul,
    przelaczCisze() {
      if (stan === 'blad') return;
      if (stan === 'cisza') { localStorage.removeItem(KLUCZ_CISZY); stan = 'czeka'; wlacz(); }
      else { localStorage.setItem(KLUCZ_CISZY, '1'); audio.pause(); stan = 'cisza'; }
      sluchacz();
    },
    wstrzymaj(tak) { if (stan !== 'gra') return; if (tak) audio.pause(); else void audio.play().catch(() => {}); },
    naZmiane(f) { sluchacz = f; },
  };
}
