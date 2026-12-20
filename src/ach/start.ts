/**
 * ♟️ ACH SQUER jako osobna gra (D1, Suweren 2026-12-20: „modół nowej gry Ach squer… jako osobna gra… w której możesz
 * zagrać podobnie jak w room comp”). Strona `ach-squer.html` = ta sama gra (wspólny kod areny i Panel Katedry AI),
 * własne menu, własna muzyka (D2). Wybór w menu składa adres `?arena=1&…` — tak samo wchodzi się na arenę z RooM,
 * więc przyciski areny (nowa runda, tryby) zostają na tej stronie.
 *
 * Tryby, których jeszcze nie ma, stoją w menu jako „wkrótce” z numerem etapu — nie udają przycisku.
 */
import { t, JEZYK, ustawJezyk } from '../jezyk.ts';
import { otworzPanel } from '../towarzysz/panel.ts';
import { wczytajListe, utworzMuzykeAch, type MuzykaAch } from './muzyka.ts';
import { adresMeczu, type OpcjeMeczu } from './adres.ts';
import { tloFilmowe, pokazFilm, FILM } from './filmy.ts';

export { adresMeczu };

const nowy = <K extends keyof HTMLElementTagNameMap>(tag: K, klasa?: string, tekst?: string) => {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== undefined) e.textContent = tekst;
  return e;
};

const KLUCZ_OPCJI = 'ach-squer:opcje';
function czytajOpcje(): OpcjeMeczu {
  const d: OpcjeMeczu = { tryb: 'boty', zasady: 'adventure', boty: 1, bot: 'sredni', sojusze: false };
  try { return { ...d, ...JSON.parse(localStorage.getItem(KLUCZ_OPCJI) ?? '{}') }; } catch { return d; }
}

export async function pokazStartAch(el: HTMLElement) {
  document.title = t('ACH SQUER · Arena Katedry', 'ACH SQUER · Cathedral Arena');
  window.__gra.stan = 'start';
  for (const id of ['hud', 'pomoc', 'odnowa']) document.getElementById(id)!.hidden = true;
  document.body.classList.add('ach');
  const lista = await wczytajListe();
  const muzyka: MuzykaAch = utworzMuzykeAch(lista.menu ? [lista.menu] : lista.arena.slice(0, 1), { petla: true, glosnosc: 0.4 });

  el.hidden = false;
  el.innerHTML = '';
  const tlo = nowy('div', 'tlo-startu ach-tlo');
  for (let i = 0; i < 7; i++) { const k = nowy('span', 'kula-startu'); k.style.setProperty('--i', String(i)); tlo.append(k); }
  const plansza = nowy('div', 'ach-plansza-tla');
  tlo.append(plansza);
  tloFilmowe(tlo);   // 🎬 ASq1: cicha Sala Areny w pętli za menu
  const scena = nowy('div', 'scena-startu');
  el.append(tlo, scena);

  const cisza = nowy('button', 'cisza-startu', '🔈');
  cisza.type = 'button';
  const napis = nowy('div', 'ach-utwor');
  const odswiez = () => {
    const cicho = muzyka.stan() === 'cisza';
    cisza.textContent = cicho ? '🔇' : '🔈';
    cisza.title = cicho ? t('Włącz muzykę (M)', 'Music on (M)') : t('Wycisz muzykę (M)', 'Mute music (M)');
    napis.textContent = muzyka.stan() === 'gra' && muzyka.tytul() ? `🎵 ${muzyka.tytul()}` : muzyka.stan() === 'brak' ? '' : '';
  };
  muzyka.naZmiane(odswiez);
  cisza.addEventListener('click', (e) => { e.stopPropagation(); muzyka.przelaczCisze(); });
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) muzyka.przelaczCisze(); });
  odswiez();
  el.append(cisza, napis);

  const opcje = czytajOpcje();
  const zapisz = () => { try { localStorage.setItem(KLUCZ_OPCJI, JSON.stringify(opcje)); } catch { /* prywatne okno */ } };

  const menu = () => {
    scena.innerHTML = '';
    scena.className = 'scena-startu';
    const naglowek = nowy('header', 'tytul-startu');
    naglowek.append(nowy('small', undefined, t('Arena Katedry · 0.00G', 'Cathedral Arena · 0.00G')), nowy('h1', undefined, 'ACH SQUER'),
      nowy('p', undefined, t('Plansza 8×8, zagadka, Piec i Piedestał. Wytwórz przedmiot z zagadki pierwszy.', 'An 8×8 board, a riddle, a Forge and a Pedestal. Craft the riddle’s item first.')));

    const przyciski = nowy('nav', 'menu-startu');
    const tryb = (id: OpcjeMeczu['tryb'], tekst: string, glowny = false) => {
      const b = nowy('button', `przycisk-startu${glowny ? ' glowny' : ''}`, tekst);
      b.type = 'button';
      b.addEventListener('click', () => { opcje.tryb = id; zapisz(); location.search = adresMeczu(opcje, location.search); });
      return b;
    };
    przyciski.append(
      tryb('boty', t('🎲 Graj z botami', '🎲 Play against bots'), true),
      tryb('razem', t('🤝 Ty + Towarzysz AI', '🤝 You + AI Companion')),
      tryb('solo', t('🧍 Trening w pojedynkę', '🧍 Solo practice')),
      tryb('siec', t('🌐 Sala sieciowa (gospodarz)', '🌐 Network room (host)')),
    );
    const wkrotce = (tekst: string, etap: string) => {
      const b = nowy('button', 'przycisk-startu maly wkrotce', `${tekst} · ${t('wkrótce', 'soon')} (${etap})`);
      b.type = 'button'; b.disabled = true;
      return b;
    };
    przyciski.append(wkrotce(t('⚔️ Claude kontra Gemini', '⚔️ Claude vs Gemini'), 'D5'), wkrotce(t('🎼 Pracownia Dźwięku', '🎼 Sound Workshop'), 'D3'));

    // ⚙️ ustawienia meczu — zapamiętane w przeglądarce
    const ust = nowy('div', 'ach-ustawienia');
    const wybor = <T extends string | number>(etykieta: string, wartosci: readonly [T, string][], biez: () => T, ustaw: (v: T) => void) => {
      const l = nowy('label', undefined, etykieta);
      const s = nowy('select');
      for (const [v, n] of wartosci) { const o = nowy('option', undefined, n); o.value = String(v); o.selected = v === biez(); s.append(o); }
      s.addEventListener('change', () => { const v = wartosci.find(([x]) => String(x) === s.value)?.[0]; if (v !== undefined) { ustaw(v); zapisz(); } });
      l.append(s);
      return l;
    };
    ust.append(
      wybor(t('Zasady', 'Rules'), [['adventure', t('Przygoda (kość)', 'Adventure (dice)')], ['ruch', t('1 ruch na turę', '1 move per turn')], ['taktyczny', t('Taktyczny (wzorzec 3×3)', 'Tactical (3×3 pattern)')]] as const, () => opcje.zasady, (v) => { opcje.zasady = v; }),
      wybor(t('Boty', 'Bots'), [[1, '1'], [2, '2'], [3, '3']] as const, () => opcje.boty as 1 | 2 | 3, (v) => { opcje.boty = v; }),
      wybor(t('Poziom botów', 'Bot level'), [['latwy', t('łatwy', 'easy')], ['sredni', t('średni', 'medium')], ['trudny', t('trudny', 'hard')]] as const, () => opcje.bot, (v) => { opcje.bot = v; }),
    );
    const soj = nowy('label', 'zapamietaj');
    const cb = nowy('input'); cb.type = 'checkbox'; cb.checked = opcje.sojusze;
    cb.addEventListener('change', () => { opcje.sojusze = cb.checked; zapisz(); });
    soj.append(cb, document.createTextNode(t(' Sojusze', ' Alliances')));
    ust.append(soj);

    const panel = nowy('button', 'intro-startu', t('⚙️ Panel Katedry AI — silnik i postać Towarzysza', '⚙️ Cathedral AI panel — Companion engine and character'));
    panel.type = 'button';
    panel.addEventListener('click', () => otworzPanel(scena, menu));
    const room = nowy('a', 'intro-startu', t('🏠 RooM Companion', '🏠 RooM Companion'));
    room.href = './';

    const jezyki = nowy('div', 'jezyk-startu');
    for (const j of ['pl', 'en'] as const) {
      const b = nowy('button', j === JEZYK ? 'wybrany' : '', j.toUpperCase());
      b.type = 'button';
      b.addEventListener('click', () => { if (j !== JEZYK) ustawJezyk(j); });
      jezyki.append(b);
    }
    const dol = nowy('div', 'ach-dol');
    const zwiastun = nowy('button', 'intro-startu', t('🎬 Zwiastun', '🎬 Trailer'));
    zwiastun.type = 'button';
    zwiastun.addEventListener('click', () => void pokazFilm(FILM('zwiastun'), { start: () => muzyka.wstrzymaj(true), koniec: () => muzyka.wstrzymaj(false) }));
    dol.append(zwiastun, panel, room);
    scena.append(jezyki, naglowek, przyciski, ust, dol);
  };
  menu();
}

/** 🎼 Muzyka meczu: utwory areny po kolei, start z ziarna; 🔈 i M w rogu, napis z tytułem. */
export async function muzykaMeczu(ziarno: number): Promise<void> {
  const { pierwszyUtwor } = await import('./muzyka.ts');
  const lista = await wczytajListe();
  const utwory = lista.arena.length ? lista.arena : lista.menu ? [lista.menu] : [];
  const m = utworzMuzykeAch(utwory, { start: pierwszyUtwor(utwory.length, ziarno), glosnosc: 0.35 });
  if (m.stan() === 'brak') return;
  const cisza = document.getElementById('cisza') as HTMLButtonElement;
  const napis = nowy('div', 'ach-utwor ach-utwor-meczu');
  document.body.append(napis);
  const odswiez = () => {
    cisza.hidden = false; cisza.style.display = '';
    cisza.textContent = m.stan() === 'cisza' ? '🔇' : '🔈';
    napis.textContent = m.stan() === 'gra' && m.tytul() ? `🎵 ${m.tytul()}` : '';
    (window.__gra as unknown as Record<string, unknown>).muzyka = m.stan();
  };
  window.__muzykaAch = m;
  m.naZmiane(odswiez);
  cisza.addEventListener('click', (e) => { e.stopPropagation(); m.przelaczCisze(); });
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) m.przelaczCisze(); });
  odswiez();
}
