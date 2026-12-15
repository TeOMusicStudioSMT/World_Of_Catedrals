/**
 * 🚶 Czy gracz DOJDZIE do każdej rzeczy, z którą coś robi (Mini Katedra v3: Kreator i pokoje z linku).
 * Walidator pilnuje pól, łańcuch pilnuje flag — a to pilnuje podłogi: beczka postawiona w przejściu potrafi odciąć
 * pulpit z zagadką, choć oba sprawdziany są zielone.
 *
 * Czysta, bez three.js: prostokąty rzeczy na podłodze liczone jak w grze (bryła skalowana do `wysokosc`, obrót wokół
 * pionu), gracz = koło PROMIEN 0,3 wypychane z prostokątów `kolizja: true` (ruch.ts), siega ZASIEG 1,1 do krawędzi
 * prostokąta (interakcja.ts). Siatka co 0,1 m od miejsca startu; ruch po 8 kierunkach.
 */
import type { ManifestPokoju, Obiekt, Skarb } from './manifest.ts';
import { OBRYSY_KATALOGU } from './katalogObrysow.ts';

/** Podstawa kształtu przy wysokości 1 [x, z] — BLIŹNIAK OBRYS_KSZTALTOW w TeO_Genesis/services/StadoSwiatow.js (ksztalty.ts). */
export const OBRYS_KSZTALTOW: Readonly<Record<string, readonly [number, number]>> = {
  skrzynia: [1.44, 1.04], beczka: [0.74, 0.74], stol: [2, 1], lawa: [2.4, 0.6], lada: [3.3, 0.8], kolumna: [0.12, 0.12], kula: [1, 1], plyta: [0.5, 0.12], tablica: [1.5, 0.08],
  witraz: [0.6, 0.12], runy: [0.8, 0.02], pulpit: [0.62, 0.46], swiecznik: [0.42, 0.2],
};
export const PROMIEN_GRACZA = 0.3;   // ruch.ts PROMIEN
export const ZASIEG_RECE = 1.1;      // interakcja.ts ZASIEG
const KROK = 0.1;
/** Zapas: gracz ma siegać wyraźnie, nie na granicy zasięgu. */
const ZAPAS = 0.15;

export interface Prostokat { x0: number; x1: number; z0: number; z1: number }

/** Prostokąt rzeczy na podłodze; null = nie znam obrysu bryły (spoza katalogu). */
export function prostokat(o: Pick<Obiekt, 'poz' | 'wysokosc' | 'bryla' | 'ksztalt'> & { obrot?: number }): Prostokat | null {
  const baza = o.ksztalt ? OBRYS_KSZTALTOW[o.ksztalt] : o.bryla ? OBRYSY_KATALOGU[o.bryla] : undefined;
  if (!baza) return null;
  const [w, d] = [baza[0] * o.wysokosc, baza[1] * o.wysokosc];
  const a = ((o.obrot ?? 0) * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const szer = c * w + s * d, gleb = s * w + c * d;
  return { x0: o.poz[0] - szer / 2, x1: o.poz[0] + szer / 2, z0: o.poz[2] - gleb / 2, z1: o.poz[2] + gleb / 2 };
}

export interface WynikDojscia { ok: boolean; problemy: string[]; /** ułamek podłogi, po którym da się chodzić od startu */ wolne: number }
export interface Punkt { x: number; z: number }

/**
 * 🧱 Siatka podłogi co 0,1 m: `zajete` = tu nie stanie środek gracza (ściana albo rzecz z kolizją poszerzona o promień).
 * Przeszkody podaje wołający: Kreator i Node z manifestu (`przeszkodyManifestu`), gra z prawdziwych brył (Box3).
 */
export interface Siatka { nx: number; nz: number; pX: number; pZ: number; zajete: Uint8Array }
export function zbudujSiatke(wymiary: { x: number; z: number }, przeszkody: readonly Prostokat[]): Siatka {
  const pX = wymiary.x / 2, pZ = wymiary.z / 2, R = PROMIEN_GRACZA;
  const nx = Math.floor((2 * pX) / KROK) + 1, nz = Math.floor((2 * pZ) / KROK) + 1;
  const cx = (i: number) => -pX + i * KROK, cz = (j: number) => -pZ + j * KROK;
  const zajete = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (Math.abs(cx(i)) > pX - R || Math.abs(cz(j)) > pZ - R) zajete[i * nz + j] = 1;
  }
  for (const p of przeszkody) {
    // jak wypchnij() w ruch.ts: środek gracza nie wejdzie w prostokąt poszerzony o promień
    const i0 = Math.max(0, Math.floor((p.x0 - R + pX) / KROK)), i1 = Math.min(nx - 1, Math.ceil((p.x1 + R + pX) / KROK));
    const j0 = Math.max(0, Math.floor((p.z0 - R + pZ) / KROK)), j1 = Math.min(nz - 1, Math.ceil((p.z1 + R + pZ) / KROK));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const x = cx(i), z = cz(j);
      if (x > p.x0 - R - 0.02 && x < p.x1 + R + 0.02 && z > p.z0 - R - 0.02 && z < p.z1 + R + 0.02) zajete[i * nz + j] = 1;
    }
  }
  return { nx, nz, pX, pZ, zajete };
}

/** Prostokąty rzeczy z manifestu (null w `nieznane` = bryła spoza lekkiego katalogu). */
export function prostokatyManifestu(m: ManifestPokoju): { prostokaty: Map<string, Prostokat>; przeszkody: Prostokat[]; nieznane: (Obiekt | Skarb)[] } {
  const prostokaty = new Map<string, Prostokat>(), przeszkody: Prostokat[] = [], nieznane: (Obiekt | Skarb)[] = [];
  for (const e of [...m.obiekty, ...m.skarby] as (Obiekt | Skarb)[]) {
    const p = prostokat(e);
    if (!p) { nieznane.push(e); continue; }
    prostokaty.set(e.id, p);
    if ('kolizja' in e && e.kolizja) przeszkody.push(p);
  }
  return { prostokaty, przeszkody, nieznane };
}

/** BFS po 8 kierunkach od kratki `start` (po skosie tylko, gdy obie sąsiednie kratki wolne — bez przeciskania przez narożnik). */
function rozlej(s: Siatka, start: number): { doszedl: Uint8Array; skad: Int32Array; ile: number } {
  const { nx, nz, zajete } = s;
  const doszedl = new Uint8Array(nx * nz), skad = new Int32Array(nx * nz).fill(-1), kolejka = new Int32Array(nx * nz);
  let glowa = 0, ogon = 0, ile = 0;
  kolejka[ogon++] = start; doszedl[start] = 1;
  while (glowa < ogon) {
    const k = kolejka[glowa++], i = Math.floor(k / nz), j = k % nz;
    ile++;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const a = i + di, b = j + dj;
      if (a < 0 || a >= nx || b < 0 || b >= nz) continue;
      const n = a * nz + b;
      if (doszedl[n] || zajete[n]) continue;
      if (di && dj && (zajete[a * nz + j] || zajete[i * nz + b])) continue;
      doszedl[n] = 1; skad[n] = k; kolejka[ogon++] = n;
    }
  }
  return { doszedl, skad, ile };
}

const kratka = (s: Siatka, p: Punkt) => {
  const i = Math.round((p.x + s.pX) / KROK), j = Math.round((p.z + s.pZ) / KROK);
  return i < 0 || i >= s.nx || j < 0 || j >= s.nz ? -1 : i * s.nz + j;
};
const punkt = (s: Siatka, k: number): Punkt => ({ x: -s.pX + Math.floor(k / s.nz) * KROK, z: -s.pZ + (k % s.nz) * KROK });
const odlegloscDo = (p: Prostokat, x: number, z: number) => Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1));

/** Czy odcinek a→b idzie po wolnych kratkach (próbkowanie co pół kratki). */
function prosto(s: Siatka, a: Punkt, b: Punkt): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (KROK / 2));
  for (let t = 0; t <= n; t++) {
    const k = kratka(s, { x: a.x + ((b.x - a.x) * t) / Math.max(n, 1), z: a.z + ((b.z - a.z) * t) / Math.max(n, 1) });
    if (k < 0 || s.zajete[k]) return false;
  }
  return true;
}

/**
 * 🧭 Trasa gracza od `od` do miejsca, z którego sięga rzeczy `cel` (prostokąt: z zasięgu rąk; punkt: najbliższa wolna
 * kratka). Najkrótsza po siatce, potem wygładzona (punkt pośredni tylko tam, gdzie prosto nie da się przejść).
 * Zwraca punkty BEZ startu; [] = już na miejscu; null = nie dojdzie. Gracz stojący w kratce zajętej (wypchnięty
 * na krawędź) rusza z najbliższej wolnej.
 */
export function trasa(s: Siatka, od: Punkt, cel: Prostokat | Punkt, zasieg = ZASIEG_RECE - ZAPAS): Punkt[] | null {
  let k0 = kratka(s, od);
  if (k0 < 0 || s.zajete[k0]) {
    let naj = -1, d = Infinity;
    for (let k = 0; k < s.zajete.length; k++) {
      if (s.zajete[k]) continue;
      const p = punkt(s, k), dd = Math.hypot(p.x - od.x, p.z - od.z);
      if (dd < d) { d = dd; naj = k; }
    }
    if (naj < 0 || d > 1) return null;
    k0 = naj;
  }
  const { doszedl, skad } = rozlej(s, k0);
  const prost = 'x0' in cel;
  const ocena = (k: number) => { const p = punkt(s, k); return prost ? odlegloscDo(cel, p.x, p.z) : Math.hypot(p.x - cel.x, p.z - cel.z); };
  if (prost && odlegloscDo(cel, od.x, od.z) <= zasieg) return [];
  // cel: najbliższa od startu kratka w zasięgu (prostokąt) albo najbliższa celowi kratka (punkt)
  let meta = -1, najlepsza = Infinity, kroki = Infinity;
  const glebokosc = (k: number) => { let n = 0; for (let x = k; skad[x] >= 0; x = skad[x]) n++; return n; };
  for (let k = 0; k < doszedl.length; k++) {
    if (!doszedl[k]) continue;
    const o = ocena(k);
    if (prost) { if (o <= zasieg) { const g = glebokosc(k); if (g < kroki) { kroki = g; meta = k; } } }
    else if (o < najlepsza - 1e-9) { najlepsza = o; meta = k; }
  }
  if (meta < 0) return null;
  const sciezka: Punkt[] = [];
  for (let k = meta; k >= 0 && k !== k0; k = skad[k]) sciezka.unshift(punkt(s, k));
  if (!sciezka.length) return [];
  const wynik: Punkt[] = [];
  let z: Punkt = od;
  for (let i = 0; i < sciezka.length;) {
    let j = sciezka.length - 1;
    while (j > i && !prosto(s, z, sciezka[j])) j--;
    wynik.push(sciezka[j]); z = sciezka[j]; i = j + 1;
  }
  return wynik;
}

export function sprawdzDojscie(m: ManifestPokoju): WynikDojscia {
  const { prostokaty, przeszkody, nieznane } = prostokatyManifestu(m);
  const problemy = nieznane.map((e) => `${e.id}: nie znam rozmiaru (${e.bryla ?? e.ksztalt}) — tylko bryły z lekkiego katalogu`);
  if (problemy.length) return { ok: false, problemy, wolne: 0 };
  const siatka = zbudujSiatke(m.wymiary, przeszkody);
  const { nx, nz, pX, pZ, zajete } = siatka;
  const cx = (i: number) => -pX + i * KROK, cz = (j: number) => -pZ + j * KROK;
  const si = Math.round((m.start.x + pX) / KROK), sj = Math.round((m.start.z + pZ) / KROK);
  if (si < 0 || si >= nx || sj < 0 || sj >= nz || zajete[si * nz + sj]) return { ok: false, problemy: ['start: gracz zaczyna w czymś albo w ścianie'], wolne: 0 };
  const { doszedl, ile } = rozlej(siatka, si * nz + sj);
  const wolnych = zajete.reduce((s, z) => s + (z ? 0 : 1), 0);
  const zasieg = ZASIEG_RECE - ZAPAS;
  const siega = (p: Prostokat) => {
    const i0 = Math.max(0, Math.floor((p.x0 - zasieg + pX) / KROK)), i1 = Math.min(nx - 1, Math.ceil((p.x1 + zasieg + pX) / KROK));
    const j0 = Math.max(0, Math.floor((p.z0 - zasieg + pZ) / KROK)), j1 = Math.min(nz - 1, Math.ceil((p.z1 + zasieg + pZ) / KROK));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if (!doszedl[i * nz + j]) continue;
      const x = cx(i), z = cz(j);
      if (Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1)) <= zasieg) return true;
    }
    return false;
  };
  for (const e of [...m.obiekty.filter((o) => o.akcja), ...m.skarby]) {
    if (!siega(prostokaty.get(e.id)!)) problemy.push(`${e.id}: gracz do tego nie dojdzie (coś zastawia drogę)`);
  }
  return { ok: !problemy.length, problemy, wolne: wolnych ? ile / wolnych : 0 };
}
