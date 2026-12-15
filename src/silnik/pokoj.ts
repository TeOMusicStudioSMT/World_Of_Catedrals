/**
 * 🏠 Manifest → scena: skorupa pokoju, światła, obiekty i skarby.
 *
 * Skorupa to płaszczyzny zwrócone DO ŚRODKA. Kamera jest poza pokojem (widok „domku dla lalek”), więc ściany
 * od strony kamery widać od tyłu i three.js ich nie rysuje: cięcie widoku za darmo, bez liczenia, która ściana zasłania.
 *
 * Bryły GLB mają dowolną skalę (TRELLIS, Meshy, Fabryka 3D), więc każda jest sprowadzana do `wysokosc` z manifestu:
 * stoi na podłodze, wyśrodkowana w x/z. Bryła, która się nie wczytała, zostaje czerwoną ramką z powodem:
 * pokój nie udaje, że ją ma.
 *
 * 🎨 Motyw (wygląd B): skorupa z materiałów PBR (`tekstury.ts`), cokół, belki, latarnie z płomieniem i cienie.
 * Ściana to teraz grupa (płaszczyzny + belki z grubością), więc „cięcie widoku” robi `aktualizuj`: ściana, której
 * kamera nie widzi od środka, chowa się cała — inaczej belki bliskiej ściany zasłaniałyby pokój.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as klonujZeSzkieletem } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ManifestPokoju, Obiekt, Skarb } from './manifest.ts';
import { zbudujKsztalt } from './ksztalty.ts';
import { adresBryly } from './adresy.ts';
import { materialPowierzchni, plaszczyzna } from './tekstury.ts';
import { teksturaZasp } from './zima.ts';
import type { Motyw, Swiatlo } from './manifest.ts';

/** Moc z manifestu → natężenie three.js. Punkt świeci fizycznie (spadek z kwadratem odległości), więc dostaje mnożnik. */
export const MNOZNIK_PUNKTU = 4;
/** Części kształtów, które nie rzucają cienia: papier tablicy i szkło witraża, runy, płomienie świec. */
const BEZ_CIENIA = new Set(['papier', 'runy', 'plomien']);

export interface ElementPokoju {
  id: string;
  rodzaj: 'obiekt' | 'skarb';
  def: Obiekt | Skarb;
  grupa: THREE.Group;
  aabb: THREE.Box3;
  stan: 'laduje' | 'gotowa' | 'blad';
  blad: string | null;
}

export interface Pokoj {
  manifest: ManifestPokoju;
  elementy: Map<string, ElementPokoju>;
  podloga: THREE.Mesh;
  gotowe: Promise<void>;
  /** Co klatkę: migotanie latarni i chowanie ścian, które kamera widzi od zewnątrz. */
  aktualizuj(czas: number, kamera: THREE.Camera): void;
  /** NPC ze szkieletem: macha i gestykuluje, póki trwa rozmowa (`trwa = false` — wraca do stania). */
  rozmowa(id: string, trwa: boolean): void;
  usun(): void;
}

/** Pokój bez `motyw` = dawny wygląd: gładkie powierzchnie, bez belek i cieni. */
export const MOTYW_GLADKI: Motyw = { podloga: 'gladka', sciany: 'gladka', cokol: null, cokolWys: 0, belki: false, cienie: false, ekspozycja: 1 };

/** Napis tablicy: nazwa obiektu + tekst jego wskazówki (albo opisu). */
export function napisTablicy(def: Obiekt | Skarb): { tytul: string; tekst: string } {
  const a = 'akcja' in def ? def.akcja : null;
  const tekst = a && (a.rodzaj === 'wskazowka' || a.rodzaj === 'opis') ? a.tekst : '';
  return { tytul: a?.rodzaj === 'wskazowka' && a.tytul ? a.tytul : def.nazwa, tekst };
}

const ciemniej = (kolor: string, m: number) => new THREE.Color(kolor).multiplyScalar(m);

/** Latarnia: żelazna oprawa, szybki, płomień; przy ścianie ramię do muru, na środku łańcuch do sufitu. */
function zbudujLatarnie(s: Swiatlo, X: number, Z: number, H: number): { grupa: THREE.Group; plomien: THREE.Mesh } {
  const g = new THREE.Group();
  g.name = `latarnia:${s.id}`;
  const zelazo = new THREE.MeshStandardMaterial({ color: '#1d1712', roughness: 0.55, metalness: 0.6 });
  const kolor = new THREE.Color(s.kolor);
  const szklo = new THREE.MeshStandardMaterial({ color: kolor, emissive: kolor, emissiveIntensity: 0.9, transparent: true, opacity: 0.45, roughness: 0.2 });
  const plomien = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshBasicMaterial({ color: kolor.clone().lerp(new THREE.Color('#fff4d6'), 0.6) }));
  plomien.scale.set(1, 1.7, 1);
  g.add(plomien);
  const szyby = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.24, 0.17), szklo);
  g.add(szyby);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const pret = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.26, 0.018), zelazo);
    pret.position.set(x * 0.088, 0, z * 0.088);
    g.add(pret);
  }
  const daszek = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.1, 4), zelazo);
  daszek.position.y = 0.17; daszek.rotation.y = Math.PI / 4;
  const dno = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.2), zelazo);
  dno.position.y = -0.135;
  g.add(daszek, dno);
  const [x, y, z] = s.poz ?? [0, 0, 0];
  // najbliższa ściana: ramię do niej, gdy jest blisko
  const do_ = [{ d: x + X / 2, k: new THREE.Vector3(-1, 0, 0) }, { d: X / 2 - x, k: new THREE.Vector3(1, 0, 0) }, { d: z + Z / 2, k: new THREE.Vector3(0, 0, -1) }, { d: Z / 2 - z, k: new THREE.Vector3(0, 0, 1) }]
    .sort((a, b) => a.d - b.d)[0];
  if (do_.d < 0.7) {
    const ramie = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, do_.d), zelazo);
    ramie.position.copy(do_.k).multiplyScalar(do_.d / 2).setY(0.2);
    ramie.lookAt(do_.k.clone().multiplyScalar(do_.d).setY(0.2));
    g.add(ramie);
  } else if (H - y > 0.25) {
    const lancuch = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, H - y - 0.2, 6), zelazo);
    lancuch.position.y = 0.2 + (H - y - 0.2) / 2;
    g.add(lancuch);
  }
  g.position.set(x, y, z);
  g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  return { grupa: g, plomien };
}

const loader = new GLTFLoader();
const pamiecBryl = new Map<string, Promise<{ scena: THREE.Group; klipy: THREE.AnimationClip[] }>>();

function wczytajBryle(bryla: string): Promise<{ model: THREE.Group; klipy: THREE.AnimationClip[] }> {
  let p = pamiecBryl.get(bryla);
  if (!p) {
    p = loader.loadAsync(adresBryly(bryla)).then((g) => ({ scena: g.scene as unknown as THREE.Group, klipy: g.animations }));
    pamiecBryl.set(bryla, p);
    p.catch(() => pamiecBryl.delete(bryla));
  }
  // SkeletonUtils.clone, nie clone(true): zwykły klon postaci z riggiem zostawia kości oryginału i postać rysuje się w (0, 0, 0)
  return p.then((g) => ({ model: klonujZeSzkieletem(g.scena) as THREE.Group, klipy: g.klipy }));
}

/**
 * 🧍 Wspólne klipy dla NPC ze szkieletem Mixamo bez własnych klipów (Mistrz Pauzy, Fungibulba): „stoi”, „macha”, „mowi”
 * Kapitana z lekkiego katalogu, same obroty kości — przesunięcia niosą proporcje Kapitana, więc zostają w modelu NPC.
 * Brak katalogu = NPC stoi nieruchomo, jak dawniej.
 */
let wspolneKlipy: Promise<THREE.AnimationClip[]> | null = null;
function klipyWspolne(): Promise<THREE.AnimationClip[]> {
  wspolneKlipy ??= loader.loadAsync('katalog/postaci/kapitan.glb').then(
    (g) => g.animations.filter((a) => ['stoi', 'macha', 'mowi'].includes(a.name))
      .map((c) => new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => t.name.endsWith('.quaternion')))),
    () => [],
  );
  return wspolneKlipy;
}

/** Ożywiony NPC: stoi w pętli; przy rozmowie macha raz i gestykuluje, aż okno dialogu się zamknie. */
interface Ozywiony { mikser: THREE.AnimationMixer; stoi: THREE.AnimationAction; macha: THREE.AnimationAction | null; mowi: THREE.AnimationAction | null; rozmawia: boolean }

/** NPC ożywa klipem stania: własnym (z katalogu postaci) albo wspólnym. Każdy w innej fazie, żeby nie oddychali razem. */
async function ozyw(model: THREE.Object3D, klipy: THREE.AnimationClip[]): Promise<Ozywiony | null> {
  let skora = false, mixamo = false;
  model.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) skora = true;
    if ((o as THREE.Bone).isBone && o.name.startsWith('mixamorig')) mixamo = true;
  });
  if (!skora) return null;
  const wlasne = klipy.some((k) => k.name === 'stoi') ? klipy : mixamo ? await klipyWspolne() : [];
  const klip = (n: string) => wlasne.find((k) => k.name === n) ?? null;
  const stoiK = klip('stoi');
  if (!stoiK) return null;
  const mikser = new THREE.AnimationMixer(model);
  const stoi = mikser.clipAction(stoiK);
  stoi.time = Math.random() * stoiK.duration;
  stoi.timeScale = 0.9 + Math.random() * 0.2;
  stoi.play();
  const raz = (k: THREE.AnimationClip | null) => {
    if (!k) return null;
    const a = mikser.clipAction(k);
    a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
    return a;
  };
  const macha = raz(klip('macha'));
  const mowiK = klip('mowi');
  const mowi = mowiK ? mikser.clipAction(mowiK) : null;
  const o: Ozywiony = { mikser, stoi, macha, mowi, rozmawia: false };
  // po machnięciu: dalej gest rozmowy (póki trwa), inaczej z powrotem stanie
  mikser.addEventListener('finished', (e) => {
    if (e.action !== macha) return;
    const dalej = o.rozmawia && mowi ? mowi : stoi;
    dalej.reset().play(); macha.crossFadeTo(dalej, 0.35, false);
  });
  model.traverse((x) => { if ((x as THREE.Mesh).isMesh) x.frustumCulled = false; });   // poza z klipu wychodzi poza obrys spoczynkowy
  return o;
}

/** Przejście płynne: z tego, co gra, do `na`. */
function przejdz(o: Ozywiony, na: THREE.AnimationAction) {
  const teraz = [o.stoi, o.macha, o.mowi].find((a) => a && a !== na && a.isRunning() && a.getEffectiveWeight() > 0.5);
  na.reset().play();
  if (teraz) teraz.crossFadeTo(na, 0.3, false);
}

/** Sprowadza model do wysokości `h`: podstawa na y = 0, środek w x/z na 0. */
export function doWysokosci(model: THREE.Object3D, h: number): THREE.Object3D {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const s = size.y > 1e-6 ? h / size.y : 1;
  const srodek = box.getCenter(new THREE.Vector3());
  const opak = new THREE.Group();
  model.position.set(-srodek.x, -box.min.y, -srodek.z);
  opak.add(model);
  opak.scale.setScalar(s);
  return opak;
}

function ramkaBledu(h: number): THREE.Object3D {
  const g = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(h * 0.5, h, h * 0.5)),
    new THREE.LineBasicMaterial({ color: 0xff5a4a }),
  );
  g.position.y = h / 2;
  return g;
}

export function zbudujPokoj(scena: THREE.Scene, m: ManifestPokoju): Pokoj {
  const korzen = new THREE.Group();
  korzen.name = `pokoj:${m.id}`;
  scena.add(korzen);
  const { x: X, z: Z, wys: H } = m.wymiary;

  scena.background = new THREE.Color(m.wyglad.tlo);
  scena.fog = m.wyglad.mgla > 0 ? new THREE.FogExp2(m.wyglad.tlo, m.wyglad.mgla * 0.15) : null;

  // ── skorupa ──
  const motyw = m.motyw ?? MOTYW_GLADKI;
  const cienie = motyw.cienie;
  const podloga = new THREE.Mesh(plaszczyzna(X, Z), materialPowierzchni(motyw.podloga, m.wyglad.podloga, 1));
  podloga.rotation.x = -Math.PI / 2;
  podloga.name = 'podloga';
  podloga.receiveShadow = cienie;
  korzen.add(podloga);
  if (motyw.snieg) {
    // zaspy: druga płaszczyzna tuż nad posadzką, śnieg w kanale alfa (gęsto przy ścianach, płaty w środku)
    const zaspy = new THREE.Mesh(new THREE.PlaneGeometry(X, Z), new THREE.MeshStandardMaterial({
      color: '#eef4fb', alphaMap: teksturaZasp(X, Z, motyw.snieg), transparent: true, depthWrite: false, roughness: 0.8,
      bumpMap: materialPowierzchni('tynk', '#ffffff', 9).bumpMap, bumpScale: 1.5,
    }));
    zaspy.rotation.x = -Math.PI / 2;
    zaspy.position.y = 0.006;
    zaspy.name = 'zaspy';
    zaspy.receiveShadow = cienie;
    korzen.add(zaspy);
  }
  const matScian = materialPowierzchni(motyw.sciany, m.wyglad.sciany, 2);
  const matCokolu = motyw.cokol ? materialPowierzchni(motyw.cokol, motyw.cokol === 'kamien' ? ciemniej(m.wyglad.sciany, 1).lerp(new THREE.Color('#6d6a62'), 0.55).getStyle() : m.wyglad.sciany, 3) : null;
  // belki: w całkiem kamiennym pokoju (ściany i podłoga) to kamienne filary (jaśniejsze od muru), inaczej ciemne drewno
  const matBelek = motyw.sciany === 'kamien' && motyw.podloga === 'kamien'
    ? materialPowierzchni('kamien', new THREE.Color(m.wyglad.sciany).multiplyScalar(1.12).getStyle(), 6)
    : new THREE.MeshStandardMaterial({ color: ciemniej(m.wyglad.sciany, 0.55), roughness: 0.8, bumpMap: materialPowierzchni('deski', m.wyglad.sciany, 4).bumpMap, bumpScale: 1.5 });
  const sciany: { grupa: THREE.Group; punkt: THREE.Vector3; normalna: THREE.Vector3 }[] = [];
  const sciana = (w: number, x: number, z: number, obrot: number) => {
    const grupa = new THREE.Group();
    grupa.position.set(x, 0, z);
    grupa.rotation.y = obrot;
    grupa.name = 'sciana';
    const plat = (h: number, y0: number, mat: THREE.Material) => {
      const geo = plaszczyzna(w, h);
      // UV od podłogi: tekstura na ścianie zaczyna się przy ziemi, nie w środku pasa
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) + y0);
      const p = new THREE.Mesh(geo, mat);
      p.position.y = y0 + h / 2;
      p.receiveShadow = cienie;
      grupa.add(p);
    };
    const c = matCokolu ? motyw.cokolWys : 0;
    plat(H - c, c, matScian);
    if (matCokolu) {
      plat(c, 0, matCokolu);
      const listwa = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.08), matBelek);
      listwa.position.set(0, c, 0.04);
      listwa.receiveShadow = cienie;
      grupa.add(listwa);
    }
    if (motyw.belki) {
      const nSlupow = Math.max(2, Math.round(w / 3) + 1);
      for (let i = 0; i < nSlupow; i++) {
        const sx = -w / 2 + 0.13 + (i * (w - 0.26)) / (nSlupow - 1);
        const slup = new THREE.Mesh(new THREE.BoxGeometry(0.24, H, 0.16), matBelek);
        slup.position.set(sx, H / 2, 0.08);
        slup.castShadow = slup.receiveShadow = cienie;
        grupa.add(slup);
      }
      const belka = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, 0.2), matBelek);
      belka.position.set(0, H - 0.12, 0.1);
      belka.receiveShadow = cienie;
      grupa.add(belka);
    }
    korzen.add(grupa);
    sciany.push({ grupa, punkt: new THREE.Vector3(x, 0, z), normalna: new THREE.Vector3(Math.sin(obrot), 0, Math.cos(obrot)) });
  };
  sciana(X, 0, -Z / 2, 0);
  sciana(X, 0, Z / 2, Math.PI);
  sciana(Z, -X / 2, 0, Math.PI / 2);
  sciana(Z, X / 2, 0, -Math.PI / 2);
  if (m.wyglad.sufit) {
    const sufit = new THREE.Mesh(plaszczyzna(X, Z), motyw.podloga === 'deski' ? materialPowierzchni('deski', m.wyglad.sufit, 5) : new THREE.MeshStandardMaterial({ color: m.wyglad.sufit, roughness: 0.95 }));
    sufit.rotation.x = Math.PI / 2;
    sufit.position.y = H;
    korzen.add(sufit);
  }

  // ── światła ──
  const latarnie: { swiatlo: THREE.PointLight; moc: number; plomien: THREE.Mesh; faza: number }[] = [];
  for (const s of m.swiatla) {
    const kolor = new THREE.Color(s.kolor);
    let l: THREE.Light;
    if (s.rodzaj === 'otoczenie') l = new THREE.AmbientLight(kolor, s.moc);
    else if (s.rodzaj === 'polkula') l = new THREE.HemisphereLight(kolor, kolor.clone().multiplyScalar(0.25), s.moc);
    else if (s.rodzaj === 'punkt') l = new THREE.PointLight(kolor, s.moc * MNOZNIK_PUNKTU, s.zasieg ?? 0, 2);
    else {
      const d = new THREE.DirectionalLight(kolor, s.moc);
      korzen.add(d.target);
      l = d;
    }
    if (s.poz) l.position.set(...s.poz);
    l.name = `swiatlo:${s.id}`;
    korzen.add(l);
    if (s.latarnia && l instanceof THREE.PointLight) {
      const { grupa, plomien } = zbudujLatarnie(s, X, Z, H);
      korzen.add(grupa);
      latarnie.push({ swiatlo: l, moc: l.intensity, plomien, faza: latarnie.length * 1.7 });
      if (cienie) {
        l.castShadow = true;
        l.shadow.mapSize.set(512, 512);
        l.shadow.bias = -0.004;
        l.shadow.normalBias = 0.02;
        l.shadow.radius = 4;
        l.shadow.camera.near = 0.2;
      }
    }
  }
  const zCieniem = (o: THREE.Object3D) => {
    if (!cienie) return;
    o.traverse((x) => { if ((x as THREE.Mesh).isMesh && !BEZ_CIENIA.has(x.name)) { x.castShadow = true; x.receiveShadow = true; } });
  };

  // ── obiekty i skarby ──
  const elementy = new Map<string, ElementPokoju>();
  const ladowania: Promise<void>[] = [];
  const ozywieni = new Map<string, Ozywiony>();
  const postaw = (def: Obiekt | Skarb, rodzaj: 'obiekt' | 'skarb') => {
    const grupa = new THREE.Group();
    grupa.name = `${rodzaj}:${def.id}`;
    grupa.position.set(...def.poz);
    grupa.rotation.y = THREE.MathUtils.degToRad('obrot' in def ? def.obrot : 0);
    korzen.add(grupa);
    const el: ElementPokoju = { id: def.id, rodzaj, def, grupa, aabb: new THREE.Box3(), stan: 'laduje', blad: null };
    elementy.set(def.id, el);
    const gotowa = (model: THREE.Object3D) => {
      grupa.add(model);
      grupa.updateMatrixWorld(true);
      el.aabb.setFromObject(grupa);
    };
    if (def.ksztalt) {
      const k = zbudujKsztalt(def.ksztalt, def.kolor, def.ksztalt === 'tablica' ? napisTablicy(def) : undefined, motyw.podloga !== 'gladka' || motyw.sciany !== 'gladka');
      k.scale.setScalar(def.wysokosc);
      if (def.ksztalt !== 'tablica') zCieniem(k);
      gotowa(k);
      el.stan = 'gotowa';
    } else if (def.bryla) {
      ladowania.push(wczytajBryle(def.bryla).then(
        ({ model, klipy }) => { const w = doWysokosci(model, def.wysokosc); zCieniem(w); gotowa(w); el.stan = 'gotowa'; void ozyw(model, klipy).then((oz) => { if (oz) ozywieni.set(def.id, oz); }); },
        (e: unknown) => { gotowa(ramkaBledu(def.wysokosc)); el.stan = 'blad'; el.blad = e instanceof Error ? e.message : String(e); },
      ));
    }
  };
  for (const o of m.obiekty) postaw(o, 'obiekt');
  for (const s of m.skarby) postaw(s, 'skarb');

  let poprzedni = 0;
  return {
    manifest: m, elementy, podloga,
    gotowe: Promise.all(ladowania).then(() => undefined),
    aktualizuj(czas, kamera) {
      const dt = Math.min(0.1, Math.max(0, czas - poprzedni)); poprzedni = czas;
      for (const o of ozywieni.values()) o.mikser.update(dt);
      for (const l of latarnie) {
        const f = 1 + 0.07 * Math.sin(czas * 7.3 + l.faza) + 0.045 * Math.sin(czas * 13.7 + l.faza * 2.3) + 0.03 * Math.sin(czas * 23.1 + l.faza);
        l.swiatlo.intensity = l.moc * f;
        l.plomien.scale.set(1, 1.7 * f, 1);
      }
      for (const s of sciany) s.grupa.visible = kamera.position.clone().sub(s.punkt).dot(s.normalna) > 0;
    },
    rozmowa(id, trwa) {
      const o = ozywieni.get(id);
      if (!o || o.rozmawia === trwa) return;
      o.rozmawia = trwa;
      if (trwa) przejdz(o, o.macha ?? o.mowi ?? o.stoi);
      else if (!o.macha?.isRunning()) przejdz(o, o.stoi);
    },
    usun() { for (const o of ozywieni.values()) o.mikser.stopAllAction(); scena.remove(korzen); },
  };
}
