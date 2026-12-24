/**
 * 🌅 Klimat pokoju (Suweren 2026-12-24: „cieplejsze światło, miększa mgła głębi” — ta sama jakość co TeoQuest i Teterhia).
 * Manifest zostaje nietknięty: to, co ustawił pokój, jest bazą, a klimat dokłada kinową oprawę wspólną dla wszystkich.
 *
 *  · otoczenie — mała mapa odbić z ciepłych paneli: mosiądz i szkło wreszcie coś odbijają, a cień nie jest czarną dziurą,
 *  · niebo pod pokojem — zamiast czerni granatowa noc ze złotą mgłą i gwiazdami; pokój stoi na postumencie jak makieta,
 *  · poświata latarni i pył w świetle, delikatna lampka przy bohaterze (idzie z nim, bez cienia),
 *  · cienie latarni na zmianę — jedna lampa na klatkę zamiast wszystkich naraz (każda to sześć przebiegów sceny),
 *  · ostrość — gdy klatek brakuje, maleje rozdzielczość; przy nagrywaniu (`stala`) nigdy, bo zmieniałaby kadr filmu.
 */
import * as THREE from 'three';
import type { ManifestPokoju } from './manifest.ts';

export interface Klimat { krok(dt: number, czas: number, kamera: THREE.Camera, gdzie: THREE.Vector3 | null): void; postac(o: THREE.Object3D, sila?: number): void }

let plamaT: THREE.Texture | null = null;
export function plama(): THREE.Texture {
  if (plamaT) return plamaT;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (plamaT = new THREE.CanvasTexture(c));
}

/** Mapa odbić: ciemna skrzynka z ciepłym oknem u góry, bursztynowym bokiem i chłodnym przeciwświatłem. */
export function mapaOdbic(renderer: THREE.WebGLRenderer, cieplo: THREE.Color): THREE.Texture {
  const s = new THREE.Scene();
  const panel = (kolor: THREE.ColorRepresentation, moc: number, x: number, y: number, z: number, w: number, h: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(kolor).multiplyScalar(moc), side: THREE.DoubleSide }));
    p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p);
  };
  s.background = new THREE.Color(0x2a2230);
  panel(cieplo, 5, 0, 6, 0, 6, 6); panel(cieplo, 4, -7, 1.5, 2, 3, 4); panel(0x8fa8ff, 1.6, 6, 2, -5, 4, 5); panel(0x6b4a30, 1, 0, -5, 0, 14, 14);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.05).texture;
  s.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); }); pm.dispose();
  return t;
}

/** 🌌 Granatowa noc ze złotą mgłą i gwiazdami wokół makiety (pokój RooM, arena ACH SQUER). Zwraca uniformy — `uCzas` rusza mgłę. */
export function noc(scena: THREE.Scene, cieplo: THREE.Color): { uCzas: { value: number } } {
  const u = { uCieplo: { value: cieplo }, uCzas: { value: 0 } };
  const n = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform vec3 uCieplo; uniform float uCzas;
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float sz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
      void main(){
        vec3 d = normalize(vD); vec2 p = d.xz / (abs(d.y) + .45); float t = uCzas * .02;
        float n = sz(p * 2.4 + t) * .6 + sz(p * 5.3 - t * 1.4) * .3 + sz(p * 11.) * .1;
        float dol = smoothstep(.15, -.95, d.y);
        vec3 c = mix(vec3(.012, .017, .045), vec3(.024, .029, .07), dol);
        c += uCieplo * (.03 + .15 * dol) * smoothstep(.38, .9, n);
        vec2 q = p * 38., g = floor(q); float s = h2(g), k = length(fract(q) - .5); c += vec3(1., .88, .66) * step(.985, s) * smoothstep(.13, .02, k) * (.25 + .35 * sin(uCzas * 1.3 + s * 900.)) * (1. - smoothstep(.45, .8, n));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  n.renderOrder = 900; n.frustumCulled = false; n.name = 'noc'; scena.add(n);
  return u;
}

export function rozjasnij(o: THREE.Object3D, sila = 0.12): void {
  o.traverse((x) => {
    const m = x as THREE.Mesh; if (!m.isMesh) return;
    for (const y of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
      if (!y?.isMeshStandardMaterial || !y.map || y.emissiveMap || y.emissive.getHex() !== 0) continue;
      y.emissiveMap = y.map; y.emissive.setScalar(1); y.emissiveIntensity = sila; y.metalness = Math.min(y.metalness, 0.4); y.needsUpdate = true;
    }
  });
}

export function utworzKlimat(renderer: THREE.WebGLRenderer, scena: THREE.Scene, m: ManifestPokoju, { kadr = false, stala = false } = {}): Klimat {
  const { x: X, z: Z } = m.wymiary, lampy = m.swiatla.filter((s) => s.latarnia);
  const cieplo = new THREE.Color(lampy[0]?.kolor ?? '#ffc27a').lerp(new THREE.Color('#ffd9a0'), 0.35), zimny = !!m.motyw?.snieg, jasny = m.motyw?.podloga === 'marmur';   // biały marmur nie potrzebuje dosypywania światła

  scena.environment = mapaOdbic(renderer, cieplo);
  scena.environmentIntensity = !m.motyw ? 0.2 : jasny ? 0.16 : 0.34;
  if (jasny) renderer.toneMappingExposure *= 0.8;
  scena.traverse((o) => {
    if (o instanceof THREE.HemisphereLight) { o.intensity *= jasny ? 1 : 1.5; o.groundColor.copy(o.color).multiplyScalar(0.5).lerp(new THREE.Color('#7a4f30'), zimny ? 0.15 : 0.45); }
    else if (o instanceof THREE.PointLight && o.name.startsWith('swiatlo:')) { o.distance = o.distance ? o.distance * 1.2 : 0; o.decay = 1.7; }
  });

  const u = noc(scena, cieplo.clone().multiplyScalar(zimny ? 0.35 : 0.6));

  // ── postument: krawędź podłogi z mosiężną listwą i blask pod spodem ──
  const kamien = new THREE.MeshStandardMaterial({ color: zimny ? 0x59657e : 0x5b4538, roughness: 0.85 }), mosiadz = new THREE.MeshStandardMaterial({ color: 0xa97b3a, roughness: 0.55, metalness: 0.6 });
  const plyta = (w: number, h: number, y: number, mat: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(X + w, h, Z + w), mat); b.position.y = y; b.name = 'postument'; scena.add(b); };
  plyta(0.26, 0.05, -0.035, mosiadz); plyta(0.2, 0.5, -0.31, kamien); plyta(0.5, 0.14, -0.63, kamien);
  if (!kadr) {
    const blask = new THREE.Mesh(new THREE.PlaneGeometry(X * 2.8, Z * 2.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: plama(), color: cieplo, transparent: true, opacity: zimny ? 0.14 : 0.24, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    blask.position.y = -1.6; blask.name = 'blask'; scena.add(blask);
    // miękka głębia: dalszy koniec pokoju tonie w ciepłym (albo mroźnym) powietrzu, nie w czerni
    scena.fog = new THREE.FogExp2(zimny ? 0x2a3658 : new THREE.Color(0x4a3040).lerp(cieplo, 0.12).getHex(), 0.016 + Math.min(0.02, m.wyglad.mgla * 0.05));
  }

  // ── poświaty latarni i pył ──
  const poswiaty = lampy.map((s, i) => {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: plama(), color: new THREE.Color(s.kolor), transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    p.position.set(...(s.poz ?? [0, 2, 0])); p.scale.setScalar(1.5); p.name = 'poswiata'; scena.add(p);
    return { p, faza: i * 1.7 };
  });
  const ile = kadr ? 0 : 90, poz = new Float32Array(ile * 3), faza = new Float32Array(ile);
  for (let i = 0; i < ile; i++) { poz.set([(Math.random() - 0.5) * X * 0.96, Math.random() * Math.min(4, m.wymiary.wys), (Math.random() - 0.5) * Z * 0.96], i * 3); faza[i] = Math.random(); }
  const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.BufferAttribute(poz, 3)); gp.setAttribute('faza', new THREE.BufferAttribute(faza, 1));
  const pu = { uCzas: { value: 0 }, uKolor: { value: zimny ? new THREE.Color(0xdfeaff) : cieplo } };
  const pyl = new THREE.Points(gp, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: pu,
    vertexShader: 'attribute float faza; uniform float uCzas; varying float vA; void main(){ vec3 p = position; float t = uCzas * (.12 + faza * .15) + faza * 50.; p.x += sin(t) * .35; p.z += cos(t * .8) * .35; p.y += sin(t * .6) * .3; vA = .12 + .5 * pow(abs(sin(t * 1.7)), 4.); vec4 w = modelViewMatrix * vec4(p, 1.); gl_PointSize = min(9., (10. + faza * 16.) / max(1., -w.z)); gl_Position = projectionMatrix * w; }',
    fragmentShader: 'uniform vec3 uKolor; varying float vA; void main(){ gl_FragColor = vec4(uKolor * smoothstep(.5, .05, length(gl_PointCoord - .5)) * vA, 1.); }',
  }));
  pyl.name = 'pyl'; pyl.frustumCulled = false; if (ile) scena.add(pyl);

  // ── lampka przy bohaterze: od strony kamery, żeby twarz i płaszcz nie były plamą ──
  const lampka = new THREE.PointLight(zimny ? 0xffe2c0 : 0xffdcae, kadr ? 0 : jasny ? 2.5 : 6.5, 7.5, 1.6); scena.add(lampka);

  // ── cienie po jednej lampie ──
  const zCieniem: THREE.PointLight[] = [];
  scena.traverse((o) => { if (o instanceof THREE.PointLight && o.castShadow) zCieniem.push(o); });
  let klatek = 0;
  // ── ostrość ──
  const najwiecej = renderer.getPixelRatio(); let ostrosc = najwiecej, suma = 0, licz = 0, dobrze = 0;
  const kier = new THREE.Vector3();
  return {
    postac: rozjasnij,
    krok(dt, czas, kamera, gdzie) {
      u.uCzas.value = pu.uCzas.value = czas;
      for (const { p, faza: f } of poswiaty) (p.material as THREE.SpriteMaterial).opacity = 0.4 + 0.05 * Math.sin(czas * 7.3 + f) + 0.03 * Math.sin(czas * 13.7 + f * 2.3);
      if (gdzie) { kier.copy(kamera.position).sub(gdzie).setY(0).normalize(); lampka.position.set(gdzie.x + kier.x * 1.7, 2.5, gdzie.z + kier.z * 1.7); }
      // pierwsze sekundy (bryły się wczytują) i testy klatka po klatce: wszystkie cienie; potem najbliższa lampa na zmianę z kolejną
      klatek++;
      if (zCieniem.length > 1 && czas > 6 && !kadr) {
        const c = gdzie ?? kamera.position; let n = 0;
        zCieniem.forEach((l, i) => { if (l.position.distanceToSquared(c) < zCieniem[n].position.distanceToSquared(c)) n = i; });
        const teraz = klatek % 2 ? n : (klatek >> 1) % zCieniem.length;
        zCieniem.forEach((l, i) => { l.shadow.autoUpdate = false; if (i === teraz) l.shadow.needsUpdate = true; });
      }
      if (stala || document.hidden || dt > 3) { suma = licz = 0; return; }
      suma += dt; licz++; if (suma < 2) return;
      const fps = licz / suma; suma = licz = 0; if (fps < 5) return;   // tak mało to okno w tle, nie słaba karta
      let nowa = ostrosc;
      if (fps < 26) { nowa = Math.max(0.6, ostrosc * 0.84); dobrze = 0; } else if (fps > 52 && ++dobrze >= 4) { nowa = Math.min(najwiecej, ostrosc * 1.12); dobrze = 0; }
      if (nowa !== ostrosc) { ostrosc = nowa; renderer.setPixelRatio(ostrosc); }
      (window.__gra as unknown as Record<string, unknown>).fps = Math.round(fps);
    },
  };
}
