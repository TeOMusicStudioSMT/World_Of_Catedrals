/**
 * 🎲 Karty Kreatora Pokojów (stół w Mini Katedrze) i „📤 Udostępnij” (w pokoju gracza). Logika: generator.ts
 * (składanie i sprawdziany) i udostepnianie.ts (zapis, link, kod, plik). Tu tylko DOM w karcie (`karta.wlasna`).
 */
import type { ManifestPokoju } from './manifest.ts';
import { generujPokoj, losoweZamowienie, ID_MOTYWOW, MOTYWY, MECHANIKI, OPIS_MECHANIK, type Mechanika, type IdMotywu } from './generator.ts';
import { mojePokoje, zapiszMojPokoj, usunMojPokoj, wczytajPokoj, linkPokoju, kodZPokoju, pobierzJson, znajdzMojPokoj } from './udostepnianie.ts';

const nowy = <K extends keyof HTMLElementTagNameMap>(tag: K, klasa?: string, tekst?: string) => {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== undefined) e.textContent = tekst;
  return e;
};
const przycisk = (napis: string, akcja: () => void, klasa?: string) => {
  const b = nowy('button', klasa, napis);
  b.type = 'button';
  b.addEventListener('click', akcja);
  return b;
};
const opisMechanik = (m: ManifestPokoju) => {
  const kod = kodZPokoju(m);
  const mech = kod?.split('.')[2]?.split('+') ?? [];
  return mech.map((x) => OPIS_MECHANIK[x as Mechanika] ? `${OPIS_MECHANIK[x as Mechanika].emoji} ${OPIS_MECHANIK[x as Mechanika].nazwa}` : x).join(' · ');
};

export interface OpcjeKreatora {
  /** Przejście do pokoju gracza (ten sam adres gry, pokój w części #p=). */
  graj(m: ManifestPokoju): void;
  /** Otwiera kartę udostępniania tego pokoju. */
  udostepnij(m: ManifestPokoju): void;
}

export function kartaKreatora(el: HTMLElement, zamknij: () => void, o: OpcjeKreatora) {
  el.append(nowy('b', undefined, '🎲 Kreator Pokojów'), nowy('p', undefined,
    'Wybierz wygląd i 1–2 zagadki. Każdy pokój przechodzi walidator, łańcuch zagadek i sprawdzian dojścia — da się go przejść, zanim go zobaczysz.'));

  // ── wybór ──
  const motyw = nowy('select');
  motyw.append(new Option('🎲 Losowy wygląd', ''));
  for (const id of ID_MOTYWOW) motyw.append(new Option(`${MOTYWY[id].emoji} ${MOTYWY[id].nazwa}`, id));
  const mechaniki = nowy('div', 'mechaniki');
  const pola: HTMLInputElement[] = [];
  for (const m of MECHANIKI) {
    const l = nowy('label');
    const c = nowy('input');
    c.type = 'checkbox';
    c.value = m;
    c.addEventListener('change', () => { const ile = pola.filter((p) => p.checked).length; for (const p of pola) p.disabled = !p.checked && ile >= 2; });
    pola.push(c);
    l.append(c, ` ${OPIS_MECHANIK[m].emoji} ${OPIS_MECHANIK[m].nazwa}`);
    mechaniki.append(l);
  }
  const podp = nowy('p', 'podp', 'Bez zaznaczenia — zagadki wylosuję. Druga zagadka otwiera się dopiero po pierwszej.');
  const wynik = nowy('div', 'wynik-kreatora');
  const stworz = () => {
    const los = losoweZamowienie();
    const wybrane = pola.filter((p) => p.checked).map((p) => p.value as Mechanika);
    const z = { motyw: (motyw.value || los.motyw) as IdMotywu, mechaniki: wybrane.length ? wybrane : los.mechaniki, ziarno: los.ziarno };
    const w = generujPokoj(z);
    wynik.innerHTML = '';
    if (!w.ok) { wynik.append(nowy('p', 'zle', `Nie udało się: ${w.bledy.join(' · ')}`)); return; }
    const m = w.manifest;
    wynik.append(
      nowy('p', 'dobrze', `✨ ${MOTYWY[z.motyw].emoji} ${m.nazwa}\n${opisMechanik(m)}\n✓ walidator · ✓ łańcuch zagadek · ✓ dojście (próba ${w.proby})`),
      nowy('p', 'podp', `Kod: ${w.kod}`),
      przycisk('▶ Zagraj teraz', () => o.graj(m)),
      przycisk('💾 Zapisz', () => { const r = zapiszMojPokoj(m); wynik.append(nowy('p', r.ok ? 'dobrze' : 'zle', r.komunikat)); odswiezListe(); }, 'drugi'),
      przycisk('📤 Udostępnij', () => o.udostepnij(m), 'drugi'),
    );
  };
  const rzad = nowy('div', 'rzad');
  rzad.append(przycisk('✨ Stwórz pokój', stworz));

  // ── moje pokoje ──
  const lista = nowy('div', 'lista-pokojow');
  const odswiezListe = () => {
    lista.innerHTML = '';
    const l = mojePokoje();
    lista.append(nowy('b', undefined, `🗂️ Moje pokoje (${l.length})`));
    if (!l.length) lista.append(nowy('p', 'podp', 'Jeszcze żadnego — stwórz i zapisz pierwszy.'));
    for (const { manifest: m } of l) {
      const r = nowy('div', 'pokoj-gracza');
      r.append(nowy('span', undefined, m.nazwa), przycisk('▶', () => o.graj(m), 'drugi'), przycisk('📤', () => o.udostepnij(m), 'drugi'),
        przycisk('🗑️', () => { if (confirm(`Usunąć „${m.nazwa}” z Twoich pokojów?`)) { usunMojPokoj(m.id); odswiezListe(); } }, 'drugi'));
      lista.append(r);
    }
  };
  odswiezListe();

  // ── otwórz z linku / kodu / pliku ──
  const wczytaj = nowy('div', 'wczytaj');
  const pole = nowy('textarea');
  pole.rows = 2;
  pole.placeholder = 'Wklej link pokoju, kod (g1.…) albo treść pliku .json';
  const plik = nowy('input');
  plik.type = 'file';
  plik.accept = '.json,application/json';
  const wynikWczytania = nowy('p', 'wynik');
  const otworz = async (tekst: string) => {
    wynikWczytania.className = 'wynik';
    wynikWczytania.textContent = '…';
    const w = await wczytajPokoj(tekst);
    if (!w.ok) { wynikWczytania.className = 'wynik zle'; wynikWczytania.textContent = `Nie otworzę: ${w.bledy.slice(0, 4).join(' · ')}`; return; }
    o.graj(w.manifest);
  };
  plik.addEventListener('change', async () => {
    const f = plik.files?.[0];
    if (!f) return;
    if (f.size > 300_000) { wynikWczytania.className = 'wynik zle'; wynikWczytania.textContent = 'Plik jest za duży jak na pokój.'; return; }
    await otworz(await f.text());
  });
  wczytaj.append(nowy('b', undefined, '📥 Otwórz pokój z linku, kodu albo pliku'), pole, przycisk('Otwórz', () => otworz(pole.value)), plik, wynikWczytania);

  el.append(motyw, mechaniki, podp, rzad, wynik, lista, wczytaj, przycisk('Zamknij (Esc)', zamknij, 'drugi'));
}

export function kartaUdostepnij(el: HTMLElement, zamknij: () => void, m: ManifestPokoju) {
  el.append(nowy('b', undefined, `📤 Udostępnij: ${m.nazwa}`));
  const lokalny = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  el.append(nowy('p', 'podp', lokalny
    ? 'Grasz pod adresem tego komputera — link otworzy się tylko tutaj. Innym daj kod albo plik .json, a otworzą go w Kreatorze w Mini Katedrze.'
    : 'Link otwiera ten pokój w przeglądarce każdego, kto ma dostęp do tej gry. Pokój leci w samym linku — nic nie trafia na serwer.'));
  const wynik = nowy('p', 'wynik');
  const kopiuj = async (co: string, tekst: string) => {
    try { await navigator.clipboard.writeText(tekst); wynik.className = 'wynik dobrze'; wynik.textContent = `📋 Skopiowano ${co}.`; }
    catch { wynik.className = 'wynik zle'; wynik.textContent = 'Przeglądarka nie pozwoliła skopiować — zaznacz pole i skopiuj ręcznie.'; }
  };
  const poleLinku = nowy('input');
  poleLinku.readOnly = true;
  poleLinku.value = '…';
  const baza = `${location.origin}${location.pathname}`;
  void linkPokoju(m, baza).then((l) => { poleLinku.value = l; });
  el.append(poleLinku, przycisk('📋 Kopiuj link', () => kopiuj('link', poleLinku.value)));
  const kod = kodZPokoju(m);
  if (kod) {
    const poleKodu = nowy('input');
    poleKodu.readOnly = true;
    poleKodu.value = kod;
    el.append(nowy('p', 'podp', 'Krótki kod (odtwarza pokój z ziarna w tej samej wersji generatora):'), poleKodu, przycisk('📋 Kopiuj kod', () => kopiuj('kod', kod)));
  }
  el.append(nowy('p'), przycisk('⬇️ Pobierz plik .json', () => pobierzJson(m), 'drugi'));
  if (!znajdzMojPokoj(m.id)) el.append(przycisk('💾 Zapisz w moich pokojach', () => { const r = zapiszMojPokoj(m); wynik.className = r.ok ? 'wynik dobrze' : 'wynik zle'; wynik.textContent = r.komunikat; }, 'drugi'));
  el.append(wynik, przycisk('Zamknij (Esc)', zamknij, 'drugi'));
}
