/**
 * 🤝 Co jest w zasięgu ręki: najbliższy obiekt z akcją albo odsłonięty, niezebrany skarb.
 * Odległość liczona do krawędzi prostokąta bryły (nie do jej środka), bo do lady podchodzi się z boku.
 */
import { t } from '../jezyk.ts';
import * as THREE from 'three';
import type { ElementPokoju } from './pokoj.ts';
import type { Obiekt } from './manifest.ts';

export const ZASIEG = 1.1;

export function odlegloscDoBryly(p: THREE.Vector3, b: THREE.Box3): number {
  const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x);
  const dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z);
  return Math.hypot(dx, dz);
}

/** Co zrobi [E]. `flagi` = odkrycia gracza: zamknięte dostaje 🔒, rozwiązana zagadka staje się „Obejrzyj”. */
export function czasownik(el: ElementPokoju, flagi?: { spelnia(w?: string[]): boolean; ma(f: string): boolean }): string {
  if (el.rodzaj === 'skarb') return t('Zabierz', 'Take');
  const a = (el.def as Obiekt).akcja;
  if (!a) return '';
  if (flagi && !flagi.spelnia(a.wymaga)) return '🔒';
  switch (a.rodzaj) {
    case 'dialog': return t('Porozmawiaj:', 'Talk:');
    case 'opis': return t('Obejrzyj:', 'Examine:');
    case 'wskazowka': return t('Przeczytaj:', 'Read:');
    case 'zagadka': return flagi && a.daje && flagi.ma(a.daje) ? t('Obejrzyj:', 'Examine:') : t('Rozwiąż:', 'Solve:');
    case 'pokretlo': return t('Obróć:', 'Turn:');
    case 'kurs': return flagi && a.daje && flagi.ma(a.daje) ? t('Obejrzyj:', 'Examine:') : t('Wyznacz kurs:', 'Plot course:');
    case 'receptura': return flagi && a.daje && flagi.ma(a.daje) ? t('Obejrzyj:', 'Examine:') : t('Warz:', 'Brew:');
    case 'znicz': return t('Zapal:', 'Light:');
    case 'brama': return t('Wejdź:', 'Enter:');
    case 'stworz_ze_slowa': return t('Wypowiedz słowo:', 'Speak a word:');
    case 'kreator': return t('Stwórz pokój:', 'Create room:');
    default: return t('Przejdź:', 'Go through:');
  }
}

/** Czy z elementem da się coś zrobić (skarb: odsłonięty i niezebrany). */
export function interaktywny(el: ElementPokoju, zebrane: Set<string>): boolean {
  if (el.stan === 'laduje' || !el.grupa.visible) return false;
  if (el.rodzaj === 'skarb') return el.grupa.visible && !zebrane.has(el.id);
  return (el.def as Obiekt).akcja !== null;
}

export function najblizszy(p: THREE.Vector3, elementy: Iterable<ElementPokoju>, zebrane: Set<string>): ElementPokoju | null {
  let naj: ElementPokoju | null = null;
  let d = ZASIEG;
  for (const el of elementy) {
    if (!interaktywny(el, zebrane)) continue;
    const o = odlegloscDoBryly(p, el.aabb);
    if (o <= d) { d = o; naj = el; }
  }
  return naj;
}

/** 🔎 Najbliższa rzecz do obejrzenia z bliska (O): każda widoczna, wczytana bryła w zasięgu — także bez akcji. */
export function najblizszyDoOgledzin(p: THREE.Vector3, elementy: Iterable<ElementPokoju>, zebrane: Set<string>): ElementPokoju | null {
  let naj: ElementPokoju | null = null;
  let d = ZASIEG;
  for (const el of elementy) {
    if (el.stan !== 'gotowa' || !el.grupa.visible || zebrane.has(el.id)) continue;
    const o = odlegloscDoBryly(p, el.aabb);
    if (o <= d) { d = o; naj = el; }
  }
  return naj;
}
