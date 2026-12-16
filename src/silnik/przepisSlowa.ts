/**
 * ✨ Wolne słowo na Ołtarzu (Fala 1, F1b): polecenie dla modelu AI gracza i odczyt jego odpowiedzi.
 *
 * Model nie pisze kodu Sculty — tylko mały przepis JSON z pięciu kształtów. Most sprawdza go ściśle i sam składa z niego
 * `.sculta` (TeO_Genesis/services/PrzepisSlowa.js — granice liczb są TAM; tu tylko polecenie i wyłuskanie JSON-a).
 * Klucz API chmury zostaje w przeglądarce: pytamy tym samym `zapytajModel`, co Towarzysz.
 */
import { t } from '../jezyk.ts';

export const PRZYKLAD_PRZEPISU = {
  czesci: [
    { ksztalt: 'cyl', wym: [0.16, 0.03], poz: [0, 0, 0.015], kolor: [0.95, 0.75, 0.35], metal: 0.95, szorstkosc: 0.25 },
    { ksztalt: 'cyl', wym: [0.03, 0.2], poz: [0, 0, 0.13], kolor: [0.95, 0.75, 0.35], metal: 0.95, szorstkosc: 0.25 },
    { ksztalt: 'sphere', wym: [0.055], poz: [0, 0, 0.2], kolor: [0.95, 0.75, 0.35], metal: 0.95, szorstkosc: 0.25 },
    { ksztalt: 'cone', wym: [0.06, 0.16, 0.22], poz: [0, 0, 0.38], kolor: [0.95, 0.75, 0.35], metal: 0.95, szorstkosc: 0.25 },
    { ksztalt: 'cyl', wym: [0.15, 0.006], poz: [0, 0, 0.485], kolor: [0.55, 0.04, 0.08], szorstkosc: 0.15, blask: 0.3 },
    { ksztalt: 'torus', wym: [0.16, 0.012], poz: [0, 0, 0.49], kolor: [0.95, 0.75, 0.35], metal: 0.95, szorstkosc: 0.25 },
  ],
};
const PRZYKLAD = JSON.stringify(PRZYKLAD_PRZEPISU);

const SYSTEM_PL = `Jesteś rzeźbiarzem Ołtarza Słowa w grze. Gracz podaje słowo albo krótki opis, a ty składasz z prostych brył jego wizerunek.
Odpowiadasz WYŁĄCZNIE jednym obiektem JSON: {"czesci": [ ... ]}, 3–12 części, bez komentarzy i bez kodu.
Każda część: {"ksztalt", "wym", "poz", "obrot"?, "kolor", "metal"?, "szorstkosc"?, "blask"?}
- ksztalt i wym (metry, każdy wymiar 0.005–1.5): "box" [szer, głęb, wys] · "cyl" [promień, wys] · "cone" [promień dołu, promień góry (0 = szpic), wys] · "sphere" [promień] · "torus" [promień pierścienia, grubość < promień]
- poz [x, y, z] = ŚRODEK części, każde ±1.5 m; oś Z do góry, bryła stoi na z = 0 (najniższa część zaczyna się na z = 0); całość ~0.4–0.9 m wysokości
- obrot [rx, ry, rz] w stopniach (np. torus stojący pionowo: [90, 0, 0]); domyślnie [0, 0, 0]
- kolor [r, g, b] po 0–1; metal i szorstkosc 0–1; blask 0–1 = świecenie w kolorze części (płomień, klejnot, magia)
Części mają się stykać lub przenikać — żadna nie wisi w powietrzu.
Przykład („kielich”): ${PRZYKLAD}`;

const SYSTEM_EN = `You are the sculptor of the Altar of the Word in a game. The player gives a word or a short description, and you build its likeness from simple shapes.
Reply with ONLY one JSON object: {"czesci": [ ... ]}, 3–12 parts, no comments and no code. Keep the Polish field names exactly as shown.
Each part: {"ksztalt", "wym", "poz", "obrot"?, "kolor", "metal"?, "szorstkosc"?, "blask"?}
- ksztalt and wym (metres, every size 0.005–1.5): "box" [width, depth, height] · "cyl" [radius, height] · "cone" [bottom radius, top radius (0 = point), height] · "sphere" [radius] · "torus" [ring radius, thickness < radius]
- poz [x, y, z] = CENTRE of the part, each ±1.5 m; Z is up, the shape stands on z = 0 (the lowest part starts at z = 0); whole shape ~0.4–0.9 m tall
- obrot [rx, ry, rz] in degrees (e.g. an upright torus: [90, 0, 0]); default [0, 0, 0]
- kolor [r, g, b] each 0–1; metal (metalness) and szorstkosc (roughness) 0–1; blask 0–1 = glow in the part's colour (flame, gem, magic)
Parts must touch or overlap — none floats in the air.
Example ("chalice"): ${PRZYKLAD}`;

export const SYSTEM_RZEZBIARZA = t(SYSTEM_PL, SYSTEM_EN);

/** Polecenie dla modelu; `bledy` = powody, dla których most odrzucił poprzedni przepis (jedna poprawka). */
export function pytanieOPrzepis(slowo: string, bledy?: string[]): string {
  const s = slowo.trim().slice(0, 60);
  const poprawka = bledy?.length
    ? t(`\nTwój poprzedni przepis odrzucono: ${bledy.join('; ')}. Popraw te miejsca.`, `\nYour previous recipe was rejected: ${bledy.join('; ')}. Fix those points.`)
    : '';
  return t(`Słowo gracza: „${s}”.${poprawka}\nTwój przepis (jeden obiekt JSON):`, `The player's word: “${s}”.${poprawka}\nYour recipe (one JSON object):`);
}

/** Tekst odpowiedzi modelu → obiekt JSON (także w bloku ``` albo z gadaniem dookoła); nic sensownego = null. */
export function czytajPrzepis(tekst: string): Record<string, unknown> | null {
  const bez = tekst.replace(/<think>[\s\S]*?<\/think>/g, '');
  const a = bez.indexOf('{'), b = bez.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const j = JSON.parse(bez.slice(a, b + 1)) as unknown;
    return j && typeof j === 'object' && !Array.isArray(j) ? j as Record<string, unknown> : null;
  } catch { return null; }
}
