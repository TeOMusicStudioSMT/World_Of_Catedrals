/**
 * 🎬 Tło ekranu startowego: prawdziwa Karczma Latarników za menu, kamera powoli krąży wokół makiety.
 * Ten sam silnik co w grze (manifest → zbudujPokoj → klimat). Telefon, brak WebGL albo błąd = zostaje dawne lekkie tło CSS.
 * `zatrzymaj()` zwalnia kartę graficzną, gdy menu znika pod innym ekranem.
 */
import * as THREE from 'three';
import { adresDanych } from '../silnik/adresy.ts';
import { oczyscManifest } from '../silnik/manifest.ts';
import { zbudujPokoj } from '../silnik/pokoj.ts';
import { utworzKlimat, rozjasnij } from '../silnik/klimat.ts';

export async function scenaStartu(rodzic: HTMLElement): Promise<{ pauza(tak: boolean): void } | null> {
  if (matchMedia('(pointer: coarse)').matches || innerWidth < 700) return null;
  try {
    const r = await fetch(adresDanych('one-jo-puso', 'pokoje/karczma.json')); if (!r.ok) return null;
    const w = oczyscManifest(await r.json()); if (!w.ok) return null;
    const m = w.manifest, renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = (m.motyw?.ekspozycja ?? 1) * 1.1;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(38, 1, 0.1, 200), pokoj = zbudujPokoj(scena, m), klimat = utworzKlimat(renderer, scena, m);
    void pokoj.gotowe.then(() => { for (const e of pokoj.elementy.values()) rozjasnij(e.grupa); });
    const rozmiar = () => { renderer.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.19, 0, innerWidth, innerHeight); };   // makieta z prawej, menu z lewej
    rozmiar(); addEventListener('resize', rozmiar);
    renderer.domElement.className = 'scena-3d'; rodzic.prepend(renderer.domElement);
    const spokojnie = matchMedia('(prefers-reduced-motion: reduce)').matches, zegar = new THREE.Clock(), srodek = new THREE.Vector3(0, 0.9, 0); let czas = 0;
    const klatka = () => {
      const dt = zegar.getDelta(); czas += Math.min(dt, 0.1);
      const a = 0.55 + (spokojnie ? 0 : Math.sin(czas * 0.06) * 0.5);
      kamera.position.set(Math.sin(a) * 15.5, 9.2, Math.cos(a) * 15.5); kamera.lookAt(srodek);
      pokoj.aktualizuj(czas, kamera); klimat.krok(dt, czas, kamera, srodek); renderer.render(scena, kamera);
    };
    await Promise.race([pokoj.gotowe, new Promise((ok) => setTimeout(ok, 6000))]);
    renderer.setAnimationLoop(klatka); klatka(); requestAnimationFrame(() => renderer.domElement.classList.add('gotowa'));
    return { pauza: (tak) => { renderer.setAnimationLoop(tak ? null : klatka); zegar.getDelta(); } };
  } catch { return null; }
}
