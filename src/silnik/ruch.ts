/**
 * 🚶 Gracz, ruch i kamera. WASD/strzałki idą względem kamery, Shift biegnie, klik na podłodze wyznacza cel.
 * Klik idzie trasą (`trasa` = kolejne punkty po `cel`, liczone w dojscie.ts), więc gracz obchodzi stoły zamiast w nie wpadać.
 * Kolizja: gracz to koło (promień PROMIEN) przepychane poza prostokąty brył z `kolizja: true` i trzymane w pokoju.
 * Kamera krąży wokół gracza: przeciągnięcie myszą obraca, kółko przybliża.
 */
import * as THREE from 'three';

export const PROMIEN = 0.3;
const PREDKOSC = 2.6;
const BIEG = 4.4;

export interface Gracz {
  grupa: THREE.Group;
  /** Kąt patrzenia w radianach (0 = w stronę -z). */
  kierunek: number;
  cel: THREE.Vector3 | null;
  /** Punkty po `cel` (trasa dookoła przeszkód); pusta = `cel` jest ostatni. */
  trasa: THREE.Vector3[];
}

/** Stój: bez celu i bez reszty trasy. */
export function zatrzymaj(g: Gracz) { g.cel = null; g.trasa.length = 0; }

export function utworzGracza(scena: THREE.Scene, x: number, z: number, obrotStopnie: number): Gracz {
  const grupa = new THREE.Group();
  grupa.name = 'gracz';
  const cialo = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.8, 6, 14), new THREE.MeshStandardMaterial({ color: 0x3fb7a8, roughness: 0.6 }));
  cialo.position.y = 0.66;
  const glowa = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14), new THREE.MeshStandardMaterial({ color: 0xf1d3b0, roughness: 0.7 }));
  glowa.position.y = 1.4;
  const nos = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.12), new THREE.MeshStandardMaterial({ color: 0xffc24d }));
  nos.position.set(0, 1.4, -0.2);
  grupa.add(cialo, glowa, nos);
  grupa.position.set(x, 0, z);
  const kierunek = THREE.MathUtils.degToRad(obrotStopnie);
  grupa.rotation.y = kierunek;
  scena.add(grupa);
  return { grupa, kierunek, cel: null, trasa: [] };
}

/** Wypycha koło (x, z) poza prostokąt XZ bryły powiększony o promień. */
function wypchnij(p: THREE.Vector3, b: THREE.Box3) {
  const minX = b.min.x - PROMIEN, maxX = b.max.x + PROMIEN, minZ = b.min.z - PROMIEN, maxZ = b.max.z + PROMIEN;
  if (p.x <= minX || p.x >= maxX || p.z <= minZ || p.z >= maxZ) return;
  const dl = p.x - minX, dp = maxX - p.x, dg = p.z - minZ, dd = maxZ - p.z;
  const m = Math.min(dl, dp, dg, dd);
  if (m === dl) p.x = minX; else if (m === dp) p.x = maxX; else if (m === dg) p.z = minZ; else p.z = maxZ;
}

export interface Wejscie { przod: number; bok: number; bieg: boolean }

/** Jeden krok ruchu. `kamYaw` = obrót kamery wokół gracza; zwraca prędkość (do okna testów). */
export function krokRuchu(g: Gracz, dt: number, w: Wejscie, kamYaw: number, kolizje: THREE.Box3[], polX: number, polZ: number): number {
  const p = g.grupa.position;
  let dx = 0, dz = 0;
  if (w.przod || w.bok) {
    zatrzymaj(g);
    // przód = od kamery do gracza, prawo = przód obrócony o 90°
    const fx = -Math.sin(kamYaw), fz = -Math.cos(kamYaw);
    dx = fx * w.przod - fz * w.bok;
    dz = fz * w.przod + fx * w.bok;
  } else if (g.cel) {
    dx = g.cel.x - p.x; dz = g.cel.z - p.z;
    // punkt pośredni trasy: wystarczy być blisko (płynny zakręt); ostatni: dojść
    if (Math.hypot(dx, dz) < (g.trasa.length ? 0.2 : 0.12)) {
      g.cel = g.trasa.shift() ?? null;
      dx = g.cel ? g.cel.x - p.x : 0; dz = g.cel ? g.cel.z - p.z : 0;
    }
  }
  const dl = Math.hypot(dx, dz);
  if (dl < 1e-6) return 0;
  const v = w.bieg ? BIEG : PREDKOSC;
  const krok = Math.min(v * dt, g.cel && !w.przod && !w.bok ? dl : Infinity);
  const przed = p.clone();
  p.x += (dx / dl) * krok;
  p.z += (dz / dl) * krok;
  for (const b of kolizje) wypchnij(p, b);
  p.x = THREE.MathUtils.clamp(p.x, -polX + PROMIEN, polX - PROMIEN);
  p.z = THREE.MathUtils.clamp(p.z, -polZ + PROMIEN, polZ - PROMIEN);
  // obrót w stronę ruchu, płynnie
  const cel = Math.atan2(-(dx / dl), -(dz / dl));
  let roz = cel - g.kierunek;
  roz = Math.atan2(Math.sin(roz), Math.cos(roz));
  g.kierunek += roz * Math.min(1, dt * 12);
  g.grupa.rotation.y = g.kierunek;
  // utknięcie na celu (np. cel w środku stołu) = odpuść cel
  if (g.cel && przed.distanceTo(p) < krok * 0.2) zatrzymaj(g);
  return przed.distanceTo(p) / Math.max(dt, 1e-6);
}

export interface Kamera { yaw: number; pitch: number; dystans: number }

export function ustawKamere(kam: THREE.PerspectiveCamera, k: Kamera, cel: THREE.Vector3, dt: number) {
  const docelowa = new THREE.Vector3(
    cel.x + Math.sin(k.yaw) * Math.cos(k.pitch) * k.dystans,
    cel.y + Math.sin(k.pitch) * k.dystans,
    cel.z + Math.cos(k.yaw) * Math.cos(k.pitch) * k.dystans,
  );
  kam.position.lerp(docelowa, dt > 0 ? Math.min(1, dt * 6) : 1);
  kam.lookAt(cel);
}
