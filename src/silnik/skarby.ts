/**
 * 💎 Skarby: ukryte odsłaniają się, gdy gracz podejdzie (ODSLONA), a z daleka (SZEPT) szepczą podpowiedź.
 * Zebrane pamięta przeglądarka, osobno dla każdego świata (`swiaty-katedry:skarby:<swiat>` → ["pokoj/id", …]).
 * Etap 1: zapis lokalny. Wspólny stan w moście przyjdzie razem z trasami manifestu (krok 4).
 */
import { moc, zasiegOdsloniecia, zasiegSzeptu } from './mocReliktow.ts';
import * as THREE from 'three';
import type { ElementPokoju } from './pokoj.ts';
import type { Skarb } from './manifest.ts';


/** Zasięgi bez reliktów; Towarzysz AI i jego symulator liczą właśnie nimi. */
export const ODSLONA = 2.2;
export const SZEPT = 4.5;

export const kluczSkarbow = (swiat: string) => `swiaty-katedry:skarby:${swiat}`;
const klucz = kluczSkarbow;

export function wczytajZebrane(swiat: string, pokoj: string): Set<string> {
  try {
    const lista: unknown = JSON.parse(localStorage.getItem(klucz(swiat)) ?? '[]');
    if (!Array.isArray(lista)) return new Set();
    return new Set(lista.filter((x): x is string => typeof x === 'string' && x.startsWith(`${pokoj}/`)).map((x) => x.slice(pokoj.length + 1)));
  } catch { return new Set(); }
}

export function zapiszZebrany(swiat: string, pokoj: string, id: string) {
  let lista: string[] = [];
  try { const l: unknown = JSON.parse(localStorage.getItem(klucz(swiat)) ?? '[]'); if (Array.isArray(l)) lista = l.filter((x) => typeof x === 'string'); } catch { /* zaczynamy od zera */ }
  if (!lista.includes(`${pokoj}/${id}`)) lista.push(`${pokoj}/${id}`);
  localStorage.setItem(klucz(swiat), JSON.stringify(lista));
}

export interface Skarbiec {
  zebrane: Set<string>;
  /** Wołane co klatkę: odsłania ukryte, kręci małe skarby, pulsuje blaskiem. Zwraca podpowiedź najbliższego ukrytego w zasięgu szeptu. */
  krok(p: THREE.Vector3, czas: number): string | null;
  zbierz(el: ElementPokoju): void;
}

export function utworzSkarbiec(swiat: string, pokoj: string, elementy: Map<string, ElementPokoju>): Skarbiec {
  const zebrane = wczytajZebrane(swiat, pokoj);
  const skarby = [...elementy.values()].filter((e) => e.rodzaj === 'skarb');
  const blaski = new Map<string, THREE.PointLight>();
  for (const el of skarby) {
    const s = el.def as Skarb;
    if (zebrane.has(el.id)) { el.grupa.visible = false; continue; }
    el.grupa.visible = !s.ukryty;
    const blask = new THREE.PointLight(0xffd27a, 0, 2.5, 2);
    blask.position.y = s.wysokosc * 0.6;
    el.grupa.add(blask);
    blaski.set(el.id, blask);
  }
  return {
    zebrane,
    krok(p, czas) {
      let szept: string | null = null;
      let dSzeptu = zasiegSzeptu(moc('ksiezycak'));
      for (const el of skarby) {
        if (zebrane.has(el.id)) continue;
        const s = el.def as Skarb;
        const d = Math.hypot(el.grupa.position.x - p.x, el.grupa.position.z - p.z);
        if (!el.grupa.visible && d <= zasiegOdsloniecia(moc('morzyk'))) el.grupa.visible = true;
        if (!el.grupa.visible && s.podpowiedz && d <= dSzeptu) { dSzeptu = d; szept = s.podpowiedz; }
        const blask = blaski.get(el.id);
        if (blask && el.grupa.visible) blask.intensity = 1.2 + Math.sin(czas * 3) * 0.6;
        if (el.grupa.visible && s.wysokosc < 0.5) el.grupa.rotation.y = czas * 0.9;
      }
      return szept;
    },
    zbierz(el) {
      zebrane.add(el.id);
      el.grupa.visible = false;
      zapiszZebrany(swiat, pokoj, el.id);
    },
  };
}
