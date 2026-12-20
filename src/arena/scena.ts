/**
 * ♟️ ACH SQUER — scena areny (krok A1). Wejście: `?arena=1&ziarno=<liczba>&zasady=adventure|ruch&gracze=bot|solo&postac=<id>`.
 * Sala z kamienia, plansza 8×8 (A–H, 1–8), Piedestał w środku ze złotą kolumną światła, pieczęcie 1→2→3, Piec Alchemiczny,
 * dwie Magiczne Kule i pionki-postacie. Zasady — wyłącznie src/arena/zasady.ts (tu nic się nie liczy, tylko rysuje i klika).
 *
 * ✨ A2: „Wytwórz przedmiot” = słowo gracza → cechy (zasady, deterministycznie) + bryła Sculty na Ołtarzu przy planszy
 * (słowo rodzaju; nieznane — model gracza z Panelu, inaczej zalążek). Słowo z Ołtarza Mini-Katedry przychodzi z biegu
 * (sessionStorage, przedmiotBiegu.ts). Wygrana przenosi bryłę na Piedestał.
 * 🌐 B3: `&siec=1` (gospodarz otwiera salę) / `&sala=a-…[&most=https://…]` (gość) — multiplayer ludzi przez most gospodarza
 *    (sędzia kolejki, `siec.ts`); rundę liczy każdy u siebie z ziarna, boty gra ekran gospodarza.
 *
 * 🤖 A3: `&towarzysz=1` — pionkiem „ty” gra Towarzysz AI (model z Panelu, arena/towarzysz.ts); człowiek patrzy.
 * 🤝 B2: `&sojusze=1` — sojusze (≥ 3 graczy): propozycja po ruchu, odpowiedź na początku tury adresata, wspólna wiedza
 *    o celu, swoje pułapki i wieżyczki się nie ranią, zamiana przedmiotów obok, wspólna wygrana, zerwanie = strata tury.
 * 🧭 B1: `&gracze=ai` — AI + Człowiek: człowiek gra pionkiem „ty”, Towarzysz AI drugim pionkiem „ai” (ten sam ekran,
 *    tury na zmianę, rywale; + do 2 botów `&boty=`). Sojusze — B2.
 * W biegu (`?towarzysz=1&ach=1` po pokojach) wynik trafia do biegu, a stąd rusza finał Księgi z polem `arena`.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { t } from '../jezyk.ts';
import { poczekalnia, type Siec } from './siec.ts';
import { czytajPaczke, type PaczkaStada } from './stado.ts';
import { adresBryly } from '../silnik/adresy.ts';
import { doWysokosci } from '../silnik/pokoj.ts';
import { materialPowierzchni } from '../silnik/tekstury.ts';
import { zalozBohatera, POSTACI, type Postac, type Bohater, type Akcja } from '../silnik/bohater.ts';
import { utworzOltarzSlowa } from '../silnik/oltarzSlowa.ts';
import { czytajUstawienia, czytajKlucz } from '../towarzysz/ustawienia.ts';
import { zapytajModel } from '../towarzysz/agent/model.ts';
import { czytajSlowo } from './przedmiotBiegu.ts';
import { najlepszy, zapiszRekord } from './rekordy.ts';
import { utworzMozgAreny, opiszRuchAreny, wybierzWzorzecAI, strzalkiWzorca } from './towarzysz.ts';
import { czytajBieg, zapiszBieg, finalKsiegi } from '../towarzysz/ogladanie.ts';
import { trwaNagranie } from '../towarzysz/nagrywarka.ts';
import { POSTACIE, STWORKI_AI } from '../towarzysz/ustawienia.ts';
import {
  BOK, KOLUMNY, PIEDESTAL, CECHY, NAZWY_CECH, NAZWA_CECHY, SLOWA, K,
  nowaRunda, wykonaj, dozwolone, osiagalne, aktywny, ruchBota, nazwaPola, tytulCelu, opisPrzedmiotu,
  przedmiotZeSlowa, moznaWytworzyc, SLOWO_SCULTY, MAX_SLOWA, POZIOMY, czytajPoziom, MAX_TUR,
  czytajZasady, czytajWzorzec, wzorzecGrywalny, krokiWzorca, krokPola, losowyWzorzec, MAX_GRACZY, STARTY,
  PROG_CHWALY, CHWALA, LADUNKI_WIEZYCZKI, rankingChwaly, budowleObok, NAZWA_BUDOWLI, ULEPSZENIE, type RodzajBudowli,
  kandydaciSojuszu, swoi,
  type Poziom, type TypObiektu,
  type StanAreny, type Ruch, type Pole, type Zasady, type Cecha,
} from './zasady.ts';

const KOLOR_POSWIATY = '#7fd8ff';
const XZ = (p: Pole) => new THREE.Vector3(p.k - (BOK - 1) / 2, 0, (BOK - 1) / 2 - p.w);
const ZLOTO = '#ffd27a';

function napis(tekst: string, kolor = ZLOTO, rozmiar = 96): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  g.font = `700 ${rozmiar}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = kolor; g.shadowBlur = 18; g.fillStyle = kolor; g.fillText(tekst, 64, 70);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
}

/** Bryła z katalogu: do wysokości `h`, ale nie szersza niż `szer` (płaski podest dopasowany do wysokości rósł na pół planszy). */
async function bryla(id: string, h: number, szer: number, zapas: () => THREE.Object3D): Promise<THREE.Object3D> {
  try {
    const g = await new GLTFLoader().loadAsync(adresBryly(`skladnica:bryly/${id}/model.glb`));
    g.scene.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    const b = doWysokosci(g.scene, h);
    const r = new THREE.Box3().setFromObject(b).getSize(new THREE.Vector3());
    const w = Math.max(r.x, r.z);
    if (w > szer) b.scale.multiplyScalar(szer / w);
    return b;
  } catch { return zapas(); }
}

const STYL = `
#arena-hud { position: fixed; inset: 0; pointer-events: none; font-family: Georgia, 'Times New Roman', serif; color: #f3e6c8; }
#arena-hud .pan { position: absolute; pointer-events: auto; background: linear-gradient(180deg, rgba(28,20,12,.92), rgba(12,9,6,.92));
  border: 1px solid #a07a3c; border-radius: 10px; box-shadow: 0 0 0 1px rgba(0,0,0,.6), 0 8px 30px rgba(0,0,0,.6), inset 0 0 18px rgba(255,200,120,.08); }
#arena-hud h3 { margin: 0 0 6px; font-size: 12px; letter-spacing: .12em; color: ${ZLOTO}; text-transform: uppercase; }
#arena-hud button { font: inherit; font-size: 12px; cursor: pointer; color: #f3e6c8; background: linear-gradient(180deg, #4a361d, #2a1d0f); border: 1px solid #b8893f;
  border-radius: 7px; padding: 6px 10px; letter-spacing: .05em; white-space: nowrap; }
#arena-hud button:hover:not(:disabled) { filter: brightness(1.25); }
#arena-hud button:disabled { opacity: .38; cursor: default; }
#arena-hud button.wl { background: linear-gradient(180deg, #8a6424, #4a3312); color: #fff4d6; box-shadow: 0 0 12px rgba(255,200,100,.45); }
#arena-tryby { top: 10px; left: 50%; transform: translateX(-50%); display: flex; gap: 4px; padding: 5px; align-items: center; font-size: 12px; white-space: nowrap; }
#arena-tryby button { padding: 5px 8px; font-size: 11px; }
#arena-tryby span.sep { width: 1px; height: 22px; background: #6b5128; margin: 0 4px; }
#arena-tryby b { color: ${ZLOTO}; margin: 0 6px 0 4px; font-size: 11px; letter-spacing: .14em; }
#arena-tura { top: 54px; white-space: nowrap; left: 50%; transform: translateX(-50%); padding: 6px 16px; font-size: 13px; display: flex; gap: 18px; }
#arena-zagadka { top: 100px; left: 12px; width: 260px; padding: 12px; font-size: 13px; line-height: 1.45; }
#arena-zagadka .cel { font-size: 18px; color: #fff0c8; margin: 2px 0 8px; }
#arena-zagadka table { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: 12.5px; }
#arena-zagadka td { padding: 2px 4px; border-bottom: 1px solid rgba(160,122,60,.25); }
#arena-zagadka td.ok { color: #9be39b; } #arena-zagadka td.zle { color: #ff9f8a; } #arena-zagadka td.nie { color: #8f8574; }
#arena-zagadka .uwaga { font-size: 11px; color: #b9a98a; margin-top: 6px; }
#arena-prawa { position: absolute; top: 100px; right: 12px; width: 250px; display: flex; flex-direction: column; gap: 8px; pointer-events: none; }
#arena-prawa .pan { position: static; }
#arena-stado { padding: 12px; font-size: 13px; }
#arena-stado .g { padding: 6px 8px; border-radius: 7px; margin-bottom: 5px; border: 1px solid transparent; }
#arena-stado .g.akt { border-color: ${ZLOTO}; background: rgba(255,210,120,.08); }
#arena-stado .g small { display: block; color: #b9a98a; font-size: 11px; }
#arena-dziennik { max-height: 30vh; overflow: auto; padding: 10px 12px; font-size: 12px; line-height: 1.45; }
#arena-dziennik p { margin: 0 0 4px; } #arena-dziennik p:last-child { color: #fff0c8; }
#arena-stado .chwala { float: right; color: #ffd27a; font-weight: 700; }
#arena-widok { top: 54px; left: 12px; display: flex; gap: 4px; padding: 4px; align-items: center; }
#arena-widok button { padding: 4px 8px; font-size: 12px; }
#arena-widok button.wyl { opacity: .5; }
#arena-hud.bez-lewy #arena-zagadka, #arena-hud.bez-lewy #arena-wzorzec { display: none !important; }
#arena-hud.bez-prawy #arena-prawa { display: none !important; }
#arena-hud.bez-dol #arena-dol { display: none !important; }
#arena-dol { bottom: 12px; left: 50%; transform: translateX(-50%); display: flex; gap: 6px; padding: 7px; align-items: center; flex-wrap: wrap; justify-content: center; width: max-content; max-width: min(620px, calc(100vw - 560px)); min-width: 300px; }
#arena-kosc { width: 38px; height: 38px; display: grid; place-items: center; font-size: 22px; font-weight: 700; color: #2a1d0f;
  background: radial-gradient(circle at 35% 30%, #fff8e6, #e8cf9a); border-radius: 9px; box-shadow: 0 0 14px rgba(255,210,120,.5); }
#arena-piec { bottom: 84px; left: 50%; transform: translateX(-50%); padding: 12px; font-size: 13px; display: none; }
#arena-piec .r { display: flex; gap: 6px; align-items: center; margin: 4px 0; flex-wrap: wrap; }
#arena-piec .r b { width: 70px; color: ${ZLOTO}; font-weight: 400; }
#arena-gierka { top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(420px, calc(100vw - 40px)); padding: 16px; font-size: 13px; display: none; text-align: center; z-index: 6; }
#arena-gierka .pasek { position: relative; height: 26px; margin: 14px 0; border: 1px solid #a07a3c; border-radius: 13px; background: rgba(0,0,0,.4); overflow: hidden; }
#arena-gierka .strefa { position: absolute; top: 0; bottom: 0; background: rgba(255,210,122,.45); }
#arena-gierka .znacznik { position: absolute; top: 2px; width: 20px; height: 20px; margin-left: -10px; border-radius: 50%; background: #fff4c2; box-shadow: 0 0 10px #ffd27a; }
#arena-gierka .kociol { width: 120px; height: 120px; margin: 12px auto; border-radius: 50%; border: 3px solid #6fe3a0; box-shadow: 0 0 18px rgba(111,227,160,.5) inset; }
#arena-gierka .runy { font-size: 30px; letter-spacing: .3em; min-height: 44px; margin: 10px 0; color: #bfe6ff; }
#arena-gierka .wybor button { font-size: 22px; width: 46px; margin: 3px; }
#arena-oferta { top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(380px, calc(100vw - 40px)); padding: 16px; font-size: 13px; display: none; text-align: center; z-index: 6; }
#arena-oferta button { margin: 6px 4px; }
#arena-stado .soj { color: #9fe0ff; }
#arena-zagadka .zagadka-stada { margin: 4px 0 8px; font-size: 12px; line-height: 1.4; color: #e9d9a8; border-left: 2px solid #c9a24a; padding-left: 8px; }
#arena-gierka .wynik { font-size: 16px; margin-top: 8px; min-height: 22px; color: #ffe08a; }
#arena-slowo { top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(420px, calc(100vw - 40px)); padding: 16px; font-size: 13px; display: none; }
#arena-slowo input { width: 100%; box-sizing: border-box; font: inherit; font-size: 16px; padding: 8px 10px; margin: 6px 0 8px; color: #fff4d6;
  background: rgba(0,0,0,.45); border: 1px solid #b8893f; border-radius: 7px; }
#arena-slowo .podglad td { padding: 2px 8px 2px 0; } #arena-slowo .podglad td.nowe { color: #ffe08a; } #arena-slowo .podglad td.stare { color: #8f8574; }
#arena-slowo .r { display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px; }
#arena-slowo .uwaga { font-size: 11px; color: #b9a98a; }
#arena-zasady { top: 100px; left: 50%; transform: translateX(-50%); width: min(440px, calc(100vw - 640px)); min-width: 280px; z-index: 5; box-sizing: border-box; padding: 14px 16px; font-size: 13px; line-height: 1.5; display: none; cursor: pointer; }
#arena-zasady ul { margin: 6px 0 0; padding-left: 18px; } #arena-zasady li { margin-bottom: 3px; }
#arena-zasady .uwaga { font-size: 11px; color: #b9a98a; margin-top: 8px; }
#arena-koniec .rekord { color: #ffe08a; }
#arena-wzorzec { top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(380px, calc(100vw - 40px)); padding: 16px; font-size: 13px; line-height: 1.45; display: none; z-index: 6; }
#arena-wzorzec .opis { color: #d9c9a6; margin-bottom: 10px; }
#arena-wzorzec .siatka { display: grid; grid-template-columns: repeat(3, 58px); gap: 6px; justify-content: center; margin: 8px 0; }
#arena-wzorzec .siatka button { height: 58px; font-size: 22px; padding: 0; }
#arena-wzorzec .siatka button.odbicie { box-shadow: inset 0 0 0 2px rgba(255,210,120,.55); color: #ffe6a6; }
#arena-wzorzec .siatka button.srodek:not(.wl) { opacity: .7; }
#arena-wzorzec .stan { text-align: center; min-height: 18px; } #arena-wzorzec .stan.ok { color: #9be39b; } #arena-wzorzec .stan.zle { color: #ff9f8a; }
#arena-wzorzec .uwaga { font-size: 11px; color: #ff9f8a; margin-top: 4px; }
#arena-wzorzec .r { display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px; }
#arena-stado .mini { float: right; display: grid; grid-template-columns: repeat(3, 7px); gap: 1px; margin-top: -14px; }
#arena-stado .mini i { width: 7px; height: 7px; background: rgba(255,255,255,.12); border-radius: 1px; }
#arena-stado .mini i.wl { background: ${ZLOTO}; } #arena-stado .mini i.odb { background: rgba(255,210,120,.45); } #arena-stado .mini i.sr { background: #6b5128; }
#arena-zagadka .slowo { font-size: 12px; color: #e8d6a8; font-style: italic; margin: 4px 0; }
#arena-zagadka button { margin-top: 8px; width: 100%; }
#arena-koniec { top: 40%; left: 50%; transform: translate(-50%, -50%); padding: 22px 30px; text-align: center; font-size: 18px; display: none; }
`;

const STRZALKI = ['↖', '↑', '↗', '←', '🐾', '→', '↙', '↓', '↘'];
/** Mała siatka 3×3 wzorca (Stado): zaznaczone pola złote, odbicia przygaszone. */
function siatkaWzorca(w: readonly number[]): string {
  const kroki = krokiWzorca(w);
  return `<span class="mini" title="${t('Wzorzec ruchu', 'Move pattern')}">${Array.from({ length: 9 }, (_, i) => {
    const [a, b] = krokPola(i);
    const k = w.includes(i) && i !== 4 ? 'wl' : i !== 4 && kroki.some(([x, y]) => x === a && y === b) ? 'odb' : i === 4 ? 'sr' : '';
    return `<i class="${k}"></i>`;
  }).join('')}</span>`;
}
const NAZWA_POZIOMU: Record<Poziom, string> = { latwy: t('ŁATWY', 'EASY'), sredni: t('ŚREDNI', 'MEDIUM'), trudny: t('TRUDNY', 'HARD') };

/** ❔ A4: karta zasad trybu — to, co różni Adventure od 1 Ruch / Tura, i jak gra bot. */
function kartaZasad(zasady: Zasady, solo: boolean, poziom: Poziom): string {
  const tryb = zasady === 'taktyczny'
    ? [t('<b>Taktyczny</b> (A5) — każdy gracz ma własny wzorzec ruchu „3 z 9”: 3 pola z siatki 3×3 wokół pionka.', '<b>Tactical</b> (A5) — each player has their own “3 of 9” move pattern: 3 squares of the 3×3 grid around the piece.'),
      t('Każde pole działa też w stronę przeciwną (odbicie); środek = „zostań”. Rywale dostają losowe wzorce z ziarna.', 'Each square also works in the opposite direction (mirror); the centre = “stay”. Rivals get random patterns from the seed.'),
      t('Rzut kością (1–6), potem tyle kroków — tylko po kierunkach wzorca. Słowo raz na rundę, przed rzutem.', 'Roll the die (1–6), then that many steps — only along your pattern. The word once per round, before the roll.'),
      t(`Po ruchu jedna akcja taktyczna (tura trwa): 🪤 ukryta pułapka obok siebie — rywal, który przez nią przejdzie, staje i traci turę; 🗼 wieżyczka obok siebie — odpycha rywala kończącego ruch obok niej (${LADUNKI_WIEZYCZKI} strzały) i blokuje pole; 🧚 pomocnik — staje obok Ciebie i co turę idzie o 1 pole, a na Kuli budzi ją dla Ciebie (bez złych stron).`, `After moving, one tactical action (the turn goes on): 🪤 a hidden trap next to you — a rival walking through stops and loses a turn; 🗼 a turret next to you — pushes a rival ending next to it (${LADUNKI_WIEZYCZKI} shots) and blocks the square; 🧚 a helper — stands next to you and moves 1 square a turn; on an Orb it wakes it for you (no bad sides).`),
      t(`Na start 1 pułapka i 1 wieżyczka; Kule dają kolejne. Nic nie może odciąć nikomu drogi.`, `You start with 1 trap and 1 turret; Orbs give more. Nothing may cut anyone off.`),
      t(`🎪 Budowle (raz na rundę każda, po ruchu, kończy turę): 🔭 Astrolabium — zatrzymaj gwiazdę (+2 do rzutu), 🧪 Kociołek — mieszaj w rytm (+1 🗼, +1 🪤, wieżyczki +2 strzały), 🛡️ Postument — zapamiętaj runy (tarcza). Udana gierka: +${CHWALA.budowla} Chwały.`, `🎪 Buildings (each once per round, after moving, ends the turn): 🔭 Astrolabe — stop the star (+2 to the roll), 🧪 Cauldron — stir in rhythm (+1 🗼, +1 🪤, turrets +2 shots), 🛡️ Plinth — remember the runes (a shield). A won mini-game: +${CHWALA.budowla} Glory.`),
      t(`🏅 Wygrywa najwięcej Chwały: pieczęć +${CHWALA.pieczec}, pułapka/wieżyczka +1, budowla +${CHWALA.budowla}, Piedestał +${CHWALA.piedestal} i koniec rundy; ${PROG_CHWALY} Chwały też kończy rundę.`, `🏅 The most Glory wins: a seal +${CHWALA.pieczec}, trap/turret +1, a building +${CHWALA.budowla}, the Pedestal +${CHWALA.piedestal} and the round ends; ${PROG_CHWALY} Glory ends it too.`)]
    : zasady === 'ruch'
    ? [t('<b>1 Ruch / Tura</b> — bez kości: co turę jeden krok (w 4 strony).', '<b>1 Move / Turn</b> — no die: one step per turn (in 4 directions).'),
      t('Magiczna Kula może się obudzić przy każdym kroku (rzadko), na polach Kul — zawsze; nagroda to dodatkowy krok.', 'The Magic Orb may wake on any step (rarely), always on Orb squares; a reward is an extra step.'),
      t('Słowo („Wytwórz przedmiot”) — raz na rundę, przed krokiem.', 'The word (“Craft item”) — once per round, before your step.')]
    : [t('<b>Adventure</b> — rzut kością (1–6), potem tyle kroków (w 4 strony), potem akcja.', '<b>Adventure</b> — roll the die (1–6), walk that many steps (in 4 directions), then act.'),
      t('Kule na swoich polach: podpowiedź, nagroda (+2 do rzutu), skrót albo pułapka (czekasz turę).', 'Orbs on their squares: a hint, a reward (+2 to the roll), a shortcut or a trap (you wait a turn).'),
      t('Słowo („Wytwórz przedmiot”) — raz na rundę, przed rzutem.', 'The word (“Craft item”) — once per round, before the roll.')];
  const wspolne = [
    t('Pieczęcie po kolei: 1 zdradza materiał celu, 2 mówi, ile cech pasuje, 3 otwiera Piedestał.', 'Seals in order: 1 reveals the target material, 2 tells how many traits match, 3 opens the Pedestal.'),
    t('Piec Alchemiczny (stań obok): przekuwa jedną cechę i kończy turę.', 'Alchemical Furnace (stand next to it): reforges one trait and ends the turn.'),
    ...(zasady === 'taktyczny' ? [] : [t(`Wygrywa, kto pierwszy położy pasujący przedmiot obok Piedestału. Po ${MAX_TUR} turach — remis.`, `The first to place a matching item next to the Pedestal wins. After ${MAX_TUR} turns — a draw.`)]),
  ];
  const bot = solo
    ? t('🏅 Solo: liczy się liczba tur — rekord każdej planszy zostaje w tej przeglądarce.', '🏅 Solo: turns count — each board’s record stays in this browser.')
    : ({
      latwy: t('🤖 Łatwy bot: nie zna słów i czasem błądzi.', '🤖 Easy bot: knows no words and sometimes wanders.'),
      sredni: t('🤖 Średni bot: uczciwy plan — wie tylko to, co Ty byś wiedział.', '🤖 Medium bot: an honest plan — knows only what you would know.'),
      trudny: t('🤖 Trudny bot: czeka ze słowem na Runę Materiału i nie traci tur na Piec.', '🤖 Hard bot: saves its word for the Rune of Material and wastes no turns on the Furnace.'),
    })[poziom];
  return `<h3>${t('Zasady trybu', 'Mode rules')}</h3><ul>${[...tryb, ...wspolne].map((x) => `<li>${x}</li>`).join('')}</ul><div class="uwaga">${bot} ${t('(klik zamyka)', '(click to close)')}</div>`;
}

export async function startAreny(kontener: HTMLElement, parametry: URLSearchParams): Promise<void> {
  // 🌐 B3: sala sieciowa — najpierw poczekalnia (most gospodarza), potem runda z ziarna i opcji sali
  let SIEC: Siec | null = null;
  if (parametry.has('siec') || parametry.has('sala')) {
    try { SIEC = await poczekalnia(kontener, parametry, parametry.get('postac') ?? 'miniziarna'); }
    catch (e) {
      kontener.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;display:grid;place-items:center;background:#0d0a06;color:#f3e6c4;font:16px system-ui;z-index:20"><div>⚠ ${t('Sala areny', 'Arena room')}: ${(e as Error).message.replace(/[<>&]/g, '')}</div></div>`);
      return;
    }
    parametry = new URLSearchParams(parametry);
    for (const k of ['towarzysz', 'gracze', 'wzorzec']) parametry.delete(k);
    parametry.set('ziarno', String(SIEC.ziarno)); parametry.set('zasady', SIEC.opcje.zasady); parametry.set('bot', SIEC.opcje.poziom);
    parametry.set('sojusze', SIEC.opcje.sojusze ? '1' : '0');
  }
  /** Id mojego pionka w stanie rundy: „ty” lokalnie, w sali — g1…g4. */
  const JA = SIEC?.ja ?? 'ty';
  /** 🌐 B3: ruch z sali nie pasował do mojej planszy — dalej nie gram (widać komunikat). */
  let rozjazd = false;
  const AI = parametry.has('towarzysz');
  const ziarno = Number(parametry.get('ziarno')) >>> 0 || (Date.now() % 1_000_000);
  const zasady: Zasady = czytajZasady(parametry.get('zasady'));
  const SOJUSZE = parametry.get('sojusze') === '1';
  // 🧭 B1: AI + Człowiek — Towarzysz AI jako drugi gracz obok człowieka (nie w biegu Towarzysza)
  const RAZEM = !AI && parametry.get('gracze') === 'ai';
  const solo = parametry.get('gracze') === 'solo';
  /** Który pionek gra Towarzysz AI: „ty” (A3, człowiek patrzy), „ai” (B1) albo żaden. */
  const ID_AI: string | null = AI ? JA : RAZEM ? 'ai' : null;
  // 🤖 A5a: ilu rywali-botów (`&boty=1..3`, do 4 graczy na planszy); w B1 0–2 (domyślnie 0)
  const ileBotow = SIEC ? SIEC.opcje.boty : solo ? 0 : RAZEM ? Math.min(MAX_GRACZY - 2, Math.max(0, Number(parametry.get('boty')) || 0)) : Math.min(MAX_GRACZY - 1, Math.max(1, Number(parametry.get('boty')) || 1));
  // 🧭 A5a: wzorzec ruchu człowieka w trybie taktycznym (`&wzorzec=1,3,5`); Towarzysz AI dostaje losowy z ziarna
  const wzorzecZAdresu = zasady === 'taktyczny' && !AI && !SIEC ? czytajWzorzec(parametry.get('wzorzec')) : null;
  // 🤖 A4: poziom bota (`&bot=latwy|sredni|trudny`, domyślnie średni)
  const poziom: Poziom = czytajPoziom(parametry.get('bot'));
  const postac = (parametry.get('postac') ?? 'miniziarna') as Postac;
  const bieg = AI ? czytajBieg() : null;
  const zBiegu = !!bieg?.arena && bieg.arena.faza === 'gra' && bieg.arena.ziarno === ziarno;
  // 🐾 Towarzysz na arenie gra jednym ze stworków AI (Meshy, własny ruch na planszy), boty — pozostałymi
  const cialoAI = STWORKI_AI[ziarno % STWORKI_AI.length] as string;
  void POSTACIE;
  const mojaPostac: Postac = parametry.has('postac') && postac in POSTACI ? postac : AI && cialoAI in POSTACI ? cialoAI as Postac : 'miniziarna';
  document.title = document.body.dataset.gra === 'ach' ? t('ACH SQUER · Arena Katedry', 'ACH SQUER · Cathedral Arena') : t('Kratko-Achy: Eskapada · RooM Companion', 'Ach Squer: Escapade · RooM Companion');
  for (const id of ['hud', 'pomoc', 'odnowa']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }

  const slowoBiegu = czytajSlowo();
  const POSTACI_BOTOW = STWORKI_AI.filter((x) => x !== cialoAI).slice(ziarno % 3, ziarno % 3 + 3);
  // 📜🔮 C: zagadki i wróżby Stada przyjęte w Izbie (`arena/stado.json` obok gry). W sali B3 — bez nich: gość z innej
  // Katedry ma inny plik, a rundę liczy każdy u siebie (inny cel = rozjazd). `&stado=0` wyłącza.
  let paczka: PaczkaStada | undefined;
  if (!SIEC && parametry.get('stado') !== '0') {
    try { const r = await fetch('./arena/stado.json', { cache: 'no-store' }); if (r.ok) paczka = czytajPaczke(await r.json()); } catch { /* brak pliku = bez treści Stada */ }
  }
  const runda = (wzorzec: number[] | null) => nowaRunda(ziarno, {
    zasady, sojusze: SOJUSZE, stado: paczka,
    gracze: [
      ...(SIEC ? SIEC.gracze.map((g) => ({ id: g.id, nazwa: g.nazwa, postac: (g.postac in POSTACI ? g.postac : 'miniziarna') as Postac })) : [{ id: JA, nazwa: AI ? t('Towarzysz AI', 'AI Companion') : RAZEM ? t('Człowiek', 'Human') : t('Teogochi', 'Teogochi')   /* B1: model widzi rywala „Człowiek”, nie „Ty” */, postac: mojaPostac, ...(slowoBiegu ? { slowo: slowoBiegu } : {}), ...(wzorzec ? { wzorzec } : {}) }]),
      ...(RAZEM ? [{ id: 'ai', nazwa: t('Towarzysz AI', 'AI Companion'), postac: cialoAI }] : []),
      ...Array.from({ length: ileBotow }, (_, i) => ({ id: i ? `bot${i + 1}` : 'bot', nazwa: ileBotow > 1 ? t(`Rywal Bot ${i + 1}`, `Rival Bot ${i + 1}`) : t('Rywal Bot', 'Rival Bot'), postac: POSTACI_BOTOW[i], bot: true, poziom })),
    ],
  });
  // wzorzec z adresu niegrywalny na tej planszy → runda z losowym, a karta wyboru pokazuje powód
  let bladWzorca = '';
  let stan: StanAreny;
  try { stan = runda(wzorzecZAdresu); } catch (e) { bladWzorca = (e as Error).message; stan = runda(null); }
  /** Człowiek w trybie taktycznym gra dopiero po wyborze wzorca (karta 3×3). */
  const czekaNaWzorzec = zasady === 'taktyczny' && !AI && !SIEC && (!wzorzecZAdresu || !!bladWzorca);
  const gra = (window as unknown as { __gra: Record<string, unknown> }).__gra;
  const zglos = () => { gra.arena = { ...(SIEC ? { sala: SIEC.sala, ja: JA, nr: SIEC.nr, rozjazd } : {}), ai: AI, razem: RAZEM, sojusze: SOJUSZE, zwyciezcy: stan.zwyciezcy ?? null, bieg: zBiegu, ruchyModelu, zapasy, ksiega, ziarno, zasady, faza: stan.faza, tura: stan.tura, kolej: aktywny(stan).id, zwyciezca: stan.zwyciezca, gracze: stan.gracze.map((g) => ({ id: g.id, pole: nazwaPola(g.pole), pieczecie: g.pieczecie, ...(stan.sojusze ? { sojusznik: g.sojusznik ?? null, oferta: g.oferta ?? null } : {}), ...(stan.zasady === 'taktyczny' ? { chwala: g.chwala ?? 0, pomocnik: g.pomocnik ? nazwaPola(g.pomocnik) : null } : {}) })), ...(stan.zasady === 'taktyczny' ? { obiekty: (stan.obiekty ?? []).map((o) => `${o.typ}:${o.wlasciciel}:${nazwaPola(o.pole)}`), budowle: (stan.budowle ?? []).map((b) => `${b.rodzaj}:${nazwaPola(b.pole)}`), mozliwe: aktywny(stan).id === JA ? osiagalne(stan).map((o) => nazwaPola(o.pole)) : [], tarcza: !!stan.gracze[0].tarcza } : {}) }; };

  // ── scena ──
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  kontener.append(renderer.domElement);
  const scena = new THREE.Scene();
  scena.background = new THREE.Color('#07060a');
  scena.fog = new THREE.FogExp2('#07060a', 0.035);
  const kamera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 200);
  kamera.position.set(0, 10.5, 8.6);
  const sterowanie = new OrbitControls(kamera, renderer.domElement);
  sterowanie.target.set(0, 0, 0.9);
  sterowanie.maxPolarAngle = 1.25; sterowanie.minDistance = 4; sterowanie.maxDistance = 22; sterowanie.enableDamping = true;
  addEventListener('resize', () => { kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  scena.add(new THREE.HemisphereLight('#ffe9c4', '#1a1410', 0.55));
  const slonce = new THREE.DirectionalLight('#ffe2b0', 1.4);
  slonce.position.set(-6, 12, 5); slonce.castShadow = true; slonce.shadow.mapSize.set(2048, 2048);
  Object.assign(slonce.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  scena.add(slonce);
  const promien = new THREE.PointLight('#ffd27a', 18, 9, 1.6); promien.position.set(0, 2.2, 0); scena.add(promien);

  // posadzka sali i ściany z kamienia, kolumny wokół
  const posadzka = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), materialPowierzchni('kamien', '#5d554a', 11));
  posadzka.rotation.x = -Math.PI / 2; posadzka.position.y = -0.02; posadzka.receiveShadow = true; scena.add(posadzka);
  const matKol = materialPowierzchni('kamien', '#8a7f6e', 12);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const kol = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 7, 16), matKol);
    kol.position.set(Math.cos(a) * 9.5, 3.5, Math.sin(a) * 9.5); kol.castShadow = true; kol.receiveShadow = true; scena.add(kol);
    if (i % 3 === 0) { const s = new THREE.PointLight('#ffb35c', 6, 7, 2); s.position.set(Math.cos(a) * 8.6, 2.6, Math.sin(a) * 8.6); scena.add(s);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffcf7a' })); p.position.copy(s.position); scena.add(p); }
  }

  // plansza: rama, pola, litery i cyfry
  const rama = new THREE.Mesh(new THREE.BoxGeometry(BOK + 0.9, 0.22, BOK + 0.9), new THREE.MeshStandardMaterial({ color: '#3a2a16', roughness: 0.55, metalness: 0.35 }));
  rama.position.y = -0.1; rama.receiveShadow = true; scena.add(rama);
  const matJasne = materialPowierzchni('marmur', '#e7dfcf', 13), matCiemne = new THREE.MeshStandardMaterial({ color: '#2b2622', roughness: 0.45, metalness: 0.1 });
  const pola: THREE.Mesh[] = [];
  const poswiata: THREE.Mesh[] = [];
  for (let k = 0; k < BOK; k++) for (let w = 0; w < BOK; w++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 0.98), (k + w) % 2 ? matJasne : matCiemne);
    m.position.copy(XZ({ k, w })).setY(0.03); m.receiveShadow = true; m.userData.pole = { k, w }; scena.add(m); pola.push(m);
    const ps = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ color: KOLOR_POSWIATY, transparent: true, opacity: 0, depthWrite: false }));
    ps.rotation.x = -Math.PI / 2; ps.position.copy(XZ({ k, w })).setY(0.065); ps.userData.pole = { k, w }; scena.add(ps); poswiata.push(ps);
  }
  for (let i = 0; i < BOK; i++) {
    for (const [tekst, x, z] of [[KOLUMNY[i], i - 3.5, 4.25], [KOLUMNY[i], i - 3.5, -4.25], [String(i + 1), -4.25, 3.5 - i], [String(i + 1), 4.25, 3.5 - i]] as [string, number, number][]) {
      const n = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: napis(tekst, '#e8c47c'), transparent: true, depthWrite: false }));
      n.rotation.x = -Math.PI / 2; n.position.set(x, 0.02, z); scena.add(n);
    }
  }

  // Piedestał z kolumną światła
  const srodek = new THREE.Group(); scena.add(srodek);
  const plyta = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.98, 0.16, 32), materialPowierzchni('marmur', '#efe6d2', 14));
  plyta.position.y = 0.1; plyta.castShadow = true; plyta.receiveShadow = true; srodek.add(plyta);
  bryla('okragly-podest', 0.5, 1.7, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.8, 24), materialPowierzchni('marmur', '#efe6d2', 15)); m.position.y = 0.4; return m; })
    .then((b) => { b.position.y = 0.22; srodek.add(b); });
  const wiazka = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 9, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  wiazka.position.y = 5.3; srodek.add(wiazka);
  const krysztal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshStandardMaterial({ color: '#ffe6a6', emissive: '#ffb84a', emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.2 }));
  krysztal.position.y = 1.25; srodek.add(krysztal);

  // pieczęcie 1→2→3
  const pieczecie = stan.pieczecie.map((p, i) => {
    const g = new THREE.Group(); g.position.copy(XZ(p)); scena.add(g);
    const krag = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.44, 40), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    krag.rotation.x = -Math.PI / 2; krag.position.y = 0.07; g.add(krag);
    const nr = new THREE.Sprite(new THREE.SpriteMaterial({ map: napis(String(i + 1)), depthWrite: false }));
    nr.scale.setScalar(0.62); nr.position.y = 0.6; g.add(nr);
    const sw = new THREE.PointLight('#ffcf6a', 2.5, 2.2, 2); sw.position.y = 0.5; g.add(sw);
    return { g, krag, nr };
  });
  // Piec i Kule
  bryla('piec-z-alembikiem', 1.4, 0.95, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 1.2, 12), new THREE.MeshStandardMaterial({ color: '#6b3f22' })); m.position.y = 0.6; return m; })
    .then((b) => { b.position.copy(XZ(stan.piec)).setY(0.06); scena.add(b); });
  const zar = new THREE.PointLight('#ff7a2a', 6, 3, 2); zar.position.copy(XZ(stan.piec)).setY(0.6); scena.add(zar);
  const kule = stan.kule.map((p) => {
    const g = new THREE.Group(); g.position.copy(XZ(p)).setY(0.06); scena.add(g);
    bryla('kolumna-z-kula', 1.25, 0.7, () => new THREE.Group()).then((b) => g.add(b));
    const kula = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), new THREE.MeshStandardMaterial({ color: '#a8e0ff', emissive: '#5ab8ff', emissiveIntensity: 1.3, transparent: true, opacity: 0.85 }));
    kula.position.y = 1.5; g.add(kula);
    const sw = new THREE.PointLight('#7cc8ff', 3, 2.6, 2); sw.position.y = 1.4; g.add(sw);
    return kula;
  });

  // ✨ Ołtarz Słowa przy planszy (lewy przedni róg — prawy zasłania Kronika): tu rośnie bryła przedmiotu gracza
  const MIEJSCE_OLTARZA: [number, number, number] = [-5.6, 0.62, 2.9];
  const cokol = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.6, 24), materialPowierzchni('marmur', '#efe6d2', 16));
  cokol.position.set(MIEJSCE_OLTARZA[0], 0.3, MIEJSCE_OLTARZA[2]); cokol.castShadow = true; cokol.receiveShadow = true; scena.add(cokol);
  const podpisOltarza = new THREE.Sprite(new THREE.SpriteMaterial({ map: napis('✨', '#ffe6a6', 80), depthWrite: false }));
  podpisOltarza.scale.setScalar(0.5); podpisOltarza.position.set(MIEJSCE_OLTARZA[0], 2.1, MIEJSCE_OLTARZA[2]); scena.add(podpisOltarza);
  const oltarz = utworzOltarzSlowa(scena);
  const modelGracza = (system: string, prompt: string) => { const u = czytajUstawienia(); return zapytajModel({ u, klucz: czytajKlucz(u.silnik) }, system, prompt, AbortSignal.timeout(180_000)); };
  let rzezbi = false;
  async function wyrzezb() {
    const ja = stan.gracze.find((g) => g.id === JA)!;
    if (rzezbi) return;
    rzezbi = true;
    const w = await oltarz.stworz(SLOWO_SCULTY[ja.przedmiot.rodzaj], MIEJSCE_OLTARZA, 1.0, { model: modelGracza, zalazekBezModelu: true, postep: (x) => { mow(x); rysujHud(); } });
    rzezbi = false;
    mow(w.ok ? w.komunikat : t(`🗿 Bryły nie będzie (${w.komunikat}) — przedmiot i tak ma swoje cechy.`, `🗿 No shape this time (${w.komunikat}) — the item still has its traits.`));
    gra.slowoBryla = oltarz.obecne();
    rysujHud();
  }

  // pionki
  const pionki = new Map<string, { grupa: THREE.Group; krok?: (dt: number, v: number) => void; b?: Bohater; poza?: number }>();
  for (const g of stan.gracze) {
    const grupa = new THREE.Group(); grupa.position.copy(XZ(g.pole)).setY(0.06); scena.add(grupa);
    const kolor = g.bot ? '#ff8a7a' : g.id === ID_AI && RAZEM ? '#8ab8ff' : '#8fe0a0';
    const pod = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 32), new THREE.MeshBasicMaterial({ color: kolor, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    pod.rotation.x = -Math.PI / 2; pod.position.y = 0.02; grupa.add(pod);
    const cialo = new THREE.Group(); cialo.scale.setScalar(0.62); grupa.add(cialo);
    const wpis: { grupa: THREE.Group; krok?: (dt: number, v: number) => void; b?: Bohater; poza?: number } = { grupa, poza: 4 + Math.random() * 8 };
    pionki.set(g.id, wpis);
    zalozBohatera(cialo, (g.postac in POSTACI ? g.postac : 'miniziarna') as Postac).then((b) => {
      if (b) { wpis.krok = (dt, v) => b.krok(dt, v); wpis.b = b; return; }
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.6, 6, 12), new THREE.MeshStandardMaterial({ color: kolor }));
      m.position.y = 0.55; m.castShadow = true; cialo.add(m);
    });
  }

  // ── HUD ──
  const styl = document.createElement('style'); styl.textContent = STYL; document.head.append(styl);
  const hud = document.createElement('div'); hud.id = 'arena-hud'; document.body.append(hud);
  const adres = (zm: Record<string, string>) => { const p = new URLSearchParams(location.search); for (const [k, v] of Object.entries(zm)) p.set(k, v); return `?${p}`; };
  hud.innerHTML = `
    <div id="arena-tryby" class="pan"><b>${t('TRYBY', 'MODES')}</b>
      <button data-a="${adres({ zasady: 'adventure' })}" class="${zasady === 'adventure' ? 'wl' : ''}">ADVENTURE</button>
      <button data-a="${adres({ zasady: 'ruch' })}" class="${zasady === 'ruch' ? 'wl' : ''}">${t('1 RUCH / TURA', '1 MOVE / TURN')}</button>
      <button data-a="${adres({ zasady: 'taktyczny' })}" class="${zasady === 'taktyczny' ? 'wl' : ''}" title="${t('A5: własny wzorzec ruchu „3 z 9”', 'A5: your own “3 of 9” move pattern')}">${t('TAKTYCZNY', 'TACTICAL')}</button>
      <span class="sep"></span>
      <button data-a="${adres({ gracze: 'solo' })}" class="${solo ? 'wl' : ''}">SOLO</button>
      <button data-a="${adres({ gracze: 'bot' })}" class="${!solo && !RAZEM ? 'wl' : ''}">VS BOT</button>
      ${AI ? '' : `<button data-a="${adres({ gracze: 'ai', boty: '0' })}" class="${RAZEM ? 'wl' : ''}" title="${t('B1: Ty i Towarzysz AI na jednym ekranie, tury na zmianę (model z Panelu Katedry AI)', 'B1: you and the AI Companion on one screen, taking turns (model from the Cathedral AI Panel)')}">🧭 ${t('AI + CZŁOWIEK', 'AI + HUMAN')}</button>`}
      ${RAZEM ? `<button data-a="${adres({ boty: String((ileBotow + 1) % (MAX_GRACZY - 1)) })}" title="${t('Boty-rywale obok Towarzysza (0–2)', 'Rival bots next to the Companion (0–2)')}">🤖×${ileBotow}</button>` : ''}
      ${solo || RAZEM ? '' : `<button data-a="${adres({ boty: String(ileBotow % (MAX_GRACZY - 1) + 1) })}" title="${t('Ilu rywali (do 4 graczy na planszy)', 'How many rivals (up to 4 players on the board)')}">🤖×${ileBotow}</button>`}
      ${solo || (RAZEM && !ileBotow) ? '' : `<button data-a="${adres({ bot: POZIOMY[(POZIOMY.indexOf(poziom) + 1) % POZIOMY.length] })}" title="${t('Poziom bota — klik zmienia (nowa runda na tej samej planszy)', 'Bot level — click to change (new round on the same board)')}">🤖 ${NAZWA_POZIOMU[poziom]}</button>`}
      <button data-a="${adres(SOJUSZE ? { sojusze: '0' } : { sojusze: '1', ...(1 + ileBotow + (RAZEM ? 1 : 0) < 3 ? (RAZEM ? { boty: '1' } : { gracze: 'bot', boty: '2' }) : {}) })}" class="${SOJUSZE ? 'wl' : ''}" title="${t('B2: sojusze w trakcie rundy (co najmniej 3 graczy — w razie potrzeby dochodzą boty)', 'B2: alliances during the round (at least 3 players — bots join if needed)')}">🤝 ${t('SOJUSZE', 'ALLIANCES')}</button>
      <button data-a="${adres({ siec: '1' })}" class="${SIEC ? 'wl' : ''}" title="${t('B3: otwórz salę dla ludzi (ta sama sieć albo inne Katedry przez tunel) — z tymi zasadami, botami i sojuszami', 'B3: open a room for humans (same network or other Cathedrals via tunnel) — with these rules, bots and alliances')}">🌐 ${SIEC ? `${t('SALA', 'ROOM')} ${SIEC.sala}` : 'MULTIPLAYER'}</button>
      <span class="sep"></span>
      <button data-a="${adres({ ziarno: String((ziarno * 48271 + 11) % 2147483647) })}" title="${t('Nowe ziarno = nowa plansza i zagadka', 'New seed = new board and riddle')}">↻ ${t('NOWA RUNDA', 'NEW ROUND')}</button>
      <button id="arena-pokaz-zasady" title="${t('Zasady tego trybu', 'Rules of this mode')}">❔</button>
    </div>
    <div id="arena-zasady" class="pan">${kartaZasad(zasady, solo, poziom)}</div>
    <div id="arena-wzorzec" class="pan"></div>
    <div id="arena-tura" class="pan"></div>
    <div id="arena-widok" class="pan">
      <button data-w="lewy" title="${t('Pokaż / schowaj lewy panel (zagadka)', 'Show / hide the left panel (riddle)')}">◧</button>
      <button data-w="dol" title="${t('Pokaż / schowaj dolny pasek akcji', 'Show / hide the bottom action bar')}">⬓</button>
      <button data-w="prawy" title="${t('Pokaż / schowaj prawy panel (stado, kronika)', 'Show / hide the right panel (herd, chronicle)')}">◨</button>
      <button data-w="kamera"></button>
    </div>
    <div id="arena-zagadka" class="pan"></div>
    <div id="arena-prawa"><div id="arena-stado" class="pan"></div><div id="arena-dziennik" class="pan"></div></div>
    <div id="arena-piec" class="pan"></div>
    <div id="arena-koniec" class="pan"></div>
    <div id="arena-slowo" class="pan"></div>
    <div id="arena-gierka" class="pan"></div>
    <div id="arena-oferta" class="pan"></div>
    <div id="arena-dol" class="pan">
      <div id="arena-kosc">–</div>
      <button data-r="rzut">🎲 ${t('RZUĆ KOŚCIĄ', 'ROLL THE DIE')}</button>
      <button data-r="stoj">⏸ ${t('ZOSTAŃ', 'STAY')}</button>
      <button data-r="piec">🔥 ${t('PIEC ALCHEMICZNY', 'ALCHEMICAL FURNACE')}</button>
      <button data-r="poloz">🏛️ ${t('POŁÓŻ NA PIEDESTALE', 'PLACE ON PEDESTAL')}</button>
      ${zasady === 'taktyczny' ? `<button data-r="budowla" title="${t('Mini-gierka budowli obok (kończy turę)', 'The mini-game of the building next to you (ends the turn)')}">🎪 ${t('BUDOWLA', 'BUILDING')}</button>` : ''}
      ${SOJUSZE ? `<button data-r="sojusz" title="${t('Zaproponuj sojusz (po ruchu, tura trwa dalej)', 'Offer an alliance (after moving, the turn goes on)')}">🤝 ${t('SOJUSZ', 'ALLY')}</button>
      <button data-r="przekaz" title="${t('Zamień się przedmiotami z sojusznikiem obok (kończy turę)', 'Swap items with the ally next to you (ends the turn)')}">🔁 ${t('PRZEKAŻ', 'HAND OVER')}</button>
      <button data-r="zerwij" title="${t('Zerwij sojusz — kara: tracisz następną turę', 'Break the alliance — penalty: you lose your next turn')}">💔 ${t('ZERWIJ', 'BREAK')}</button>` : ''}
      <button data-r="koniec">➡ ${t('KONIEC TURY', 'END TURN')}</button>
      ${zasady === 'taktyczny' ? `<button data-t="pulapka" title="${t('Ukryta pułapka na sąsiednim polu', 'A hidden trap on a neighbouring square')}">🪤 <span></span></button>
      <button data-t="wiezyczka" title="${t('Wieżyczka na sąsiednim polu', 'A turret on a neighbouring square')}">🗼 <span></span></button>
      <button data-t="pomocnik" title="${t('Pomocnik: wezwij obok siebie albo przesuń o 1 pole', 'Helper: call it next to you or move it 1 square')}">🧚 ${t('POMOCNIK', 'HELPER')}</button>` : ''}
      <button data-r="kula">🔮 ${t('MAGICZNA KULA', 'MAGIC ORB')}</button>
      <button data-r="slowo">✨ ${t('MINI-KATEDRA: SŁOWO', 'MINI-CATHEDRAL: WORD')}</button>
    </div>`;
  const el = (id: string) => document.getElementById(id)!;
  // 👁️ Widok (Suweren 2026-12-20): panele boczne i dolny chowane, kamera 🎥 przy graczu, którego jest kolej.
  //   AUTO = blisko, gdy trwa nagrywanie (odcinek, Nocny Bieg), inaczej cała plansza; GRACZ = zawsze blisko; PLANSZA = wolna kamera.
  const KLUCZ_WIDOKU = 'arena:widok';
  type TrybKamery = 'auto' | 'gracz' | 'plansza';
  const widok: { lewy: boolean; prawy: boolean; dol: boolean; kamera: TrybKamery } = { lewy: true, prawy: true, dol: true, kamera: 'auto' };
  try { Object.assign(widok, JSON.parse(localStorage.getItem(KLUCZ_WIDOKU) ?? '{}')); } catch { /* domyślny */ }
  if (!['auto', 'gracz', 'plansza'].includes(widok.kamera)) widok.kamera = 'auto';
  const NOCNY = parametry.get('nocny') === '1';
  const nagrywa = () => NOCNY || trwaNagranie() || !!window.__gra.bieg?.nagrywa;
  const kameraBlisko = () => widok.kamera === 'gracz' || (widok.kamera === 'auto' && nagrywa());
  const rysujWidok = () => {
    for (const k of ['lewy', 'prawy', 'dol'] as const) {
      hud.classList.toggle(`bez-${k}`, !widok[k]);
      hud.querySelector(`[data-w="${k}"]`)?.classList.toggle('wyl', !widok[k]);
    }
    const b = hud.querySelector<HTMLButtonElement>('[data-w="kamera"]')!;
    b.textContent = { auto: '🎥 AUTO', gracz: t('🎥 GRACZ', '🎥 PLAYER'), plansza: t('🎥 PLANSZA', '🎥 BOARD') }[widok.kamera] + (widok.kamera === 'auto' && nagrywa() ? ' 🔴' : '');
    b.classList.toggle('wl', kameraBlisko());
    b.title = t('Kamera: AUTO — blisko gracza, gdy trwa nagrywanie · GRACZ — zawsze blisko tego, czyja kolej · PLANSZA — cała plansza (klik zmienia)', 'Camera: AUTO — close to the player while recording · PLAYER — always close to whoever’s turn it is · BOARD — whole board (click to change)');
  };
  hud.querySelectorAll<HTMLButtonElement>('button[data-w]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.w as 'lewy' | 'prawy' | 'dol' | 'kamera';
    if (k === 'kamera') widok.kamera = widok.kamera === 'auto' ? 'gracz' : widok.kamera === 'gracz' ? 'plansza' : 'auto';
    else widok[k] = !widok[k];
    try { localStorage.setItem(KLUCZ_WIDOKU, JSON.stringify(widok)); } catch { /* prywatne okno */ }
    rysujWidok();
  }));
  rysujWidok();
  el('arena-pokaz-zasady').addEventListener('click', () => { const z = el('arena-zasady'); z.style.display = z.style.display === 'block' ? 'none' : 'block'; });
  el('arena-zasady').addEventListener('click', () => { el('arena-zasady').style.display = 'none'; });
  hud.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => b.addEventListener('click', () => { location.search = b.dataset.a!.slice(1); }));
  const startSesji = performance.now();
  const dziennik: string[] = [...stan.dziennik.map((d) => d.tekst)];
  const mow = (tekst: string) => { dziennik.push(tekst); if (dziennik.length > 60) dziennik.shift(); };

  // ── 🏛️ A5c: budowle (bryły z katalogu, animowane) i mini-gierki ──
  const BRYLA_BUDOWLI: Record<RodzajBudowli, [string, number, number, string, string]> = {
    astrolabium: ['astrolabium-nawigatora', 1.15, 0.85, '#ffd27a', '🔭'],
    kociolek: ['kociolek-alchemika', 0.95, 0.85, '#6fe3a0', '🧪'],
    postument: ['postument-z-krysztalem', 1.2, 0.8, '#8fd0ff', '🛡️'],
  };
  const budowle3d = (stan.budowle ?? []).map((b, i) => {
    const [id, h, szer, kolor, znak] = BRYLA_BUDOWLI[b.rodzaj];
    const g = new THREE.Group(); g.position.copy(XZ(b.pole)).setY(0.06); scena.add(g);
    const obrot = new THREE.Group(); g.add(obrot);
    bryla(id, h, szer, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, h, 8), new THREE.MeshStandardMaterial({ color: kolor })); m.position.y = h / 2; return m; }).then((x) => obrot.add(x));
    const sw = new THREE.PointLight(kolor, 3, 2.4, 2); sw.position.y = h * 0.8; g.add(sw);
    const etykieta = new THREE.Sprite(new THREE.SpriteMaterial({ map: napis(`${znak}${i + 1}`, kolor, 72), depthWrite: false }));
    etykieta.scale.setScalar(0.55); etykieta.position.y = h + 0.45; g.add(etykieta);
    return { b, obrot, sw, etykieta, h };
  });
  let czekaNaGierke = false;
  /** Mini-gierka budowli obok: człowiek gra, wynik → ruch `budowla`. Kilka budowli obok — wybór. */
  /** 🤝 B2: komu zaproponować sojusz (jeden kandydat — od razu). */
  function pokazSojusz() {
    const k = kandydaciSojuszu(stan);
    if (!k.length || aktywny(stan).id !== JA || AI) return;
    if (k.length === 1) return void zagraj({ typ: 'sojusz', z: k[0].id });
    const of = el('arena-oferta');
    of.dataset.wybor = '1';
    of.innerHTML = `<h3>🤝 ${t('Z kim sojusz?', 'Ally with whom?')}</h3>${k.map((x) => `<button data-z="${x.id}">${x.nazwa} · ${t('pieczęcie', 'seals')} ${x.pieczecie}/3${stan.zasady === 'taktyczny' ? ` · 🏅 ${x.chwala ?? 0}` : ''}</button>`).join('<br>')}<br><button data-z="">✕ ${t('Anuluj', 'Cancel')}</button>`;
    of.style.display = 'block';
    of.querySelectorAll<HTMLButtonElement>('button[data-z]').forEach((b) => b.addEventListener('click', () => {
      of.style.display = 'none'; delete of.dataset.wybor;
      if (b.dataset.z) void zagraj({ typ: 'sojusz', z: b.dataset.z });
    }));
  }
  function pokazGierke() {
    if (czekaNaGierke) return;
    const obok = budowleObok(stan);
    if (!obok.length || aktywny(stan).id !== JA || AI) return;
    const k = el('arena-gierka');
    czekaNaGierke = true; rysujHud();
    const zamknij = () => { k.style.display = 'none'; k.innerHTML = ''; czekaNaGierke = false; };
    const koniec = (nr: number, udana: boolean) => {
      k.querySelector('.wynik')!.textContent = udana ? t('✨ Udało się!', '✨ Success!') : t('✗ Nie tym razem.', '✗ Not this time.');
      setTimeout(() => { zamknij(); void zagraj({ typ: 'budowla', nr, udana }); }, 1100);
    };
    k.style.display = 'block';
    const graj = (nr: number) => {
      const r = stan.budowle![nr].rodzaj;
      const naglowek = `<h3>${BRYLA_BUDOWLI[r][4]} ${NAZWA_BUDOWLI[r]}</h3><div class="uwaga">${t('Nagroda', 'Reward')}: +${CHWALA.budowla} ${t('Chwały', 'Glory')} · ${ULEPSZENIE[r]}</div>`;
      if (r === 'astrolabium') {
        // 🔭 Zatrzymaj gwiazdę w złotej strefie
        const od = 30 + Math.random() * 40, sz = 18;
        k.innerHTML = `${naglowek}<p>${t('Zatrzymaj gwiazdę w złotej strefie.', 'Stop the star inside the golden zone.')}</p>
          <div class="pasek"><div class="strefa" style="left:${od}%;width:${sz}%"></div><div class="znacznik"></div></div>
          <button data-stop class="wl">⏹ STOP</button><div class="wynik"></div>`;
        const zn = k.querySelector<HTMLElement>('.znacznik')!, t0 = performance.now();
        let x = 0, gra = true;
        const krok = () => { if (!gra) return; x = 50 - 48 * Math.cos(((performance.now() - t0) / 1500) * Math.PI); zn.style.left = `${x}%`; requestAnimationFrame(krok); };
        krok();
        k.querySelector('button[data-stop]')!.addEventListener('click', () => { if (!gra) return; gra = false; koniec(nr, x >= od && x <= od + sz); });
      } else if (r === 'kociolek') {
        // 🧪 Mieszaj w rytm: klik, gdy kocioł wzbiera (3 próby, 2 trafienia)
        k.innerHTML = `${naglowek}<p>${t('Klikaj, gdy kocioł wzbiera najmocniej (zielony blask). 3 próby, 2 trafienia.', 'Click when the cauldron swells most (green glow). 3 tries, 2 hits.')}</p>
          <div class="kociol"></div><button data-miesz class="wl">🥄 ${t('MIESZAJ', 'STIR')}</button><div class="wynik"></div>`;
        const ko = k.querySelector<HTMLElement>('.kociol')!, t0 = performance.now();
        let faza = 0, gra = true, proby = 0, traf = 0;
        const krok = () => { if (!gra) return; faza = ((performance.now() - t0) / 1100) % 1; const v = Math.sin(faza * Math.PI * 2); ko.style.transform = `scale(${0.75 + 0.25 * v})`; ko.style.borderColor = v > 0.8 ? '#b6ffcf' : '#3c7a55'; requestAnimationFrame(krok); };
        krok();
        k.querySelector('button[data-miesz]')!.addEventListener('click', () => {
          if (!gra) return;
          proby++; if (Math.sin(faza * Math.PI * 2) > 0.8) traf++;
          k.querySelector('.wynik')!.textContent = `${'●'.repeat(traf)}${'○'.repeat(proby - traf)}`;
          if (traf >= 2 || proby - traf >= 2) { gra = false; koniec(nr, traf >= 2); }
        });
      } else {
        // 🛡️ Zapamiętaj runy: 4 runy, potem po kolei
        const RUNY = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ'];
        const ciag = Array.from({ length: 4 }, () => RUNY[Math.floor(Math.random() * RUNY.length)]);
        k.innerHTML = `${naglowek}<p>${t('Zapamiętaj runy — potem wskaż je po kolei.', 'Remember the runes — then pick them in order.')}</p>
          <div class="runy">${ciag.join(' ')}</div><div class="wybor"></div><div class="wynik"></div>`;
        setTimeout(() => {
          const runy = k.querySelector('.runy')!; runy.textContent = '· · · ·';
          const wyb = k.querySelector('.wybor')!; let i = 0, gra = true;
          wyb.innerHTML = RUNY.map((r) => `<button data-run="${r}">${r}</button>`).join('');
          wyb.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => {
            if (!gra) return;
            if (b.dataset.run !== ciag[i]) { gra = false; runy.textContent = ciag.join(' '); return koniec(nr, false); }
            i++; runy.textContent = `${ciag.slice(0, i).join(' ')} ${'· '.repeat(4 - i)}`;
            if (i === 4) { gra = false; koniec(nr, true); }
          }));
        }, 2600);
      }
    };
    if (obok.length === 1) return graj(obok[0]);
    k.innerHTML = `<h3>${t('Która budowla?', 'Which building?')}</h3>${obok.map((nr) => `<button data-nr="${nr}">${BRYLA_BUDOWLI[stan.budowle![nr].rodzaj][4]} ${NAZWA_BUDOWLI[stan.budowle![nr].rodzaj]}</button>`).join(' ')} <button data-x>✕</button>`;
    k.querySelectorAll<HTMLButtonElement>('button[data-nr]').forEach((b) => b.addEventListener('click', () => graj(Number(b.dataset.nr))));
    k.querySelector('button[data-x]')!.addEventListener('click', () => { zamknij(); rysujHud(); });
  }

  // ── 🪤🗼🧚 A5b: tryb wyboru pola dla taktyki i obiekty na planszy ──
  type Taktyka = TypObiektu | 'pomocnik';
  let trybTaktyki: Taktyka | null = null;
  /** Pola (nazwy), na które człowiek może teraz postawić `co` — z `dozwolone` (jedno źródło prawdy: zasady). */
  function miejscaTaktykiGracza(co: Taktyka): string[] {
    if (aktywny(stan).id !== JA || AI || czekaNaWzorzec || stan.faza !== 'akcja') return [];
    return dozwolone(stan).flatMap((r) => (co === 'pomocnik' ? r.typ === 'pomocnik' : r.typ === 'postaw' && r.co === co) ? [(r as { pole: string }).pole] : []);
  }
  const KOLORY_GRACZY = ['#7fe3ff', '#ff8a7a', '#b7f07a', '#ffd27a'];
  const kolorGracza = (id: string) => KOLORY_GRACZY[Math.max(0, stan.gracze.findIndex((g) => g.id === id)) % KOLORY_GRACZY.length];
  const obiekty3d = new Map<string, THREE.Object3D>();
  function wiezyczka3d(kolor: string): THREE.Object3D {
    const g = new THREE.Group();
    const kam = new THREE.MeshStandardMaterial({ color: '#8d8173', roughness: 0.9 });
    const trzon = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.7, 10), kam); trzon.position.y = 0.35; trzon.castShadow = true; g.add(trzon);
    const blanki = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.12, 10), kam); blanki.position.y = 0.76; g.add(blanki);
    const ogien = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshStandardMaterial({ color: kolor, emissive: kolor, emissiveIntensity: 1.6 }));
    ogien.position.y = 0.98; ogien.name = 'ogien'; g.add(ogien);
    return g;
  }
  function pulapka3d(kolor: string): THREE.Object3D {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.3, 6), new THREE.MeshBasicMaterial({ color: kolor, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.075; return m;
  }
  function pomocnik3d(kolor: string): THREE.Object3D {
    const g = new THREE.Group();
    const kula = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: kolor, emissiveIntensity: 1.4 }));
    kula.name = 'ogien'; kula.position.y = 0.55; g.add(kula);
    const sw = new THREE.PointLight(kolor, 1.6, 1.6, 2); sw.position.y = 0.55; g.add(sw);
    return g;
  }
  /** Zgrywa obiekty 3D ze stanem. Pułapki — tylko pionka „ty” (rywali są ukryte). */
  function rysujObiekty() {
    const widoczne = new Map<string, { pole: Pole; zrob: () => THREE.Object3D }>();
    for (const o of stan.obiekty ?? []) {
      if (o.typ === 'pulapka' && !swoi(stan, o.wlasciciel, JA)) continue;   // 🤝 pułapki sojusznika widać
      const kol = kolorGracza(o.wlasciciel);
      widoczne.set(`o${o.id}`, { pole: o.pole, zrob: () => (o.typ === 'pulapka' ? pulapka3d(kol) : wiezyczka3d(kol)) });
    }
    for (const g of stan.gracze) if (g.pomocnik) widoczne.set(`p:${g.id}`, { pole: g.pomocnik, zrob: () => pomocnik3d(kolorGracza(g.id)) });
    for (const [k, o] of obiekty3d) if (!widoczne.has(k)) { scena.remove(o); obiekty3d.delete(k); }
    for (const [k, w] of widoczne) {
      let o = obiekty3d.get(k);
      if (!o) { o = w.zrob(); scena.add(o); obiekty3d.set(k, o); }
      o.position.copy(XZ(w.pole)).setY(o.position.y || 0.06);
    }
  }
  function rysujHud() {
    const ja = stan.gracze.find((g) => g.id === JA)!;
    const akt = aktywny(stan);
    const mojaKolej = akt.id === JA && stan.faza !== 'koniec' && !AI && !czekaNaWzorzec;
    const ozn = (c: Cecha) => {
      const znam = ja.wie[c];
      if (!znam) return 'nie';
      return ja.przedmiot[c] === znam ? 'ok' : 'zle';
    };
    el('arena-tura').innerHTML = `<span>${t('TURA', 'TURN')} <b style="color:${ZLOTO}">${stan.tura}</b></span>
      <span>${t('KOLEJ', 'TURN OF')}: <b>${akt.nazwa}</b></span>
      <span>${t('FAZA', 'PHASE')}: ${({ rzut: t('rzut', 'roll'), ruch: t(`ruch (${stan.zostalo})`, `move (${stan.zostalo})`), akcja: t('akcja', 'action'), koniec: t('koniec', 'over') })[stan.faza]}</span>
      <span>${t('SESJA', 'SESSION')} <b id="arena-czas">0:00</b></span><span style="opacity:.6">#${ziarno}</span>`;
    el('arena-zagadka').innerHTML = `<h3>${t('Zagadka rundy (Mini-Katedra: Słowo)', 'Round riddle (Mini-Cathedral: Word)')}</h3>
      ${stan.zagadka ? `<div class="zagadka-stada" title="${t('Zagadka Stada', 'Riddle of the Herd')}${stan.zagadka.autor ? ` · ${stan.zagadka.autor}` : ''}">📜 <b>${stan.zagadka.tytul}</b><br><i>${stan.zagadka.wiersz}</i></div>` : ''}<div>${t('Wytwórz przedmiot:', 'Craft the item:')}</div><div class="cel">„${tytulCelu(stan.cel)}”</div>
      <table><tr><td></td><td>${t('cel', 'target')}</td><td>${t('Twój', 'yours')}</td></tr>
      ${NAZWY_CECH.map((c) => `<tr><td>${NAZWA_CECHY[c]}</td><td class="${ja.wie[c] ? '' : 'nie'}">${ja.wie[c] ? SLOWA[ja.wie[c]!] : '?'}</td><td class="${ozn(c)}">${SLOWA[ja.przedmiot[c]]}</td></tr>`).join('')}</table>
      <div>${t('Pieczęcie', 'Seals')}: ${[0, 1, 2].map((i) => (i < ja.pieczecie ? '◆' : '◇')).join(' ')} · ${t('następna', 'next')}: ${ja.pieczecie < 3 ? `${ja.pieczecie + 1} (${nazwaPola(stan.pieczecie[ja.pieczecie])})` : t('Piedestał D4–E5', 'Pedestal D4–E5')}</div>
      ${ja.sprawdzone ? `<div>${t('Ostatnie sprawdzenie', 'Last check')}: ${ja.sprawdzone.length}/3</div>` : ''}
      ${ja.slowo ? `<div class="slowo">✨ ${t('słowo', 'word')}: „${ja.slowo}”${ja.wytworzyl ? '' : t(' (z Mini-Katedry)', ' (from the Mini-Cathedral)')}</div>` : ''}
      <button data-slowo="1" ${mojaKolej && moznaWytworzyc(stan) ? 'class="wl"' : 'disabled'}>✨ ${ja.wytworzyl ? t('PRZEDMIOT WYTWORZONY', 'ITEM CRAFTED') : t('WYTWÓRZ PRZEDMIOT', 'CRAFT THE ITEM')}</button>
      <div class="uwaga">1 · ${t('Runa Materiału', 'Rune of Material')} &nbsp; 2 · ${t('Odbicie', 'Reflection')} &nbsp; 3 · ${t('Pieczęć Piedestału', 'Pedestal Seal')} · Piec: ${nazwaPola(stan.piec)} · ${t('Kule', 'Orbs')}: ${stan.kule.map(nazwaPola).join(', ')}</div>`;
    el('arena-zagadka').querySelector('button[data-slowo]')?.addEventListener('click', pokazSlowo);
    przyciskSlowa().disabled = !(mojaKolej && moznaWytworzyc(stan));
    el('arena-stado').innerHTML = `<h3>${t('Stado Teogochi / Sojusze', 'Teogochi herd / Alliances')}</h3>` + stan.gracze.map((g) => `
      <div class="g ${g === akt ? 'akt' : ''}">${g.bot ? '🤖' : g.id === ID_AI ? '🧠' : SIEC && g.id !== JA ? '👤' : '🐾'} <b>${g.nazwa}</b> · ${nazwaPola(g.pole)}${g.sojusznik ? ` <span class="soj" title="${t('sojusz', 'alliance')}">🤝 ${stan.gracze.find((x) => x.id === g.sojusznik)?.nazwa ?? ''}</span>` : ''}${g.oferta ? ` <span class="soj">✉️ ${t('oferta od', 'offer from')} ${stan.gracze.find((x) => x.id === g.oferta)?.nazwa ?? ''}</span>` : ''}
      ${stan.zasady === 'taktyczny' ? `<span class="chwala" title="${t('Chwała', 'Glory')}">🏅 ${g.chwala ?? 0}</span>` : ''}
      <small>${t('pieczęcie', 'seals')} ${g.pieczecie}/3${stan.zasady === 'taktyczny' ? ` · 🪤${g.zapas?.pulapka ?? 0} 🗼${g.zapas?.wiezyczka ?? 0}${g.tarcza ? ' 🛡️' : ''}` : ''}${g.bonus ? ` · +${g.bonus}` : ''}${g.czeka ? ` · ${t('w pułapce', 'trapped')}` : ''}${(SIEC ? !swoi(stan, g.id, JA) : g.bot || (RAZEM && g.id === ID_AI)) ? '' : ` · ${opisPrzedmiotu(g.przedmiot)}`}</small>${g.wzorzec && !(czekaNaWzorzec && g.id === JA) ? siatkaWzorca(g.wzorzec) : ''}</div>`).join('')
      + (RAZEM || AI || SIEC ? '' : `<div class="g" style="opacity:.5">🧭 ${t('AI + Człowiek', 'AI + Human')} <small>${t('przycisk u góry', 'button at the top')}</small></div>`);
    el('arena-dziennik').innerHTML = `<h3>${t('Kronika rundy', 'Round chronicle')}</h3>` + dziennik.slice(-14).map((d) => `<p>${d}</p>`).join('');
    el('arena-dziennik').scrollTop = 1e6;
    const moge = new Set(mojaKolej ? dozwolone(stan).map((r) => r.typ) : []);
    const przycisk = (r: string) => hud.querySelector<HTMLButtonElement>(`button[data-r="${r}"]`)!;
    przycisk('rzut').disabled = !moge.has('rzut');
    przycisk('stoj').disabled = !moge.has('stoj');
    przycisk('piec').disabled = !moge.has('piec');
    przycisk('poloz').disabled = !moge.has('poloz');
    przycisk('koniec').disabled = !moge.has('koniec');
    if (SOJUSZE) {
      for (const r of ['sojusz', 'przekaz', 'zerwij'] as const) przycisk(r).disabled = !moge.has(r) || czekaNaGierke;
      przycisk('przekaz').classList.toggle('wl', moge.has('przekaz'));
      // 🤝 oferta sojuszu dla człowieka — karta z odpowiedzią (inne przyciski czekają)
      const of = el('arena-oferta');
      if (moge.has('odpowiedz') && !czekaNaGierke) {
        const od = stan.gracze.find((g) => g.id === ja.oferta);
        if (of.dataset.od !== ja.oferta) {
          of.dataset.od = ja.oferta ?? '';
          of.innerHTML = `<h3>🤝 ${t('Oferta sojuszu', 'Alliance offer')}</h3><p>${t(`<b>${od?.nazwa}</b> proponuje sojusz: wspólna wiedza o celu, swoje pułapki i wieżyczki się nie ranią, wygrana jednego jest wygraną obu. Zerwanie kosztuje turę.`, `<b>${od?.nazwa}</b> offers an alliance: shared knowledge of the target, your traps and turrets spare each other, one's victory is both's. Breaking it costs a turn.`)}</p>
            <button data-tak="1" class="wl">🤝 ${t('PRZYJMIJ', 'ACCEPT')}</button><button data-tak="0">✋ ${t('ODRZUĆ', 'DECLINE')}</button>`;
          of.querySelectorAll<HTMLButtonElement>('button[data-tak]').forEach((b) => b.addEventListener('click', () => { of.style.display = 'none'; of.dataset.od = ''; void zagraj({ typ: 'odpowiedz', tak: b.dataset.tak === '1' }); }));
        }
        of.style.display = 'block';
      } else if (!of.dataset.wybor) { of.style.display = 'none'; of.dataset.od = ''; }
    }
    const pb = hud.querySelector<HTMLButtonElement>('button[data-r="budowla"]');
    if (pb) { pb.disabled = !moge.has('budowla') || czekaNaGierke; pb.classList.toggle('wl', moge.has('budowla') && !czekaNaGierke); }
    przycisk('rzut').classList.toggle('wl', moge.has('rzut'));
    // 🪤🗼🧚 A5b: przyciski taktyki — wybór, potem klik w podświetlone pole
    if (trybTaktyki && !moge.has(trybTaktyki === 'pomocnik' ? 'pomocnik' : 'postaw')) trybTaktyki = null;
    hud.querySelectorAll<HTMLButtonElement>('button[data-t]').forEach((b) => {
      const co = b.dataset.t as Taktyka;
      const ile = co === 'pomocnik' ? null : ja.zapas?.[co] ?? 0;
      if (ile !== null) b.querySelector('span')!.textContent = String(ile);
      b.disabled = !miejscaTaktykiGracza(co).length;
      b.classList.toggle('wl', trybTaktyki === co);
    });
    el('arena-kosc').textContent = stan.rzut ? String(stan.rzut) : (stan.zasady === 'ruch' ? '1' : '–');
    if (!moge.has('piec')) el('arena-piec').style.display = 'none';
    // podświetlenie pól, na które można wejść
    const cel = new Set(trybTaktyki ? miejscaTaktykiGracza(trybTaktyki) : mojaKolej ? osiagalne(stan).map((o) => nazwaPola(o.pole)) : []);
    for (const ps of poswiata) {
      const m = ps.material as THREE.MeshBasicMaterial;
      m.opacity = cel.has(nazwaPola(ps.userData.pole)) ? 0.38 : 0;
      m.color.set(trybTaktyki === 'pulapka' ? '#ff6a5a' : trybTaktyki === 'wiezyczka' ? '#ffb347' : trybTaktyki === 'pomocnik' ? '#b48cff' : KOLOR_POSWIATY);
    }
    rysujObiekty();
    pieczecie.forEach((p, i) => {
      const zdobyta = i < ja.pieczecie, nast = i === ja.pieczecie;
      (p.krag.material as THREE.MeshBasicMaterial).color.set(zdobyta ? '#7fe39b' : nast ? '#ffd27a' : '#8a6a3a');
      p.nr.material.opacity = zdobyta ? 0.45 : 1;
    });
    if (stan.faza === 'koniec') {
      el('arena-koniec').style.display = 'block'; filmZwyciestwa();
      const r = rekordSolo();
      const rank = stan.zasady === 'taktyczny' ? `<p class="rekord">${rankingChwaly(stan).map((r, i) => `${i + 1}. ${r.nazwa} — 🏅 ${r.chwala}`).join('<br>')}</p>` : '';
      el('arena-koniec').innerHTML = `<h3>${stan.zwyciezca === JA ? t('Wygrana', 'Victory') : stan.zwyciezcy?.includes(JA) ? t('🤝 Wspólna wygrana', '🤝 Shared victory') : RAZEM && stan.zwyciezca === 'ai' ? t('Wygrywa Towarzysz AI', 'The AI Companion wins') : stan.zwyciezca ? t('Porażka', 'Defeat') : t('Remis', 'Draw')}</h3><p>${stan.koniecPowod}</p>${rank}
        ${r ? `<p class="rekord">${r.nowy ? t(`🏅 Nowy rekord tej planszy: ${r.tury} tur!`, `🏅 New record for this board: ${r.tury} turns!`) : t(`Rekord tej planszy: ${r.tury} tur (teraz ${stan.tura}).`, `Record for this board: ${r.tury} turns (now ${stan.tura}).`)}</p>` : ''}
        <button onclick="location.search='${adres({ ziarno: String((ziarno * 48271 + 11) % 2147483647) }).slice(1)}'">↻ ${t('Nowa runda', 'New round')}</button>`;
    }
    zglos();
  }

  /** 🏅 A4: rekord Solo (najmniej tur do wygranej) na tę planszę i tryb — tylko człowiek, liczony raz na rundę. */
  let rekord: { tury: number; nowy: boolean } | null | undefined;
  function rekordSolo(): { tury: number; nowy: boolean } | null {
    if (rekord !== undefined) return rekord;
    if (!solo || AI || stan.zwyciezca !== JA) return (rekord = null);
    rekord = zapiszRekord(`${zasady}:${ziarno}`, stan.tura);
    return rekord;
  }
  const przyciskSlowa = () => hud.querySelector<HTMLButtonElement>('button[data-r="slowo"]')!;
  // ✨ Mini-Katedra: Słowo — karta z podglądem cech na żywo
  function pokazSlowo() {
    const ja = stan.gracze.find((g) => g.id === JA)!;
    if (aktywny(stan).id !== JA || !moznaWytworzyc(stan) || AI) return;
    const k = el('arena-slowo');
    k.style.display = 'block';
    k.innerHTML = `<h3>✨ ${t('Mini-Katedra: Słowo — wytwórz przedmiot', 'Mini-Cathedral: Word — craft the item')}</h3>
      <div>${t('Wypowiedz przedmiot słowami: rodzaj, materiał, żywioł. Raz na rundę; potem zmienia go już tylko Piec.', 'Speak the item in words: kind, material, element. Once per round; after that only the Furnace changes it.')}</div>
      <input maxlength="${MAX_SLOWA}" placeholder="${t('np. srebrna lampa wiatru', 'e.g. silver lamp of the wind')}" value="${(ja.slowo ?? '').replace(/"/g, '&quot;')}">
      <table class="podglad"></table>
      <div class="uwaga">${t('Rozpoznaję: ', 'I know: ')}${(['rodzaj', 'material', 'zywiol'] as Cecha[]).map((c) => `${NAZWA_CECHY[c]} — ${(CECHY[c] as readonly string[]).map((w) => SLOWA[w]).join(', ')}`).join(' · ')}</div>
      <div class="r"><button data-x="1">✕ ${t('anuluj', 'cancel')}</button><button data-ok="1" class="wl">✨ ${t('WYTWÓRZ', 'CRAFT')}</button></div>`;
    const pole = k.querySelector('input')!, podglad = k.querySelector('.podglad')!, ok = k.querySelector<HTMLButtonElement>('button[data-ok]')!;
    const odswiez = () => {
      const w = przedmiotZeSlowa(pole.value, ja.przedmiot);
      podglad.innerHTML = NAZWY_CECH.map((c) => `<tr><td>${NAZWA_CECHY[c]}</td><td class="${w.rozpoznane.includes(c) ? 'nowe' : 'stare'}">${SLOWA[w.przedmiot[c]]}${w.rozpoznane.includes(c) ? '' : t(' (bez zmian)', ' (unchanged)')}</td></tr>`).join('');
      ok.disabled = !w.rozpoznane.length;
    };
    pole.addEventListener('input', odswiez);
    pole.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !ok.disabled) ok.click(); if (e.key === 'Escape') k.style.display = 'none'; });
    k.querySelector('button[data-x]')!.addEventListener('click', () => { k.style.display = 'none'; });
    ok.addEventListener('click', async () => {
      k.style.display = 'none';
      const przed = stan;
      await zagraj({ typ: 'wytworz', slowo: pole.value });
      if (stan !== przed && stan.gracze.find((g) => g.id === JA)!.wytworzyl) void wyrzezb();
    });
    odswiez(); pole.focus(); pole.select();
  }

  // Piec: wybór cechy
  function pokazPiec() {
    const ja = aktywny(stan);
    const p = el('arena-piec');
    p.style.display = 'block';
    p.innerHTML = `<h3>🔥 ${t('Piec Alchemiczny — przekuj jedną cechę (kończy turę)', 'Alchemical Furnace — reforge one trait (ends the turn)')}</h3>` +
      NAZWY_CECH.map((c) => `<div class="r"><b>${NAZWA_CECHY[c]}</b>${(CECHY[c] as readonly string[]).map((w) => `<button data-c="${c}" data-w="${w}" ${ja.przedmiot[c] === w ? 'disabled' : ''}>${SLOWA[w]}</button>`).join('')}</div>`).join('') +
      `<div class="r"><button data-x="1">✕ ${t('zamknij', 'close')}</button></div>`;
    p.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => {
      p.style.display = 'none';
      if (b.dataset.c) zagraj({ typ: 'piec', cecha: b.dataset.c as Cecha, wartosc: b.dataset.w! });
    }));
  }

  // ── ruchy i animacja ──
  let zajety = false;
  const czekaj = (ms: number) => new Promise((r) => setTimeout(r, ms));
  async function przesun(id: string, droga: Pole[]) {
    const p = pionki.get(id)!;
    for (const pole of droga.slice(1)) {
      const z = p.grupa.position.clone(), dok = XZ(pole).setY(0.06);
      p.grupa.rotation.y = Math.atan2(dok.x - z.x, dok.z - z.z) + Math.PI;
      const t0 = performance.now();
      for (;;) {
        const u = Math.min(1, (performance.now() - t0) / 230);
        p.grupa.position.lerpVectors(z, dok, u);
        if (u >= 1) break;
        await klatka();
      }
    }
  }
  /** Następna klatka albo najwyżej 100 ms — w ukrytym / zasłoniętym oknie rAF stoi (nawet gdy `document.hidden` mówi
   *  „widoczne”), a sala B3 nie może czekać z ruchami innych na powrót gracza do okna. */
  const klatka = () => new Promise<void>((r) => { const z = setTimeout(r, 100); requestAnimationFrame(() => { clearTimeout(z); r(); }); });
  async function zagraj(r: Ruch, zdalny = false) {
    if (zajety || stan.faza === 'koniec') return;
    const przed = stan;
    const droga = r.typ === 'idz' ? osiagalne(stan).find((o) => nazwaPola(o.pole) === r.pole)?.droga : null;
    const w = wykonaj(stan, r);
    if (!w.ok) {
      if (zdalny) { rozjazd = true; mow(t(`⚠ Rozjazd z salą: ruch nr ${SIEC?.nr} (${opiszRuchAreny(r)}) nie pasuje do tej planszy — ${w.blad}`, `⚠ Out of sync with the room: move #${SIEC?.nr} (${opiszRuchAreny(r)}) does not fit this board — ${w.blad}`)); }
      else mow(`⚠ ${w.blad}`);
      rysujHud(); return;
    }
    zajety = true;
    // 🌐 B3: mój ruch (albo bota / nieobecnego — gospodarz) najpierw do sędziego; zagram go dopiero, gdy przyjmie
    if (SIEC && !zdalny) {
      const bl = await SIEC.wyslij(r, aktywny(w.stan).id, w.stan.faza === 'koniec');
      if (bl) { zajety = false; mow(`⚠ ${bl}`); rysujHud(); return; }
    }
    if (SIEC) SIEC.nr++;
    const kto = aktywny(przed).id;
    // 🪤 pułapka na drodze: animacja kończy się tam, gdzie pionek stanął
    const stoi = w.stan.gracze.find((g) => g.id === kto)!.pole;
    const doPulapki = w.zdarzenia.some((z) => z.rodzaj === 'pulapka') ? droga?.findIndex((p) => p.k === stoi.k && p.w === stoi.w) ?? -1 : -1;
    if (droga) await przesun(kto, doPulapki > 0 ? droga.slice(0, doPulapki + 1) : droga);
    stan = w.stan;
    for (const z of w.zdarzenia) mow(z.tekst);
    ostatnio.push(`${kto === (ID_AI ?? JA) ? '' : `${aktywny(przed).nazwa}: `}${opiszRuchAreny(r)} → ${w.zdarzenia.map((z) => z.tekst).join(' ').replace(/<[^>]+>/g, '').slice(0, 160) || 'ok'}`);
    if (ostatnio.length > 12) ostatnio.shift();
    if (AI && kto === JA && r.typ === 'wytworz') void wyrzezb();
    // 🎭 ruchy postaci z wydarzeń: oberwanie > radość > skok (ostatnie słowo ma ważniejsze)
    const WAGA: Partial<Record<Akcja, number>> = { skacze: 1, cieszy: 2, oberwal: 3 };
    const ruchy = new Map<string, Akcja>();
    const daj = (id: string | null, a: Akcja) => { if (id && (WAGA[a] ?? 0) >= (WAGA[ruchy.get(id)!] ?? 0)) ruchy.set(id, a); };
    for (const z of w.zdarzenia) {
      // pułapka i strzał wieżyczki dotykają tego, kto szedł (zdarzenie „kruszy się” nie ma gracza)
      if ((z.rodzaj === 'pulapka' || z.rodzaj === 'wiezyczka') && z.gracz) daj(kto, 'oberwal');
      else if (z.rodzaj === 'budowla') daj(z.gracz, 'skacze');
      else if (z.rodzaj === 'chwala' || z.rodzaj === 'wygrana') daj(z.gracz, 'cieszy');
    }
    if (stan.faza === 'koniec' && stan.zwyciezca) daj(stan.zwyciezca, 'cieszy');
    for (const [id, a] of ruchy) pionki.get(id)?.b?.akcja(a);
    // skrót Kuli albo pole po drodze mogły przenieść pionek gdzie indziej
    for (const g of stan.gracze) pionki.get(g.id)!.grupa.position.copy(XZ(g.pole)).setY(0.06);
    rysujHud();
    zajety = false;
    if (stan.zwyciezca === JA) naPiedestal();
    if (stan.faza === 'koniec') void koniecWBiegu();
    tura();
  }
  /** 🏆 Wygrana: bryła przedmiotu płynie z Ołtarza na Piedestał. */
  async function naPiedestal() {
    const b = oltarz.grupa();
    if (!b) return;
    const z = b.position.clone(), dok = new THREE.Vector3(0, 0.72, 0), t0 = performance.now();
    for (;;) {
      const u = Math.min(1, (performance.now() - t0) / 1600), e = u * u * (3 - 2 * u);
      b.position.lerpVectors(z, dok, e); b.position.y += Math.sin(u * Math.PI) * 1.6;
      if (u >= 1) break;
      await klatka();
    }
  }
  async function tura() {
    if (stan.faza === 'koniec' || rozjazd) return;
    const a = aktywny(stan);
    if (a.id === ID_AI) return void turaTowarzysza();
    // 🌐 B3: boty i gracza, który wyszedł z sali, gra ekran gospodarza; reszta ekranów czeka na ruch od sędziego
    const zaNieobecnego = !!SIEC?.gospodarz && !!SIEC.gracze.find((g) => g.id === a.id)?.wyszedl;
    if (!a.bot && !zaNieobecnego) return;
    if (SIEC && !SIEC.gospodarz) return;
    const przed = stan;
    await czekaj(stan.faza === 'rzut' ? 700 : 450);
    if (stan !== przed || zajety) return;   // ktoś zagrał w międzyczasie — nowa tura sama się zgłosi
    await zagraj(ruchBota(stan));
  }
  /** 🌐 B3: ruchy innych z sali, po kolei od numeru, który już mam (co 0,7 s; to też meldunek „jestem”). */
  async function sluchajSali(S: Siec) {
    for (;;) {
      await czekaj(700);
      if (rozjazd) return;
      try {
        const ruchy = await S.pobierz();
        for (const m of ruchy) {
          if (m.nr !== S.nr) continue;
          while (zajety) await czekaj(80);
          await zagraj(m.ruch as unknown as Ruch, true);
          if (rozjazd) return;
        }
        if (S.gospodarz) void tura();
      } catch (e) { mow(`⚠ ${t('Sala', 'Room')}: ${(e as Error).message}`); await czekaj(3000); }
    }
  }

  // ── 🤖 Towarzysz AI (A3) ──
  const ostatnio: string[] = [];
  let wzorzecWybrany = '';
  let ruchyModelu = 0, zapasy = 0, mysli = false, ksiega = '';
  const kontroler = new AbortController();
  addEventListener('pagehide', () => kontroler.abort());
  const mozg = utworzMozgAreny((system, prompt) => {
    const u = czytajUstawienia();
    return zapytajModel({ u, klucz: czytajKlucz(u.silnik) }, system, prompt, AbortSignal.any([kontroler.signal, AbortSignal.timeout(90_000)]));
  });
  /** 🧭 A5d: w trybie taktycznym Towarzysz najpierw sam wybiera wzorzec „3 z 9” (ta sama plansza z ziarna, nowy wzorzec). */
  let wzorzecAI = zasady !== 'taktyczny';
  async function turaTowarzysza() {
    if (mysli || zajety) return;
    mysli = true;
    if (!wzorzecAI) {
      wzorzecAI = true;
      el('arena-tura').insertAdjacentHTML('beforeend', `<span id="arena-mysli">🧭 ${t('Towarzysz wybiera wzorzec ruchu…', 'The Companion is picking a move pattern…')}</span>`);
      const nr = stan.gracze.findIndex((g) => g.id === ID_AI);
      const w = await wybierzWzorzecAI(modelGracza, stan, nr);
      if (kontroler.signal.aborted) { mysli = false; return; }
      // Towarzysz jeszcze się nie ruszył — podmiana jego wzorca (sprawdzony jako grywalny; Wyrocznia daje grywalny z ziarna)
      stan = { ...stan, gracze: stan.gracze.map((g) => (g.id === ID_AI ? { ...g, wzorzec: w.wzorzec } : g)) };
      if (w.zapas) { zapasy++; mow(t(`🔮 Wyrocznia wybrała wzorzec za Towarzysza: ${strzalkiWzorca(w.wzorzec)} (${w.powod}).`, `🔮 The Oracle picked the pattern for the Companion: ${strzalkiWzorca(w.wzorzec)} (${w.powod}).`)); }
      else { ruchyModelu++; mow(`🧭 ${t('Towarzysz wybiera wzorzec', 'The Companion picks the pattern')} ${strzalkiWzorca(w.wzorzec)}${w.mysl ? ` — <i>„${w.mysl.replace(/[<>&]/g, '')}”</i>` : ''}`); }
      wzorzecWybrany = strzalkiWzorca(w.wzorzec);
      el('arena-mysli')?.remove();
      rysujHud();
    }
    el('arena-tura').insertAdjacentHTML('beforeend', `<span id="arena-mysli">🧠 ${t('Towarzysz myśli…', 'The Companion is thinking…')}</span>`);
    const d = await mozg(stan, ID_AI!, ostatnio);
    mysli = false;
    if (kontroler.signal.aborted) return;
    if (d.zapas) { zapasy++; mow(t(`🔮 Wyrocznia zagrała za Towarzysza (${d.powod}).`, `🔮 The Oracle played for the Companion (${d.powod}).`)); }
    else { ruchyModelu++; mow(`🤖 ${opiszRuchAreny(d.ruch)}${d.mysl ? ` — <i>„${d.mysl.replace(/[<>&]/g, '')}”</i>` : ''}`); }
    rysujHud();
    await czekaj(500);
    await zagraj(d.ruch);
  }
  /** ♟️ Koniec rundy w biegu: wynik → bieg → finał Księgi (raz). Poza biegiem nic nie wychodzi z gry. */
  let zapisanyWynik = false;
  async function koniecWBiegu() {
    if (!AI || !zBiegu || !bieg?.arena || zapisanyWynik) return;
    zapisanyWynik = true;
    const ja = stan.gracze.find((g) => g.id === JA)!;
    bieg.arena = {
      ...bieg.arena, faza: 'gotowa', wynik: stan.zwyciezca === JA ? 'wygrana' : stan.zwyciezca ? 'porazka' : 'remis',
      tury: stan.tura, cel: tytulCelu(stan.cel), przedmiot: opisPrzedmiotu(ja.przedmiot), ...(ja.slowo ? { slowo: ja.slowo } : {}),
      ruchyModelu, zapasy, powod: (stan.koniecPowod ?? "").replace(/<[^>]+>/g, '').slice(0, 200),
      // 🏅 A5d: tryb taktyczny — Chwała, ranking i budowle do Księgi
      ...(stan.zasady === 'taktyczny' ? { chwala: ja.chwala ?? 0, miejsce: rankingChwaly(stan).findIndex((g) => g.id === JA) + 1, budowle: (ja.budowle ?? []).length, ...(wzorzecWybrany ? { wzorzec: wzorzecWybrany } : {}) } : {}),
    };
    bieg.koniec = `${bieg.koniec ? `${bieg.koniec} ` : ''}${t(`♟️ Arena: ${({ wygrana: 'wygrana', porazka: 'porażka', remis: 'remis' })[bieg.arena.wynik!]}.`, `♟️ Arena: ${({ wygrana: 'victory', porazka: 'defeat', remis: 'draw' })[bieg.arena.wynik!]}.`)}`;
    zapiszBieg(bieg);
    ksiega = t('📜 Towarzysz wpisuje się do Księgi…', '📜 The Companion is signing the Book…'); mow(ksiega); rysujHud();
    const u = czytajUstawienia();
    const w = await finalKsiegi(bieg, {
      zapytaj: (system, prompt) => zapytajModel({ u, klucz: czytajKlucz(u.silnik) }, system, prompt, kontroler.signal), signal: kontroler.signal,
      odkrycia: bieg.arena.odkrycia ?? 0, swiat: bieg.arena.swiat ?? '', pokoj: bieg.arena.pokoj ?? '', nazwaPokoju: bieg.arena.nazwaPokoju ?? '', eskapada: bieg.arena.eskapada ?? null,
    });
    if (w === null) return;
    ksiega = w; mow(w); rysujHud();
  }

  hud.querySelectorAll<HTMLButtonElement>('button[data-t]').forEach((b) => b.addEventListener('click', () => {
    const co = b.dataset.t as Taktyka;
    trybTaktyki = trybTaktyki === co ? null : co;
    if (trybTaktyki) mow(co === 'pomocnik' ? t('🧚 Wskaż pole pomocnika (fioletowe).', '🧚 Pick the helper’s square (purple).') : co === 'pulapka' ? t('🪤 Wskaż pole pułapki (czerwone) — rywale jej nie zobaczą.', '🪤 Pick the trap square (red) — rivals will not see it.') : t('🗼 Wskaż pole wieżyczki (pomarańczowe).', '🗼 Pick the turret square (orange).'));
    rysujHud();
  }));
  hud.querySelectorAll<HTMLButtonElement>('button[data-r]').forEach((b) => b.addEventListener('click', () => {
    const r = b.dataset.r!;
    trybTaktyki = null;
    if (czekaNaWzorzec || czekaNaGierke || aktywny(stan).id !== JA || AI) return;
    if (r === 'piec') return pokazPiec();
    if (r === 'budowla') return pokazGierke();
    if (r === 'sojusz') return pokazSojusz();
    if (r === 'kula') { mow(t(`🔮 Magiczna Kula budzi się sama: ${stan.zasady === 'ruch' ? 'w trybie 1 Ruch / Tura przy każdym kroku (rzadko), na polach Kul (zawsze)' : 'na polach Kul'} — podpowiedź, nagroda, skrót${stan.zasady === 'taktyczny' ? ', przedmiot taktyczny (🪤/🗼)' : ''} albo pułapka. Wszystko z ziarna rundy.`, `🔮 The Magic Orb wakes by itself: ${stan.zasady === 'ruch' ? 'in 1 Move / Turn on every step (rarely), on Orb squares (always)' : 'on Orb squares'} — a hint, a reward, a shortcut or a trap. All from the round seed.`)); return rysujHud(); }
    if (r === 'slowo') return pokazSlowo();
    zagraj({ typ: r } as Ruch);
  }));

  // klik w pole
  const rc = new THREE.Raycaster(), mysz = new THREE.Vector2();
  let wcisniete: { x: number; y: number } | null = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { wcisniete = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!wcisniete || Math.hypot(e.clientX - wcisniete.x, e.clientY - wcisniete.y) > 6) return;
    mysz.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    rc.setFromCamera(mysz, kamera);
    el('arena-zasady').style.display = 'none';
    const traf = rc.intersectObjects(pola)[0];
    if (traf) klikPola(traf.object.userData.pole as Pole);
  });
  /** Klik w pole planszy (mysz albo `__gra.klikPola('C3')` — testy w przeglądarce, ta sama droga co mysz). */
  function klikPola(p: Pole) {
    if (aktywny(stan).id !== JA || AI || czekaNaWzorzec || czekaNaGierke) return;
    if (trybTaktyki) {
      const co = trybTaktyki;
      if (!miejscaTaktykiGracza(co).includes(nazwaPola(p))) return;
      trybTaktyki = null;
      return void zagraj(co === 'pomocnik' ? { typ: 'pomocnik', pole: nazwaPola(p) } : { typ: 'postaw', co, pole: nazwaPola(p) });
    }
    if (stan.faza === 'ruch') zagraj({ typ: 'idz', pole: nazwaPola(p) });
  }
  gra.klikPola = (nazwa: string) => { const k = KOLUMNY.indexOf(String(nazwa).toUpperCase()[0]), w = Number(String(nazwa).slice(1)) - 1; if (k >= 0 && w >= 0 && w < BOK) klikPola({ k, w }); };
  addEventListener('keydown', (e) => {
    if (aktywny(stan).id !== JA || AI || czekaNaWzorzec) return;
    if (czekaNaGierke) return;
    if (e.code === 'Space' && stan.faza === 'rzut') { e.preventDefault(); zagraj({ typ: 'rzut' }); }
    if (e.code === 'Enter' && stan.faza === 'akcja') zagraj({ typ: 'koniec' });
  });

  // 🎥 kamera za graczem: cel płynnie jedzie do pionka, czyja kolej (zmiana kolejki = przejazd kamery do drugiego gracza);
  //   kierunek patrzenia zostaje użytkownika (może obracać), zmienia się tylko odległość. Powrót do planszy też płynny.
  const SRODEK = new THREE.Vector3(0, 0, 0.9), cel = new THREE.Vector3(), odstep = new THREE.Vector3();
  let bylBlisko = false, wraca = false, nagrywalo = false;
  function prowadzKamere(dt: number) {
    const n = nagrywa();
    if (n !== nagrywalo) { nagrywalo = n; rysujWidok(); }
    const blisko = kameraBlisko();
    if (bylBlisko && !blisko) wraca = true;
    if (blisko) wraca = false;
    bylBlisko = blisko;
    if (!blisko && !wraca) return;
    const p = pionki.get(aktywny(stan).id)?.grupa.position;
    if (blisko && p) cel.set(p.x, 0.35, p.z); else cel.copy(SRODEK);
    const dyst = blisko ? 5.2 : 13;
    const k = 1 - Math.exp(-dt * 2.2);
    odstep.copy(kamera.position).sub(sterowanie.target);
    sterowanie.target.lerp(cel, k);
    odstep.setLength(THREE.MathUtils.lerp(odstep.length(), dyst, k));
    kamera.position.copy(sterowanie.target).add(odstep);
    if (wraca && sterowanie.target.distanceTo(SRODEK) < 0.03 && Math.abs(odstep.length() - dyst) < 0.05) wraca = false;
  }

  // 🎬 ACH SQUER: po wygranej (moja, wspólna albo Towarzysza w parze) raz film złotej kolumny Piedestału (ASq3); karta końca czeka pod nim
  let filmPokazany = false;
  function filmZwyciestwa() {
    if (filmPokazany || document.body.dataset.gra !== 'ach') return;
    filmPokazany = true;
    if (stan.zwyciezca !== JA && !stan.zwyciezcy?.includes(JA) && !(RAZEM && stan.zwyciezca === 'ai')) return;
    void import('../ach/filmy.ts').then(({ pokazFilm, FILM }) => {
      const m = window.__muzykaAch;
      return pokazFilm(FILM('piedestal'), { start: () => m?.wstrzymaj(true), koniec: () => m?.wstrzymaj(false) });
    });
  }

  // ── pętla ──
  const zegar = new THREE.Clock();
  const poprzednie = new Map<string, THREE.Vector3>();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(zegar.getDelta(), 0.1), czas = zegar.elapsedTime;
    sterowanie.update(); prowadzKamere(dt);
    oltarz.krok(dt, czas);
    krysztal.rotation.y = czas * 0.8; krysztal.position.y = 1.25 + Math.sin(czas * 1.6) * 0.06;
    (wiazka.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.sin(czas * 1.3) * 0.05;
    promien.intensity = 16 + Math.sin(czas * 2.1) * 3;
    zar.intensity = 5 + Math.sin(czas * 9) * 1.2 + Math.sin(czas * 23) * 0.6;
    kule.forEach((k, i) => { k.position.y = 1.5 + Math.sin(czas * 1.4 + i) * 0.05; (k.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.1 + Math.sin(czas * 2 + i) * 0.4; });
    const ja0 = stan.gracze.find((g) => g.id === JA);
    budowle3d.forEach((x, i) => {
      const bylem = !!ja0?.budowle?.includes(i);
      if (x.b.rodzaj === 'astrolabium') x.obrot.rotation.y = czas * 0.5;
      else if (x.b.rodzaj === 'kociolek') x.obrot.position.y = Math.abs(Math.sin(czas * 3)) * 0.04;
      else x.obrot.rotation.y = Math.sin(czas * 0.8) * 0.4;
      x.sw.intensity = bylem ? 0.6 : 2.4 + Math.sin(czas * 2.2 + i) * 0.9;
      x.etykieta.material.opacity = bylem ? 0.35 : 1;
      x.etykieta.position.y = x.h + 0.45 + Math.sin(czas * 1.8 + i) * 0.05;
    });
    for (const o of obiekty3d.values()) { const f = o.getObjectByName('ogien'); if (f) { f.rotation.y = czas * 2; f.position.y = (f.position.y > 0.8 ? 0.98 : 0.55) + Math.sin(czas * 3 + o.id) * 0.04; } }
    pieczecie.forEach((p, i) => { p.krag.rotation.z = czas * (0.6 + i * 0.1); p.nr.position.y = 0.6 + Math.sin(czas * 2 + i) * 0.05; });
    for (const [id, p] of pionki) {
      const st = poprzednie.get(id) ?? p.grupa.position.clone();
      const v = dt > 0 ? st.distanceTo(p.grupa.position) / dt : 0;
      poprzednie.set(id, p.grupa.position.clone());
      p.krok?.(dt, v);
      // 🐾 własny ruch stworka, gdy stoi (co kilka–kilkanaście sekund)
      if (p.b?.ma('poza') && v < 0.05 && !p.b.zajety()) {
        p.poza = (p.poza ?? 8) - dt;
        if (p.poza <= 0) { p.b.akcja('poza'); p.poza = 9 + Math.random() * 9; }
      }
    }
    const c = document.getElementById('arena-czas');
    if (c) { const s = Math.floor((performance.now() - startSesji) / 1000); c.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
    renderer.render(scena, kamera);
  });

  void PIEDESTAL; void K;
  gra.stan = 'gotowa';
  if (slowoBiegu) mow(t(`✨ Przedmiot z Mini-Katedry („${slowoBiegu}”): ${opisPrzedmiotu(stan.gracze[0].przedmiot)}.`, `✨ Item from the Mini-Cathedral (“${slowoBiegu}”): ${opisPrzedmiotu(stan.gracze[0].przedmiot)}.`));
  mow(solo
    ? t(`🏅 Solo: połóż przedmiot w jak najmniej turach${najlepszy(`${zasady}:${ziarno}`) ? ` — rekord tej planszy ${najlepszy(`${zasady}:${ziarno}`)} tur` : ''}. Limit ${MAX_TUR} tur.`, `🏅 Solo: place the item in as few turns as possible${najlepszy(`${zasady}:${ziarno}`) ? ` — this board's record is ${najlepszy(`${zasady}:${ziarno}`)} turns` : ''}. Limit ${MAX_TUR} turns.`)
    : t(`🤖 Rywal Bot gra na poziomie: ${NAZWA_POZIOMU[poziom].toLowerCase()}. ❔ u góry — zasady trybu.`, `🤖 The Rival Bot plays at level: ${NAZWA_POZIOMU[poziom].toLowerCase()}. ❔ at the top — the mode's rules.`));
  if (SOJUSZE) mow(stan.sojusze
    ? t('🤝 Sojusze: po ruchu możesz zaproponować sojusz (🤝). Sojusznicy znają to samo o celu, ich pułapki i wieżyczki się nie ranią, mogą zamienić się przedmiotami (🔁), a wygrana jednego jest wygraną obu. Zerwanie (💔) kosztuje turę.', '🤝 Alliances: after moving you can offer an alliance (🤝). Allies know the same about the target, their traps and turrets spare each other, they can swap items (🔁), and one\'s victory is both\'s. Breaking (💔) costs a turn.')
    : t('🤝 Sojusze potrzebują co najmniej 3 graczy.', '🤝 Alliances need at least 3 players.'));
  if (RAZEM) mow(t(`🧭 AI + Człowiek: Ty grasz zielonym pionkiem, Towarzysz AI niebieskim (model z Panelu Katedry AI). Tury na zmianę — ${zasady === 'taktyczny' ? 'wygrywa więcej Chwały' : 'kto pierwszy położy właściwy przedmiot na Piedestale'}.`, `🧭 AI + Human: you play the green piece, the AI Companion the blue one (model from the Cathedral AI Panel). Turns alternate — ${zasady === 'taktyczny' ? 'more Glory wins' : 'first to lay the right item on the Pedestal wins'}.`));
  if (AI) mow(zBiegu
    ? t('♟️ Druga faza biegu: Towarzysz AI wchodzi na arenę. Po rundzie — wpis do Księgi.', '♟️ Second phase of the run: the AI Companion enters the arena. After the round — the Book entry.')
    : t('🤖 Pionkiem gra Towarzysz AI (model z Panelu Katedry AI). Ty patrzysz.', '🤖 The AI Companion plays the piece (model from the Cathedral AI Panel). You watch.'));
  if (czekaNaWzorzec) pokazWyborWzorca();
  /** 🧭 A5a: karta „3 z 9” — klik zaznacza pole siatki, podgląd kierunków z odbiciem i grywalność na tej planszy na żywo. */
  function pokazWyborWzorca() {
    const k = el('arena-wzorzec');
    let wybrane: number[] = wzorzecZAdresu ?? [];
    const rysuj = () => {
      const w = wybrane.length === 3 ? [...wybrane].sort((a, b) => a - b) : null;
      const gra = w ? wzorzecGrywalny(stan, w, STARTY[0]) : false;
      const kroki = krokiWzorca(wybrane);
      k.innerHTML = `<h3>${t('Twój wzorzec ruchu — 3 z 9', 'Your move pattern — 3 of 9')}</h3>
        <div class="opis">${t('Zaznacz 3 pola wokół pionka. Każde działa też w stronę przeciwną; środek = „zostań”. Ruch: rzut kością, potem tyle kroków tylko po tych kierunkach.', 'Mark 3 squares around your piece. Each also works in the opposite direction; the centre = “stay”. Move: roll the die, then that many steps along these directions only.')}</div>
        <div class="siatka">${Array.from({ length: 9 }, (_, i) => `<button data-p="${i}" class="${wybrane.includes(i) ? 'wl' : ''} ${i === 4 ? 'srodek' : ''} ${!wybrane.includes(i) && kroki.some(([a, b]) => a === krokPola(i)[0] && b === krokPola(i)[1]) ? 'odbicie' : ''}">${i === 4 ? '🐾' : STRZALKI[i]}</button>`).join('')}</div>
        <div class="stan ${w ? (gra ? 'ok' : 'zle') : ''}">${!w ? t(`Wybrano ${wybrane.length}/3.`, `Chosen ${wybrane.length}/3.`) : gra ? t(`✓ ${kroki.length} kierunków — dojdziesz do pieczęci, Pieca i Piedestału.`, `✓ ${kroki.length} directions — you can reach the seals, the Furnace and the Pedestal.`) : t('✗ Z tym wzorcem nie dojdziesz do wszystkich pieczęci i Piedestału na tej planszy.', '✗ With this pattern you cannot reach every seal and the Pedestal on this board.')}</div>
        ${bladWzorca ? `<div class="uwaga">${bladWzorca}</div>` : ''}
        <div class="r"><button data-los>🎲 ${t('Losowy', 'Random')}</button><button data-ok ${w && gra ? '' : 'disabled'}>${t('▶ Graj tym wzorcem', '▶ Play this pattern')}</button></div>`;
      k.querySelectorAll<HTMLButtonElement>('button[data-p]').forEach((b) => b.addEventListener('click', () => {
        const i = Number(b.dataset.p);
        wybrane = wybrane.includes(i) ? wybrane.filter((x) => x !== i) : wybrane.length < 3 ? [...wybrane, i] : [...wybrane.slice(1), i];
        bladWzorca = ''; rysuj();
      }));
      k.querySelector<HTMLButtonElement>('button[data-los]')!.addEventListener('click', () => { wybrane = losowyWzorzec(stan, (Date.now() & 0xffff) ^ ziarno, 0); bladWzorca = ''; rysuj(); });
      k.querySelector<HTMLButtonElement>('button[data-ok]')!.addEventListener('click', () => { if (w && gra) location.search = adres({ wzorzec: w.join(',') }).slice(1); });
    };
    k.style.display = 'block';
    rysuj();
  }
  rysujHud();
  if (slowoBiegu) void wyrzezb();
  setTimeout(() => tura(), AI ? 1500 : 0);
  if (SIEC) {
    mow(t(`🌐 Sala ${SIEC.sala}: grasz jako <b>${stan.gracze.find((g) => g.id === JA)?.nazwa}</b>. Ruchy idą przez most gospodarza${SIEC.gospodarz ? ' (Twój — boty grają z tego ekranu)' : ''}.`, `🌐 Room ${SIEC.sala}: you play as <b>${stan.gracze.find((g) => g.id === JA)?.nazwa}</b>. Moves go through the host’s bridge${SIEC.gospodarz ? ' (yours — bots play from this screen)' : ''}.`));
    void sluchajSali(SIEC);
  }
}
