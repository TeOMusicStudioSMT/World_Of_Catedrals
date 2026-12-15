/**
 * 🧱 Proste bryły zastępcze (`ksztalt` w manifeście) dla rzeczy, których Składnica jeszcze nie ma:
 * stoły, ławy, beczki… Każdy kształt jest zbudowany na wysokość 1, stoi na y = 0 i jest wyśrodkowany,
 * więc silnik skaluje go tym samym `wysokosc` co bryły GLB. Stado albo New Era podmienią je na prawdziwe bryły.
 */
import * as THREE from 'three';
import type { Ksztalt } from './manifest.ts';
import { rysujPlansze } from './plansza.ts';
import { materialPowierzchni } from './tekstury.ts';
import { ksztaltOkna, teksturaRun, teksturaWitraza } from './zima.ts';

/** Geometria płaska z obrysu, z UV rozciągniętym na prostokąt obrysu (0–1), żeby tekstura pasowała do okna. */
const plaskiObrys = (k: THREE.Shape) => {
  const geo = new THREE.ShapeGeometry(k, 16);
  geo.computeBoundingBox();
  const b = geo.boundingBox!, uv = geo.attributes.uv as THREE.BufferAttribute, poz = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (poz.getX(i) - b.min.x) / (b.max.x - b.min.x), (poz.getY(i) - b.min.y) / (b.max.y - b.min.y));
  return geo;
};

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
    case 'witraz': {
      // okno gotyckie 0,45 × 1 (dół na y = 0), przód +z: kamienna rama, świecące szkło, parapet ze śniegiem
      const kamien = mat(kolor ?? '#9aa3ae', 0.9);
      const rama = new THREE.Mesh(new THREE.ExtrudeGeometry(ksztaltOkna(0.53), { depth: 0.05, bevelEnabled: false, curveSegments: 16 }), kamien);
      rama.position.z = -0.02;
      g.add(rama);
      const tex = teksturaWitraza(1);
      const szklo = new THREE.Mesh(plaskiObrys(ksztaltOkna(0.45)), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.85, roughness: 0.35 }));
      szklo.position.set(0, 0, 0.032);
      szklo.name = 'papier';   // nie rzuca cienia (jak papier tablicy)
      g.add(szklo);
      g.add(pudlo(0.6, 0.04, 0.12, kamien, 0, -0.02, 0.05));
      g.add(pudlo(0.56, 0.025, 0.1, mat('#eef4fb', 0.95), 0, 0.01, 0.05));
      break;
    }
    case 'runy': {
      // lodowe runy 0,8 × 1 na drzwiach: jarząca się płaszczyzna (addytywnie), bez kolizji z oświetleniem sceny
      const tex = teksturaRun(1);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: kolor ?? '#ffffff' }));
      p.position.y = 0.5;
      p.name = 'runy';
      g.add(p);
      break;
    }
    case 'pulpit': {
      // pulpit z otwartą księgą: noga, skośny blat, dwie stronice
      const ciemne = ciemny;
      g.add(pudlo(0.5, 0.06, 0.4, ciemne, 0, 0.03));
      g.add(pudlo(0.14, 0.72, 0.14, ciemne, 0, 0.42));
      const blat = pudlo(0.62, 0.05, 0.46, m, 0, 0, 0);
      const ksiega = new THREE.Group();
      ksiega.add(blat);
      const strona = mat('#efe2c0', 0.95);
      for (const x of [-0.14, 0.14]) {
        const s = pudlo(0.27, 0.02, 0.36, strona, x, 0.035, 0);
        s.rotation.z = x < 0 ? 0.06 : -0.06;
        ksiega.add(s);
      }
      ksiega.position.set(0, 0.82, 0);
      ksiega.rotation.x = 0.35;
      g.add(ksiega);
      break;
    }
    case 'swiecznik': {
      // żelazny świecznik: trójnóg, trzon, poprzeczka, trzy świece z płomieniem (światło daje manifest)
      const zelazo = new THREE.MeshStandardMaterial({ color: '#1d1d20', roughness: 0.55, metalness: 0.7 });
      for (let i = 0; i < 3; i++) {
        const noga = pudlo(0.03, 0.03, 0.22, zelazo, 0, 0.02, 0);
        noga.rotation.y = (i / 3) * Math.PI * 2;
        noga.translateZ(0.09);
        g.add(noga);
      }
      wstaw(g, new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.78, 8), zelazo), 0, 0.42, 0);
      g.add(pudlo(0.42, 0.025, 0.04, zelazo, 0, 0.8));
      const wosk = mat(kolor ?? '#f3ead6', 0.7);
      const ogien = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
      for (const x of [-0.19, 0, 0.19]) {
        const h = x === 0 ? 0.16 : 0.12;
        wstaw(g, new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, h, 10), wosk), x, 0.815 + h / 2, 0);
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), ogien);
        p.scale.set(1, 1.8, 1);
        p.name = 'plomien';
        wstaw(g, p, x, 0.815 + h + 0.025, 0);
      }
      break;
    }
    case 'plyta':
      g.add(pudlo(0.5, 1, 0.04, m));
      g.add(pudlo(0.04, 0.04, 0.06, ciemny, 0.18, 0.5, 0.03));
      break;
  }
  return g;
}
