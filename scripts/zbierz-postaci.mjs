#!/usr/bin/env node
/**
 * 🧍 Postacie gracza do lekkiego katalogu (RooM Companion, Suweren 2026-12-15: „Podmień pionka na Kapitana Arkadiusza z animacjami”).
 *
 * Postać w Składnicy (`TeO_Genesis/_OtakOs_AI/assety3d/<id>/`) to model + osobne pliki ruchów z TYM SAMYM szkieletem
 * (Mixamo): `ruch-akcje.glb`, `ruch-akcje2.glb`, `ruch-chod.glb`, `ruch-bieg.glb` — każdy niesie całą siatkę i tekstury
 * (≈15 MB sztuka). Tu sklejamy JEDEN lekki plik (telefon): siatka raz i uproszczona (meshoptimizer, ~25 tys. trójkątów
 * zamiast 100 tys.), bez tangensów (three liczy mapę normalnych bez nich), kolor JPEG 1024 px, mapa normalnych 512 px,
 * siatka skwantowana (KHR_mesh_quantization —
 * GLTFLoader czyta ją bez dekodera), a klipy dostają nazwy gry: stoi / idzie / biegnie / mowi / macha / podnosi / oglada, na arenie
 * cieszy / oberwal / skacze, a stworki AI także `poza` (własny ruch na planszy).
 *
 * Wynik: public/katalog/postaci/<nazwa>.glb (GITIGNORED jak cały katalog — repo gry jest publiczne).
 * Uruchom z katalogu gry: `node scripts/zbierz-postaci.mjs` (potrzebuje ffmpeg i @gltf-transform z TeO_Genesis).
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GENESIS = path.resolve(GRA, '..', '..', 'TeO_Genesis');
const AI = process.env.OTAKOS_ASSETY3D || path.join(GENESIS, '_OtakOs_AI', 'assety3d');
const mod = (p) => import(pathToFileURL(path.join(GENESIS, 'node_modules', '@gltf-transform', p, 'dist', 'index.js')).href);
const { NodeIO } = await mod('core');
const { ALL_EXTENSIONS } = await mod('extensions');
const { quantize, prune, dedup, resample, weld, simplify } = await mod('functions');
const { MeshoptSimplifier } = await import(pathToFileURL(path.join(GENESIS, 'node_modules', 'meshoptimizer', 'index.js')).href);
/** Ile trójkątów zostaje (część oryginału) i dopuszczalny błąd kształtu (część rozmiaru postaci). OTAKOS_TROJKATY=1 = bez upraszczania. */
const CZESC = Number(process.env.OTAKOS_TROJKATY ?? 0.25), BLAD = 0.004;
const uruchom = promisify(execFile);

/**
 * Klipy gry ← kandydaci z paczek Meshy (szkielet Mixamo). Nazwy w paczkach bywają różne („Walking” albo
 * „Armature|walking_man|baselayer”), więc chód i bieg = pierwszy klip z `ruch-chod.glb` / `ruch-bieg.glb`, a reszta to
 * pierwsza pasująca nazwa z plików `ruch-akcje*.glb` (kolejność kandydatów = kolejność preferencji). Brak klipu = postać go
 * nie gra (gra ma zapasy: bez „stoi” stoi pierwsza klatka chodu, bez „oglada” — „podnosi”).
 */
const KANDYDACI = {
  stoi: [/^Idle$/, /^Idle_0?2$/, /^Idle_\d+$/],
  mowi: [/^Talk_Passionately$/, /^Talk_with_Left_Hand_on_Hip$/, /^Talk/],
  macha: [/^Big_Wave_Hello$/, /^Wave_One_Hand$/],
  podnosi: [/^Female_Crouch_Pick_Up_Place_Side$/, /^Male_Bend_Over_Pick_Up$/, /^Male_Run_Forward_Pick_Up_Left$/],
  // 🔎 podnieś i obejrzyj z bliska (Meshy 281 „Female Bend Over Pick Up Inspect”, Suweren 2026-12-16)
  oglada: [/Bend_Over_Pick_Up_Inspect/i, /Pick_?Up.*Inspect/i],
  // ♟️ arena (A5b/A5c, Suweren 2026-12-19): radość (Chwała, wygrana), oberwanie (pułapka, wieżyczka), skok (budowla)
  cieszy: [/^Victory_Cheer$/, /^Victory_Fist_Pump$/, /^Cheer_with_Both_Hands/],
  oberwal: [/^Hit_Reaction$/, /^Hit_Reaction_\d+$/],
  skacze: [/^Regular_Jump$/, /^Happy_Jump/],
};
/**
 * Postać → katalog w assety3d (wersja z rigiem). Ludzie = gra człowieka (wybór na starcie), stworki Mini-TeOgochi =
 * ciało Towarzysza AI (wybiera AI albo los) — lista w grze: src/silnik/bohater.ts (POSTACI), te same id.
 * `npc`: adresy tej samej postaci w pokojach (Składnica, ~15 MB, bez klipów). Spis katalogu (pliki.json) kieruje je na
 * lekki plik postaci — NPC w pokoju waży ~1,8 MB i stoi żywo (klip „stoi”). zbierz-katalog.mjs te wpisy zachowuje.
 */
const POSTACI = {
  kapitan: { zrodlo: 'kapitan-arkadiusz-29cf', npc: ['skladnica:bryly/kapitan-arkadiusz/model.glb'] },
  wiesio: { zrodlo: 'wiesio-lacznik-e88c' },
  bella: { zrodlo: 'bella-wizjonerka-b72b' },
  flashbob: { zrodlo: 'flash-bob-mechanik-545a' },
  jadziunia: { zrodlo: 'jadziunia-archiwum-3939', npc: ['skladnica:bryly/jadziunia-archiwum/model.glb'] },
  mira: { zrodlo: 'bohater-mira-e307' },
  zefir: { zrodlo: 'bohater-zefir-8cf9' },
  oddi: { zrodlo: 'oddi-zwiadowczyni-2aa5' },
  isted: { zrodlo: 'isted-nawigator-b9b9' },
  czulkowiec: { zrodlo: 'mini-teogochi-czulkowiec-kozaczek-z-c-4fa1' },
  // 🐾 stworki Mini-TeOgochi — ciała Towarzysza AI
  koralpustynia: { zrodlo: 'mini-teogochi-koral-burba-wariant-ko-4c49' },
  koralburba: { zrodlo: 'mini-teogochi-koral-burba-plywajacy-2238' },
  fungibulba: { zrodlo: 'mini-teogochi-fungibulba-ksztalt-grzy-629f' },
  babelmgla: { zrodlo: 'mini-teogochi-babel-swinia-wariant-b-f985' },
  babelswinia: { zrodlo: 'mini-teogochi-babel-swinia-mala-puch-9f48' },
  pecherzik: { zrodlo: 'mini-teogochi-pecherzik-wariant-pu-2873' },
  miniziarna: { zrodlo: 'mini-teogochi-mini-ziarna-male-kulis-ea98' },
  ziemiak: { zrodlo: 'mini-teogochi-ziemiakowate-mala-kulis-477c' },
  babelwielka: { zrodlo: 'mini-teogochi-babel-swinia-wariant-e41b' },
  // 🐾 6 nowych stworków AI (Suweren 2026-12-19): Meshy Image-to-3D 4K + rig + 6 akcji; `poza` = własny ruch na planszy
  szronik: { zrodlo: 'mini-teogochi-szronik-niewielki-peka-92dc', poza: /^jumping_jacks$/i },
  klepsydrak: { zrodlo: 'mini-teogochi-klepsydrak-zwinny-stwor-2ecf', poza: /Power_Spin_Jump$/ },
  lsniczek: { zrodlo: 'mini-teogochi-lsniczek-stwork-z-dc6d', poza: /^Look_Around_Dumbfounded$/ },
  zebatkowiec: { zrodlo: 'mini-teogochi-ziemiakowate-wariant-z-3d1c', poza: /^Gentlemans_Bow$/ },
  mroznik: { zrodlo: 'mini-teogochi-ziemiakowate-wariant-m-9118', poza: /^Joyful_Dance_with_Hand_Sway$/ },
  mglawiec: { zrodlo: 'mini-teogochi-mglawiec-wesola-po-7dea', poza: /^Bubble_Dance$/ },
  // 🐾 3 nowe Ziemiakowate (Suweren 2026-12-20, 174 kr.): Krzemienisty, Księżycowy, Morski
  krzemik: { zrodlo: 'mini-teogochi-ziemiakowate-wariant-0643', poza: /Boom_Dance/i },
  ksiezycak: { zrodlo: 'mini-teogochi-ziemiakowate-wariant-c7df', poza: /All_Night_Dance/i },
  morzyk: { zrodlo: 'mini-teogochi-ziemiakowate-wariant-ee67', poza: /Shake_It_Off/i },
};
const tylko = process.argv.slice(2);   // `node scripts/zbierz-postaci.mjs bella` — jedna postać

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const WYJ = path.join(GRA, 'public', 'katalog', 'postaci');
await fs.mkdir(WYJ, { recursive: true });

/** Dobiera klipy z plików ruchów postaci: { klip gry: [plik, nazwa klipu] }. */
async function dobierzKlipy(katalog, nazwa, poza = null) {
  const pliki = (await fs.readdir(katalog)).filter((f) => /^ruch-akcje\d*\.glb$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 1) - Number(b.match(/\d+/)?.[0] ?? 1));
  const nazwy = new Map();
  for (const f of [...pliki, 'ruch-chod.glb', 'ruch-bieg.glb']) {
    try { nazwy.set(f, (await io.read(path.join(katalog, f))).getRoot().listAnimations().map((a) => a.getName())); } catch { /* brak pliku */ }
  }
  const klipy = {};
  for (const [klip, plik] of [['idzie', 'ruch-chod.glb'], ['biegnie', 'ruch-bieg.glb']]) if (nazwy.get(plik)?.length) klipy[klip] = [plik, nazwy.get(plik)[0]];
  if (!klipy.idzie) throw new Error(`${nazwa}: brak ruch-chod.glb — postać bez riga`);
  for (const [klip, wzory] of Object.entries({ ...KANDYDACI, ...(poza ? { poza: [poza] } : {}) })) {
    szukaj: for (const w of wzory) for (const f of pliki) { const n = nazwy.get(f)?.find((x) => w.test(x)); if (n) { klipy[klip] = [f, n]; break szukaj; } }
  }
  return klipy;
}

// ── kwaterniony [x, y, z, w] (glTF) ──
const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qInv = (q) => [-q[0], -q[1], -q[2], q[3]];
const qObroc = (q, v) => qMul(qMul(q, [v[0], v[1], v[2], 0]), qInv(q)).slice(0, 3);
/**
 * Obrót Armature nad kością-korzeniem (Hips): pliki ruchów bywają eksportowane Z-up (Armature obrócone o 90° wokół X).
 * Tylko korzeń — dalsze kości są w układzie rodzica-kości, który klip i tak ustawia sam.
 */
const korzen = (wezel) => { const r = wezel?.getParentNode?.(); return !!r && !r.getParentNode(); };
const obrotRodzica = (wezel) => (korzen(wezel) ? wezel.getParentNode().getRotation() : [0, 0, 0, 1]);

/** Zmniejsza obraz tekstury ffmpegiem (bez sharp); kolor bez przezroczystości → JPEG. */
async function zmniejsz(bajty, mime, jpeg, bok = 1024) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'postac-'));
  const we = path.join(tmp, mime === 'image/png' ? 'we.png' : 'we.jpg'), wy = path.join(tmp, jpeg ? 'wy.jpg' : 'wy.png');
  await fs.writeFile(we, bajty);
  await uruchom('ffmpeg', ['-y', '-loglevel', 'error', '-i', we, '-vf', `scale='min(${bok},iw)':-1`, ...(jpeg ? ['-q:v', '3'] : []), wy]);
  const b = new Uint8Array(await fs.readFile(wy));
  await fs.rm(tmp, { recursive: true, force: true });
  return { b, mime: jpeg ? 'image/jpeg' : 'image/png' };
}

for (const [nazwa, p] of Object.entries(POSTACI).filter(([n]) => !tylko.length || tylko.includes(n))) {
  const katalog = path.join(AI, p.zrodlo);
  p.klipy = await dobierzKlipy(katalog, nazwa, p.poza);
  const doc = await io.read(path.join(katalog, 'model.glb'));
  const root = doc.getRoot();
  for (const a of root.listAnimations()) a.dispose();   // model bywa z „clip0” — gra bierze tylko nazwane klipy
  const wezly = new Map(root.listNodes().map((n) => [n.getName(), n]));
  const bufor = root.listBuffers()[0];
  const zrodla = new Map();
  for (const [klip, [plik, nazwaKlipu]] of Object.entries(p.klipy)) {
    if (!zrodla.has(plik)) zrodla.set(plik, await io.read(path.join(katalog, plik)));
    const a = zrodla.get(plik).getRoot().listAnimations().find((x) => x.getName() === nazwaKlipu);
    if (!a) throw new Error(`${nazwa}: brak klipu ${nazwaKlipu} w ${plik}`);
    const nowa = doc.createAnimation(klip);
    const kopie = new Map();
    // korekta korzenia: tory kości, której rodzicem jest Armature, przelicz z układu Armature źródła do układu modelu
    const korekta = (zr) => {
      const cel = wezly.get(zr.getName());
      const c = qMul(qInv(obrotRodzica(cel)), obrotRodzica(zr));
      return Math.abs(c[3]) > 0.9999 ? null : c;
    };
    const kopiuj = (acc) => {
      if (!kopie.has(acc)) kopie.set(acc, doc.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(bufor));
      return kopie.get(acc);
    };
    for (const k of a.listChannels()) {
      const cel = wezly.get(k.getTargetNode()?.getName());
      if (!cel) continue;   // kość spoza modelu — pomijamy
      const s = k.getSampler();
      let wyj = kopiuj(s.getOutput());
      const c = korekta(k.getTargetNode());
      if (c && (k.getTargetPath() === 'rotation' || k.getTargetPath() === 'translation')) {
        const t = s.getOutput().getArray().slice(), n = k.getTargetPath() === 'rotation' ? 4 : 3;
        for (let i = 0; i < t.length; i += n) {
          const w = n === 4 ? qMul(c, [t[i], t[i + 1], t[i + 2], t[i + 3]]) : qObroc(c, [t[i], t[i + 1], t[i + 2]]);
          for (let j = 0; j < n; j++) t[i + j] = w[j];
        }
        wyj = doc.createAccessor().setType(s.getOutput().getType()).setArray(t).setBuffer(bufor);
      }
      // kierunek: pierwszy klucz korzenia patrzy przed siebie (Idle Mixamo bywa skręcony o ~40° — postać stałaby bokiem)
      if (k.getTargetPath() === 'rotation' && korzen(wezly.get(k.getTargetNode().getName()))) {
        const t = wyj.getArray().slice();
        const [x0, y0, z0, w0] = [t[0], t[1], t[2], t[3]];
        const yaw = Math.atan2(2 * (w0 * y0 + x0 * z0), 1 - 2 * (y0 * y0 + x0 * x0));   // obrót wokół pionu
        const bez = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)];
        for (let i = 0; i < t.length; i += 4) { const w = qMul(bez, [t[i], t[i + 1], t[i + 2], t[i + 3]]); for (let j = 0; j < 4; j++) t[i + j] = w[j]; }
        wyj = doc.createAccessor().setType('VEC4').setArray(t).setBuffer(bufor);
      }
      // ruch w miejscu: korzeń (Hips) nie wędruje w poziomie — przesuwa go gra (kolizje, trasa), nie klip
      if (k.getTargetPath() === 'translation' && korzen(wezly.get(k.getTargetNode().getName()))) {
        const t = wyj.getArray().slice();
        for (let i = 3; i < t.length; i += 3) { t[i] = t[0]; t[i + 2] = t[2]; }
        wyj = doc.createAccessor().setType('VEC3').setArray(t).setBuffer(bufor);
      }
      const ns = doc.createAnimationSampler().setInput(kopiuj(s.getInput())).setOutput(wyj).setInterpolation(s.getInterpolation());
      nowa.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(cel).setTargetPath(k.getTargetPath()).setSampler(ns));
    }
    if (!nowa.listChannels().length) throw new Error(`${nazwa}/${klip}: żaden kanał nie trafił w kość modelu`);
  }
  // tekstury: kolor bez przezroczystości → JPEG 1024, reszta PNG 1024
  for (const t of root.listTextures()) {
    const img = t.getImage();
    if (!img) continue;
    const kolorNieprzezroczysty = root.listMaterials().some((m) => m.getBaseColorTexture() === t && m.getAlphaMode() === 'OPAQUE')
      && !root.listMaterials().some((m) => m.getBaseColorTexture() !== t && [m.getNormalTexture(), m.getMetallicRoughnessTexture(), m.getEmissiveTexture(), m.getOcclusionTexture()].includes(t));
    const { b, mime } = await zmniejsz(img, t.getMimeType(), kolorNieprzezroczysty, kolorNieprzezroczysty ? 1024 : 512);
    t.setImage(b).setMimeType(mime).setURI(mime === 'image/jpeg' ? `${t.getName() || 'kolor'}.jpg` : `${t.getName() || 'mapa'}.png`);
  }
  // tangensy: po upraszczaniu i tak nieaktualne, a three liczy mapę normalnych bez nich
  for (const m of root.listMeshes()) for (const pr of m.listPrimitives()) { const t = pr.getAttribute('TANGENT'); if (t) { pr.setAttribute('TANGENT', null); t.dispose(); } }
  const tri = () => root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, pr) => s + (pr.getIndices()?.getCount() ?? 0) / 3, 0);
  const przed = tri();
  await MeshoptSimplifier.ready;
  await doc.transform(resample(), dedup(), weld(), ...(CZESC < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: CZESC, error: BLAD })] : []), prune(), ...(process.env.BEZ_KWANT ? [] : [quantize()]));
  p.trojkaty = `${Math.round(przed / 1000)}k → ${Math.round(tri() / 1000)}k trójkątów`;
  const wy = path.join(WYJ, `${nazwa}.glb`);
  await io.write(wy, doc);
  const mb = ((await fs.stat(wy)).size / 1e6).toFixed(1);
  console.log(`🧍 ${nazwa}: ${Object.keys(p.klipy).join(', ')} · ${p.trojkaty} → ${path.relative(GRA, wy)} (${mb} MB)`);
}

// 📒 spis katalogu: NPC z pokoi → lekki plik postaci
const SPIS = path.join(GRA, 'public', 'katalog', 'pliki.json');
let spis = { bryly: {}, muzyka: {} };
try { spis = JSON.parse(await fs.readFile(SPIS, 'utf8')); } catch { /* katalog jeszcze niezebrany */ }
spis.bryly ??= {};
for (const [nazwa, p] of Object.entries(POSTACI)) for (const adres of p.npc ?? []) spis.bryly[adres] = `postaci/${nazwa}.glb`;
await fs.writeFile(SPIS, `${JSON.stringify(spis, null, 2)}\n`);
console.log(`📒 pliki.json: NPC → postaci (${Object.values(POSTACI).flatMap((p) => p.npc ?? []).length})`);
