/**
 * 🧱 Proste bryły zastępcze (`ksztalt` w manifeście) dla rzeczy, których Składnica jeszcze nie ma:
 * stoły, ławy, beczki… Każdy kształt jest zbudowany na wysokość 1, stoi na y = 0 i jest wyśrodkowany,
 * więc silnik skaluje go tym samym `wysokosc` co bryły GLB. Stado albo New Era podmienią je na prawdziwe bryły.
 */
import * as THREE from 'three';
import type { Ksztalt } from './manifest.ts';
import { rysujPlansze } from './plansza.ts';
import { materialPowierzchni } from './tekstury.ts';

const mat = (kolor: string, r = 0.82) => new THREE.MeshStandardMaterial({ color: kolor, roughness: r, metalness: 0.02 });
/** Dodaje siatkę do grupy w punkcie (x, y, z). (Uwaga: `g.add(…)` zwraca GRUPĘ, nie siatkę.) */
const wstaw = (g: THREE.Group, s: THREE.Mesh, x: number, y: number, z: number, obrotX = 0) => {
  s.position.set(x, y, z);
  s.rotation.x = obrotX;
  g.add(s);
};
const pudlo = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = h / 2, z = 0) => {
  const s = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  s.position.set(x, y, z);
  return s;
};

/** Napis tablicy: tytuł (nazwa obiektu) i tekst (wskazówka). */
export interface Napis { tytul: string; tekst: string }

/** `drewno` (pokój z motywem): stoły, ławy, lady, skrzynie i beczki dostają fakturę desek zamiast gładkiego koloru. */
export function zbudujKsztalt(ksztalt: Ksztalt, kolor: string | null, napis?: Napis, drewno = false): THREE.Group {
  const g = new THREE.Group();
  const k = kolor ?? '#8a6a48';
  const zDrewna = drewno && ['skrzynia', 'beczka', 'stol', 'lawa', 'lada', 'plyta'].includes(ksztalt);
  const m = zDrewna ? materialPowierzchni('deski', k, 7) : mat(k);
  const ciemniejszy = new THREE.Color(k).multiplyScalar(0.55).getStyle();
  const ciemny = zDrewna ? materialPowierzchni('deski', ciemniejszy, 8) : mat(ciemniejszy);
  switch (ksztalt) {
    case 'skrzynia':
      g.add(pudlo(1.4, 1, 1, m));
      g.add(pudlo(1.44, 0.08, 1.04, ciemny, 0, 0.7));
      break;
    case 'beczka': {
      wstaw(g, new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1, 18), m), 0, 0.5, 0);
      for (const y of [0.15, 0.85]) wstaw(g, new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.025, 6, 24), ciemny), 0, y, 0, Math.PI / 2);
      break;
    }
    case 'stol':
      g.add(pudlo(2, 0.08, 1, m, 0, 0.96));
      for (const [x, z] of [[-0.9, -0.4], [0.9, -0.4], [-0.9, 0.4], [0.9, 0.4]]) g.add(pudlo(0.08, 0.92, 0.08, ciemny, x, 0.46, z));
      break;
    case 'lawa':
      g.add(pudlo(2.4, 0.14, 0.6, m, 0, 0.93));
      for (const x of [-1, 1]) g.add(pudlo(0.1, 0.86, 0.5, ciemny, x, 0.43));
      break;
    case 'lada':
      g.add(pudlo(3.2, 0.92, 0.7, ciemny));
      g.add(pudlo(3.3, 0.08, 0.8, m, 0, 0.96));
      break;
    case 'kolumna':
      wstaw(g, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1, 14), m), 0, 0.5, 0);
      break;
    case 'kula':
      wstaw(g, new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), mat(k, 0.35)), 0, 0.5, 0);
      break;
    case 'tablica': {
      // rama z ciemnego drewna 1,5 × 1, przód (+z) = pergamin z napisem; `kolor` = barwa pergaminu
      const rama = mat('#3a2412', 0.75);
      g.add(pudlo(1.5, 1, 0.05, rama, 0, 0.5, 0));
      const tex = new THREE.CanvasTexture(rysujPlansze(napis?.tytul ?? '', napis?.tekst ?? '', kolor));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const papier = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.9), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
      papier.position.set(0, 0.5, 0.027);
      papier.name = 'papier';
      g.add(papier);
      break;
    }
    case 'plyta':
      g.add(pudlo(0.5, 1, 0.04, m));
      g.add(pudlo(0.04, 0.04, 0.06, ciemny, 0.18, 0.5, 0.03));
      break;
  }
  return g;
}
