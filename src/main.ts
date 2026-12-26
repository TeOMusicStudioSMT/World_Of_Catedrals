// 🌍 Światy Katedry — jeden silnik pokojów dla trzech światów (TeO_Genesis/docs/designs/swiaty-katedry.md).
// Adres: ?swiat=<id>&pokoj=<id> (domyślnie One Jo-Puso, pokój startowy świata). Pokój = manifest JSON
// sprawdzony walidatorem (src/silnik/manifest.ts); zły manifest nie buduje pokoju, tylko pokazuje błędy.
import { bonusBiegu, moc, sluchajPrzystani } from './silnik/mocReliktow.ts';
import { nalozNaPokoj, nalozNaSwiat } from './silnik/tlumaczenie.ts';
import { t, EN } from './jezyk.ts';
import * as THREE from 'three';
import { oczyscManifest, MUZYKA, type ManifestPokoju, type Obiekt } from './silnik/manifest.ts';
import { utworzKlimat } from './silnik/klimat.ts';
import { zbudujPokoj, napisTablicy, type ElementPokoju } from './silnik/pokoj.ts';
import { rysujPlansze } from './silnik/plansza.ts';
import { utworzGracza, krokRuchu, ustawKamere, zatrzymaj, type Kamera } from './silnik/ruch.ts';
import { zbudujSiatke, trasa, type Prostokat, type Punkt } from './silnik/dojscie.ts';
import { najblizszy, najblizszyDoOgledzin, czasownik, interaktywny, odlegloscDoBryly, ZASIEG } from './silnik/interakcja.ts';
import { utworzSkarbiec } from './silnik/skarby.ts';
import { utworzOknoDialogu, type Dialogi } from './silnik/dialogi.ts';
import { utworzMuzyke, wczytajRadio } from './silnik/muzyka.ts';
import { adresDanych, adresMuzyki, wczytajKatalog } from './silnik/adresy.ts';
import { utworzFlagi, zacznijOdNowa } from './silnik/flagi.ts';
import { utworzPokretla } from './silnik/pokretla.ts';
import { utworzZnicze } from './silnik/znicze.ts';
import { opisKuli, opisPokretla, opisZamkniecia } from './silnik/zasady.ts';
import { utworzOltarzSlowa } from './silnik/oltarzSlowa.ts';
import { czytajPaszport, odwiedz, ukoncz, zapomnijPaszport } from './silnik/paszport.ts';
import { utworzWiazki } from './silnik/wiazki.ts';
import { utworzKarte } from './silnik/karta.ts';
import { SWIAT_GRACZA } from './silnik/generator.ts';
import { wczytajPokoj, znajdzMojPokoj, spakuj } from './silnik/udostepnianie.ts';
import { kartaKreatora, kartaUdostepnij } from './silnik/kreator.ts';
import { kartaSklepu } from './silnik/sklepPokojow.ts';
import { kartaKsiegiAI } from './towarzysz/kartaKsiegi.ts';
import { utworzSpotify, utworzFilmy } from './silnik/media.ts';
import { spotifyPokoju } from './silnik/albumy.ts';
import { nalozSkorke, utworzAure } from './silnik/postac.ts';
import { zalozBohatera, POSTACI, type Bohater } from './silnik/bohater.ts';
import { kartaOgledzin, daSiePodniesc } from './silnik/ogledziny.ts';
import { wybierzCialo } from './towarzysz/cialo.ts';
import { czytajUstawienia, czytajKlucz } from './towarzysz/ustawienia.ts';
import { zapytajModel } from './towarzysz/agent/model.ts';
import { zapamietajSlowo } from './arena/przedmiotBiegu.ts';
import { zasil, zbierzOdkrycia } from './towarzysz/punkty.ts';
import { aura as auraNasiona } from './towarzysz/drzewko.ts';
import { pokazStart, adresGry, KLUCZ_OSTATNIEGO } from './start/ekranStartowy.ts';
import { utworzSwiatGry } from './towarzysz/agent/wGrze.ts';
import { uruchomOgladanie, czytajBieg, nowyBieg, zapomnijBieg, zapiszBieg, arenaBiegu, zasadyBiegu, type Ogladanie } from './towarzysz/ogladanie.ts';

interface Swiat { id: string; nazwa: string; opis?: string; start: string; pokoje?: string[]; /** 🎧 domyślny album świata (pokój może nadpisać) */ spotify?: string }

const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const $ = (id: string) => document.getElementById(id)!;

// 🌐 stałe napisy z index.html w wybranym języku
if (EN) {
  $('hud').textContent = 'Loading the world…';
  $('pomoc').textContent = 'WASD / click: move · Shift: run · drag: turn · wheel: zoom · E: action · O: look closely · M: music';
  $('odnowa').textContent = '↺ Start over'; $('odnowa').title = 'Forget this world’s discoveries and treasures';
  $('udostepnij').textContent = '📤 Share'; $('udostepnij').title = 'Link, code or file of this room';
  $('spotify').title = 'Music on Spotify';
  $('menu').title = 'RooM Companion menu';
  $('film').setAttribute('aria-label', 'Scene');
}
const parametry = new URLSearchParams(location.search);

/**
 * 📸 Próba Stada Światów (docs/designs/swiaty-katedry.md §2a): `?probaJson=<manifest>` = pokój z adresu zamiast z pliku
 * (ten sam walidator), `?kadr=x,z,r` = stała kamera z góry na zmianę (bez mgły, HUD i sterowania), `?znak=` odsyłany
 * w `__gra.znak` — most po nim poznaje, że zdjęcie robi TA gra z TYM manifestem (stary dist zignorowałby parametry).
 */
const PROBA = parametry.get('probaJson');
/** 🤖 Tryb oglądania (Faza 2c): Towarzysz gra sam, na WŁASNYM zapisie (`towarzysz.<świat>`) — Twoje odkrycia, skarby, Paszport i Nasiono zostają nietknięte. */
/**
 * 📖 Tryb Księgi (Suweren 2026-12-17): `?pokoj=<id>&tryb=ksiega-solo` z kupionej Księgi eskapady na teostory.studio —
 * TYLKO ten pokój i TYLKO człowiek: bez menu, przejść do innych pokoi, bram, kreatora, sklepu, Towarzysza AI i
 * rozmów z modelem (oględziny, Ołtarz Słowa). Każda zablokowana droga mówi wprost, że pełnia jest z własną Katedrą.
 * UCZCIWIE: to blokada w kodzie gry (zmiana adresu ją zdejmuje), nie zabezpieczenie po stronie serwera.
 */
export const SOLO = parametry.get('tryb') === 'ksiega-solo' && PROBA === null;
const AGENT = parametry.has('towarzysz') && PROBA === null && !SOLO;
/**
 * 🧍 Postać z Księgi (Suweren 2026-12-19: „stała przypisana… grać tylko tą postacią co bot… trzymać się historii”):
 * `?cialo=<id>` w trybie Księgi = ciało, którym Towarzysz AI przeszedł ten pokój w nagraniu. Czytelnik gra nim i
 * nie wybiera innego (Panel i menu są w trybie Księgi zamknięte). Nieznane id = postać z Panelu, jak dotąd.
 */
const CIALO_KSIEGI = (() => {
  const c = parametry.get('cialo') ?? '';
  return SOLO && Object.hasOwn(POSTACI, c) ? c as keyof typeof POSTACI : null;
})();
const KADR = (() => {
  const t = (parametry.get('kadr') ?? '').split(',').map(Number);
  return t.length === 3 && t.every(Number.isFinite) && t[2] > 0 ? { x: t[0], z: t[1], r: t[2] } : null;
})();
const KAT_KADRU = THREE.MathUtils.degToRad(55);

window.__gra = { znak: (parametry.get('znak') ?? '').slice(0, 40) || null, stan: 'laduje', swiat: null, pokoj: null, wersja: null, x: 0, z: 0, predkosc: 0, blisko: null, dialog: null, skarby: { zebrane: 0, wszystkie: 0 }, bryly: { gotowe: 0, wszystkie: 0, bledy: [] }, muzyka: 'brak', komunikat: null, bledy: [] };

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

function pokazBlad(tytul: string, linie: string[]) {
  const el = $('blad');
  el.hidden = false;
  el.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = tytul;
  const ul = document.createElement('ul');
  for (const l of linie) { const li = document.createElement('li'); li.textContent = l; ul.append(li); }
  el.append(h, ul);
  window.__gra.stan = 'blad';
  window.__gra.bledy = linie;
}

/** 🌐 EN: nakładki tłumaczeń obok polskich plików świata (brak pliku = zostaje polski). */
const poAngielsku = async (swiat: string, plik: string): Promise<unknown> => (EN ? json(adresDanych(swiat, plik)).catch(() => null) : null);
async function wczytajSwiat(id: string): Promise<Swiat> {
  const s = await json<Swiat>(adresDanych(id, 'swiat.json'));
  return nalozNaSwiat(s, await poAngielsku(id, 'swiat.en.json'));
}
async function wczytajDialogi(id: string): Promise<Dialogi> {
  const en = await poAngielsku(id, 'dialogi.en.json');
  if (en && typeof en === 'object') return en as Dialogi;
  return json<Dialogi>(adresDanych(id, 'dialogi.json')).catch(() => ({} as Dialogi));
}

async function startProby(tekst: string) {
  let surowy: unknown;
  try { surowy = JSON.parse(tekst); } catch { return pokazBlad(t('Próba: manifest w adresie to nie JSON', 'Trial: the manifest in the address is not JSON'), []); }
  const w = oczyscManifest(surowy);
  if (!w.ok) return pokazBlad(t('Próba: manifest nie przeszedł walidatora', 'Trial: the manifest failed validation'), w.bledy);
  let swiat: Swiat;
  try { swiat = await wczytajSwiat(w.manifest.swiat); }
  catch (e) { return pokazBlad(t(`Próba: nie ma świata „${w.manifest.swiat}”`, `Trial: there is no world “${w.manifest.swiat}”`), [String((e as Error).message)]); }
  const dialogi = await wczytajDialogi(w.manifest.swiat);
  graj(swiat, w.manifest, dialogi);
}

/**
 * 🎲 Pokój gracza (Mini Katedra v3): z części #p= / #g= adresu (link) albo z „Moich pokojów” w tej przeglądarce.
 * Świata `moje-pokoje` nie ma na dysku; pokój przechodzi te same sprawdziany co w Kreatorze.
 */
async function startGracza(pokojId: string) {
  const hash = location.hash.slice(1);
  let m: ManifestPokoju | null = null;
  if (/(^|&)[pg]=/.test(hash)) {
    const w = await wczytajPokoj(hash);
    if (!w.ok) return pokazBlad(t('Pokój z linku nie przeszedł sprawdzianów', 'The room from the link failed its checks'), w.bledy);
    m = w.manifest;
  } else m = znajdzMojPokoj(pokojId);
  if (!m) return pokazBlad(t('Nie ma takiego pokoju', 'No such room'), [t(`„${pokojId}” nie leży w Twoich pokojach w tej przeglądarce, a adres nie niesie pokoju (#p=…).`, `“${pokojId}” is not among your rooms in this browser, and the address does not carry a room (#p=…).`), t('Wróć do Mini Katedry i otwórz go w Kreatorze.', 'Go back to the Mini Cathedral and open it in the Creator.')]);
  graj({ id: SWIAT_GRACZA, nazwa: t('Moje Pokoje', 'My Rooms'), start: m.id }, m, {} as Dialogi);
}

let radioDnia: string[] = [];   // 📻 utwory dnia z Radia Latarni (synapsa na Drzewie Katedry)
async function start() {
  if (!AGENT) sluchajPrzystani();
  if (PROBA === null && !KADR) radioDnia = await wczytajRadio();
  await wczytajKatalog();
  if (PROBA !== null) return startProby(PROBA);
  // ♟️ ACH SQUER (A1): arena 8×8 — osobna scena, ładowana dopiero na życzenie
  // ♟️ D1: osobna gra ACH SQUER (ach-squer.html, `<body data-gra="ach">`) — własne menu i muzyka, ta sama arena
  const ACH = document.body.dataset.gra === 'ach';
  if (parametry.get('arena') === '1') {
    if (ACH) {
      void (await import('./ach/start.ts')).muzykaMeczu(Number(parametry.get('ziarno')) >>> 0);
      const m = $('menu') as HTMLAnchorElement;   // ⌂ powrót do menu ACH SQUER (lewy dół — góra należy do paska trybów areny)
      m.hidden = false; m.classList.add('ach-menu');
    }
    return (await import('./arena/scena.ts')).startAreny($('gra'), parametry);
  }
  if (ACH) return (await import('./ach/start.ts')).pokazStartAch($('start'));
  // 🌌 RooM Companion: goły adres gry = ekran startowy (linki z ?swiat= idą prosto do pokoju, jak dotąd)
  if (!parametry.has('swiat') && !parametry.has('pokoj') && !KADR) return pokazStart($('start'));
  const swiatId = parametry.get('swiat') ?? 'one-jo-puso';
  if (!ID.test(swiatId)) return pokazBlad(t('Zły adres świata', 'Bad world address'), [t(`„${swiatId}” nie jest poprawnym id świata.`, `“${swiatId}” is not a valid world id.`)]);
  if (swiatId === SWIAT_GRACZA) {
    const pokoj = parametry.get('pokoj') ?? '';
    if (!ID.test(pokoj)) return pokazBlad(t('Zły adres pokoju', 'Bad room address'), [t(`„${pokoj}” nie jest poprawnym id pokoju.`, `“${pokoj}” is not a valid room id.`)]);
    return startGracza(pokoj);
  }
  let swiat: Swiat;
  try { swiat = await wczytajSwiat(swiatId); }
  catch (e) { return pokazBlad(t(`Nie ma świata „${swiatId}”`, `There is no world “${swiatId}”`), [String((e as Error).message)]); }
  const pokojId = parametry.get('pokoj') ?? swiat.start;
  if (!ID.test(pokojId)) return pokazBlad(t('Zły adres pokoju', 'Bad room address'), [t(`„${pokojId}” nie jest poprawnym id pokoju.`, `“${pokojId}” is not a valid room id.`)]);
  let surowy: unknown;
  try { surowy = nalozNaPokoj(await json(adresDanych(swiatId, `pokoje/${pokojId}.json`)), await poAngielsku(swiatId, `pokoje/${pokojId}.en.json`)); }
  catch (e) { return pokazBlad(t(`Nie ma pokoju „${pokojId}” w świecie ${swiat.nazwa}`, `There is no room “${pokojId}” in the world ${swiat.nazwa}`), [String((e as Error).message)]); }
  const dialogi = await wczytajDialogi(swiatId);
  const w = oczyscManifest(surowy);
  if (!w.ok) return pokazBlad(t(`Manifest pokoju „${pokojId}” nie przeszedł walidatora`, `The manifest of room “${pokojId}” failed validation`), w.bledy);
  if (w.manifest.swiat !== swiatId || w.manifest.id !== pokojId) {
    return pokazBlad(t('Manifest nie pasuje do adresu', 'The manifest does not match the address'), [t(`plik pokoje/${pokojId}.json w świecie ${swiatId} mówi: świat „${w.manifest.swiat}”, pokój „${w.manifest.id}”.`, `file pokoje/${pokojId}.json in world ${swiatId} says: world “${w.manifest.swiat}”, room “${w.manifest.id}”.`)]);
  }
  graj(swiat, w.manifest, dialogi);
}

function graj(swiat: Swiat, m: ManifestPokoju, dialogi: Dialogi) {
  document.title = `${m.nazwa} · ${swiat.nazwa}`;
  const kontener = $('gra');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = (m.motyw?.ekspozycja ?? 1) * 1.08;
  renderer.shadowMap.enabled = !!m.motyw?.cienie;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  kontener.append(renderer.domElement);
  const scena = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
  addEventListener('resize', () => {
    kamera.aspect = innerWidth / innerHeight;
    kamera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  const pokoj = zbudujPokoj(scena, m);
  const klimat = utworzKlimat(renderer, scena, m, { kadr: !!KADR, stala: AGENT || !!KADR || parametry.has('test') });
  void pokoj.gotowe.then(() => { for (const e of pokoj.elementy.values()) if (e.def.bryla) klimat.postac(e.grupa, 0.1); });
  let ubrany = false;   // bohater wczytuje się później — rozjaśniamy go raz, gdy już jest
  if (KADR) {
    scena.fog = null;   // Zimowa Nawa ma mgłę — z kamery nad pokojem zostałaby szara plama
    for (const id of ['hud', 'szept', 'komunikat', 'podpowiedz', 'dialog', 'pomoc', 'odnowa', 'spotify', 'cisza', 'odtwarzacz', 'film']) $(id).style.display = 'none';
  }
  const gracz = utworzGracza(scena, m.start.x, m.start.z, m.start.obrot);
  // 🧍 skórka i aura Towarzysza (z Panelu Katedry AI i Drzewka); próba Stada i kadry zostają w stroju pierwotnym
  const auraPostaci = PROBA === null && !KADR ? (() => {
    nalozSkorke(gracz.grupa, czytajUstawienia().skorka);
    const s = zbierzOdkrycia();
    return utworzAure(gracz.grupa, auraNasiona(s.ksiega.length, s.kierunek, s.rozdane));
  })() : null;
  if (m.motyw?.cienie) gracz.grupa.traverse((o) => { o.castShadow = true; });
  // 🧍 postać z Panelu (domyślnie Kapitan Arkadiusz; lekki katalog, bez pliku zostaje pionek). Próba Stada i kadry — pionek.
  // 🐾 Towarzysz AI gra stworkiem Mini-TeOgochi: z Panelu, losowo albo wybranym przez sam model (cialo.ts)
  let bohater: Bohater | null = null;
  const postac = CIALO_KSIEGI ?? czytajUstawienia().postac;
  let imieGracza = postac === 'pionek' ? t('Towarzysz', 'Companion') : POSTACI[postac].krotko;
  if (PROBA === null && !KADR && AGENT) {
    void wybierzCialo(czytajUstawienia().cialoAI, (s, p) => { const u = czytajUstawienia(); return zapytajModel({ u, klucz: czytajKlucz(u.silnik) }, s, p, AbortSignal.timeout(60_000)); })
      .then((w) => {
        imieGracza = POSTACI[w.cialo].krotko;
        window.__gra.cialo = w.cialo;
        if (w.skad !== 'panel') komunikat(w.skad === 'ai' ? t(`🤖 Towarzysz wybrał ciało: ${POSTACI[w.cialo].nazwa}${w.dlaczego ? ` — ${w.dlaczego}` : ''}`, `🤖 The Companion chose its body: ${POSTACI[w.cialo].nazwa}${w.dlaczego ? ` — ${w.dlaczego}` : ''}`) : t(`🎲 Los dał Towarzyszowi ciało: ${POSTACI[w.cialo].nazwa}${w.dlaczego ? ` (${w.dlaczego})` : ''}`, `🎲 Chance gave the Companion its body: ${POSTACI[w.cialo].nazwa}${w.dlaczego ? ` (${w.dlaczego})` : ''}`), 6000);
        return zalozBohatera(gracz.grupa, w.cialo);
      }).then((b) => { bohater = b; });
  } else if (PROBA === null && !KADR && postac !== 'pionek') void zalozBohatera(gracz.grupa, postac).then((b) => { bohater = b; });
  const kam: Kamera = { yaw: THREE.MathUtils.degToRad(m.start.obrot), pitch: 0.62, dystans: 6.5 };
  // 🎲 pokój gracza ma własne odkrycia, skarby i pokrętła (każdy pokój osobno, „Od nowa” czyści tylko jego)
  const MOJ = m.swiat === SWIAT_GRACZA;
  const kluczSwiata = `${AGENT ? 'towarzysz.' : ''}${MOJ ? `${SWIAT_GRACZA}.${m.id}` : m.swiat}`;
  const skarbiec = utworzSkarbiec(kluczSwiata, m.id, pokoj.elementy);
  // 🎼 sztafeta muzyczna (M1): bieg AI dostaje `?muzyka=` = utwór zamówiony przez poprzedni bieg — gra w KAŻDYM pokoju biegu
  const sztafeta = AGENT && MUZYKA.test(parametry.get('muzyka') ?? '') ? parametry.get('muzyka')! : null;
  const muzyka = utworzMuzyke(sztafeta ? adresMuzyki(sztafeta) : m.muzyka && PROBA === null ? adresMuzyki(m.muzyka.plik) : null, sztafeta ? (m.muzyka?.glosnosc ?? 0.5) : m.muzyka?.glosnosc ?? 0, sztafeta || !m.muzyka || PROBA !== null ? [] : radioDnia);
  if (AGENT && parametry.has('nocny')) muzyka.zagrajBezGestu();   // 🌙 bieg bez człowieka: muzyka bez kliknięcia (inaczej nagranie jest ciche)
  // 🔈 klikalne wyciszenie (zakładka Chrome nie wycisza kliknięciem; M nie działa, gdy fokus jest w polu)
  const ciszaEl = $('cisza') as HTMLButtonElement;
  const odswiezCisze = () => {
    const st = muzyka.stan();
    ciszaEl.hidden = st === 'brak' || !!KADR;
    ciszaEl.textContent = st === 'cisza' ? '🔇' : '🔈';
    ciszaEl.title = st === 'cisza' ? t('Włącz muzykę (M)', 'Music on (M)') : t('Wycisz muzykę (M)', 'Mute music (M)');
    ciszaEl.setAttribute('aria-pressed', String(st === 'cisza'));
  };
  ciszaEl.addEventListener('click', (e) => { e.stopPropagation(); muzyka.przelaczCisze(); odswiezCisze(); ciszaEl.blur(); });
  odswiezCisze();
  const okno = utworzOknoDialogu($('dialog'), dialogi, () => {});
  // 🗝️ escape room: odkrycia świata (próba Stada zaczyna bez nich i nic nie zapisuje — patrzy na pokój „od wejścia”)
  const flagi = PROBA === null ? utworzFlagi(kluczSwiata) : { ma: () => false, spelnia: (w?: string[]) => !(w ?? []).length, daj: () => false, zabierz: () => false, lista: () => [] };
  // 🔁 pokrętła: położenia z przeglądarki, flaga zgodna z położeniem (próba Stada patrzy od startu i nic nie zapisuje)
  // 🎬 sceny z YouTube słuchają flag: każda NOWA flaga sprawdza, czy jakaś scena nie czeka (mechanika zagadek bez zmian)
  const media = PROBA === null && !KADR;
  const filmy = utworzFilmy($('film'), m.filmy ?? [], kluczSwiata, (f) => flagi.ma(f), muzyka, media);
  const dajFlage = flagi.daj;
  flagi.daj = (f) => { const nowa = dajFlage(f); if (nowa) { filmy.sprawdz(); if (PROBA === null && !AGENT && f) zasil(kluczSwiata, [f]); } return nowa; };   // 🌱 każde odkrycie karmi Nasiono
  const spotify = utworzSpotify($('spotify'), $('odtwarzacz'), media ? spotifyPokoju(m.spotify, swiat.spotify, m.muzyka?.plik) : undefined, muzyka);
  const pokretla = utworzPokretla(kluczSwiata, m.id, pokoj.elementy, flagi, PROBA === null);
  const wiazki = utworzWiazki(scena, m.wiazki ?? [], flagi);
  const znicze = utworzZnicze(pokoj.elementy, flagi);
  const oltarz = utworzOltarzSlowa(scena);
  // 🆕 nieznane słowo na Ołtarzu rzeźbi model gracza z Panelu (klucz chmury zostaje w przeglądarce)
  const modelRzezbiarza = (system: string, prompt: string) => {
    const u = czytajUstawienia();
    return zapytajModel({ u, klucz: czytajKlucz(u.silnik) }, system, prompt, AbortSignal.timeout(180_000));
  };
  if (PROBA === null && !AGENT) odwiedz(m.swiat, m.id);   // 🛂 Paszport Gracza: pokój odwiedzony
  // ▶ „Kontynuuj” na ekranie startowym (pokoje gracza żyją w linku, więc ich nie zapamiętujemy)
  if (PROBA === null && !MOJ && !AGENT && !SOLO) localStorage.setItem(KLUCZ_OSTATNIEGO, JSON.stringify({ swiat: m.swiat, pokoj: m.id, nazwa: m.nazwa }));
  $('menu').hidden = PROBA !== null || !!KADR || SOLO;
  const zKatedra = () => komunikat(t('📖 Tryb Księgi: tylko ten pokój, jako człowiek. Pełne możliwości — inne pokoje, Towarzysz AI, rozmowy — daje własna Katedra (otakos.wtf).',
    '📖 Book mode: this room only, as a human. The full experience — other rooms, the AI Companion, conversations — comes with your own Cathedral (otakos.wtf).'), 8000);
  if (SOLO) {
    const z = document.createElement('a');
    z.id = 'tryb-ksiegi'; z.className = 'panel'; z.href = 'https://otakos.wtf'; z.target = '_blank'; z.rel = 'noopener';
    z.textContent = t('📖 Tryb Księgi · tylko ten pokój', '📖 Book mode · this room only');
    z.title = t('Pełne możliwości wymagają własnej Katedry', 'The full experience needs your own Cathedral');
    Object.assign(z.style, { position: 'fixed', right: '12px', top: '12px', padding: '6px 12px', fontSize: '13px', color: '#f1e8da', textDecoration: 'none', zIndex: '20' });
    document.body.append(z);
    window.__gra.tryb = 'ksiega-solo';
    if (CIALO_KSIEGI) window.__gra.cialo = CIALO_KSIEGI;
  }
  ($('menu') as HTMLAnchorElement).href = adresGry({});   // ⌂ z zachowaniem ?most i ?test
  const karta = utworzKarte($('karta'));
  const zagadkowy = m.obiekty.some((o) => o.akcja?.wymaga || o.akcja?.daje) || m.skarby.some((s) => s.daje);
  $('odnowa').hidden = !zagadkowy && !flagi.lista().length;
  $('odnowa').addEventListener('click', () => {
    if (!confirm(MOJ ? t(`Zacząć „${m.nazwa}” od nowa? Zapomnę odkrycia tego pokoju.`, `Start “${m.nazwa}” over? I will forget this room’s discoveries.`) : t(`Zacząć ${swiat.nazwa} od nowa? Zapomnę odkrycia i zebrane skarby tego świata.`, `Start ${swiat.nazwa} over? I will forget this world’s discoveries and collected treasures.`))) return;
    zacznijOdNowa(kluczSwiata);
    location.reload();
  });
  /** NPC, z którym trwa rozmowa: gestykuluje, póki okno dialogu otwarte. */
  let rozmowca: string | null = null;
  const zajete = () => !!okno.otwarty() || !!karta.otwarta() || !!filmy.otwarty();
  // 🎲 pokój gracza: Zagraj = ten sam adres gry z pokojem w części #p= (bez serwera); 📤 Udostępnij w rogu
  const grajPokoj = async (p: ManifestPokoju) => {
    const q = new URLSearchParams();
    for (const k of ['most', 'test']) if (parametry.has(k)) q.set(k, parametry.get(k)!);
    q.set('swiat', SWIAT_GRACZA);
    q.set('pokoj', p.id);
    location.href = `${location.pathname}?${q}#p=${await spakuj(p)}`;
  };
  const udostepnij = (p: ManifestPokoju) => karta.wlasna('udostepnij', (el, z) => kartaUdostepnij(el, z, p));
  $('udostepnij').hidden = !MOJ || PROBA !== null;
  $('udostepnij').addEventListener('click', () => { if (!zajete()) udostepnij(m); });
  const elementPoNazwie = new Map<string, ElementPokoju>();
  for (const el of pokoj.elementy.values()) elementPoNazwie.set(el.grupa.name, el);

  // ── komunikaty ──
  let komunikatDo = 0, komunikatNr = 0, ostatniKomunikat = '', dzialan = 0, ostatniSzept: string | null = null;
  const komunikat = (tekst: string, ms = 4500) => {
    komunikatNr++; ostatniKomunikat = tekst;
    const el = $('komunikat');
    el.textContent = tekst;
    el.hidden = false;
    komunikatDo = performance.now() + ms;
    window.__gra.komunikat = tekst;
  };

  // 🔎 oględziny z bliska (O): najbliższy obiekt albo świeżo zebrany skarb; rozmowa idzie modelem z Panelu
  let ostatniSkarb: ElementPokoju | null = null;
  const ogledaj = (el: ElementPokoju) => {
    if (SOLO) { zKatedra(); return; }
    bohater?.akcja(daSiePodniesc(el) ? 'oglada' : 'mowi');   // duże ogląda się na stojąco, z gestem
    window.__gra.ogledziny = el.id;
    karta.wlasna(`ogledziny-${el.id}`, (k, zamknij) => kartaOgledzin(k, () => { window.__gra.ogledziny = null; zamknij(); }, el, { zapytaj: modelRzezbiarza, kto: imieGracza }));
  };

  // ── akcje ──
  const dzialaj = (el: ElementPokoju) => {
    if (!interaktywny(el, skarbiec.zebrane)) return;
    dzialan++;
    if (el.rodzaj === 'skarb') {
      skarbiec.zbierz(el);
      bohater?.akcja('podnosi');
      flagi.daj((el.def as { daje?: string }).daje);
      ostatniSkarb = el;
      komunikat(t(`💎 Zebrano: ${el.def.nazwa} · O — obejrzyj z bliska`, `💎 Collected: ${el.def.nazwa} · O — look closely`));
      return;
    }
    const a = (el.def as Obiekt).akcja!;
    if (!flagi.spelnia(a.wymaga)) { komunikat(opisZamkniecia(a), 6000); return; }
    // 🎬 scena przed akcją (Ołtarz Słowa, Portal): raz na świat; akcja rusza po filmie albo po „Pomiń”
    if (filmy.przed(el.id, () => dzialaj(el))) return;
    if (a.rodzaj === 'dialog') { okno.otworz(a.dialog); flagi.daj(a.daje); bohater?.akcja('mowi'); pokoj.rozmowa(el.id, true); rozmowca = el.id; }
    else if (a.rodzaj === 'opis') { komunikat(a.tekst, 7000); flagi.daj(a.daje); }
    else if (a.rodzaj === 'wskazowka') {
      // tablica bez własnego obrazu: karta pokazuje tę samą planszę, którą widać na ścianie (ostry tekst z manifestu)
      const plansza = !a.obraz && (el.def as Obiekt).ksztalt === 'tablica' ? rysujPlansze(napisTablicy(el.def).tytul, napisTablicy(el.def).tekst, el.def.kolor).toDataURL('image/png') : null;
      karta.wskazowka(el.id, a, a.obraz ? adresDanych(m.swiat, a.obraz) : plansza, !!plansza);
      flagi.daj(a.daje);
    }
    else if (a.rodzaj === 'zagadka') karta.zagadka(el.id, a, !!a.daje && flagi.ma(a.daje), () => flagi.daj(a.daje));
    else if (a.rodzaj === 'kurs') karta.kurs(el.id, a, !!a.daje && flagi.ma(a.daje), () => flagi.daj(a.daje));
    else if (a.rodzaj === 'znicz') {
      const w = znicze.zapal(el.id);
      komunikat(opisKuli(w, a, el.def.nazwa), 5000);
    }
    else if (a.rodzaj === 'receptura') karta.receptura(el.id, a, !!a.daje && flagi.ma(a.daje), () => flagi.daj(a.daje));
    else if (a.rodzaj === 'pokretlo') {
      const p = pokretla.obroc(el.id);
      komunikat(opisPokretla(p, a, el.def.nazwa || el.id), 4000);
    }
    else if (SOLO && ['stworz_ze_slowa', 'kreator', 'sklep_pokojow', 'brama'].includes(a.rodzaj)) zKatedra();
    else if (a.rodzaj === 'stworz_ze_slowa') {
      if (PROBA !== null) { komunikat(t('Ołtarz Słowa śpi w próbie Stada.', 'The Altar of the Word sleeps in the Herd trial.')); return; }
      karta.slowo(el.id, oltarz.slowa(), async (slowo, postep) => {
        const w = await oltarz.stworz(slowo, a.miejsce, a.wysokosc, { model: modelRzezbiarza, postep });
        // ♟️ ACH SQUER: słowo z cechami przedmiotu idzie z graczem na arenę (sessionStorage biegu)
        const naArene = w.ok && !AGENT && zapamietajSlowo(slowo) ? t(' ♟️ Ten przedmiot zabierzesz na arenę Kratko-Achy.', ' ♟️ You will take this item to the Ach Squer arena.') : '';
        const w2 = naArene ? { ...w, komunikat: w.komunikat + naArene } : w;
        return w2.ok && a.po ? { ...w2, komunikat: `${w2.komunikat} ${a.po}` } : w2;
      });
    }
    else if (a.rodzaj === 'kreator') karta.wlasna(el.id, (k, z) => kartaKreatora(k, z, { graj: (p) => void grajPokoj(p), udostepnij,
      ksiega: () => karta.wlasna(`${el.id}:ksiega`, (k2, z2) => kartaKsiegiAI(k2, z2, { graj: (p) => void grajPokoj(p) })) }));
    else if (a.rodzaj === 'sklep_pokojow') karta.wlasna(el.id, (k, z) => kartaSklepu(k, z, { graj: (p) => void grajPokoj(p) }));
    else if (a.rodzaj === 'brama') {
      // 🛂 otwarta brama = wpis ukończenia (raz; próba Stada niczego nie zapisuje)
      const nowe = PROBA === null && !AGENT && !!a.ukonczenie && ukoncz(a.ukonczenie, m.swiat, m.id);
      if (nowe) komunikat(t('🛂 Paszport Gracza: wpisano ukończenie.', '🛂 Player Passport: completion recorded.'), 5000);
      const p = czytajPaszport();
      const wpisy = Object.values(p.ukonczone).filter((u) => u?.gra === 'swiaty-katedry');
      const opis = a.ukonczenie && p.ukonczone[a.ukonczenie]
        ? t(`🛂 Paszport: ukończone ${new Date(p.ukonczone[a.ukonczenie].data).toLocaleDateString('pl-PL')} · odwiedzone pokoje: ${(p.odwiedzone[`swiaty-katedry/${m.swiat}`] ?? []).length}`, `🛂 Passport: completed ${new Date(p.ukonczone[a.ukonczenie].data).toLocaleDateString('en-GB')} · rooms visited: ${(p.odwiedzone[`swiaty-katedry/${m.swiat}`] ?? []).length}`)
        : t(`🛂 Paszport: wpisów ${wpisy.length}`, `🛂 Passport: ${wpisy.length} entries`);
      karta.brama(el.id, a, opis, (c) => {
        if ('pokoj' in c) przejdz(c.swiat ?? m.swiat, c.pokoj);
        else if ('apka' in c) void wyjdzZPokoju(t(`🚪 Brama: ${c.apka}`, `🚪 Gate: ${c.apka}`)).then(() => { location.href = new URL(`../${c.apka}/`, location.href).href; });   // ta sama gałąź /apki/ mostu
      }, zapomnijPaszport);
    }
    else przejdz(a.swiat ?? m.swiat, a.pokoj);
  };
  function przejdz(swiatCelu: string, pokojCelu: string) {
    if (SOLO) { zKatedra(); return; }
    const q = new URLSearchParams(location.search);
    q.set('swiat', swiatCelu);
    q.set('pokoj', pokojCelu);
    void wyjdzZPokoju(t(`🚪 Wyjście do: ${pokojCelu}`, `🚪 Exit to: ${pokojCelu}`)).then(() => { location.href = `${location.pathname}?${q}`; });   // bez #p= pokoju gracza
  }
  /** 🔴 Studio Eskapad: zanim strona odejdzie, odcinek tego pokoju dociera do Mostu (bez nagrywania — od razu). */
  async function wyjdzZPokoju(opis: string) {
    if (!agent) return;
    window.__gra.stan = 'wychodzi';
    await agent.przedWyjsciem(opis);
  }

  // ── wejście ──
  const klawisze = new Set<string>();
  let oczekujaca: ElementPokoju | null = null;
  let agent: Ogladanie | null = null;   // 🤖 tryb oglądania (niżej, po scenie)
  addEventListener('keydown', (e) => {
    // 🔇 M działa zawsze (też gdy gra Towarzysz), tylko nie w polu do pisania
    if (e.code === 'KeyM' && !KADR && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) { muzyka.przelaczCisze(); odswiezCisze(); return; }
    if (zajete() || KADR || agent?.steruje()) return;
    klawisze.add(e.code);
    if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') {
      const el = najblizszy(gracz.grupa.position, pokoj.elementy.values(), skarbiec.zebrane);
      if (el) dzialaj(el);
      e.preventDefault();
    }
    if (e.code === 'KeyO') {
      const el = najblizszyDoOgledzin(gracz.grupa.position, pokoj.elementy.values(), skarbiec.zebrane) ?? ostatniSkarb;
      e.preventDefault();   // „o” nie wpada do pola rozmowy
      if (el) ogledaj(el); else komunikat(t('🔎 Podejdź do czegoś, żeby obejrzeć to z bliska.', '🔎 Walk up to something to look at it closely.'));
    }
  });
  addEventListener('keyup', (e) => klawisze.delete(e.code));
  addEventListener('blur', () => klawisze.clear());

  /** Bryły, o które gracz się teraz obija (to samo, co dostaje krokRuchu). */
  const kolizjeTeraz = () => [...pokoj.elementy.values()].filter((e) => e.rodzaj === 'obiekt' && e.grupa.visible && (e.def as Obiekt).kolizja && e.stan !== 'laduje').map((e) => e.aabb);
  const naProstokat = (b: THREE.Box3): Prostokat => ({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z });
  /** 🧭 Prowadź gracza trasą dookoła przeszkód (siatka z prawdziwych brył). false = nie dojdzie. */
  const prowadz = (cel: Prostokat | Punkt): boolean => {
    const p = gracz.grupa.position;
    const t = trasa(zbudujSiatke(m.wymiary, kolizjeTeraz().map(naProstokat)), { x: p.x, z: p.z }, cel);
    if (!t) return false;
    const punkty = t.map((q) => new THREE.Vector3(q.x, 0, q.z));
    gracz.cel = punkty.shift() ?? null;
    gracz.trasa = punkty;
    return true;
  };
  /** Podejdź trasą tam, skąd sięgasz bryły, i zadziałaj, gdy będzie w zasięgu (klik na rzecz). */
  const podejdz = (el: ElementPokoju) => {
    oczekujaca = el;
    // pusta trasa = siatka mówi „już sięgasz”; bryła żywej postaci drga (animacja), więc na granicy zasięgu dociągnij prosto
    if (prowadz(naProstokat(el.aabb)) && (gracz.cel || odlegloscDoBryly(gracz.grupa.position, el.aabb) <= ZASIEG)) return;
    // trasy nie ma (siatka ciaśniejsza niż świat) — po staremu: prosto do krawędzi, kolizje i tak przepchną
    const g = gracz.grupa.position;
    const bx = THREE.MathUtils.clamp(g.x, el.aabb.min.x, el.aabb.max.x), bz = THREE.MathUtils.clamp(g.z, el.aabb.min.z, el.aabb.max.z);
    const kier = new THREE.Vector3(g.x - bx, 0, g.z - bz);
    if (kier.lengthSq() < 1e-6) kier.set(0, 0, 1);
    kier.normalize().multiplyScalar(0.55);
    zatrzymaj(gracz);
    gracz.cel = new THREE.Vector3(bx + kier.x, 0, bz + kier.z);
  };
  const idzNa = (x: number, z: number) => { oczekujaca = null; if (!prowadz({ x, z })) { zatrzymaj(gracz); gracz.cel = new THREE.Vector3(x, 0, z); } };
  const promien = new THREE.Raycaster();
  let przeciaganie: { x: number; y: number; yaw: number; pitch: number; ruszone: boolean } | null = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (KADR) return;
    przeciaganie = { x: e.clientX, y: e.clientY, yaw: kam.yaw, pitch: kam.pitch, ruszone: false };
  });
  addEventListener('pointermove', (e) => {
    if (!przeciaganie) return;
    const dx = e.clientX - przeciaganie.x, dy = e.clientY - przeciaganie.y;
    if (Math.hypot(dx, dy) > 5) przeciaganie.ruszone = true;
    if (przeciaganie.ruszone) {
      kam.yaw = przeciaganie.yaw - dx * 0.008;
      kam.pitch = THREE.MathUtils.clamp(przeciaganie.pitch + dy * 0.005, 0.2, 1.3);
    }
  });
  addEventListener('pointerup', (e) => {
    const p = przeciaganie;
    przeciaganie = null;
    if (!p || p.ruszone || zajete() || agent?.steruje() || e.target !== renderer.domElement) return;
    const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    promien.setFromCamera(ndc, kamera);
    // najpierw rzeczy, z którymi da się coś zrobić
    // runy to świecąca nakładka na drzwiach — klik przechodzi przez nie do drzwi; ukryte rzeczy nie łapią klików
    const klikalne = [...pokoj.elementy.values()].filter((el) => el.grupa.visible && (el.def as Obiekt).ksztalt !== 'runy');
    for (const traf of promien.intersectObjects(klikalne.map((el) => el.grupa), true)) {
      let o: THREE.Object3D | null = traf.object;
      while (o && !elementPoNazwie.has(o.name)) o = o.parent;
      const el = o ? elementPoNazwie.get(o.name)! : null;
      if (el && interaktywny(el, skarbiec.zebrane)) { podejdz(el); return; }
      if (el) break;   // trafiona bryła bez akcji zasłania podłogę
    }
    const naPodlodze = promien.intersectObject(pokoj.podloga)[0];
    if (naPodlodze) idzNa(naPodlodze.point.x, naPodlodze.point.z);
  });
  renderer.domElement.addEventListener('wheel', (e) => { if (KADR) return; kam.dystans = THREE.MathUtils.clamp(kam.dystans + e.deltaY * 0.005, 3, 12); e.preventDefault(); }, { passive: false });

  // ── HUD ──
  let hudOstatni = '';
  const wszystkieSkarby = m.skarby.length;
  const stanBryl = () => {
    const z = [...pokoj.elementy.values()].filter((e) => e.def.bryla);
    return { gotowe: z.filter((e) => e.stan === 'gotowa').length, wszystkie: z.length, bledy: z.filter((e) => e.stan === 'blad').map((e) => `${e.id}: ${e.blad}`) };
  };
  const OPIS_MUZYKI = { brak: t('bez muzyki', 'no music'), czeka: t('🎵 kliknij, żeby zabrzmiała', '🎵 click to play'), gra: t('🎵 gra (M wycisza)', '🎵 playing (M mutes)'), cisza: t('🔇 wyciszona (M)', '🔇 muted (M)'), blad: t('🎵 utwór się nie wczytał', '🎵 the track did not load') } as const;
  pokoj.gotowe.then(() => {
    const b = stanBryl();
    if (b.bledy.length) komunikat(t(`Nie wczytały się bryły: ${b.bledy.join('; ')}`, `Some models did not load: ${b.bledy.join('; ')}`), 9000);
    const r2 = (n: number) => Math.round(n * 100) / 100;
    window.__gra.elementy = [...pokoj.elementy.values()].map((e) => ({ id: e.id, stan: e.stan, min: [r2(e.aabb.min.x), r2(e.aabb.min.y), r2(e.aabb.min.z)], max: [r2(e.aabb.max.x), r2(e.aabb.max.y), r2(e.aabb.max.z)] }));
  });

  // ── pętla ──
  const zegar = new THREE.Clock();
  const cel = new THREE.Vector3();
  // kadr próby: koło o promieniu r mieści się w pionie kadru przy FOV 55° (połowa = 27,5°)
  const kamKadru: Kamera | null = KADR ? { yaw: 0, pitch: KAT_KADRU, dystans: Math.max(3, KADR.r / Math.sin(THREE.MathUtils.degToRad(27.5))) } : null;
  const ustawWidok = (dt: number) => {
    if (KADR && kamKadru) ustawKamere(kamera, kamKadru, cel.set(KADR.x, 1, KADR.z), 0);
    else ustawKamere(kamera, kam, cel.copy(gracz.grupa.position).setY(1.1), dt);
  };
  ustawWidok(0);
  let czasTestu = 0;
  const klatka = (dtTestu?: number) => {
    const dtRzeczywiste = dtTestu ?? zegar.getDelta(), dt = Math.min(dtRzeczywiste, dtTestu ?? 0.05);
    const czas = dtTestu === undefined ? zegar.elapsedTime : (czasTestu += dtTestu);
    auraPostaci?.aktualizuj(czas);
    const wolny = !zajete() && !KADR;
    const reka = wolny && !agent?.steruje();   // klawisze człowieka (w trybie oglądania tylko w pauzie)
    const przod = reka ? (+(klawisze.has('KeyW') || klawisze.has('ArrowUp')) - +(klawisze.has('KeyS') || klawisze.has('ArrowDown'))) : 0;
    const bok = reka ? (+(klawisze.has('KeyD') || klawisze.has('ArrowRight')) - +(klawisze.has('KeyA') || klawisze.has('ArrowLeft'))) : 0;
    if (przod || bok) oczekujaca = null;
    // `znikaPo`: rzecz znika, gdy świat ma flagę (runy topnieją po zagadce) — bez kolizji i bez akcji
    for (const e of pokoj.elementy.values()) { const f = (e.def as Obiekt).znikaPo; if (f) e.grupa.visible = !flagi.ma(f); }
    pokretla.krok(dt);
    wiazki.krok(dt);
    znicze.krok(dt, czas);
    oltarz.krok(dt, czas);
    // 🧭 wyznaczony kurs: astrolabium powoli się obraca (pierścienie „ruszyły”)
    for (const e of pokoj.elementy.values()) { const a = (e.def as Obiekt).akcja; if (a?.rodzaj === 'kurs' && a.daje && flagi.ma(a.daje)) e.grupa.rotation.y += dt * 0.5; }
    // ⚗️ uwarzony eliksir: nad kociołkiem pulsuje zielony blask
    for (const e of pokoj.elementy.values()) {
      const a = (e.def as Obiekt).akcja;
      if (a?.rodzaj !== 'receptura' || !a.daje) continue;
      let blask = e.grupa.getObjectByName('blask-eliksiru') as THREE.PointLight | undefined;
      if (flagi.ma(a.daje)) {
        if (!blask) { blask = new THREE.PointLight('#5dff8a', 0, 5, 1.6); blask.name = 'blask-eliksiru'; blask.position.y = (e.def as Obiekt).wysokosc + 0.4; e.grupa.add(blask); }
        blask.intensity = 2.2 + Math.sin(czas * 3) * 0.8;
      } else if (blask) blask.intensity = 0;
    }
    const kolizje = kolizjeTeraz();
    const v = wolny ? krokRuchu(gracz, dt * bonusBiegu(moc('klepsydrak')), { przod, bok, bieg: klawisze.has('ShiftLeft') || klawisze.has('ShiftRight') }, kam.yaw, kolizje, m.wymiary.x / 2, m.wymiary.z / 2) : 0;
    bohater?.krok(dt, v);

    const szept = skarbiec.krok(gracz.grupa.position, czas);
    ostatniSzept = szept;
    const blisko = wolny ? najblizszy(gracz.grupa.position, pokoj.elementy.values(), skarbiec.zebrane) : null;
    // kliknięta rzecz działa, gdy jest w zasięgu — nawet jeśli coś innego stoi bliżej (postument tuż przy drzwiach)
    if (oczekujaca && wolny && (blisko === oczekujaca || (interaktywny(oczekujaca, skarbiec.zebrane) && odlegloscDoBryly(gracz.grupa.position, oczekujaca.aabb) <= ZASIEG))) { dzialaj(oczekujaca); oczekujaca = null; zatrzymaj(gracz); }
    if (oczekujaca && !gracz.cel) oczekujaca = null;

    ustawWidok(dt);
    pokoj.aktualizuj(czas, kamera);
    if (bohater && !ubrany) { ubrany = true; klimat.postac(gracz.grupa, 0.4); }
    klimat.krok(dtRzeczywiste, czas, kamera, gracz.grupa.position);
    if (rozmowca && !okno.otwarty()) { pokoj.rozmowa(rozmowca, false); rozmowca = null; }
    renderer.render(scena, kamera);
    // 💭 dymek Towarzysza nad głową postaci
    const mysl = agent?.dymek() ?? null;
    const dymekEl = $('dymek');
    dymekEl.hidden = !mysl;
    if (mysl) {
      const p = gracz.grupa.position.clone().setY(2.05).project(kamera);
      dymekEl.textContent = mysl;
      dymekEl.style.left = `${((p.x + 1) / 2) * innerWidth}px`;
      dymekEl.style.top = `${((1 - p.y) / 2) * innerHeight}px`;
    }

    // HUD
    const zebrane = skarbiec.zebrane.size;
    const b = stanBryl();
    const linie: [string, string, string][] = [['💎', t('Skarby', 'Treasures'), `${zebrane}/${wszystkieSkarby}`]];
    if (zagadkowy || flagi.lista().length) linie.push(['🗝️', t('Odkrycia', 'Discoveries'), String(flagi.lista().length)]);
    if (b.gotowe < b.wszystkie) linie.push(['🗿', t('Bryły', 'Models'), `${b.gotowe}/${b.wszystkie}${b.bledy.length ? ` (${b.bledy.length} ${t('błąd', 'error')})` : ''}`]);
    const hudTeraz = JSON.stringify([linie, muzyka.stan()]);
    if (hudTeraz !== hudOstatni) {   // przerysowanie tylko przy zmianie
      hudOstatni = hudTeraz;
      const e = (tag: string, tekst: string, klasa = '') => { const x = document.createElement(tag); x.textContent = tekst; if (klasa) x.className = klasa; return x; };
      const liczby = e('div', '', 'liczby');
      for (const [ikona, nazwa, ile] of linie) { const s = e('span', `${ikona} ${ile}`); s.title = nazwa; s.setAttribute('aria-label', `${nazwa}: ${ile}`); liczby.append(s); }
      $('hud').replaceChildren(e('b', m.nazwa), e('small', swiat.nazwa), liczby, ...(muzyka.stan() === 'gra' || muzyka.stan() === 'brak' ? [] : [e('small', OPIS_MUZYKI[muzyka.stan()])]));
      $('hud').title = `${swiat.nazwa} · ${m.nazwa} (v${m.wersja})`;
    }
    const szeptEl = $('szept');
    szeptEl.hidden = !szept;
    if (szept) szeptEl.textContent = `„${szept}”`;
    const podp = $('podpowiedz');
    podp.hidden = !blisko;
    if (blisko) podp.textContent = `[E] ${czasownik(blisko, flagi)} ${blisko.def.nazwa || blisko.id}`;
    if (komunikatDo && performance.now() > komunikatDo) { $('komunikat').hidden = true; komunikatDo = 0; window.__gra.komunikat = null; }

    Object.assign(window.__gra, {
      stan: 'gra', swiat: m.swiat, pokoj: m.id, wersja: m.wersja,
      x: +gracz.grupa.position.x.toFixed(3), z: +gracz.grupa.position.z.toFixed(3), predkosc: +v.toFixed(2),
      blisko: blisko?.id ?? null, dialog: okno.otwarty(), skarby: { zebrane, wszystkie: wszystkieSkarby },
      bryly: b, muzyka: muzyka.stan(), zasieg: ZASIEG, flagi: flagi.lista(), karta: karta.otwarta(), pokretla: pokretla.stan(),
      film: filmy.otwarty(), spotify: spotify.stan(),
    });
  };
  // 🤖 tryb oglądania: świat agenta nad tą sceną + panel, dziennik i pętla z modelem
  if (AGENT) {
    // 🌙 `?nocny=1` (Nocny Bieg mostu): bieg bez człowieka, nagrywany, z własnym limitem kroków
    const stan = czytajBieg() ?? nowyBieg({ swiat: m.swiat, pokoj: m.id }, parametry.has('nocny') ? { limit: Number(parametry.get('limit') ?? '') } : null);
    // ♟️ `&ach=1` (ACH SQUER A3): po pokojach druga faza — arena Kratko-Achy, dopiero potem finał Księgi
    if (parametry.get('ach') === '1' && !stan.arena && !stan.kroki) { stan.arena = arenaBiegu(stan.start, zasadyBiegu(parametry.get('zasady'))); zapiszBieg(stan); }
    const swiatAgenta = utworzSwiatGry({
      m, elementy: pokoj.elementy, zebrane: skarbiec.zebrane, flagi, polozenie: (id) => pokretla.polozenie(id), zniczeStan: () => znicze.stan(),
      karta, okno, filmOtwarty: () => filmy.otwarty(), pozycja: () => ({ x: gracz.grupa.position.x, z: gracz.grupa.position.z }),
      szept: () => ostatniSzept, komunikat: () => ({ nr: komunikatNr, tekst: ostatniKomunikat }), prowadz, uzyj: podejdz,
      dzialania: () => dzialan, wRuchu: () => !!gracz.cel, czeka: () => !!oczekujaca, stoj: () => { oczekujaca = null; zatrzymaj(gracz); },
    }, stan.pamiec);
    document.body.classList.add('tryb-towarzysza');
    (window as unknown as { __agent: unknown }).__agent = { swiat: swiatAgenta, gracz: () => ({ x: gracz.grupa.position.x, z: gracz.grupa.position.z, cel: !!gracz.cel, trasa: gracz.trasa.length, czeka: oczekujaca?.id ?? null, zajete: zajete() }) };   // 🧪 testy trybu oglądania
    agent = uruchomOgladanie({
      el: $('towarzysz'), stan, swiat: swiatAgenta, pokoj: m.id, nazwaPokoju: m.nazwa,
      plotno: renderer.domElement, swiatId: m.swiat, cialo: () => window.__gra.cialo ?? '',
      wyjdz: () => { location.href = adresGry({}); },
      odNowa: () => {
        for (const k of Object.keys(localStorage)) if (/^swiaty-katedry:[a-z]+:towarzysz\./.test(k)) localStorage.removeItem(k);
        zapomnijBieg();
        location.href = adresGry({ swiat: stan.start.swiat, pokoj: stan.start.pokoj, towarzysz: '1' });
      },
    });
  }
  renderer.setAnimationLoop(() => klatka());
  filmy.sprawdz();   // scena na wejście (albo na flagę zdobytą wcześniej, a jeszcze nieobejrzaną)
  // ?test: testy (i ukryty panel przeglądarki, w którym pętla animacji stoi) kręcą grą klatka po klatce
  if (parametry.has('test')) {
    window.__gra.odpowiedz = (t: string) => karta.odpowiedz(t);
    // ta sama droga co klik na rzecz: podejście, a w zasięgu — akcja
    window.__gra.podejdz = (id: string) => { const el = pokoj.elementy.get(id); if (!el || zajete()) return false; podejdz(el); return true; };
    window.__gra.zamknijKarte = () => karta.zamknij();
    window.__gra.kurs = (u?: number[]) => karta.wyznaczKurs(u);
    window.__gra.warz = (u?: number[]) => karta.warz(u);
    window.__gra.znicze = () => znicze.stan();
    window.__gra.brama = (i: number) => karta.wybierzCel(i);
    window.__gra.stworz = (slowo: string) => { const a = [...pokoj.elementy.values()].map((e) => (e.def as Obiekt).akcja).find((x) => x?.rodzaj === 'stworz_ze_slowa'); return a?.rodzaj === 'stworz_ze_slowa' ? oltarz.stworz(slowo, a.miejsce, a.wysokosc, { model: modelRzezbiarza, postep: (x) => console.info('[Ołtarz]', x) }) : Promise.resolve(null); };
    window.__gra.slowo = () => oltarz.obecne();
    window.__gra.paszport = () => czytajPaszport();
    window.__gra.grajPokoj = (p: ManifestPokoju) => grajPokoj(p);
    window.__gra.wiazki = () => wiazki.swieca();
    window.__gra.idzNa = idzNa;
  }
  if (parametry.has('test')) window.__klatki = (n: number, dt = 1 / 30) => { for (let i = 0; i < n; i++) klatka(dt); return { x: window.__gra.x, z: window.__gra.z }; };
}

start().catch((e) => pokazBlad(t('Gra się nie uruchomiła', 'The game did not start'), [String((e as Error)?.stack ?? e)]));
