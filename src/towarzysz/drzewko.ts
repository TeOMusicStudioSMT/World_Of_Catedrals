/**
 * 🌳 Drzewko Umiejętności (Model Nasiona): pień rośnie z samych odkryć (Nasiono → Kiełek → Pień), potem punkty idą
 * w gałąź wybraną przez gracza. W Fazie 1 umiejętności to wygląd (aura postaci) i opis; w Fazie 2 staną się
 * zdolnościami agenta. Nazwy to szkic — zmiana treści = zmiana tylko tych danych.
 */
export type IdGalezi = 'swiatlo' | 'mechanizm' | 'slowo';
export interface Umiejetnosc { nazwa: string; opis: string; prog: number }
export interface Galaz { id: IdGalezi; nazwa: string; emoji: string; kolor: string; umiejetnosci: Umiejetnosc[] }

/** Progi pnia liczone od wszystkich odkryć. */
export const PIEN = [
  { nazwa: 'Nasiono', opis: 'Śpi w dłoni Katedry. Czeka na pierwsze odkrycie.', prog: 0 },
  { nazwa: 'Kiełek', opis: 'Pierwsze odkrycia obudziły Nasiono.', prog: 2 },
  { nazwa: 'Pień', opis: 'Towarzysz stoi pewnie. Wskaż mu kierunek wzrostu.', prog: 5 },
] as const;

/** Progi gałęzi liczone od punktów wydanych w tę gałąź. */
export const GALEZIE: Galaz[] = [
  { id: 'swiatlo', nazwa: 'Światło', emoji: '🔆', kolor: '#ffd27a', umiejetnosci: [
    { nazwa: 'Iskra', opis: 'Widzi, co świeci, i dokąd prowadzi promień.', prog: 4 },
    { nazwa: 'Latarnia', opis: 'Znajduje ukryte rzeczy z dalszej odległości.', prog: 10 },
    { nazwa: 'Pryzmat', opis: 'Rozszczepia zagadkę na prostsze części.', prog: 18 },
    { nazwa: 'Świt', opis: 'Prowadzi innych przez ciemne pokoje.', prog: 30 },
  ] },
  { id: 'mechanizm', nazwa: 'Mechanizm', emoji: '⚙️', kolor: '#7fd1ff', umiejetnosci: [
    { nazwa: 'Zębatka', opis: 'Czuje, co się obraca i w którą stronę.', prog: 4 },
    { nazwa: 'Astrolabium', opis: 'Wyznacza kurs z rozsypanych wskazówek.', prog: 10 },
    { nazwa: 'Klucz', opis: 'Pamięta, które drzwi czego wymagają.', prog: 18 },
    { nazwa: 'Zegar', opis: 'Układa kroki w dobrej kolejności.', prog: 30 },
  ] },
  { id: 'slowo', nazwa: 'Słowo', emoji: '🔤', kolor: '#d59bff', umiejetnosci: [
    { nazwa: 'Szept', opis: 'Słyszy wskazówki ukryte w opisach.', prog: 4 },
    { nazwa: 'Runa', opis: 'Czyta hasła wspak i rozsypane litery.', prog: 10 },
    { nazwa: 'Pieśń', opis: 'Łączy wiele tablic w jedną odpowiedź.', prog: 18 },
    { nazwa: 'Imię', opis: 'Nazywa rzeczy tak, że Ołtarz Słowa słucha.', prog: 30 },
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
  const s = svg('svg', { viewBox: '0 0 360 330', class: 'drzewko', role: 'img', 'aria-label': 'Drzewko umiejętności' });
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
    const t = svg('text', { x: pien[i][0] + 14, y: pien[i][1] + (i === 2 ? 19 : 4), class: otw ? 'napis' : 'napis zamkniety' });   // Pień pod węzłem — obok wyrastają gałęzie
    t.textContent = p.nazwa;
    const tytul = svg('title', {});
    tytul.textContent = `${p.nazwa} (od ${p.prog} odkryć): ${p.opis}`;
    g.append(t, tytul);
    s.append(g);
  });
  // gałęzie: Światło w lewo, Mechanizm w górę, Słowo w prawo (boczne nisko, żeby napisy się nie nachodziły)
  const kierunki: Record<IdGalezi, number> = { swiatlo: -1, mechanizm: 0, slowo: 1 };
  for (const gal of GALEZIE) {
    const kx = kierunki[gal.id];
    const pkt = rozdane[gal.id], poz = poziomGalezi(gal, pkt), wybrana = kierunek === gal.id;
    const grupa = svg('g', { class: `galaz${wybrana ? ' wybrana' : ''}`, tabindex: 0, role: 'button', 'aria-label': `Kierunek: ${gal.nazwa}` });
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
      const t = svg('text', kx === 0 ? { x: x + 12, y: y + 4, class: otw ? 'napis' : 'napis zamkniety' } : { x, y: y + 21, 'text-anchor': 'middle', class: otw ? 'napis' : 'napis zamkniety' });
      t.textContent = u.nazwa;
      const tytul = svg('title', {});
      tytul.textContent = `${gal.emoji} ${u.nazwa} (${u.prog} pkt w gałęzi): ${u.opis}`;
      grupa.append(t, tytul);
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
