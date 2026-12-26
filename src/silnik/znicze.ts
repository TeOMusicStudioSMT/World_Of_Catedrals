/**
 * 🕯️ Znicze (Sala Portalu, pokój 7): kule zapalane w kolejności grupy. Następny numer zapala swoją kulę, zły gasi
 * CAŁĄ grupę (zaczynasz od nowa), a ostatni daje flagę `daje` — od tej chwili grupa płonie na stałe (flaga świata).
 * Częściowo zapalona grupa żyje tylko do przeładowania: zapamiętana jest wyłącznie zdobyta flaga.
 * Blask = kula światła i lampka nad szczytem bryły (wysokość z manifestu), wygasa i rośnie płynnie.
 */
import { moc } from './mocReliktow.ts';
import * as THREE from 'three';
import type { Obiekt } from './manifest.ts';
import type { ElementPokoju } from './pokoj.ts';
import { zapalKule, type WynikZnicza } from './zasady.ts';

type Znicz = Extract<NonNullable<Obiekt['akcja']>, { rodzaj: 'znicz' }>;
export type { WynikZnicza };

export interface Znicze {
  zapal(id: string): WynikZnicza;
  krok(dt: number, czas: number): void;
  /** Ile kul płonie w każdej grupie. */
  stan(): Record<string, number>;
}

export function utworzZnicze(elementy: Map<string, ElementPokoju>, flagi: { ma(f: string): boolean; daj(f?: string): boolean }): Znicze {
  const grupy = new Map<string, { n: number; zapalone: number; daje?: string; pomylki?: number }>();
  const znicze = new Map<string, { el: ElementPokoju; a: Znicz; kula: THREE.Mesh; swiatlo: THREE.PointLight; jasnosc: number }>();
  const mat = () => new THREE.MeshBasicMaterial({ color: '#ffe3a3', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (const el of elementy.values()) {
    const a = (el.def as Obiekt).akcja;
    if (el.rodzaj !== 'obiekt' || a?.rodzaj !== 'znicz') continue;
    const g = grupy.get(a.grupa) ?? { n: 0, zapalone: 0 };
    g.n++; if (a.daje) g.daje = a.daje;
    grupy.set(a.grupa, g);
    const y = (el.def as Obiekt).wysokosc * 0.94;
    const kula = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 12), mat());
    kula.position.y = y; kula.renderOrder = 5;
    const swiatlo = new THREE.PointLight('#ffd58a', 0, 7, 1.5);
    swiatlo.position.y = y;
    el.grupa.add(kula, swiatlo);
    znicze.set(el.id, { el, a, kula, swiatlo, jasnosc: 0 });
  }
  for (const g of grupy.values()) if (g.daje && flagi.ma(g.daje)) g.zapalone = g.n;
  return {
    zapal(id) {
      const z = znicze.get(id);
      if (!z) return 'brak';
      const g = grupy.get(z.a.grupa)!;
      const w = zapalKule(g.zapalone, g.n, z.a.kolejnosc);
      // 🌀 relikty Krzemika z TeoQuest: tyle pomyłek kule wybaczają, zanim zgasną
      if (w.wynik === 'zgasly' && g.zapalone > 0 && (g.pomylki ?? 0) < moc('krzemik')) { g.pomylki = (g.pomylki ?? 0) + 1; return 'osloniete'; }
      if (w.wynik === 'zgasly') g.pomylki = 0;
      g.zapalone = w.zapalone;
      if (w.wynik === 'gotowe') flagi.daj(g.daje);
      return w.wynik;
    },
    krok(dt, czas) {
      for (const z of znicze.values()) {
        const g = grupy.get(z.a.grupa)!;
        const cel = z.a.kolejnosc <= g.zapalone ? 1 : 0;
        z.jasnosc += (cel - z.jasnosc) * Math.min(1, dt * 4);
        const puls = 1 + Math.sin(czas * 2.2 + z.a.kolejnosc) * 0.08;
        (z.kula.material as THREE.MeshBasicMaterial).opacity = z.jasnosc * 0.55;
        z.kula.scale.setScalar(0.6 + z.jasnosc * 0.4 * puls);
        z.swiatlo.intensity = z.jasnosc * 2.6 * puls;
      }
    },
    stan: () => Object.fromEntries([...grupy].map(([k, g]) => [k, g.zapalone])),
  };
}
