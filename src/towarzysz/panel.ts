/**
 * 🤖 Panel Katedry AI (RooM Companion, Faza 1): silnik Towarzysza, skórka z podglądem 3D, Drzewko Umiejętności.
 * Faza 2: „🔗 Paruj z własną Katedrą” (jedno kliknięcie: Most + Ollama + model do gry) i start trybu oglądania.
 */
import { t, liczba } from '../jezyk.ts';
import { GOSC_PRZEZ_TUNEL } from '../silnik/adresy.ts';
import * as THREE from 'three';
import { utworzGracza } from '../silnik/ruch.ts';
import { nalozSkorke, utworzAure, WYGLAD_SKOREK, type AuraPostaci } from '../silnik/postac.ts';
import { zalozBohatera, POSTACI, type Bohater } from '../silnik/bohater.ts';
import {
  SILNIKI, OPIS_SILNIKA, TYLKO_PRZEZ_KATEDRE, SKORKI, czytajUstawienia, zapiszUstawienia, czytajKlucz, zapiszKlucz, zapomnijWszystkieKlucze,
  POSTACIE, STWORKI, sprawdzPolaczenie, parujZKatedra, TEKST_GOSCIA, wybierzModelGry, ZE_SKARBCA, type Silnik, type Skorka, type Ustawienia, type IdPostaci, type IdStworka, type CialoAI,
} from './ustawienia.ts';
import { adresGry, KLUCZ_OSTATNIEGO } from '../start/ekranStartowy.ts';
import { zapomnijBieg, autobudowa, KLUCZ_AUTOBUDOWY } from './ogladanie.ts';
import { zbierzOdkrycia, wybierzKierunek, wolne, type StanNasiona } from './punkty.ts';
import { GALEZIE, PIEN, aura, etapPnia, poziomGalezi, rysujDrzewko } from './drzewko.ts';

const nowy = <K extends keyof HTMLElementTagNameMap>(tag: K, klasa?: string, tekst?: string) => {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== undefined) e.textContent = tekst;
  return e;
};

/** Mały podgląd postaci: obraca się, nosi skórkę i aurę. Zwraca funkcje do odświeżenia i sprzątnięcia. */
function podglad(plotno: HTMLCanvasElement, postac: IdPostaci | IdStworka) {
  const renderer = new THREE.WebGLRenderer({ canvas: plotno, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scena = new THREE.Scene();
  scena.add(new THREE.HemisphereLight(0xffe9c4, 0x20160c, 1.6));
  const slonce = new THREE.DirectionalLight(0xffffff, 1.6);
  slonce.position.set(2, 3, 2);
  scena.add(slonce);
  const podest = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.08, 40), new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.6 }));
  podest.position.y = -0.04;
  scena.add(podest);
  const gracz = utworzGracza(scena, 0, 0, 0);
  const kamera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  kamera.position.set(0, 1.35, 3.6);
  kamera.lookAt(0, 0.75, 0);
  let a: AuraPostaci | null = null;
  let ramka = 0;
  let bohater: Bohater | null = null, machal = false, poprzedni = 0, wersja = 0;
  /** Zmiana postaci: stara schodzi od razu, nowa siada po wczytaniu (szybkie klikanie — wygrywa ostatnia). */
  const ustawPostac = (p: IdPostaci | IdStworka) => {
    const w = ++wersja;
    bohater?.usun(); bohater = null; machal = false;
    if (p === 'pionek') return;
    void zalozBohatera(gracz.grupa, p).then((b) => { if (w === wersja) bohater = b; else b?.usun(); });
  };
  ustawPostac(postac);
  const zegar = new THREE.Clock();
  const rozmiar = () => { const w = plotno.clientWidth || 220; renderer.setSize(w, w, false); };
  rozmiar();
  const petla = () => {
    ramka = requestAnimationFrame(petla);
    const cz = zegar.getElapsedTime();
    gracz.grupa.rotation.y = cz * 0.6;
    const dt = Math.min(0.1, cz - poprzedni); poprzedni = cz;
    bohater?.krok(dt, 0);
    if (bohater && !machal) { machal = true; bohater.akcja('macha'); }   // powitanie w podglądzie
    a?.aktualizuj(cz);
    renderer.render(scena, kamera);
  };
  petla();
  return {
    ubierz(skorka: Skorka, s: StanNasiona) {
      nalozSkorke(gracz.grupa, skorka);
      a?.usun();
      a = utworzAure(gracz.grupa, aura(s.ksiega.length, s.kierunek, s.rozdane));
    },
    rozmiar,
    ustawPostac,
    zakoncz() { cancelAnimationFrame(ramka); a?.usun(); bohater?.usun(); renderer.dispose(); },
  };
}

export function otworzPanel(scena: HTMLElement, wroc: () => void) {
  scena.innerHTML = '';
  scena.className = 'scena-startu panel-ai';
  window.__gra.stan = 'panel-ai';
  let u = czytajUstawienia();
  let s = zbierzOdkrycia();

  const gora = nowy('header', 'gora-panelu');
  const powrot = nowy('button', 'drugi', t('← Menu', '← Menu'));
  powrot.type = 'button';
  gora.append(powrot, nowy('h2', undefined, t('🤖 Katedra AI — Twój Towarzysz', '🤖 Cathedral AI — Your Companion')));

  // ── silnik ──
  const silnik = nowy('section', 'karta-panelu');
  silnik.append(nowy('h3', undefined, t('🧠 Silnik', '🧠 Engine')));
  const paruj = nowy('button', 'paruj', t('🔗 Paruj z własną Katedrą', '🔗 Pair with your own Cathedral'));
  paruj.type = 'button';
  paruj.title = t('Most Wiesia + Ollama na tym komputerze: sprawdzę połączenie i sam wybiorę model do gry', 'Wiesio Bridge + Ollama on this computer: I check the connection and pick a game model myself');
  const sparowano = nowy('p', 'podp');
  const pokazParowanie = () => {
    sparowano.textContent = u.silnik === 'lokalny' && u.sparowano
      ? t(`🔗 Sparowano ${new Date(u.sparowano).toLocaleDateString('pl-PL')} · model do gry: ${u.model || '—'}`, `🔗 Paired ${new Date(u.sparowano).toLocaleDateString('en-GB')} · game model: ${u.model || '—'}`)
      : GOSC_PRZEZ_TUNEL ? TEKST_GOSCIA : t('Jedno kliknięcie: silnik lokalny, sprawdzenie mostu i Ollamy, model do gry wybrany i zapamiętany. Nic nie wychodzi z komputera.', 'One click: local engine, bridge and Ollama check, game model picked and remembered. Nothing leaves this computer.');
  };
  silnik.append(paruj, sparowano);
  const wybor = nowy('select');
  for (const x of SILNIKI) wybor.append(new Option(OPIS_SILNIKA[x], x));
  wybor.value = u.silnik;
  const adres = nowy('input');
  adres.type = 'url';
  adres.placeholder = t('https://twoj-serwer/v1', 'https://your-server/v1');
  adres.value = u.adres;
  const klucz = nowy('input');
  klucz.type = 'password';
  klucz.autocomplete = 'off';
  klucz.placeholder = t('Klucz API', 'API key');
  klucz.spellcheck = false;
  const zapamietaj = nowy('label', 'zapamietaj');
  const zapCb = nowy('input');
  zapCb.type = 'checkbox';
  zapCb.checked = u.zapamietajKlucz;
  zapamietaj.append(zapCb, t(' Zapamiętaj klucz na tym urządzeniu', ' Remember the key on this device'));
  const ostrzezenie = nowy('p', 'podp', t('🏛️ Pole puste = gra bierze klucz ze Skarbca Katedry (Hub → Skarbiec 0.00G: Gemini, Groq, GPT) przez most i nigdy go nie widzi. Własny klucz wpisany tutaj: bez zaznaczenia klucz znika po zamknięciu karty. Zapamiętany leży w przeglądarce i może go przeczytać każda apka Huba (ten sam adres mostu). Klucz wysyłamy tylko do wybranego dostawcy — przy „Sprawdź połączenie”.', '🏛️ Empty field = the game takes the key from the Cathedral Vault (Hub → Vault 0.00G: Gemini, Groq, GPT) through the bridge and never sees it. Your own key typed here: unticked, the key is gone when you close the tab. Remembered, it stays in the browser and any Hub app can read it (same bridge address). The key is sent only to the chosen provider — on “Test connection”.'));
  const model = nowy('input');
  model.placeholder = t('Model (opcjonalnie — wybierz po sprawdzeniu)', 'Model (optional — pick after testing)');
  model.value = u.model;
  model.setAttribute('list', 'modele-ai');
  const lista = nowy('datalist');
  lista.id = 'modele-ai';
  const sprawdz = nowy('button', undefined, t('🔌 Sprawdź połączenie', '🔌 Test connection'));
  sprawdz.type = 'button';
  const zapomnij = nowy('button', 'drugi', t('🗑️ Zapomnij klucze', '🗑️ Forget keys'));
  zapomnij.type = 'button';
  const wynik = nowy('p', 'wynik');
  const pokazPola = () => {
    const chmura = u.silnik !== 'lokalny';
    adres.hidden = u.silnik !== 'custom';
    klucz.hidden = zapamietaj.hidden = ostrzezenie.hidden = !chmura || TYLKO_PRZEZ_KATEDRE.includes(u.silnik);
    klucz.value = czytajKlucz(u.silnik);
    klucz.placeholder = u.silnik === 'custom' ? t('Klucz API (jeśli serwer go wymaga)', 'API key (if the server needs one)') : t('Klucz API — puste = klucz ze Skarbca Katedry', 'API key — empty = key from the Cathedral Vault');
  };
  const zapiszU = () => { zapiszUstawienia(u); };
  // model jednego dostawcy nie pasuje do drugiego (gemma4 z Ollamy u Google = 404) — po zmianie silnika model od nowa
  wybor.addEventListener('change', () => { u = { ...u, silnik: wybor.value as Silnik, model: '' }; model.value = ''; zapiszU(); pokazPola(); pokazParowanie(); wynik.textContent = ''; lista.innerHTML = ''; });
  paruj.addEventListener('click', async () => {
    paruj.disabled = true;
    wynik.className = 'wynik'; wynik.textContent = t('🔗 Paruję…', '🔗 Pairing…');
    const w = await parujZKatedra();
    paruj.disabled = false;
    u = w.ustawienia;
    wybor.value = u.silnik; model.value = u.model; pokazPola(); pokazParowanie();
    wynik.className = w.ok ? 'wynik dobrze' : 'wynik zle';
    wynik.textContent = w.tekst;
    lista.innerHTML = '';
    for (const m of w.modele ?? []) lista.append(new Option(m, m));
  });
  adres.addEventListener('change', () => { u = { ...u, adres: adres.value.trim() }; zapiszU(); });
  model.addEventListener('change', () => { u = { ...u, model: model.value.trim() }; zapiszU(); });
  klucz.addEventListener('change', () => zapiszKlucz(u.silnik, klucz.value.trim(), u.zapamietajKlucz));
  zapCb.addEventListener('change', () => { u = { ...u, zapamietajKlucz: zapCb.checked }; zapiszU(); zapiszKlucz(u.silnik, klucz.value.trim(), u.zapamietajKlucz); });
  sprawdz.addEventListener('click', async () => {
    zapiszKlucz(u.silnik, klucz.value.trim(), u.zapamietajKlucz);
    wynik.className = 'wynik';
    wynik.textContent = '…';
    sprawdz.disabled = true;
    const w = await sprawdzPolaczenie(u, klucz.value.trim());
    sprawdz.disabled = false;
    wynik.className = w.ok ? 'wynik dobrze' : 'wynik zle';
    wynik.textContent = w.tekst;
    lista.innerHTML = '';
    for (const m of w.modele ?? []) lista.append(new Option(m, m));
    // lokalny bez modelu: wybierz sam (ten sam wybór co przy parowaniu)
    if (w.ok && u.silnik === 'lokalny' && !u.model) { u = { ...u, model: wybierzModelGry(w.modele ?? []) }; model.value = u.model; zapiszU(); }
    // Skarbiec: most podał model do gry — bierz go, gdy nie ma wybranego albo wybrany nie jest na liście dostawcy
    if (w.ok && w.domyslny && (!u.model || !(w.modele ?? []).includes(u.model))) { u = { ...u, model: w.domyslny }; model.value = u.model; zapiszU(); }
  });
  zapomnij.addEventListener('click', () => { zapomnijWszystkieKlucze(); klucz.value = ''; wynik.className = 'wynik'; wynik.textContent = t('Klucze zapomniane.', 'Keys forgotten.'); });
  const rzad = nowy('div', 'rzad');
  rzad.append(sprawdz, zapomnij);
  silnik.append(wybor, adres, klucz, zapamietaj, ostrzezenie, model, lista, rzad, wynik);
  pokazPola();
  pokazParowanie();

  // ── skórka + podgląd ──
  const wyglad = nowy('section', 'karta-panelu');
  wyglad.append(nowy('h3', undefined, t('🎨 Postać — gdy grasz Ty', '🎨 Character — when you play')));
  const plotno = nowy('canvas', 'podglad-postaci');
  const skorki = nowy('div', 'skorki');
  const postacie = nowy('div', 'skorki postacie');
  const pg = podglad(plotno, u.postac);
  const opisPostaci = nowy('p', 'podp');
  const pokazPostac = () => {
    skorki.hidden = u.postac !== 'pionek';
    opisPostaci.textContent = u.postac === 'pionek'
      ? t('Pionek z prostych brył — kolory skórek poniżej. Aurę nosi każda postać.', 'A pawn of simple shapes — skin colours below. Every character wears the aura.')
      : t(`${POSTACI[u.postac].nazwa}: stoi, chodzi, biega, rozmawia, macha i podnosi skarby. Aurę z Drzewka nosi w grze. Plik ~1,8 MB wczytuje się dopiero po wyborze.`, `${POSTACI[u.postac].nazwa}: stands, walks, runs, talks, waves and picks up treasures. Wears the Tree's aura in game. The ~1.8 MB file loads only once chosen.`);
  };
  for (const x of POSTACIE) {
    const b = nowy('button', `skorka${x === u.postac ? ' wybrana' : ''}`, x === 'pionek' ? t('🧩 Pionek', '🧩 Pawn') : `${POSTACI[x].emoji} ${POSTACI[x].krotko}`);
    b.type = 'button';
    b.dataset.postac = x;
    b.addEventListener('click', () => {
      u = { ...u, postac: x };
      zapiszU();
      for (const c of postacie.children) c.classList.toggle('wybrana', (c as HTMLElement).dataset.postac === x);
      pg.ustawPostac(x);
      pokazPostac();
    });
    postacie.append(b);
  }
  for (const x of SKORKI) {
    const b = nowy('button', `skorka${x === u.skorka ? ' wybrana' : ''}`, WYGLAD_SKOREK[x].nazwa);
    b.type = 'button';
    b.dataset.skorka = x;
    b.addEventListener('click', () => {
      u = { ...u, skorka: x };
      zapiszU();
      for (const c of skorki.children) c.classList.toggle('wybrana', (c as HTMLElement).dataset.skorka === x);
      pg.ubierz(u.skorka, s);
    });
    skorki.append(b);
  }
  wyglad.append(plotno, postacie, skorki, opisPostaci);
  pokazPostac();

  // ── 🐾 ciało Towarzysza AI: stworki Mini-TeOgochi; wybiera model, los albo Ty (Suweren 2026-12-16) ──
  const cialo = nowy('section', 'karta-panelu');
  cialo.append(nowy('h3', undefined, t('🐾 Ciało Towarzysza AI', '🐾 AI Companion’s body')));
  const plotnoAI = nowy('canvas', 'podglad-postaci');
  const pgAI = podglad(plotnoAI, 'pionek');
  const ciala = nowy('div', 'skorki postacie');
  const opisCiala = nowy('p', 'podp');
  const pokazCialo = (podglad?: IdStworka) => {
    const c = u.cialoAI;
    pgAI.ustawPostac(podglad ?? (c === 'los' || c === 'ai' ? STWORKI[0] : c));
    opisCiala.textContent = c === 'los' ? t('🎲 Na każdą sesję gry Towarzysz dostaje losowego stworka.', '🎲 Each play session the Companion gets a random creature.')
      : c === 'ai' ? t('🤖 Na starcie gry Towarzysz sam wybiera stworka modelem z silnika wyżej (bez odpowiedzi — los, z uczciwą notką).', '🤖 At the start the Companion picks its creature with the engine above (no answer — chance, with an honest note).')
        : t(`${POSTACI[c].emoji} ${POSTACI[c].nazwa} — ${POSTACI[c].opis}.`, `${POSTACI[c].emoji} ${POSTACI[c].nazwa}.`);
  };
  const opcje: CialoAI[] = ['los', 'ai', ...STWORKI];
  for (const x of opcje) {
    const b = nowy('button', `skorka${x === u.cialoAI ? ' wybrana' : ''}`, x === 'los' ? t('🎲 Losuj', '🎲 Random') : x === 'ai' ? t('🤖 AI wybiera', '🤖 AI picks') : `${POSTACI[x].emoji} ${POSTACI[x].krotko}`);
    b.type = 'button';
    b.dataset.cialo = x;
    b.addEventListener('click', () => {
      u = { ...u, cialoAI: x };
      zapiszU();
      sessionStorage.removeItem('room-companion:cialo-ai');   // nowy wybór od następnej gry
      for (const c of ciala.children) c.classList.toggle('wybrana', (c as HTMLElement).dataset.cialo === x);
      pokazCialo(x === 'los' ? STWORKI[Math.floor(Math.random() * STWORKI.length)] : undefined);
    });
    ciala.append(b);
  }
  cialo.append(plotnoAI, ciala, opisCiala);
  pokazCialo();

  // ── drzewko ──
  const drzewo = nowy('section', 'karta-panelu karta-drzewka');
  drzewo.append(nowy('h3', undefined, t('🌳 Drzewko Umiejętności', '🌳 Skill Tree')));
  const stan = nowy('p', 'stan-drzewka');
  const miejsce = nowy('div', 'miejsce-drzewka');
  const opis = nowy('p', 'podp');
  const rysuj = () => {
    const pkt = s.ksiega.length, etap = etapPnia(pkt);
    stan.textContent = `🌱 ${PIEN[etap].nazwa} · ${liczba(pkt, ['odkrycie', 'odkrycia', 'odkryć'], ['discovery', 'discoveries'])}` + (wolne(s) ? t(` · ${wolne(s)} pkt czeka na kierunek`, ` · ${wolne(s)} pts await a path`) : '');
    miejsce.innerHTML = '';
    miejsce.append(rysujDrzewko(pkt, s.kierunek, s.rozdane, (g) => { s = wybierzKierunek(s.kierunek === g ? null : g); rysuj(); pg.ubierz(u.skorka, s); }));
    const g = GALEZIE.find((x) => x.id === s.kierunek);
    opis.textContent = etap < 2
      ? t(`${PIEN[etap].opis} Pień wyrośnie po ${PIEN[2].prog} odkryciach — wtedy punkty pójdą w gałąź.`, `${PIEN[etap].opis} The Trunk grows after ${PIEN[2].prog} discoveries — then points go into a branch.`)
      : g ? t(`Kierunek: ${g.emoji} ${g.nazwa} (${poziomGalezi(g, s.rozdane[g.id])}/${g.umiejetnosci.length}). Nowe odkrycia rosną w tę gałąź. Kliknij ją jeszcze raz, by odwołać kierunek.`, `Path: ${g.emoji} ${g.nazwa} (${poziomGalezi(g, s.rozdane[g.id])}/${g.umiejetnosci.length}). New discoveries grow into this branch. Click it again to cancel the path.`)
        : t('Kliknij gałąź, by wskazać Towarzyszowi kierunek wzrostu. Punkty z odkryć zaczną w nią rosnąć.', 'Click a branch to give your Companion a path of growth. Points from discoveries will grow into it.');
  };
  rysuj();
  drzewo.append(stan, miejsce, opis);

  // ── faza 2 ──
  const agent = nowy('section', 'karta-panelu');
  const start = nowy('button', undefined, t('▶ Towarzysz wchodzi do pokoju', '▶ Companion enters the room'));
  start.type = 'button';
  const gdzie = nowy('select');
  gdzie.append(new Option(t('🍺 Karczma Latarników — początek Prologu', '🍺 Lamplighters’ Tavern — start of the Prologue'), 'one-jo-puso/karczma'), new Option(t('⛪ Mini Katedra', '⛪ Mini Cathedral'), 'one-jo-puso/mini-katedra'));
  try {
    const o = JSON.parse(localStorage.getItem(KLUCZ_OSTATNIEGO) ?? 'null') as { swiat?: string; pokoj?: string; nazwa?: string } | null;
    if (o?.swiat && o.pokoj && ![...gdzie.options].some((x) => x.value === `${o.swiat}/${o.pokoj}`)) gdzie.append(new Option(t(`▶ ${o.nazwa ?? o.pokoj} — Twój ostatni pokój`, `▶ ${o.nazwa ?? o.pokoj} — your last room`), `${o.swiat}/${o.pokoj}`));
  } catch { /* bez ostatniego */ }
  const odNowa = nowy('label', 'zapamietaj');
  const odNowaCb = nowy('input');
  odNowaCb.type = 'checkbox';
  odNowaCb.checked = true;
  odNowa.append(odNowaCb, t(' Zacznij od nowa (zapomnij poprzedni bieg Towarzysza)', ' Start over (forget the Companion’s previous run)'));
  // 📜 Księga Projektów AI: blueprint z końca biegu zbudowany od razu (domyślnie wyłączone — projekt czeka na Ciebie)
  const buduj = nowy('label', 'zapamietaj');
  const budujCb = nowy('input');
  budujCb.type = 'checkbox';
  budujCb.checked = autobudowa();
  budujCb.addEventListener('change', () => { try { if (budujCb.checked) localStorage.setItem(KLUCZ_AUTOBUDOWY, '1'); else localStorage.removeItem(KLUCZ_AUTOBUDOWY); } catch { /* bez zapisu */ } });
  buduj.append(budujCb, t(' 🔨 AI od razu buduje pokój (z blueprintu na koniec biegu)', ' 🔨 AI builds the room right away (from the end-of-run blueprint)'));
  const wynikStartu = nowy('p', 'wynik');
  start.addEventListener('click', async () => {
    start.disabled = true;
    wynikStartu.className = 'wynik'; wynikStartu.textContent = t('🔌 Sprawdzam silnik…', '🔌 Checking the engine…');
    let teraz: Ustawienia = czytajUstawienia();
    let ok = true, powod = '';
    if (teraz.silnik === 'lokalny') {
      const w = await parujZKatedra();   // to samo co 🔗 — bez klikania „Sprawdź” przed każdą grą
      ok = w.ok; powod = w.tekst; teraz = w.ustawienia;
    } else if ((!czytajKlucz(teraz.silnik) || TYLKO_PRZEZ_KATEDRE.includes(teraz.silnik)) && ZE_SKARBCA.includes(teraz.silnik)) {
      // 🏛️ klucz ze Skarbca: most sprawdza dostawcę i sam dobiera model, gdy pusty albo z innego silnika
      const w = await sprawdzPolaczenie(teraz, '');
      ok = w.ok; powod = w.tekst;
      if (w.ok && w.domyslny && (!teraz.model || !(w.modele ?? []).includes(teraz.model))) { teraz = { ...teraz, model: w.domyslny }; zapiszUstawienia(teraz); }
    } else if (!teraz.model) { ok = false; powod = t('Wpisz model chmury (po „Sprawdź połączenie”).', 'Enter a cloud model (after “Test connection”).'); }
    else if (!czytajKlucz(teraz.silnik) && teraz.silnik !== 'custom') { ok = false; powod = t('Wpisz klucz API.', 'Enter an API key.'); }
    if (!ok) { start.disabled = false; wynikStartu.className = 'wynik zle'; wynikStartu.textContent = powod; return; }
    zapomnijBieg();
    if (odNowaCb.checked) for (const k of Object.keys(localStorage)) if (/^swiaty-katedry:[a-z]+:towarzysz\./.test(k)) localStorage.removeItem(k);
    const [sw, pk] = gdzie.value.split('/');
    location.href = adresGry({ swiat: sw, pokoj: pk, towarzysz: '1' });
  });
  agent.append(nowy('h3', undefined, t('🚪 Gra Towarzysza', '🚪 Companion’s game')), gdzie, odNowa, buduj, start, wynikStartu,
    nowy('p', 'podp', t('Towarzysz gra sam na własnym zapisie — Twoje odkrycia, skarby i Paszport zostają nietknięte. Widzi tylko to, co widać na ekranie (bez odpowiedzi). Pauza oddaje Ci sterowanie. Limit: 60 kroków na pokój, 250 na bieg. Na koniec biegu wpisuje się do 📜 Księgi i zostawia projekt następnego pokoju (jedno pytanie do modelu więcej).', 'The Companion plays alone on its own save — your discoveries, treasures and Passport stay untouched. It sees only what is on screen (no answers). Pause gives you control. Limit: 60 steps per room, 250 per run. At the end of the run it signs the 📜 Book and leaves a design for the next room (one more model call).')));

  const siatka = nowy('div', 'siatka-panelu');
  const lewa = nowy('div'), prawa = nowy('div');
  lewa.append(silnik, wyglad, cialo);
  prawa.append(drzewo, agent);
  siatka.append(lewa, prawa);
  scena.append(gora, siatka);
  pg.rozmiar(); pgAI.rozmiar();
  pg.ubierz(u.skorka, s);
  const naRozmiar = () => { pg.rozmiar(); pgAI.rozmiar(); };
  addEventListener('resize', naRozmiar);
  powrot.addEventListener('click', () => { removeEventListener('resize', naRozmiar); pg.zakoncz(); pgAI.zakoncz(); window.__gra.stan = 'start'; wroc(); });
}
