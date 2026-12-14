/**
 * 🏠 Manifest → scena: skorupa pokoju, światła, obiekty i skarby.
 *
 * Skorupa to płaszczyzny zwrócone DO ŚRODKA. Kamera jest poza pokojem (widok „domku dla lalek”), więc ściany
 * od strony kamery widać od tyłu i three.js ich nie rysuje: cięcie widoku za darmo, bez liczenia, która ściana zasłania.
 *
 * Bryły GLB mają dowolną skalę (TRELLIS, Meshy, Fabryka 3D), więc każda jest sprowadzana do `wysokosc` z manifestu:
 * stoi na podłodze, wyśrodkowana w x/z. Bryła, która się nie wczytała, zostaje czerwoną ramką z powodem:
 * pokój nie udaje, że ją ma.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as klonujZeSzkieletem } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ManifestPokoju, Obiekt, Skarb } from './manifest.ts';
import { zbudujKsztalt } from './ksztalty.ts';
import { adresBryly } from './adresy.ts';

/** Moc z manifestu → natężenie three.js. Punkt świeci fizycznie (spadek z kwadratem odległości), więc dostaje mnożnik. */
export const MNOZNIK_PUNKTU = 4;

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
  usun(): void;
}

const loader = new GLTFLoader();
const pamiecBryl = new Map<string, Promise<THREE.Group>>();

function wczytajBryle(bryla: string): Promise<THREE.Group> {
  let p = pamiecBryl.get(bryla);
  if (!p) {
    p = loader.loadAsync(adresBryly(bryla)).then((g) => g.scene as unknown as THREE.Group);
    pamiecBryl.set(bryla, p);
    p.catch(() => pamiecBryl.delete(bryla));
  }
  // SkeletonUtils.clone, nie clone(true): zwykły klon postaci z riggiem zostawia kości oryginału i postać rysuje się w (0, 0, 0)
  return p.then((g) => klonujZeSzkieletem(g) as THREE.Group);
}

/** Sprowadza model do wysokości `h`: podstawa na y = 0, środek w x/z na 0. */
function doWysokosci(model: THREE.Object3D, h: number): THREE.Object3D {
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
  const matPodlogi = new THREE.MeshStandardMaterial({ color: m.wyglad.podloga, roughness: 0.9 });
  const podloga = new THREE.Mesh(new THREE.PlaneGeometry(X, Z), matPodlogi);
  podloga.rotation.x = -Math.PI / 2;
  podloga.name = 'podloga';
  korzen.add(podloga);
  const matScian = new THREE.MeshStandardMaterial({ color: m.wyglad.sciany, roughness: 0.92 });
  const sciana = (w: number, x: number, z: number, obrot: number) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, H), matScian);
    s.position.set(x, H / 2, z);
    s.rotation.y = obrot;
    korzen.add(s);
  };
  sciana(X, 0, -Z / 2, 0);
  sciana(X, 0, Z / 2, Math.PI);
  sciana(Z, -X / 2, 0, Math.PI / 2);
  sciana(Z, X / 2, 0, -Math.PI / 2);
  if (m.wyglad.sufit) {
    const sufit = new THREE.Mesh(new THREE.PlaneGeometry(X, Z), new THREE.MeshStandardMaterial({ color: m.wyglad.sufit, roughness: 0.95 }));
    sufit.rotation.x = Math.PI / 2;
    sufit.position.y = H;
    korzen.add(sufit);
  }

  // ── światła ──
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
  }

  // ── obiekty i skarby ──
  const elementy = new Map<string, ElementPokoju>();
  const ladowania: Promise<void>[] = [];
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
      const k = zbudujKsztalt(def.ksztalt, def.kolor);
      k.scale.setScalar(def.wysokosc);
      gotowa(k);
      el.stan = 'gotowa';
    } else if (def.bryla) {
      ladowania.push(wczytajBryle(def.bryla).then(
        (model) => { gotowa(doWysokosci(model, def.wysokosc)); el.stan = 'gotowa'; },
        (e: unknown) => { gotowa(ramkaBledu(def.wysokosc)); el.stan = 'blad'; el.blad = e instanceof Error ? e.message : String(e); },
      ));
    }
  };
  for (const o of m.obiekty) postaw(o, 'obiekt');
  for (const s of m.skarby) postaw(s, 'skarb');

  return {
    manifest: m, elementy, podloga,
    gotowe: Promise.all(ladowania).then(() => undefined),
    usun() { scena.remove(korzen); },
  };
}
