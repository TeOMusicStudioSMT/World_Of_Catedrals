/**
 * 🌳 Drzewko Umiejętności (Model Nasiona): pień rośnie z samych odkryć (Nasiono → Kiełek → Pień), potem punkty idą
 * w gałąź wybraną przez gracza. W Fazie 1 umiejętności to wygląd (aura postaci) i opis; w Fazie 2 staną się
 * zdolnościami agenta. Nazwy to szkic — zmiana treści = zmiana tylko tych danych.
 */
import { t } from '../jezyk.ts';
export type IdGalezi = 'swiatlo' | 'mechanizm' | 'slowo';
export interface Umiejetnosc { nazwa: string; opis: string; prog: number }
export interface Galaz { id: IdGalezi; nazwa: string; emoji: string; kolor: string; umiejetnosci: Umiejetnosc[] }

/** Progi pnia liczone od wszystkich odkryć. */
export const PIEN = [
  { nazwa: t('Nasiono', 'Seed'), opis: t('Śpi w dłoni Katedry. Czeka na pierwsze odkrycie.', 'Sleeps in the Cathedral’s hand. Waits for the first discovery.'), prog: 0 },
  { nazwa: t('Kiełek', 'Sprout'), opis: t('Pierwsze odkrycia obudziły Nasiono.', 'The first discoveries woke the Seed.'), prog: 2 },
  { nazwa: t('Pień', 'Trunk'), opis: t('Towarzysz stoi pewnie. Wskaż mu kierunek wzrostu.', 'The Companion stands firm. Show it a path of growth.'), prog: 5 },
] as const;

/** Progi gałęzi liczone od punktów wydanych w tę gałąź. */
export const GALEZIE: Galaz[] = [
  { id: 'swiatlo', nazwa: t('Światło', 'Light'), emoji: '🔆', kolor: '#ffd27a', umiejetnosci: [
    { nazwa: t('Iskra', 'Spark'), opis: t('Widzi, co świeci, i dokąd prowadzi promień.', 'Sees what shines and where the beam leads.'), prog: 4 },
    { nazwa: t('Latarnia', 'Lantern'), opis: t('Znajduje ukryte rzeczy z dalszej odległości.', 'Finds hidden things from farther away.'), prog: 10 },
    { nazwa: t('Pryzmat', 'Prism'), opis: t('Rozszczepia zagadkę na prostsze części.', 'Splits a puzzle into simpler parts.'), prog: 18 },
    { nazwa: t('Świt', 'Dawn'), opis: t('Prowadzi innych przez ciemne pokoje.', 'Leads others through dark rooms.'), prog: 30 },
  ] },
  { id: 'mechanizm', nazwa: t('Mechanizm', 'Mechanism'), emoji: '⚙️', kolor: '#7fd1ff', umiejetnosci: [
    { nazwa: t('Zębatka', 'Cog'), opis: t('Czuje, co się obraca i w którą stronę.', 'Feels what turns and which way.'), prog: 4 },
    { nazwa: t('Astrolabium', 'Astrolabe'), opis: t('Wyznacza kurs z rozsypanych wskazówek.', 'Plots a course from scattered clues.'), prog: 10 },
    { nazwa: t('Klucz', 'Key'), opis: t('Pamięta, które drzwi czego wymagają.', 'Remembers what each door requires.'), prog: 18 },
    { nazwa: t('Zegar', 'Clock'), opis: t('Układa kroki w dobrej kolejności.', 'Puts steps in the right order.'), prog: 30 },
  ] },
  { id: 'slowo', nazwa: t('Słowo', 'Word'), emoji: '🔤', kolor: '#d59bff', umiejetnosci: [
    { nazwa: t('Szept', 'Whisper'), opis: t('Słyszy wskazówki ukryte w opisach.', 'Hears clues hidden in descriptions.'), prog: 4 },
    { nazwa: t('Runa', 'Rune'), opis: t('Czyta hasła wspak i rozsypane litery.', 'Reads passwords backwards and scattered letters.'), prog: 10 },
    { nazwa: t('Pieśń', 'Song'), opis: t('Łączy wiele tablic w jedną odpowiedź.', 'Joins many plaques into one answer.'), prog: 18 },
    { nazwa: t('Imię', 'Name'), opis: t('Nazywa rzeczy tak, że Ołtarz Słowa słucha.', 'Names things so the Altar of the Word listens.'), prog: 30 },
  ] },
];

/** Etap pnia (0 = Nasiono, 1 = Kiełek, 2 = Pień) z liczby odkryć. */
export const etapPnia = (punkty: number) => PIEN.reduce((e, p, i) => punkty >= p.prog ? i : e, 0);

/** Ile umiejętności gałęzi otwarto z wydanych w nią punktów. */
export const poziomGalezi = (g: Galaz, punkty: number) => g.umiejetnosci.filter((u) => punkty >= u.prog).length;

export interface Aura { kolor: string; poziom: number; etap: number }

/** Aura postaci: kolor kierunku (albo najbujniejszej gałęzi), siła z jej poziomu; przed wyborem — zielony kiełek. */
export function aura(odkrycia: number, kierunek: IdGalezi | null, rozdane: Record<IdGalezi, number>): Aura {
  const etap = etapPnia(odkrycia);
  const najbujniejsza = [...GALEZIE].sort((a, b) => rozdane[b.id] - rozdane[a.id])[0];
  const g = GALEZIE.find((x) => x.id === kierunek) ?? (rozdane[najbujniejsza.id] > 0 ? najbujniejsza : null);
  if (!g) return { kolor: '#9be29b', poziom: 0, etap };
  return { kolor: g.kolor, poziom: poziomGalezi(g, rozdane[g.id]), etap };
}

const NS = 'http://www.w3.org/2000/svg';
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, atrybuty: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atrybuty)) e.setAttribute(k, String(v));
  return e;
};

/**
 * Rysunek drzewka (SVG 360×330): pień od Nasiona w górę, trzy gałęzie rozchodzą się z korony. Otwarte węzły świecą
 * kolorem gałęzi, zamknięte są szare; wybrany kierunek ma grubszą gałąź. Klik w gałąź = `wybierz`.
 */
export function rysujDrzewko(odkrycia: number, kierunek: IdGalezi | null, rozdane: Record<IdGalezi, number>, wybierz: (g: IdGalezi) => void): SVGSVGElement {
  const s = svg('svg', { viewBox: '0 0 360 330', class: 'drzewko', role: 'img', 'aria-label': t('Drzewko umiejętności', 'Skill tree') });
  const etap = etapPnia(odkrycia);
  const defs = svg('defs', {});
  const blask = svg('filter', { id: 'blask', x: '-50%', y: '-50%', width: '200%', height: '200%' });
  blask.append(svg('feGaussianBlur', { stdDeviation: 3.5, result: 'b' }));
  const scal = svg('feMerge', {});
  scal.append(svg('feMergeNode', { in: 'b' }), svg('feMergeNode', { in: 'SourceGraphic' }));
  blask.append(scal);
  defs.append(blask);
  s.append(defs);
  // ziemia
  s.append(svg('ellipse', { cx: 180, cy: 312, rx: 120, ry: 10, fill: 'rgba(255,194,120,.08)' }));
  // pień: Nasiono (dół) → Kiełek → Pień (korona)
  const pien = [[180, 300], [180, 250], [180, 195]] as const;
  for (let i = 1; i < pien.length; i++) {
    const otw = etap >= i;
    s.append(svg('line', { x1: pien[i - 1][0], y1: pien[i - 1][1], x2: pien[i][0], y2: pien[i][1], stroke: otw ? '#b98a52' : 'rgba(255,255,255,.15)', 'stroke-width': otw ? 7 : 3, 'stroke-linecap': 'round', class: 'rosnie' }));
  }
  PIEN.forEach((p, i) => {
    const otw = etap >= i;
    const g = svg('g', { class: 'wezel' });
    g.append(svg('circle', { cx: pien[i][0], cy: pien[i][1], r: i === 0 ? 9 : 7, fill: otw ? '#9be29b' : '#2a2520', stroke: otw ? '#e8ffd8' : 'rgba(255,255,255,.25)', 'stroke-width': 1.5, ...(otw ? { filter: 'url(#blask)' } : {}) }));
    const napis = svg('text', { x: pien[i][0] + 14, y: pien[i][1] + (i === 2 ? 19 : 4), class: otw ? 'napis' : 'napis zamkniety' });   // Pień pod węzłem — obok wyrastają gałęzie
    napis.textContent = p.nazwa;
    const tytul = svg('title', {});
    tytul.textContent = t(`${p.nazwa} (od ${p.prog} odkryć): ${p.opis}`, `${p.nazwa} (from ${p.prog} discoveries): ${p.opis}`);
    g.append(napis, tytul);
    s.append(g);
  });
  // gałęzie: Światło w lewo, Mechanizm w górę, Słowo w prawo (boczne nisko, żeby napisy się nie nachodziły)
  const kierunki: Record<IdGalezi, number> = { swiatlo: -1, mechanizm: 0, slowo: 1 };
  for (const gal of GALEZIE) {
    const kx = kierunki[gal.id];
    const pkt = rozdane[gal.id], poz = poziomGalezi(gal, pkt), wybrana = kierunek === gal.id;
    const grupa = svg('g', { class: `galaz${wybrana ? ' wybrana' : ''}`, tabindex: 0, role: 'button', 'aria-label': t(`Kierunek: ${gal.nazwa}`, `Path: ${gal.nazwa}`) });
    let [px, py]: [number, number] = [pien[2][0], pien[2][1]];
    const wezly: [number, number][] = gal.umiejetnosci.map((_, i) => kx === 0 ? [180, 195 - (i + 1) * 38] : [180 + kx * (i + 1) * 40, 189 - (i + 1) * 16]);
    gal.umiejetnosci.forEach((u, i) => {
      const [x, y] = wezly[i];
      const otw = i < poz && etap >= 2;
      grupa.append(svg('line', { x1: px, y1: py, x2: x, y2: y, stroke: otw ? gal.kolor : 'rgba(255,255,255,.15)', 'stroke-width': otw ? (wybrana ? 5 : 4) : 2, 'stroke-linecap': 'round', ...(otw ? {} : { 'stroke-dasharray': '3 4' }), class: 'rosnie' }));
      [px, py] = [x, y];
    });
    gal.umiejetnosci.forEach((u, i) => {
      const [x, y] = wezly[i];
      const otw = i < poz && etap >= 2;
      grupa.append(svg('circle', { cx: x, cy: y, r: 8, fill: otw ? gal.kolor : '#2a2520', stroke: otw ? '#fff' : (wybrana ? gal.kolor : 'rgba(255,255,255,.25)'), 'stroke-width': 1.5, ...(otw ? { filter: 'url(#blask)' } : {}) }));
      const napis = svg('text', kx === 0 ? { x: x + 12, y: y + 4, class: otw ? 'napis' : 'napis zamkniety' } : { x, y: y + 21, 'text-anchor': 'middle', class: otw ? 'napis' : 'napis zamkniety' });
      napis.textContent = u.nazwa;
      const tytul = svg('title', {});
      tytul.textContent = t(`${gal.emoji} ${u.nazwa} (${u.prog} pkt w gałęzi): ${u.opis}`, `${gal.emoji} ${u.nazwa} (${u.prog} pts in branch): ${u.opis}`);
      grupa.append(napis, tytul);
    });
    const [ex, ey] = wezly.at(-1)!;
    const nag = svg('text', { x: ex + kx * -25, y: ey - 16, 'text-anchor': 'middle', class: 'nazwa-galezi', fill: gal.kolor });
    nag.textContent = `${gal.emoji} ${gal.nazwa} · ${pkt}`;
    grupa.append(nag);
    grupa.addEventListener('click', () => wybierz(gal.id));
    grupa.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') { e.preventDefault(); wybierz(gal.id); } });
    s.append(grupa);
  }
  return s;
}
