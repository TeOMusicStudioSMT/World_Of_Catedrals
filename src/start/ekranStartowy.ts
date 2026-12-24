/**
 * 🌌 Ekran startowy RooM Companion: tytuł, film powitalny (raz; potem „▶ Film”), wybór trybu.
 * Pokazuje się tylko pod gołym adresem gry — linki z `?swiat=` (Brama, Kreator, pokoje z linku) idą prosto do pokoju.
 * Tło: na komputerze żywa Karczma (scenaStartu.ts), na telefonie albo bez WebGL gradient i świecące kule z CSS.
 */
import { t, JEZYK, liczba, ustawJezyk } from '../jezyk.ts';
import { utworzFilmy } from '../silnik/media.ts';
import { utworzMuzyke } from '../silnik/muzyka.ts';
import { adresMuzyki } from '../silnik/adresy.ts';
import { zbierzOdkrycia, wolne } from '../towarzysz/punkty.ts';
import { PIEN, etapPnia } from '../towarzysz/drzewko.ts';
import { otworzPanel } from '../towarzysz/panel.ts';
import { scenaStartu } from './scenaStartu.ts';

/** 🎬 Intro RooM Companion: klip z lekkiego katalogu (scripts/zbierz-katalog.mjs; Składnica Filmy/Start Room Comp/1.mp4). */
export const INTRO = 'katalog:filmy/intro.mp4';
/** 🎬 Pojawienie się Towarzysza (Składnica 4.mp4) — raz, przed pierwszym wejściem w „Gra Katedra (AI Companion)”. */
export const FILM_TOWARZYSZA = 'katalog:filmy/towarzysz.mp4';
const MUZYKA_STARTU = 'muzyka:Spotify_Releases/0.00G Christmas/04_Golden Pause at Midnight/original.mp3';
export const KLUCZ_OSTATNIEGO = 'room-companion:ostatni';

const nowy = <K extends keyof HTMLElementTagNameMap>(tag: K, klasa?: string, tekst?: string) => {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== undefined) e.textContent = tekst;
  return e;
};

/** Adres gry z zachowaniem `most` i `test`. */
export function adresGry(q: Record<string, string>) {
  const p = new URLSearchParams(location.search), w = new URLSearchParams();
  for (const k of ['most', 'test', 'jezyk']) if (p.has(k)) w.set(k, p.get(k)!);
  for (const [k, v] of Object.entries(q)) w.set(k, v);
  const s = w.toString();
  return `${location.pathname}${s ? `?${s}` : ''}`;
}

export function pokazStart(el: HTMLElement) {
  document.title = t('RooM Companion · Światy Katedry', 'RooM Companion · Worlds of the Cathedral');
  const muzyka = utworzMuzyke(adresMuzyki(MUZYKA_STARTU), 0.35);
  const filmy = utworzFilmy(document.getElementById('film')!, [{ id: 'intro', plik: INTRO, gdy: 'wejscie', tytul: '' },
    { id: 'towarzysz', plik: FILM_TOWARZYSZA, przed: 'ai-companion', tytul: t('Twój Towarzysz', 'Your Companion') }], 'room-companion', () => false, muzyka, true);
  window.__gra.stan = 'start';
  for (const id of ['hud', 'pomoc', 'odnowa']) document.getElementById(id)!.hidden = true;   // HUD gry nie świeci spod menu

  el.hidden = false;
  el.innerHTML = '';
  const tlo = nowy('div', 'tlo-startu');
  for (let i = 0; i < 7; i++) { const k = nowy('span', 'kula-startu'); k.style.setProperty('--i', String(i)); tlo.append(k); }
  const scena = nowy('div', 'scena-startu');
  el.append(tlo, scena);
  let tlo3d: Awaited<ReturnType<typeof scenaStartu>> = null, wMenu = true;
  void scenaStartu(el).then((s) => { tlo3d = s; if (s) { tlo.hidden = true; s.pauza(!wMenu); } });
  /** Panel Katedry AI ma własny podgląd 3D — wtedy tło stoi. */
  const doPanelu = () => { wMenu = false; tlo3d?.pauza(true); otworzPanel(scena, menu); };
  // 🔈 wyciszenie żyje POZA sceną: menu i panel Towarzysza podmieniają jej zawartość, a przycisk ma zostać na każdym ekranie
  const cisza = nowy('button', 'cisza-startu', '🔈');
  cisza.type = 'button';
  const odswiezCisze = () => {
    const cicho = muzyka.stan() === 'cisza';
    cisza.textContent = cicho ? '🔇' : '🔈';
    cisza.title = cicho ? t('Włącz muzykę (M)', 'Music on (M)') : t('Wycisz muzykę (M)', 'Mute music (M)');
    cisza.setAttribute('aria-pressed', String(cicho));
  };
  cisza.addEventListener('click', (e) => { e.stopPropagation(); muzyka.przelaczCisze(); odswiezCisze(); });
  odswiezCisze();
  el.append(cisza);

  const menu = () => {
    scena.innerHTML = '';
    scena.className = 'scena-startu';
    wMenu = true; tlo3d?.pauza(false);
    const s = zbierzOdkrycia(), pkt = s.ksiega.length;
    const naglowek = nowy('header', 'tytul-startu');
    naglowek.append(nowy('h1', undefined, 'RooM Companion'), nowy('small', undefined, t('Światy Katedry', 'Worlds of the Cathedral')),
      nowy('p', undefined, t('Siedem pokoi pełnych zagadek. Przejdź je sam albo patrz, jak radzi sobie Twoja Katedralna AI.', 'Seven rooms full of riddles. Solve them yourself or watch how your Cathedral AI copes.')));
    const przyciski = nowy('nav', 'menu-startu');
    let ostatni: { swiat?: string; pokoj?: string; nazwa?: string } | null = null;
    try { ostatni = JSON.parse(localStorage.getItem(KLUCZ_OSTATNIEGO) ?? 'null'); } catch { /* brak */ }
    const id = /^[a-z0-9][a-z0-9-]{0,63}$/;
    if (ostatni?.swiat && ostatni.pokoj && id.test(ostatni.swiat) && id.test(ostatni.pokoj)) {
      const a = nowy('a', 'przycisk-startu glowny', `${t('Kontynuuj', 'Continue')}${ostatni.nazwa ? `: ${String(ostatni.nazwa).slice(0, 60)}` : ''}`);
      a.href = adresGry({ swiat: ostatni.swiat, pokoj: ostatni.pokoj });
      przyciski.append(a);
    }
    const czlowiek = nowy('button', `przycisk-startu${przyciski.childElementCount ? '' : ' glowny'}`, t('Gram sam', 'I play'));
    const wybor = nowy('div', 'wybor-czlowieka');
    wybor.hidden = true;
    const prolog = nowy('a', 'przycisk-startu maly', t('Prolog: siedem pokoi od Karczmy', 'Prologue: seven rooms from the Tavern'));
    prolog.href = adresGry({ swiat: 'one-jo-puso', pokoj: 'karczma' });
    const mini = nowy('a', 'przycisk-startu maly', t('Mini Katedra: Kreator Pokojów', 'Mini Cathedral: Room Creator'));
    mini.href = adresGry({ swiat: 'one-jo-puso', pokoj: 'mini-katedra' });
    wybor.append(prolog, mini);
    czlowiek.type = 'button';
    czlowiek.addEventListener('click', () => { wybor.hidden = !wybor.hidden; });
    const ai = nowy('button', 'przycisk-startu', t('Gra Katedra (AI Companion)', 'The Cathedral plays (AI Companion)'));
    ai.type = 'button';
    ai.addEventListener('click', () => { if (!filmy.przed('ai-companion', doPanelu)) doPanelu(); });
    przyciski.append(czlowiek, wybor, ai);
    const intro = nowy('button', 'intro-startu', t('Obejrzyj intro ponownie', 'Watch the intro again'));
    intro.type = 'button';
    intro.hidden = true;
    intro.addEventListener('click', () => filmy.odtworz('intro'));
    // przycisk tylko, gdy klip leży w katalogu (świeży klon gry go nie ma)
    void fetch(INTRO.replace(/^katalog:/, 'katalog/'), { method: 'HEAD' }).then((r) => { intro.hidden = !r.ok; }, () => {});
    const etap = PIEN[etapPnia(pkt)];
    const nasiono = nowy('p', 'nasiono-startu', `🌱 ${etap.nazwa} · ${liczba(pkt, ['odkrycie', 'odkrycia', 'odkryć'], ['discovery', 'discoveries'])}${wolne(s) ? t(` · ${wolne(s)} pkt czeka na kierunek`, ` · ${wolne(s)} pts await a path`) : ''}`);
    // 🌐 PL | EN — zapamiętane, zmiana przeładowuje
    const jezyki = nowy('div', 'jezyk-startu');
    jezyki.setAttribute('role', 'group');
    jezyki.setAttribute('aria-label', t('Język', 'Language'));
    for (const j of ['pl', 'en'] as const) {
      const b = nowy('button', j === JEZYK ? 'wybrany' : '', j.toUpperCase());
      b.type = 'button';
      b.setAttribute('aria-pressed', String(j === JEZYK));
      b.addEventListener('click', () => { if (j !== JEZYK) ustawJezyk(j); });
      jezyki.append(b);
    }
    scena.append(jezyki, naglowek, przyciski, nasiono, intro);
  };
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) { muzyka.przelaczCisze(); odswiezCisze(); } });
  menu();
  filmy.sprawdz();   // film powitalny raz (potem tylko z przycisku)
}
