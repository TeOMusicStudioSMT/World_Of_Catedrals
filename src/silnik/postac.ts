/**
 * 🧍 Postać (RooM Companion): skórka gracza i aura z Drzewka Umiejętności. Lekko dla telefonu bez GPU: tylko
 * podmiana materiałów, aura z MeshBasicMaterial (bez nowych świateł i cieni), iskry to kilka małych kul.
 *
 * Aura: pierścień u stóp (Nasiono/Kiełek/Pień = coraz jaśniejszy) + iskry krążące wokół postaci, po jednej
 * na każdą otwartą umiejętność wybranej gałęzi, w jej kolorze.
 */
import { t } from '../jezyk.ts';
import * as THREE from 'three';
import type { Skorka } from '../towarzysz/ustawienia.ts';
import type { Aura } from '../towarzysz/drzewko.ts';

interface WygladSkorki { nazwa: string; cialo: THREE.MeshStandardMaterialParameters; glowa?: THREE.MeshStandardMaterialParameters }
export const WYGLAD_SKOREK: Record<Skorka, WygladSkorki> = {
  pierwotna: { nazwa: t('🌊 Pierwotna', '🌊 Primal'), cialo: { color: 0x3fb7a8, roughness: 0.6 } },
  mosiadz: { nazwa: t('🔔 Mosiądz', '🔔 Brass'), cialo: { color: 0xd2a764, roughness: 0.38, metalness: 0.45, emissive: 0x3a2408, emissiveIntensity: 0.4 } },   // bez mapy otoczenia pełny metal wychodzi brązowo-czarny
  lod: { nazwa: t('❄️ Lód', '❄️ Ice'), cialo: { color: 0xa9dcf2, roughness: 0.12, metalness: 0.1, emissive: 0x1d4a66, emissiveIntensity: 0.35 }, glowa: { color: 0xe6f6ff, roughness: 0.3 } },
  obsydian: { nazwa: t('🌑 Obsydian', '🌑 Obsidian'), cialo: { color: 0x1d1a24, roughness: 0.18, metalness: 0.35 } },
  witraz: { nazwa: t('🔮 Witraż', '🔮 Stained Glass'), cialo: { color: 0x7a3fb7, roughness: 0.25, emissive: 0x3a1066, emissiveIntensity: 0.6 } },
};

/** Podmienia materiały ciała (i głowy) w grupie gracza z ruch.ts: [0] ciało, [1] głowa, [2] nos. */
export function nalozSkorke(grupa: THREE.Group, skorka: Skorka) {
  const w = WYGLAD_SKOREK[skorka];
  const [cialo, glowa] = grupa.children as THREE.Mesh[];
  const podmien = (m: THREE.Mesh | undefined, p: THREE.MeshStandardMaterialParameters | undefined) => {
    if (!m || !p) return;
    (m.material as THREE.Material).dispose();
    m.material = new THREE.MeshStandardMaterial(p);
  };
  podmien(cialo, w.cialo);
  podmien(glowa, w.glowa ?? { color: 0xf1d3b0, roughness: 0.7 });
}

export interface AuraPostaci { aktualizuj(czas: number): void; usun(): void }

export function utworzAure(grupa: THREE.Group, a: Aura): AuraPostaci {
  const kolor = new THREE.Color(a.kolor);
  const korzen = new THREE.Group();
  korzen.name = 'aura';
  const sila = 0.25 + 0.2 * a.etap + 0.08 * a.poziom;
  const pierscien = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.46 + 0.04 * a.poziom, 40),
    new THREE.MeshBasicMaterial({ color: kolor, transparent: true, opacity: Math.min(0.6, sila), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  pierscien.rotation.x = -Math.PI / 2;
  pierscien.position.y = 0.02;
  korzen.add(pierscien);
  const iskry: THREE.Mesh[] = [];
  const geo = new THREE.SphereGeometry(0.045, 8, 6);
  const mat = new THREE.MeshBasicMaterial({ color: kolor, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < a.poziom; i++) { const k = new THREE.Mesh(geo, mat); iskry.push(k); korzen.add(k); }
  grupa.add(korzen);
  return {
    aktualizuj(t) {
      (pierscien.material as THREE.MeshBasicMaterial).opacity = Math.min(0.6, sila * (0.8 + 0.2 * Math.sin(t * 2.2)));   // addytywnie przy ACES — wyżej wychodzi biała plama
      iskry.forEach((k, i) => {
        const kat = t * (0.9 + i * 0.15) + (i / Math.max(1, iskry.length)) * Math.PI * 2;
        k.position.set(Math.cos(kat) * 0.5, 0.5 + i * 0.22 + Math.sin(t * 1.7 + i) * 0.08, Math.sin(kat) * 0.5);
      });
    },
    usun() {
      grupa.remove(korzen);
      pierscien.geometry.dispose();
      (pierscien.material as THREE.Material).dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
