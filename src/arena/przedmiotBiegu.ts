/**
 * ✨ Przedmiot biegu (ACH SQUER A2): słowo wypowiedziane na Ołtarzu Słowa w Mini-Katedrze idzie z graczem na arenę.
 * Żyje w sessionStorage karty (jak bieg Towarzysza) — zamknięta karta = nowy bieg bez przedmiotu. Zapisujemy SŁOWO,
 * nie cechy: arena czyta je zasadami (`przedmiotZeSlowa`), a cechy, o których słowo milczy, dostaje z ziarna rundy.
 */
import { przedmiotZeSlowa, MAX_SLOWA } from './zasady.ts';

const KLUCZ = 'room-companion:przedmiot-areny';
const ZAPAS = { rodzaj: 'klucz', material: 'drewno', zywiol: 'woda' };

/** Zapamiętuje słowo tylko wtedy, gdy mówi coś o przedmiocie (rodzaj, materiał albo żywioł). */
export function zapamietajSlowo(slowo: string): boolean {
  const s = String(slowo ?? '').trim().slice(0, MAX_SLOWA);
  if (!s || !przedmiotZeSlowa(s, ZAPAS).rozpoznane.length) return false;
  try { sessionStorage.setItem(KLUCZ, JSON.stringify({ slowo: s, czas: Date.now() })); return true; } catch { return false; }
}
export function czytajSlowo(): string | null {
  try { const j = JSON.parse(sessionStorage.getItem(KLUCZ) ?? 'null') as { slowo?: unknown } | null; return typeof j?.slowo === 'string' && j.slowo ? j.slowo.slice(0, MAX_SLOWA) : null; } catch { return null; }
}
export const zapomnijSlowo = () => { try { sessionStorage.removeItem(KLUCZ); } catch { /* prywatne okno */ } };
