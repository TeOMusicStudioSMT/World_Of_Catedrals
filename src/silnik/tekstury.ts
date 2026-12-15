/**
 * 🪵 Tekstury PBR liczone w przeglądarce (motyw pokoju): deski, kamień, tynk.
 *
 * Bez plików: każdy materiał rysuje się na płótnie z ziarna (ta sama scena = ten sam obraz, zrzuty „przed / po”
 * są porównywalne) i daje trzy mapy: barwę (sRGB), szorstkość i wypukłość (bump). Kolor przychodzi z `wyglad`
 * manifestu — motyw mówi, Z CZEGO jest powierzchnia, a pokój, JAKIEGO jest koloru.
 * Jedna płytka tekstury = 2 × 2 m; geometria dostaje UV w metrach, więc deska ma tę samą szerokość na każdej ścianie.
 */
import * as THREE from 'three';
import type { Material } from './manifest.ts';

export const METRY_PLYTKI = 2;
const R = 512;

/** Mulberry32: deterministyczny los z ziarna. */
function los(ziarno: number) {
  let a = ziarno >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Plotna { barwa: CanvasRenderingContext2D; wys: CanvasRenderingContext2D; szor: CanvasRenderingContext2D }
const plotno = () => {
  const c = document.createElement('canvas');
  c.width = c.height = R;
  return c.getContext('2d')!;
};
const szary = (v: number) => { const x = Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255); return `rgb(${x},${x},${x})`; };
const odcien = (k: THREE.Color, m: number) => { const c = k.clone().multiplyScalar(m); return `rgb(${Math.round(Math.min(1, c.r) * 255)},${Math.round(Math.min(1, c.g) * 255)},${Math.round(Math.min(1, c.b) * 255)})`; };

function deski(p: Plotna, k: THREE.Color, r: () => number) {
  const n = 8, w = R / n;   // 8 desek na 2 m = 25 cm
  for (let i = 0; i < n; i++) {
    const x0 = i * w;
    // deska składa się z odcinków o różnej długości (styki w różnych miejscach)
    let y = -r() * R;
    while (y < R) {
      const dl = R * (0.45 + r() * 0.7), jasn = 0.72 + r() * 0.42;
      for (const ctx of [p.barwa]) { ctx.fillStyle = odcien(k, jasn); ctx.fillRect(x0, y, w, dl); }
      p.wys.fillStyle = szary(0.62 + r() * 0.08); p.wys.fillRect(x0, y, w, dl);
      p.szor.fillStyle = szary(0.7 + r() * 0.2); p.szor.fillRect(x0, y, w, dl);
      // słoje: faliste linie wzdłuż deski
      for (let s = 0; s < 9; s++) {
        const sx = x0 + 3 + r() * (w - 6), faza = r() * 6, amp = 0.6 + r() * 2.2;
        p.barwa.strokeStyle = odcien(k, jasn * (0.62 + r() * 0.25)); p.barwa.lineWidth = 0.6 + r() * 1.4;
        p.wys.strokeStyle = szary(0.5); p.wys.lineWidth = 0.8;
        for (const ctx of [p.barwa, p.wys]) {
          ctx.beginPath();
          for (let yy = y; yy <= y + dl; yy += 6) ctx.lineTo(sx + Math.sin(yy / 23 + faza) * amp, yy);
          ctx.stroke();
        }
      }
      // sęk
      if (r() < 0.35) {
        const sx = x0 + w * (0.25 + r() * 0.5), sy = y + r() * dl, rr = 2 + r() * 4;
        p.barwa.fillStyle = odcien(k, jasn * 0.45); p.barwa.beginPath(); p.barwa.ellipse(sx, sy, rr, rr * 1.8, 0, 0, 7); p.barwa.fill();
      }
      // styk i szczelina
      p.barwa.fillStyle = odcien(k, 0.25); p.barwa.fillRect(x0, y, w, 2);
      p.wys.fillStyle = szary(0.1); p.wys.fillRect(x0, y, w, 2);
      y += dl;
    }
    p.barwa.fillStyle = odcien(k, 0.22); p.barwa.fillRect(x0, 0, 2.5, R);
    p.wys.fillStyle = szary(0.05); p.wys.fillRect(x0, 0, 3, R);
    p.szor.fillStyle = szary(1); p.szor.fillRect(x0, 0, 3, R);
  }
  // przetarcia i plamy (rozlane piwo, ślady butów)
  for (let i = 0; i < 26; i++) {
    const g = p.barwa.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(10,6,3,${0.12 + r() * 0.16})`); g.addColorStop(1, 'rgba(10,6,3,0)');
    p.barwa.save(); p.barwa.translate(r() * R, r() * R); p.barwa.scale(14 + r() * 60, 10 + r() * 40);
    p.barwa.fillStyle = g; p.barwa.beginPath(); p.barwa.arc(0, 0, 1, 0, 7); p.barwa.fill(); p.barwa.restore();
  }
}

function kamien(p: Plotna, k: THREE.Color, r: () => number) {
  p.barwa.fillStyle = odcien(k, 0.35); p.barwa.fillRect(0, 0, R, R);   // zaprawa
  p.wys.fillStyle = szary(0.1); p.wys.fillRect(0, 0, R, R);
  p.szor.fillStyle = szary(0.95); p.szor.fillRect(0, 0, R, R);
  const rzedy = 8, h = R / rzedy;
  for (let j = 0; j < rzedy; j++) {
    let x = j % 2 ? -h * 0.7 : -r() * h;
    while (x < R) {
      const w = h * (1.1 + r() * 1.1), jasn = 0.7 + r() * 0.5, m = 3 + r() * 2;
      const zielen = r() < 0.18;   // mech w szczelinach dolnych rzędów
      const kol = zielen ? new THREE.Color(k).lerp(new THREE.Color('#4a5a32'), 0.35) : k;
      for (const [ctx, styl] of [[p.barwa, odcien(kol, jasn)], [p.wys, szary(0.55 + r() * 0.35)], [p.szor, szary(0.75 + r() * 0.2)]] as const) {
        ctx.fillStyle = styl;
        ctx.beginPath();
        ctx.roundRect(x + m, j * h + m, w - 2 * m, h - 2 * m, 7);
        ctx.fill();
      }
      // faktura kamienia
      for (let i = 0; i < 40; i++) {
        p.barwa.fillStyle = odcien(kol, jasn * (0.75 + r() * 0.5));
        p.barwa.fillRect(x + m + r() * (w - 2 * m), j * h + m + r() * (h - 2 * m), 1 + r() * 3, 1 + r() * 3);
      }
      x += w;
    }
  }
}

function tynk(p: Plotna, k: THREE.Color, r: () => number) {
  p.barwa.fillStyle = odcien(k, 0.95); p.barwa.fillRect(0, 0, R, R);
  p.wys.fillStyle = szary(0.5); p.wys.fillRect(0, 0, R, R);
  p.szor.fillStyle = szary(0.92); p.szor.fillRect(0, 0, R, R);
  for (let i = 0; i < 2600; i++) {
    const x = r() * R, y = r() * R, s = 1 + r() * 5;
    p.barwa.fillStyle = odcien(k, 0.8 + r() * 0.35); p.barwa.fillRect(x, y, s, s);
    p.wys.fillStyle = szary(0.35 + r() * 0.4); p.wys.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 14; i++) {   // zacieki
    const g = p.barwa.createLinearGradient(0, 0, 0, 1);
    g.addColorStop(0, 'rgba(20,12,6,0.18)'); g.addColorStop(1, 'rgba(20,12,6,0)');
    p.barwa.save(); p.barwa.translate(r() * R, r() * R * 0.5); p.barwa.scale(8 + r() * 30, 60 + r() * 160);
    p.barwa.fillStyle = g; p.barwa.fillRect(0, 0, 1, 1); p.barwa.restore();
  }
}

/** Szachownica 50 cm: jasny marmur (kolor z `wyglad`) i złoto, żyłki, złote fugi. */
function marmur(p: Plotna, k: THREE.Color, r: () => number) {
  const n = 4, a = R / n, zloto = new THREE.Color('#c9a04a').convertLinearToSRGB();
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const z = (i + j) % 2 === 1, kol = z ? zloto : k, x = i * a, y = j * a;
    p.barwa.fillStyle = odcien(kol, z ? 0.95 + r() * 0.1 : 0.92 + r() * 0.1); p.barwa.fillRect(x, y, a, a);
    p.szor.fillStyle = szary(z ? 0.22 : 0.3); p.szor.fillRect(x, y, a, a);
    p.wys.fillStyle = szary(0.6); p.wys.fillRect(x, y, a, a);
    // żyłki: cienkie, łamane linie przez płytę
    for (let s = 0; s < 3; s++) {
      p.barwa.strokeStyle = odcien(kol, z ? 0.7 : 0.62 + r() * 0.15); p.barwa.lineWidth = 0.5 + r() * 1.2;
      p.barwa.beginPath(); let px = x + r() * a, py = y; p.barwa.moveTo(px, py);
      while (py < y + a) { px += (r() - 0.5) * 18; py += 6 + r() * 12; p.barwa.lineTo(Math.min(x + a, Math.max(x, px)), Math.min(y + a, py)); }
      p.barwa.stroke();
    }
  }
  // złote fugi
  p.barwa.strokeStyle = odcien(zloto, 1.15); p.barwa.lineWidth = 2;
  p.wys.strokeStyle = szary(0.45); p.wys.lineWidth = 2;
  for (const ctx of [p.barwa, p.wys]) for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.moveTo(i * a, 0); ctx.lineTo(i * a, R); ctx.moveTo(0, i * a); ctx.lineTo(R, i * a); ctx.stroke(); }
}

const RYSUJ: Record<Exclude<Material, 'gladka'>, (p: Plotna, k: THREE.Color, r: () => number) => void> = { deski, kamien, tynk, marmur };
const pamiec = new Map<string, THREE.MeshStandardMaterial>();

/** Materiał PBR dla powierzchni z motywu. `gladka` = dawny jednolity kolor. UV geometrii mają być w metrach. */
export function materialPowierzchni(rodzaj: Material, kolor: string, ziarno = 1): THREE.MeshStandardMaterial {
  const klucz = `${rodzaj}|${kolor}|${ziarno}`;
  const jest = pamiec.get(klucz);
  if (jest) return jest;
  let mat: THREE.MeshStandardMaterial;
  if (rodzaj === 'gladka') mat = new THREE.MeshStandardMaterial({ color: kolor, roughness: 0.9 });
  else {
    const p: Plotna = { barwa: plotno(), wys: plotno(), szor: plotno() };
    RYSUJ[rodzaj](p, new THREE.Color(kolor).convertLinearToSRGB(), los(ziarno * 7919 + rodzaj.length));
    const tex = (ctx: CanvasRenderingContext2D, srgb: boolean) => {
      const t = new THREE.CanvasTexture(ctx.canvas);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.setScalar(1 / METRY_PLYTKI);
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    mat = new THREE.MeshStandardMaterial({
      map: tex(p.barwa, true), roughnessMap: tex(p.szor, false), bumpMap: tex(p.wys, false),
      bumpScale: rodzaj === 'kamien' ? 4 : rodzaj === 'marmur' ? 0.8 : 2, roughness: 1, metalness: 0,
    });
  }
  pamiec.set(klucz, mat);
  return mat;
}

/** Płaszczyzna w × h z UV w metrach (tekstura się nie rozciąga, tylko powtarza). */
export function plaszczyzna(w: number, h: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  return g;
}
