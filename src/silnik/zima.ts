/**
 * ❄️ Zimowe płótna (pokój 2, Zimowa Nawa): witraż, lodowe runy i zaspy śniegu.
 *
 * Jak `tekstury.ts`: wszystko liczone w przeglądarce z ziarna, bez plików — ta sama scena = ten sam obraz,
 * więc zrzuty „przed / po” są porównywalne. Płótna trzymane w schowku (jedno na rodzaj i ziarno).
 */
import * as THREE from 'three';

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

const schowek = new Map<string, THREE.CanvasTexture>();
const tekstura = (klucz: string, w: number, h: number, rysuj: (c: CanvasRenderingContext2D) => void, srgb = true) => {
  const jest = schowek.get(klucz);
  if (jest) return jest;
  const p = document.createElement('canvas');
  p.width = w;
  p.height = h;
  rysuj(p.getContext('2d')!);
  const t = new THREE.CanvasTexture(p);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  schowek.set(klucz, t);
  return t;
};

/** Obrys witraża: prostokąt z ostrym łukiem gotyckim. Szerokość `s`, wysokość 1, dół w y = 0. */
export function ksztaltOkna(s: number): THREE.Shape {
  const p = s / 2, ramie = 1 - s * 0.9;   // od ramienia łuku do szczytu ~0,9 szerokości
  const k = new THREE.Shape();
  k.moveTo(-p, 0);
  k.lineTo(p, 0);
  k.lineTo(p, ramie);
  k.quadraticCurveTo(p, ramie + s * 0.55, 0, 1);
  k.quadraticCurveTo(-p, ramie + s * 0.55, -p, ramie);
  k.lineTo(-p, 0);
  return k;
}

const SZKLA = ['#3f6fd8', '#c8413a', '#e0b13c', '#4a9a5a', '#7d4bb0', '#5fb3d6'];

/**
 * Witraż 256 × 512 (szerokość : wysokość = 1 : 2, jak okno): ołowiana siatka rombów z kolorowym szkłem,
 * rozeta w łuku, szron i śnieg u dołu. Obraz idzie i na barwę, i na emisję — okno świeci księżycem zza muru.
 */
export function teksturaWitraza(ziarno = 1): THREE.CanvasTexture {
  return tekstura(`witraz:${ziarno}`, 256, 512, (c) => {
    const r = los(ziarno * 7919);
    const W = 256, H = 512;
    // szkło: romby (kwatery), co któryś kolorowy, reszta bladoniebieska jak mróz za oknem
    const krok = 32;
    for (let y = -krok; y < H + krok; y += krok / 2) {
      for (let x = -krok; x < W + krok; x += krok) {
        const cx = x + ((y / (krok / 2)) % 2 ? krok / 2 : 0);
        const kolor = r() < 0.38 ? SZKLA[Math.floor(r() * SZKLA.length)] : `hsl(${205 + r() * 20}, ${30 + r() * 25}%, ${68 + r() * 14}%)`;
        c.fillStyle = kolor;
        c.beginPath();
        c.moveTo(cx, y - krok / 2);
        c.lineTo(cx + krok / 2, y);
        c.lineTo(cx, y + krok / 2);
        c.lineTo(cx - krok / 2, y);
        c.closePath();
        c.fill();
      }
    }
    // rozeta w łuku: koło z płatkami
    const rx = W / 2, ry = H * 0.2, rr = W * 0.32;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      c.fillStyle = SZKLA[i % SZKLA.length];
      c.beginPath();
      c.ellipse(rx + Math.cos(a) * rr * 0.55, ry + Math.sin(a) * rr * 0.55, rr * 0.36, rr * 0.2, a, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#f4d77a';
    c.beginPath();
    c.arc(rx, ry, rr * 0.22, 0, Math.PI * 2);
    c.fill();
    // ołów: siatka rombów i obręcze rozety
    c.strokeStyle = '#1b1d22';
    c.lineWidth = 3;
    for (let d = -H; d < W + H; d += krok) {
      c.beginPath(); c.moveTo(d, 0); c.lineTo(d + H, H); c.stroke();
      c.beginPath(); c.moveTo(d, 0); c.lineTo(d - H, H); c.stroke();
    }
    c.lineWidth = 5;
    c.beginPath(); c.arc(rx, ry, rr, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(rx, ry, rr * 0.22, 0, Math.PI * 2); c.stroke();
    // kamienny laskowanie: dwa pionowe słupki okna
    c.fillStyle = '#2a2c31';
    for (const x of [W / 3, (2 * W) / 3]) c.fillRect(x - 4, ry + rr, 8, H);
    // szron od dołu i od brzegów
    const szron = c.createLinearGradient(0, H, 0, H * 0.55);
    szron.addColorStop(0, 'rgba(240,246,255,0.92)');
    szron.addColorStop(0.35, 'rgba(225,236,250,0.45)');
    szron.addColorStop(1, 'rgba(225,236,250,0)');
    c.fillStyle = szron;
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(245,250,255,${0.15 + r() * 0.35})`;
      const y = H - Math.pow(r(), 2) * H * 0.5;
      c.beginPath();
      c.arc(r() * W, y, 1 + r() * 3, 0, Math.PI * 2);
      c.fill();
    }
  });
}

const RUNY = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᚷ', 'ᚹ', 'ᚺ', 'ᚾ', 'ᛁ', 'ᛃ', 'ᛇ', 'ᛈ', 'ᛉ', 'ᛊ', 'ᛏ', 'ᛒ', 'ᛖ', 'ᛗ', 'ᛚ', 'ᛜ', 'ᛞ', 'ᛟ'];

/**
 * Lodowe runy 256 × 320 na przezroczystym tle: pęknięcia lodu z jarzącego się błękitu, runy w dwóch kolumnach
 * i pieczęć w środku. Rysowane addytywnie — świecą na drzwiach, a gdy zagadka rozwiązana, znikają (`znikaPo`).
 */
export function teksturaRun(ziarno = 1): THREE.CanvasTexture {
  return tekstura(`runy:${ziarno}`, 256, 320, (c) => {
    const r = los(ziarno * 104729);
    const W = 256, H = 320;
    c.shadowColor = '#7fd4ff';
    c.shadowBlur = 14;
    c.strokeStyle = '#9fe4ff';
    c.lineCap = 'round';
    // pęknięcia: od pieczęci promieniście, łamane
    for (let i = 0; i < 9; i++) {
      let x = W / 2, y = H * 0.5;
      const a0 = (i / 9) * Math.PI * 2 + r() * 0.4;
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        const a = a0 + (r() - 0.5) * 0.9;
        x += Math.cos(a) * (14 + r() * 16);
        y += Math.sin(a) * (14 + r() * 16);
        c.lineTo(x, y);
      }
      c.stroke();
    }
    // pieczęć: dwa okręgi i śnieżynka
    c.lineWidth = 3;
    c.beginPath(); c.arc(W / 2, H * 0.5, 30, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(W / 2, H * 0.5, 20, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      c.beginPath(); c.moveTo(W / 2, H * 0.5); c.lineTo(W / 2 + Math.cos(a) * 18, H * 0.5 + Math.sin(a) * 18); c.stroke();
    }
    // runy w kolumnach przy brzegach
    c.fillStyle = '#c9f1ff';
    c.font = 'bold 30px "Segoe UI Historic", "Noto Sans Runic", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 6; i++) {
      c.fillText(RUNY[Math.floor(r() * RUNY.length)], 26, 34 + i * 50);
      c.fillText(RUNY[Math.floor(r() * RUNY.length)], W - 26, 34 + i * 50);
    }
  });
}

/**
 * Zaspy 512 × (512·Z/X) na całą posadzkę: biel gęsta przy ścianach i w kątach, rzadkie płaty w środku.
 * `ile` 0–1 = jak bardzo nawiało. ⚠️ alphaMap three.js czyta kanał ZIELONY, nie alfę płótna — więc rysujemy szarość
 * na czarnym tle (czerń = brak śniegu), a nie biel na przezroczystym (przezroczysty biały piksel ma zieleń 255).
 */
export function teksturaZasp(X: number, Z: number, ile: number, ziarno = 1): THREE.CanvasTexture {
  const W = 512, H = Math.max(64, Math.round((512 * Z) / X));
  return tekstura(`zaspy:${X}:${Z}:${ile}:${ziarno}`, W, H, (c) => {
    const r = los(ziarno * 15485863);
    const naM = W / X;   // pikseli na metr
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    // pasy przy ścianach: gradienty z każdej strony, szerokość ~1,2 m × ile
    const pas = (1.1 * ile + 0.25) * naM;
    const brzeg = (x0: number, y0: number, x1: number, y1: number) => {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, `rgba(255,255,255,${0.85 * Math.min(1, 0.4 + ile)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    };
    brzeg(0, 0, pas, 0);
    brzeg(W, 0, W - pas, 0);
    brzeg(0, 0, 0, pas);
    brzeg(0, H, 0, H - pas);
    // nierówny brzeg zasp i płaty w środku: miękkie koła
    const plat = (x: number, y: number, pr: number, a: number) => {
      const g = c.createRadialGradient(x, y, 0, x, y, pr);
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, pr, 0, Math.PI * 2);
      c.fill();
    };
    const n = Math.round(140 * ile + 20);
    for (let i = 0; i < n; i++) {
      // przy ścianie (wzdłuż losowego boku) albo w środku
      const bok = Math.floor(r() * 5);
      const t = r(), d = Math.pow(r(), 1.6) * pas * 1.3;
      const [x, y] = bok === 0 ? [d, t * H] : bok === 1 ? [W - d, t * H] : bok === 2 ? [t * W, d] : bok === 3 ? [t * W, H - d] : [r() * W, r() * H];
      const srodek = bok === 4;
      plat(x, y, (srodek ? 0.25 + r() * 0.5 : 0.3 + r() * 0.7) * naM, srodek ? 0.12 + r() * 0.2 * ile : 0.35 + r() * 0.35);
    }
  }, false);
}
