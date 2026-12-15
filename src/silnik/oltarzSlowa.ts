/**
 * ✨ Ołtarz Słowa: bryła z mostu materializuje się na oczach gracza. Słowo → `POST /api/swiaty-katedry/slowo` (Sculta
 * liczy w moście z przepisu warsztatu) → GLB → rośnie od zera do `wysokosc` w ~1,2 s, z błyskiem złotego światła
 * i obrotem. Nowe słowo zastępuje poprzednią bryłę; nic się nie zapisuje (żyje do przeładowania).
 * Most śpi albo odmawia (tunel: Straż 403, nieznane słowo 404, brak Sculty 503) = komunikat z powodem, nic nie udajemy.
 */
import { t } from '../jezyk.ts';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { doWysokosci } from './pokoj.ts';
import type { Wektor3 } from './manifest.ts';

export interface WynikSlowa { ok: boolean; slowo?: string; komunikat: string; ms?: number; zPamieci?: boolean; slowa?: string[] }
export interface OltarzSlowa {
  stworz(slowo: string, miejsce: Wektor3, wysokosc: number): Promise<WynikSlowa>;
  slowa(): Promise<string[] | null>;
  krok(dt: number, czas: number): void;
  /** Słowo bryły, która teraz stoi (do testów). */
  obecne(): string | null;
}

const CZAS_WZROSTU = 1.2;

export function utworzOltarzSlowa(scena: THREE.Scene): OltarzSlowa {
  const loader = new GLTFLoader();
  let biezaca: { slowo: string; grupa: THREE.Group; swiatlo: THREE.PointLight; t: number } | null = null;
  let pamiecSlow: string[] | null = null;

  const usun = () => {
    if (!biezaca) return;
    scena.remove(biezaca.grupa);
    biezaca.grupa.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    biezaca = null;
  };

  return {
    async slowa() {
      if (pamiecSlow) return pamiecSlow;
      try {
        const r = await fetch('/api/swiaty-katedry/slowa');
        const j = await r.json();
        if (r.ok && Array.isArray(j.slowa)) pamiecSlow = j.slowa as string[];
      } catch { /* most śpi */ }
      return pamiecSlow;
    },
    async stworz(slowo, miejsce, wysokosc) {
      let r: Response;
      try {
        r = await fetch('/api/swiaty-katedry/slowo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slowo }) });
      } catch {
        return { ok: false, komunikat: t('Ołtarz milczy: most Katedry nie odpowiada.', 'The altar is silent: the Cathedral bridge does not answer.') };
      }
      const j = await r.json().catch(() => ({})) as { adres?: string; slowo?: string; ms?: number; zPamieci?: boolean; message?: string; slowa?: string[] };
      if (r.status === 403) return { ok: false, komunikat: t('Ołtarz słucha tylko na komputerze Katedry.', 'The altar listens only on the Cathedral computer.') };
      if (!r.ok || !j.adres) return { ok: false, komunikat: j.message || t(`Ołtarz milczy (${r.status}).`, `The altar is silent (${r.status}).`), slowa: j.slowa };
      let model: THREE.Object3D;
      try { model = (await loader.loadAsync(j.adres)).scene; }
      catch { return { ok: false, komunikat: t('Bryła przyszła, ale nie dała się wczytać.', 'The model arrived but would not load.') }; }
      usun();
      const grupa = new THREE.Group();
      const w = doWysokosci(model, wysokosc);
      w.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      grupa.add(w);
      grupa.position.set(miejsce[0], miejsce[1], miejsce[2]);
      grupa.scale.setScalar(0.001);
      grupa.name = `slowo-${j.slowo}`;
      const swiatlo = new THREE.PointLight('#ffd98a', 0, 5, 1.6);
      swiatlo.position.set(0, wysokosc * 0.6, 0);
      grupa.add(swiatlo);
      scena.add(grupa);
      biezaca = { slowo: j.slowo!, grupa, swiatlo, t: 0 };
      return { ok: true, slowo: j.slowo, ms: j.ms, zPamieci: j.zPamieci, komunikat: t(`✨ Słowo „${j.slowo}” staje się bryłą.`, `✨ The word “${j.slowo}” becomes a shape.`) };
    },
    krok(dt, czas) {
      if (!biezaca) return;
      biezaca.t += dt;
      const p = Math.min(1, biezaca.t / CZAS_WZROSTU);
      const e = 1 - Math.pow(1 - p, 3);   // wyhamowuje pod koniec
      biezaca.grupa.scale.setScalar(Math.max(0.001, e));
      biezaca.grupa.rotation.y = (1 - e) * Math.PI * 2 + Math.sin(czas * 0.6) * 0.12 * e;
      // błysk przy narodzinach, potem spokojny blask
      biezaca.swiatlo.intensity = p < 1 ? 6 * Math.sin(p * Math.PI) + 1.2 * p : 1.2 + Math.sin(czas * 2) * 0.25;
    },
    obecne: () => biezaca?.slowo ?? null,
  };
}
