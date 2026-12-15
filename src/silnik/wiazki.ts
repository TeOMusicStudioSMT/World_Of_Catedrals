/**
 * 🔆 Wiązki światła (Latarnia w Grudniu, pokój 5): złote odcinki z manifestu (`wiazki`). Odcinek świeci, gdy gracz ma
 * wszystkie flagi `wymaga` — lustra to pokrętła, więc ustawione lustro dokłada odcinek, a obrócone dalej go gasi.
 * Wiązka nic nie daje: to obraz stanu flag. Rdzeń + miękka poświata (addytywnie, bez cieni), zapala się i gaśnie płynnie,
 * lekko „oddycha”; na końcu świecącego odcinka błysk (mała kula), żeby było widać, gdzie światło trafia.
 */
import * as THREE from 'three';
import type { Wiazka } from './manifest.ts';

export interface Wiazki {
  krok(dt: number): void;
  /** Id odcinków, które teraz świecą (do testów). */
  swieca(): string[];
}

export function utworzWiazki(scena: THREE.Scene, wiazki: Wiazka[], flagi: { spelnia(w?: string[]): boolean }): Wiazki {
  const odcinki = wiazki.map((w) => {
    const a = new THREE.Vector3(...w.od), b = new THREE.Vector3(...w.do);
    const dl = a.distanceTo(b);
    const grupa = new THREE.Group();
    grupa.position.copy(a).add(b).multiplyScalar(0.5);
    grupa.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const kolor = new THREE.Color(w.kolor);
    const mat = (op: number) => new THREE.MeshBasicMaterial({ color: kolor, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const rdzen = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, dl, 8, 1, true), mat(0.95));
    const poswiata = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, dl, 12, 1, true), mat(0.22));
    const blysk = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), mat(0.8));
    blysk.position.set(0, dl / 2, 0);
    for (const m of [rdzen, poswiata, blysk]) { m.castShadow = false; m.receiveShadow = false; m.renderOrder = 5; grupa.add(m); }
    scena.add(grupa);
    const sila = flagi.spelnia(w.wymaga) ? 1 : 0;
    grupa.visible = sila > 0;
    return { w, grupa, rdzen, poswiata, blysk, sila, czas: Math.random() * 10 };
  });
  return {
    krok(dt) {
      for (const o of odcinki) {
        const cel = flagi.spelnia(o.w.wymaga) ? 1 : 0;
        o.sila += (cel - o.sila) * Math.min(1, dt * 4);
        if (Math.abs(cel - o.sila) < 0.01) o.sila = cel;
        o.czas += dt;
        const puls = 0.85 + 0.15 * Math.sin(o.czas * 3.1);
        o.grupa.visible = o.sila > 0.01;
        (o.rdzen.material as THREE.MeshBasicMaterial).opacity = 0.95 * o.sila;
        (o.poswiata.material as THREE.MeshBasicMaterial).opacity = 0.22 * o.sila * puls;
        (o.blysk.material as THREE.MeshBasicMaterial).opacity = 0.8 * o.sila * puls;
        o.blysk.scale.setScalar(0.8 + 0.4 * puls);
      }
    },
    swieca: () => odcinki.filter((o) => flagi.spelnia(o.w.wymaga)).map((o) => o.w.id),
  };
}
