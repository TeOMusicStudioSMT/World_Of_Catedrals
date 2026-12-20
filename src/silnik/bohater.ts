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

/**
 * Postacie z lekkiego katalogu (scripts/zbierz-postaci.mjs, te same id). `czlowiek` = gra człowieka (POSTACIE w
 * ustawienia.ts), `stworek` = Mini-TeOgochi, ciało Towarzysza AI (STWORKI; wybiera AI albo los — Suweren 2026-12-16).
 * `opis` czyta model, gdy sam wybiera sobie ciało.
 */
export const POSTACI = {
  kapitan: { nazwa: t('Kapitan Arkadiusz', 'Captain Arkadiusz'), krotko: 'Kapitan', emoji: '⚓', wysokosc: 1.8, rodzaj: 'czlowiek', opis: '' },
  wiesio: { nazwa: t('Wiesio Łącznik', 'Wiesio the Linker'), krotko: 'Wiesio', emoji: '🔗', wysokosc: 1.76, rodzaj: 'czlowiek', opis: '' },
  bella: { nazwa: t('Bella Wizjonerka', 'Bella the Visionary'), krotko: 'Bella', emoji: '🔮', wysokosc: 1.7, rodzaj: 'czlowiek', opis: '' },
  flashbob: { nazwa: t('Flash BoB Mechanik', 'Flash BoB the Mechanic'), krotko: 'Flash BoB', emoji: '🔧', wysokosc: 1.76, rodzaj: 'czlowiek', opis: '' },
  jadziunia: { nazwa: t('Jadziunia Archiwum', 'Jadziunia of the Archive'), krotko: 'Jadziunia', emoji: '📚', wysokosc: 1.66, rodzaj: 'czlowiek', opis: '' },
  mira: { nazwa: t('Mira Opiekunka Gaju', 'Mira, Keeper of the Grove'), krotko: 'Mira', emoji: '🌿', wysokosc: 1.68, rodzaj: 'czlowiek', opis: '' },
  zefir: { nazwa: t('Zefir Wędrowiec Równin', 'Zefir, Wanderer of the Plains'), krotko: 'Zefir', emoji: '🌬️', wysokosc: 1.78, rodzaj: 'czlowiek', opis: '' },
  oddi: { nazwa: t('Oddi Zwiadowczyni', 'Oddi the Scout'), krotko: 'Oddi', emoji: '🦉', wysokosc: 1.68, rodzaj: 'czlowiek', opis: '' },
  isted: { nazwa: t('ISTed Nawigator', 'ISTed the Navigator'), krotko: 'ISTed', emoji: '🧭', wysokosc: 1.78, rodzaj: 'czlowiek', opis: '' },
  czulkowiec: { nazwa: t('Czułkowiec Kozaczek', 'Czułkowiec the Little Cossack'), krotko: 'Czułkowiec', emoji: '👑', wysokosc: 1.4, rodzaj: 'czlowiek', opis: '' },
  koralpustynia: { nazwa: t('Koral-Pustynia', 'Desert Coral'), krotko: 'Koral-Pustynia', emoji: '🌵', wysokosc: 1.2, rodzaj: 'stworek', opis: 'szmaragdowo-złoty stworek z koralu pustyni, twardy i cierpliwy' },
  koralburba: { nazwa: t('Koral-Burba', 'Coral-Burba'), krotko: 'Koral-Burba', emoji: '🪸', wysokosc: 1.1, rodzaj: 'stworek', opis: 'okrągły, pływający stworek z koralu i perły, ciekawski' },
  fungibulba: { nazwa: t('Fungibulba', 'Fungibulba'), krotko: 'Fungibulba', emoji: '🍄', wysokosc: 1.0, rodzaj: 'stworek', opis: 'grzybek na sprężystych nóżkach, wesoły i skoczny' },
  babelmgla: { nazwa: t('Bąbel-Mgła', 'Bubble-Mist'), krotko: 'Bąbel-Mgła', emoji: '🫧', wysokosc: 1.0, rodzaj: 'stworek', opis: 'przejrzysta, mglista świnka-bąbel w różu i błękicie, marzycielska' },
  babelswinia: { nazwa: t('Bąbel-Świnia', 'Bubble-Pig'), krotko: 'Bąbel-Świnia', emoji: '🐷', wysokosc: 1.0, rodzaj: 'stworek', opis: 'mała, puchata świnka-bąbel w lawendzie, łagodna' },
  pecherzik: { nazwa: t('Pęcherzik Purpurowy Puch', 'Purple-Fluff Pęcherzik'), krotko: 'Pęcherzik', emoji: '💜', wysokosc: 1.2, rodzaj: 'stworek', opis: 'purpurowy, puchaty stworek z bąbli, silny i dobroduszny' },
  miniziarna: { nazwa: t('Mini-Ziarna', 'Mini-Seeds'), krotko: 'Mini-Ziarna', emoji: '🌱', wysokosc: 1.0, rodzaj: 'stworek', opis: 'kulisty stworek z puszystej zieleni z kiełkami na głowie, wytrwały' },
  ziemiak: { nazwa: t('Ziemiakowate', 'Earthling'), krotko: 'Ziemiak', emoji: '🥔', wysokosc: 1.0, rodzaj: 'stworek', opis: 'mała, kulista bulwa z ziemi, uparta i ciepła' },
  babelwielka: { nazwa: t('Bąbel-Świnia Wielka', 'Great Bubble-Pig'), krotko: 'Bąbel Wielki', emoji: '🐽', wysokosc: 1.2, rodzaj: 'stworek', opis: 'duża, lśniąca świnia-bąbel, spokojna i odważna' },
  // 🐾 6 stworków AI z Meshy (Suweren 2026-12-19) — każdy ma własny ruch `poza` na planszy
  szronik: { nazwa: t('Szronik', 'Frostling'), krotko: 'Szronik', emoji: '❄️', wysokosc: 1.0, rodzaj: 'stworek', opis: 'pękaty stworek ze śniegu i lodu z kryształowym czubkiem, pogodny i rozgrzewa się pajacykami' },
  klepsydrak: { nazwa: t('Klepsydrak', 'Hourglassling'), krotko: 'Klepsydrak', emoji: '⏳', wysokosc: 1.1, rodzaj: 'stworek', opis: 'zwinna klepsydra na sprężystych nóżkach, pilnuje czasu i kręci się jak bąk' },
  lsniczek: { nazwa: t('Lśniczek', 'Glimmerling'), krotko: 'Lśniczek', emoji: '👁️', wysokosc: 1.1, rodzaj: 'stworek', opis: 'stworek z przezroczystej skóry z jednym świecącym okiem, ciekawski i wiecznie zdziwiony' },
  zebatkowiec: { nazwa: t('Zębatkowiec', 'Cogling'), krotko: 'Zębatkowiec', emoji: '⚙️', wysokosc: 1.2, rodzaj: 'stworek', opis: 'mosiężny, mechaniczny stworek z koroną z zębatek, dworny i dokładny' },
  mroznik: { nazwa: t('Mroźnik', 'Rimeling'), krotko: 'Mroźnik', emoji: '💎', wysokosc: 1.0, rodzaj: 'stworek', opis: 'puszysty biały stworek z koroną błękitnych kryształów, radosny tancerz' },
  mglawiec: { nazwa: t('Mgławiec', 'Mistling'), krotko: 'Mgławiec', emoji: '☁️', wysokosc: 1.0, rodzaj: 'stworek', opis: 'miękki fioletowy stworek z chmurki, wesoły i rozbujany' },
  // 🐾 3 nowe Ziemiakowate z Meshy (Suweren 2026-12-20) — warianty Krzemienisty, Księżycowy, Morski
  krzemik: { nazwa: t('Krzemik', 'Flintling'), krotko: 'Krzemik', emoji: '🔮', wysokosc: 1.0, rodzaj: 'stworek', opis: 'lśniąca różowa kula z krzemienia w złotej koronie, twarda i rozbrykana' },
  ksiezycak: { nazwa: t('Księżycak', 'Moonling'), krotko: 'Księżycak', emoji: '🌙', wysokosc: 1.0, rodzaj: 'stworek', opis: 'czarna jak nocne niebo kula w srebrnej koronie, cicha i tańczy do rana' },
  morzyk: { nazwa: t('Morzyk', 'Tideling'), krotko: 'Morzyk', emoji: '🌊', wysokosc: 1.0, rodzaj: 'stworek', opis: 'błękitna kula jak kropla morza w srebrnej koronie, pogodna i rozkołysana' },
} as const;
export type Postac = keyof typeof POSTACI;
const plik = (p: Postac) => `katalog/postaci/${p}.glb`;
/** Ruchy jednorazowe; arena (A5b/A5c): cieszy, oberwal, skacze, poza (własny ruch stworka na planszy). */
export type Akcja = 'mowi' | 'macha' | 'podnosi' | 'oglada' | 'cieszy' | 'oberwal' | 'skacze' | 'poza';
const JEDNORAZOWE: readonly string[] = ['mowi', 'macha', 'podnosi', 'oglada', 'cieszy', 'oberwal', 'skacze', 'poza'];
/** Zapas, gdy postać nie ma klipu: radość = machanie. */
const ZAPAS: Partial<Record<Akcja, Akcja>> = { oglada: 'podnosi', podnosi: 'oglada', cieszy: 'macha' };

export interface Bohater {
  /** Co klatkę: dt i prędkość pozioma gracza (m/s). */
  krok(dt: number, predkosc: number): void;
  /** Ruch jednorazowy (rozmowa, zebranie skarbu, 🔎 podniesienie i oglądanie z bliska). */
  akcja(a: Akcja): void;
  /** Czy postać ma własny klip (bez zapasu) — np. `poza` mają tylko stworki AI. */
  ma(a: Akcja): boolean;
  /** Czy gra teraz ruch jednorazowy. */
  zajety(): boolean;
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
  for (const n of ['stoi', 'idzie', 'biegnie', ...JEDNORAZOWE]) {
    // bez klipu stania (stworek z samymi tańcami) stoi pierwsza klatka chodu — nie A-poza z riga
    const c = klip(n) ?? (n === 'stoi' && klip('idzie') ? THREE.AnimationUtils.subclip(klip('idzie')!, 'stoi', 0, 1, 30) : undefined);
    if (!c) continue;
    const a = mikser.clipAction(c);
    if (JEDNORAZOWE.includes(n)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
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
      const a = akcje.get(n) ?? (ZAPAS[n] ? akcje.get(ZAPAS[n]!) : undefined);   // 🔎 podnosi ⇄ oglada, cieszy → macha
      if (!a) return;
      if (a === teraz) a.reset().play(); else przejdz(n, 0.2);
      jednorazowa = a;
    },
    ma: (n) => akcje.has(n),
    zajety: () => !!jednorazowa,
    usun() { mikser.stopAllAction(); grupa.remove(nosiciel); for (const c of pionek) c.visible = true; },
  };
}
