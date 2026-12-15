/**
 * 🧍 Bohater zamiast pionka (RooM Companion, Suweren 2026-12-15: „Podmień pionka na Kapitana Arkadiusza z animacjami”).
 *
 * Postać z lekkiego katalogu (`katalog/postaci/<nazwa>.glb`, scripts/zbierz-postaci.mjs) siada w grupie gracza:
 * kolizja, trasa, kamera i aura zostają bez zmian, zmienia się tylko to, co widać. Pionek chowa się dopiero, gdy postać
 * wczyta się bez błędu — brak pliku (świeży klon bez katalogu) = gra z pionkiem jak dawniej.
 *
 * Ruchy: stoi / idzie / biegnie wybiera prędkość (płynne przejścia), a `akcja()` gra raz mowi / macha / podnosi
 * i wraca do chodu albo stania.
 */
import { t } from '../jezyk.ts';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Postacie z lekkiego katalogu (te same id co POSTACIE w ustawienia.ts, bez `pionek`). */
export const POSTACI = {
  kapitan: { nazwa: t('Kapitan Arkadiusz', 'Captain Arkadiusz'), emoji: '⚓', wysokosc: 1.8 },
  wiesio: { nazwa: t('Wiesio Łącznik', 'Wiesio the Linker'), emoji: '🔗', wysokosc: 1.76 },
  bella: { nazwa: t('Bella Wizjonerka', 'Bella the Visionary'), emoji: '🔮', wysokosc: 1.7 },
  flashbob: { nazwa: t('Flash BoB Mechanik', 'Flash BoB the Mechanic'), emoji: '🔧', wysokosc: 1.76 },
  jadziunia: { nazwa: t('Jadziunia Archiwum', 'Jadziunia of the Archive'), emoji: '📚', wysokosc: 1.66 },
} as const;
export type Postac = keyof typeof POSTACI;
const plik = (p: Postac) => `katalog/postaci/${p}.glb`;
export type Akcja = 'mowi' | 'macha' | 'podnosi';

export interface Bohater {
  /** Co klatkę: dt i prędkość pozioma gracza (m/s). */
  krok(dt: number, predkosc: number): void;
  /** Ruch jednorazowy (rozmowa, zebranie skarbu). */
  akcja(a: Akcja): void;
  usun(): void;
}

const PROG_CHODU = 0.15, PROG_BIEGU = 3.4, CHOD = 2.6, BIEG = 4.4;

/** Wczytuje postać do grupy gracza. null = się nie udało (pionek zostaje). */
export async function zalozBohatera(grupa: THREE.Group, postac: Postac = 'kapitan'): Promise<Bohater | null> {
  const p = POSTACI[postac];
  let gltf;
  try { gltf = await new GLTFLoader().loadAsync(plik(postac)); } catch { return null; }
  const model = gltf.scene;
  // wysokość jak w Składnicy: stopy na podłodze, ~1,78 m
  const box = new THREE.Box3().setFromObject(model);
  const h = box.max.y - box.min.y;
  if (!(h > 1e-3)) return null;
  const skala = p.wysokosc / h;
  model.scale.setScalar(skala);
  model.position.y = -box.min.y * skala;
  model.rotation.y = Math.PI;   // Mixamo patrzy w +z, gracz w −z
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; }   // skinned mesh: obrys z pozy spoczynkowej bywa za mały
  });
  const pionek = grupa.children.filter((c) => (c as THREE.Mesh).isMesh && !c.userData.aura);
  for (const c of pionek) c.visible = false;
  const nosiciel = new THREE.Group();
  nosiciel.name = `bohater:${postac}`;
  nosiciel.add(model);
  grupa.add(nosiciel);

  const mikser = new THREE.AnimationMixer(model);
  const klip = (n: string) => gltf.animations.find((a) => a.name === n);
  const akcje = new Map<string, THREE.AnimationAction>();
  for (const n of ['stoi', 'idzie', 'biegnie', 'mowi', 'macha', 'podnosi']) {
    const c = klip(n);
    if (!c) continue;
    const a = mikser.clipAction(c);
    if (n === 'mowi' || n === 'macha' || n === 'podnosi') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    akcje.set(n, a);
  }
  let teraz: THREE.AnimationAction | null = null;
  let jednorazowa: THREE.AnimationAction | null = null;
  const przejdz = (n: string, czas = 0.25) => {
    const a = akcje.get(n);
    if (!a || a === teraz) return;
    a.reset().setEffectiveWeight(1).fadeIn(czas).play();
    teraz?.fadeOut(czas);
    teraz = a;
  };
  przejdz('stoi', 0);
  mikser.addEventListener('finished', (e) => { if (e.action === jednorazowa) jednorazowa = null; });

  return {
    krok(dt, v) {
      if (jednorazowa && v > PROG_CHODU) { jednorazowa = null; }   // ruszył — ruch jednorazowy ustępuje chodowi
      if (!jednorazowa) {
        if (v < PROG_CHODU) przejdz('stoi');
        else if (v < PROG_BIEGU) { przejdz('idzie'); akcje.get('idzie')!.timeScale = THREE.MathUtils.clamp(v / CHOD, 0.5, 1.4); }
        else { przejdz(akcje.has('biegnie') ? 'biegnie' : 'idzie'); (akcje.get('biegnie') ?? akcje.get('idzie'))!.timeScale = THREE.MathUtils.clamp(v / BIEG, 0.7, 1.3); }
      }
      mikser.update(Math.min(dt, 0.1));
    },
    akcja(n) {
      const a = akcje.get(n);
      if (!a) return;
      if (a === teraz) a.reset().play(); else przejdz(n, 0.2);
      jednorazowa = a;
    },
    usun() { mikser.stopAllAction(); grupa.remove(nosiciel); for (const c of pionek) c.visible = true; },
  };
}
