/**
 * 🤖 Panel Katedry AI (RooM Companion, Faza 1): silnik Towarzysza, skórka z podglądem 3D, Drzewko Umiejętności.
 * Autonomiczny agent przyjdzie w Fazie 2 — tu tylko ustawienia i podgląd, gotowe pod niego.
 */
import * as THREE from 'three';
import { utworzGracza } from '../silnik/ruch.ts';
import { nalozSkorke, utworzAure, WYGLAD_SKOREK, type AuraPostaci } from '../silnik/postac.ts';
import {
  SILNIKI, OPIS_SILNIKA, SKORKI, czytajUstawienia, zapiszUstawienia, czytajKlucz, zapiszKlucz, zapomnijWszystkieKlucze,
  sprawdzPolaczenie, type Silnik, type Skorka,
} from './ustawienia.ts';
import { zbierzOdkrycia, wybierzKierunek, wolne, type StanNasiona } from './punkty.ts';
import { GALEZIE, PIEN, aura, etapPnia, poziomGalezi, rysujDrzewko } from './drzewko.ts';

const nowy = <K extends keyof HTMLElementTagNameMap>(tag: K, klasa?: string, tekst?: string) => {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== undefined) e.textContent = tekst;
  return e;
};

/** Mały podgląd postaci: obraca się, nosi skórkę i aurę. Zwraca funkcje do odświeżenia i sprzątnięcia. */
function podglad(plotno: HTMLCanvasElement) {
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
  const zegar = new THREE.Clock();
  const rozmiar = () => { const w = plotno.clientWidth || 220; renderer.setSize(w, w, false); };
  rozmiar();
  const petla = () => {
    ramka = requestAnimationFrame(petla);
    const t = zegar.getElapsedTime();
    gracz.grupa.rotation.y = t * 0.6;
    a?.aktualizuj(t);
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
    zakoncz() { cancelAnimationFrame(ramka); a?.usun(); renderer.dispose(); },
  };
}

export function otworzPanel(scena: HTMLElement, wroc: () => void) {
  scena.innerHTML = '';
  scena.className = 'scena-startu panel-ai';
  window.__gra.stan = 'panel-ai';
  let u = czytajUstawienia();
  let s = zbierzOdkrycia();

  const gora = nowy('header', 'gora-panelu');
  const powrot = nowy('button', 'drugi', '← Menu');
  powrot.type = 'button';
  gora.append(powrot, nowy('h2', undefined, '🤖 Katedra AI — Twój Towarzysz'));

  // ── silnik ──
  const silnik = nowy('section', 'karta-panelu');
  silnik.append(nowy('h3', undefined, '🧠 Silnik'));
  const wybor = nowy('select');
  for (const x of SILNIKI) wybor.append(new Option(OPIS_SILNIKA[x], x));
  wybor.value = u.silnik;
  const adres = nowy('input');
  adres.type = 'url';
  adres.placeholder = 'https://twoj-serwer/v1';
  adres.value = u.adres;
  const klucz = nowy('input');
  klucz.type = 'password';
  klucz.autocomplete = 'off';
  klucz.placeholder = 'Klucz API';
  klucz.spellcheck = false;
  const zapamietaj = nowy('label', 'zapamietaj');
  const zapCb = nowy('input');
  zapCb.type = 'checkbox';
  zapCb.checked = u.zapamietajKlucz;
  zapamietaj.append(zapCb, ' Zapamiętaj klucz na tym urządzeniu');
  const ostrzezenie = nowy('p', 'podp', 'Bez zaznaczenia klucz znika po zamknięciu karty. Zapamiętany leży w przeglądarce i może go przeczytać każda apka Huba (ten sam adres mostu). Klucz wysyłamy tylko do wybranego dostawcy — przy „Sprawdź połączenie”.');
  const model = nowy('input');
  model.placeholder = 'Model (opcjonalnie — wybierz po sprawdzeniu)';
  model.value = u.model;
  model.setAttribute('list', 'modele-ai');
  const lista = nowy('datalist');
  lista.id = 'modele-ai';
  const sprawdz = nowy('button', undefined, '🔌 Sprawdź połączenie');
  sprawdz.type = 'button';
  const zapomnij = nowy('button', 'drugi', '🗑️ Zapomnij klucze');
  zapomnij.type = 'button';
  const wynik = nowy('p', 'wynik');
  const pokazPola = () => {
    const chmura = u.silnik !== 'lokalny';
    adres.hidden = u.silnik !== 'custom';
    klucz.hidden = zapamietaj.hidden = ostrzezenie.hidden = !chmura;
    klucz.value = czytajKlucz(u.silnik);
    klucz.placeholder = u.silnik === 'custom' ? 'Klucz API (jeśli serwer go wymaga)' : 'Klucz API';
  };
  const zapiszU = () => { zapiszUstawienia(u); };
  wybor.addEventListener('change', () => { u = { ...u, silnik: wybor.value as Silnik }; zapiszU(); pokazPola(); wynik.textContent = ''; lista.innerHTML = ''; });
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
  });
  zapomnij.addEventListener('click', () => { zapomnijWszystkieKlucze(); klucz.value = ''; wynik.className = 'wynik'; wynik.textContent = 'Klucze zapomniane.'; });
  const rzad = nowy('div', 'rzad');
  rzad.append(sprawdz, zapomnij);
  silnik.append(wybor, adres, klucz, zapamietaj, ostrzezenie, model, lista, rzad, wynik);
  pokazPola();

  // ── skórka + podgląd ──
  const wyglad = nowy('section', 'karta-panelu');
  wyglad.append(nowy('h3', undefined, '🎨 Postać'));
  const plotno = nowy('canvas', 'podglad-postaci');
  const skorki = nowy('div', 'skorki');
  const pg = podglad(plotno);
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
  wyglad.append(plotno, skorki, nowy('p', 'podp', 'Skórkę i aurę nosi też postać w zwykłej grze.'));

  // ── drzewko ──
  const drzewo = nowy('section', 'karta-panelu karta-drzewka');
  drzewo.append(nowy('h3', undefined, '🌳 Drzewko Umiejętności'));
  const stan = nowy('p', 'stan-drzewka');
  const miejsce = nowy('div', 'miejsce-drzewka');
  const opis = nowy('p', 'podp');
  const rysuj = () => {
    const pkt = s.ksiega.length, etap = etapPnia(pkt);
    stan.textContent = `🌱 ${PIEN[etap].nazwa} · ${pkt} ${pkt === 1 ? 'odkrycie' : 'odkryć'}` + (wolne(s) ? ` · ${wolne(s)} pkt czeka na kierunek` : '');
    miejsce.innerHTML = '';
    miejsce.append(rysujDrzewko(pkt, s.kierunek, s.rozdane, (g) => { s = wybierzKierunek(s.kierunek === g ? null : g); rysuj(); pg.ubierz(u.skorka, s); }));
    const g = GALEZIE.find((x) => x.id === s.kierunek);
    opis.textContent = etap < 2
      ? `${PIEN[etap].opis} Pień wyrośnie po ${PIEN[2].prog} odkryciach — wtedy punkty pójdą w gałąź.`
      : g ? `Kierunek: ${g.emoji} ${g.nazwa} (${poziomGalezi(g, s.rozdane[g.id])}/${g.umiejetnosci.length}). Nowe odkrycia rosną w tę gałąź. Kliknij ją jeszcze raz, by odwołać kierunek.`
        : 'Kliknij gałąź, by wskazać Towarzyszowi kierunek wzrostu. Punkty z odkryć zaczną w nią rosnąć.';
  };
  rysuj();
  drzewo.append(stan, miejsce, opis);

  // ── faza 2 ──
  const agent = nowy('section', 'karta-panelu');
  const start = nowy('button', undefined, '▶ Towarzysz wchodzi do pokoju');
  start.type = 'button';
  start.disabled = true;
  agent.append(nowy('h3', undefined, '🚪 Gra Towarzysza'), start, nowy('p', 'podp', 'Faza 2: autonomiczny agent przejdzie pokoje sam, a Ty będziesz patrzeć. Na razie Towarzysz rośnie z Twoich odkryć.'));

  const siatka = nowy('div', 'siatka-panelu');
  const lewa = nowy('div'), prawa = nowy('div');
  lewa.append(silnik, wyglad);
  prawa.append(drzewo, agent);
  siatka.append(lewa, prawa);
  scena.append(gora, siatka);
  pg.rozmiar();
  pg.ubierz(u.skorka, s);
  const naRozmiar = () => pg.rozmiar();
  addEventListener('resize', naRozmiar);
  powrot.addEventListener('click', () => { removeEventListener('resize', naRozmiar); pg.zakoncz(); window.__gra.stan = 'start'; wroc(); });
}
