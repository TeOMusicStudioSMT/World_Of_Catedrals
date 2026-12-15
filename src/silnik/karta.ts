/**
 * 🗝️ Karta escape roomu na ekranie (2D, nad grą): wskazówka do obejrzenia albo zagadka z polem odpowiedzi.
 * Odpowiedź porównywana `naOdpowiedz` (bez wielkich liter i polskich znaków) z listą z manifestu.
 * Esc zamyka, Enter sprawdza. Gdy karta jest otwarta, gra stoi (main.ts pyta `otwarta()`).
 */
import { naOdpowiedz, type Akcja, type CelBramy } from './manifest.ts';

type Wskazowka = Extract<Akcja, { rodzaj: 'wskazowka' }>;
type Zagadka = Extract<Akcja, { rodzaj: 'zagadka' }>;
type Kurs = Extract<Akcja, { rodzaj: 'kurs' }>;
type Receptura = Extract<Akcja, { rodzaj: 'receptura' }>;
type Brama = Extract<Akcja, { rodzaj: 'brama' }>;
export interface WynikWarzenia { dobrze: boolean; trafione: number }
export interface WynikKursu { dobrze: boolean; trafione: number }

export interface Karta {
  /** `plansza` = obraz to plansza tablicy, która już niesie tytuł i tekst: karta szersza, bez powtórzenia tekstu. */
  wskazowka(id: string, a: Wskazowka, adresObrazu: string | null, plansza?: boolean): void;
  /** `rozwiazana` = pokaż od razu rozwiązanie (`po`); `poRozwiazaniu` woła się raz, przy dobrej odpowiedzi. */
  zagadka(id: string, a: Zagadka, rozwiazana: boolean, poRozwiazaniu: () => void): void;
  /** 🧭 tarcze astrolabium: ◀ ▶ zmienia położenie, „Wyznacz kurs” sprawdza wszystkie naraz (położenia pamiętane do przeładowania). */
  kurs(id: string, a: Kurs, ustawiony: boolean, poUstawieniu: () => void): void;
  /** ⚗️ kociołek: klik składnika = wrzuć, „Warz” sprawdza całą kolejność, „Wylej” zaczyna od nowa. */
  receptura(id: string, a: Receptura, uwarzona: boolean, poUwarzeniu: () => void): void;
  /** 🌀 Brama Wymiarów: przycisk na cel; zalążek pokazuje swój tekst na karcie, resztą zajmuje się `wybierz`. */
  brama(id: string, a: Brama, paszport: string, wybierz: (c: CelBramy) => void, zapomnij: () => void): void;
  /** ✨ Ołtarz Słowa: pole na słowo, „Stwórz”; `stworz` zwraca komunikat (dobry albo z powodem odmowy). */
  slowo(id: string, slowa: Promise<string[] | null>, stworz: (s: string) => Promise<{ ok: boolean; komunikat: string }>): void;
  /** 🎲 Karta, którą buduje ktoś inny (Kreator, Udostępnij): czysta karta, `zamknij` i obsługa Esc jak przy innych. */
  wlasna(id: string, buduj: (el: HTMLElement, zamknij: () => void) => void): void;
  zamknij(): void;
  otwarta(): string | null;
  /** Dla testów: wybierz cel bramy o numerze `i` w otwartej karcie bramy. */
  wybierzCel(i: number): string | null;
  /** Dla testów: ustaw tarcze (opcjonalnie) i wyznacz kurs w otwartej karcie kursu. */
  wyznaczKurs(ustawienia?: number[]): WynikKursu | null;
  /** Dla testów: wrzuć składniki (numery, opcjonalnie od nowa) i warz w otwartej karcie kociołka. */
  warz(skladniki?: number[]): WynikWarzenia | null;
  /** Dla testów: wpisz i sprawdź odpowiedź. */
  odpowiedz(tekst: string): boolean | null;
}

export function utworzKarte(el: HTMLElement): Karta {
  let biezaca: string | null = null;
  let sprawdz: ((t: string) => boolean) | null = null;
  let wyznacz: ((u?: number[]) => WynikKursu) | null = null;
  let warzenie: ((s?: number[]) => WynikWarzenia) | null = null;
  let wyborCelu: ((i: number) => string) | null = null;
  const polozenia = new Map<string, number[]>();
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
  const otworz = (id: string) => { biezaca = id; el.innerHTML = ''; el.hidden = false; el.classList.remove('plansza'); };
  const zamknij = () => { biezaca = null; sprawdz = null; wyznacz = null; wyborCelu = null; el.hidden = true; el.innerHTML = ''; };

  addEventListener('keydown', (e) => {
    if (!biezaca) return;
    if (e.key === 'Escape') { zamknij(); e.preventDefault(); }
  });

  return {
    wskazowka(id, a, adresObrazu, plansza = false) {
      otworz(id);
      if (plansza && adresObrazu) {
        el.classList.add('plansza');
        const img = nowy('img');
        img.src = adresObrazu;
        img.alt = `${a.tytul}. ${a.tekst}`;   // czytnik ekranu dostaje całą treść planszy
        el.append(img, przycisk('Zamknij (Esc)', zamknij));
        return;
      }
      el.append(nowy('b', undefined, a.tytul || 'Wskazówka'));
      if (adresObrazu) {
        const img = nowy('img');
        img.src = adresObrazu;
        img.alt = a.tytul || 'wskazówka';
        img.addEventListener('error', () => img.replaceWith(nowy('p', 'urwane', `Obraz się nie wczytał (${a.obraz}).`)));
        el.append(img);
      }
      el.append(nowy('p', undefined, a.tekst), przycisk('Zamknij (Esc)', zamknij));
    },

    zagadka(id, a, rozwiazana, poRozwiazaniu) {
      otworz(id);
      el.append(nowy('b', undefined, '🧩 Zagadka'), nowy('p', undefined, a.pytanie));
      const wynik = nowy('p', 'wynik');
      const pokazRozwiazana = () => {
        sprawdz = null;
        formularz.remove();
        podp?.remove();
        wynik.className = 'wynik dobrze';
        wynik.textContent = `✓ ${a.po || 'Rozwiązane.'}`;
      };
      const formularz = nowy('form', 'odpowiedz');
      const pole = nowy('input');
      pole.type = 'text';
      pole.autocomplete = 'off';
      pole.maxLength = 60;
      pole.placeholder = 'Twoja odpowiedź…';
      formularz.append(pole, przycisk('Sprawdź', () => formularz.requestSubmit()));
      let prob = 0;
      sprawdz = (t) => {
        const dobra = !!naOdpowiedz(t) && a.odpowiedzi.some((o) => naOdpowiedz(o) === naOdpowiedz(t));
        if (dobra) { poRozwiazaniu(); pokazRozwiazana(); return true; }
        prob++;
        wynik.className = 'wynik zle';
        wynik.textContent = prob > 1 ? `To nie to (${prob}).` : 'To nie to.';
        pole.select();
        return false;
      };
      formularz.addEventListener('submit', (e) => { e.preventDefault(); sprawdz?.(pole.value); });
      const podp = a.podpowiedz ? przycisk('💡 Podpowiedź', () => { podp!.replaceWith(nowy('p', 'podp', `💡 ${a.podpowiedz}`)); }, 'drugi') : null;
      el.append(formularz, wynik);
      if (podp) el.append(podp);
      el.append(przycisk('Zamknij (Esc)', zamknij, 'drugi'));
      if (rozwiazana) pokazRozwiazana();
      else setTimeout(() => pole.focus(), 0);
    },

    kurs(id, a, ustawiony, poUstawieniu) {
      otworz(id);
      const n = a.tarcze.length;
      const ust = polozenia.get(id) ?? a.tarcze.map(() => 0);
      polozenia.set(id, ust);
      el.append(nowy('b', undefined, '🧭 Kurs nawigatora'), nowy('p', undefined, 'Ustaw tarcze astrolabium i wyznacz kurs.'));
      const tarcze = nowy('div', 'tarcze');
      const wartosci: HTMLElement[] = [];
      const ustaw = (i: number, p: number) => { const t = a.tarcze[i]; ust[i] = ((p % t.pozycje.length) + t.pozycje.length) % t.pozycje.length; wartosci[i].textContent = t.pozycje[ust[i]]; };
      a.tarcze.forEach((t, i) => {
        const w = nowy('div', 'tarcza');
        wartosci[i] = nowy('span', 'wartosc', t.pozycje[ust[i]]);
        w.append(nowy('span', 'nazwa', t.nazwa), przycisk('◀', () => ustaw(i, ust[i] - 1), 'drugi'), wartosci[i], przycisk('▶', () => ustaw(i, ust[i] + 1), 'drugi'));
        tarcze.append(w);
      });
      const wynik = nowy('p', 'wynik');
      const pokazUstawiony = () => {
        wyznacz = null;
        a.tarcze.forEach((t, i) => ustaw(i, t.dobra));
        tarcze.querySelectorAll('button').forEach((b) => b.remove());
        przyciskKursu.remove();
        wynik.className = 'wynik dobrze';
        wynik.textContent = `✓ ${a.po || 'Kurs wyznaczony.'}`;
      };
      wyznacz = (u) => {
        if (u) u.slice(0, n).forEach((p, i) => ustaw(i, p));
        const trafione = a.tarcze.filter((t, i) => ust[i] === t.dobra).length;
        if (trafione === n) { poUstawieniu(); pokazUstawiony(); return { dobrze: true, trafione }; }
        wynik.className = 'wynik zle';
        wynik.textContent = trafione ? `Igła drży i opada: ${trafione} z ${n} tarcz wskazuje kurs.` : 'Igła ani drgnie: żadna tarcza nie wskazuje kursu.';
        return { dobrze: false, trafione };
      };
      const przyciskKursu = przycisk('🧭 Wyznacz kurs', () => wyznacz?.());
      el.append(tarcze, przyciskKursu, wynik, przycisk('Zamknij (Esc)', zamknij, 'drugi'));
      if (ustawiony) pokazUstawiony();
    },

    receptura(id, a, uwarzona, poUwarzeniu) {
      otworz(id);
      el.append(nowy('b', undefined, '⚗️ Kociołek alchemika'), nowy('p', undefined, `Wrzucaj składniki po kolei (${a.kolejnosc.length}) i warz.`));
      const wkociole: number[] = [];
      const zawartosc = nowy('p', 'wartosc', '');
      const pokaz = () => { zawartosc.textContent = wkociole.length ? `W kociołku: ${wkociole.map((k) => a.skladniki[k]).join(' → ')}` : 'Kociołek pusty.'; };
      const polka = nowy('div', 'tarcze');
      a.skladniki.forEach((nazwa, k) => polka.append(przycisk(nazwa, () => { if (wkociole.length < a.kolejnosc.length) { wkociole.push(k); pokaz(); } }, 'drugi')));
      const wynik = nowy('p', 'wynik');
      const pokazUwarzona = () => {
        warzenie = null;
        wkociole.splice(0, wkociole.length, ...a.kolejnosc); pokaz();
        polka.remove(); przyciskWarz.remove(); przyciskWylej.remove();
        wynik.className = 'wynik dobrze';
        wynik.textContent = `✓ ${a.po || 'Eliksir uwarzony.'}`;
      };
      warzenie = (u) => {
        if (u) { wkociole.splice(0, wkociole.length, ...u.slice(0, a.kolejnosc.length)); pokaz(); }
        let trafione = 0;
        while (trafione < a.kolejnosc.length && wkociole[trafione] === a.kolejnosc[trafione]) trafione++;
        if (trafione === a.kolejnosc.length && wkociole.length === a.kolejnosc.length) { poUwarzeniu(); pokazUwarzona(); return { dobrze: true, trafione }; }
        wynik.className = 'wynik zle';
        wynik.textContent = wkociole.length < a.kolejnosc.length
          ? `Za mało składników: receptura ma ich ${a.kolejnosc.length}.`
          : trafione ? `Wywar mętnieje — ${trafione === 1 ? 'dobry był tylko pierwszy składnik' : `dobre były tylko ${trafione} pierwsze składniki`}. Wylewasz i zaczynasz od nowa.` : 'Wywar od razu mętnieje — już pierwszy składnik był zły. Wylewasz i zaczynasz od nowa.';
        if (wkociole.length >= a.kolejnosc.length) { wkociole.length = 0; pokaz(); }
        return { dobrze: false, trafione };
      };
      const przyciskWarz = przycisk('⚗️ Warz', () => warzenie?.());
      const przyciskWylej = przycisk('🫗 Wylej', () => { wkociole.length = 0; pokaz(); wynik.textContent = ''; }, 'drugi');
      pokaz();
      el.append(polka, zawartosc, przyciskWarz, przyciskWylej, wynik, przycisk('Zamknij (Esc)', zamknij, 'drugi'));
      if (uwarzona) pokazUwarzona();
    },

    brama(id, a, paszport, wybierz, zapomnij) {
      otworz(id);
      el.append(nowy('b', undefined, `🌀 ${a.tytul || 'Brama Wymiarów'}`), nowy('p', 'podp', paszport));
      const wynik = nowy('p', 'wynik');
      const cele = nowy('div', 'cele');
      wyborCelu = (i) => {
        const c = a.cele[i];
        if (!c) return 'brak';
        if ('zalazek' in c) { wynik.className = 'wynik dobrze'; wynik.textContent = c.zalazek; return 'zalazek'; }
        wybierz(c);
        return 'apka' in c ? 'apka' : 'pokoj';
      };
      a.cele.forEach((c, i) => {
        const b = przycisk(c.nazwa, () => wyborCelu?.(i), 'cel');
        if (c.opis) b.append(nowy('small', undefined, c.opis));
        cele.append(b);
      });
      const zapomnijPrzycisk = przycisk('🗑️ Zapomnij paszport', () => {
        if (!confirm('Zapomnieć wpisy Paszportu Gracza z tej gry? Odkrycia świata zostają.')) return;
        zapomnij(); zamknij();
      }, 'drugi');
      el.append(cele, wynik, przycisk('Zamknij (Esc)', zamknij, 'drugi'), zapomnijPrzycisk);
    },

    slowo(id, slowa, stworz) {
      otworz(id);
      el.append(nowy('b', undefined, '✨ Ołtarz Słowa'), nowy('p', undefined, 'Wypowiedz słowo, a ołtarz nada mu kształt.'));
      const znane = nowy('p', 'podp', 'Ołtarz nasłuchuje…');
      slowa.then((l) => { if (biezaca === id) znane.textContent = l?.length ? `Ołtarz zna słowa: ${l.join(', ')}.` : 'Ołtarz milczy: most nie podał słów.'; });
      const formularz = nowy('form', 'odpowiedz');
      const pole = nowy('input');
      pole.placeholder = 'słowo, np. kielich';
      pole.maxLength = 32;
      const guzik = nowy('button', undefined, '✨ Stwórz');
      guzik.type = 'submit';
      formularz.append(pole, guzik);
      const wynik = nowy('p', 'wynik');
      sprawdz = (t) => {
        if (!t.trim()) return false;
        guzik.disabled = true;
        wynik.className = 'wynik';
        wynik.textContent = '…';
        stworz(t).then((w) => {
          guzik.disabled = false;
          wynik.className = w.ok ? 'wynik dobrze' : 'wynik zle';
          wynik.textContent = w.komunikat;
          pole.select();
        });
        return true;
      };
      formularz.addEventListener('submit', (e) => { e.preventDefault(); sprawdz?.(pole.value); });
      el.append(znane, formularz, wynik, przycisk('Zamknij (Esc)', zamknij, 'drugi'));
      setTimeout(() => pole.focus(), 0);
    },

    wlasna(id, buduj) {
      otworz(id);
      buduj(el, zamknij);
    },

    zamknij,
    otwarta: () => biezaca,
    wybierzCel: (i) => (wyborCelu ? wyborCelu(i) : null),
    warz: (u) => (warzenie ? warzenie(u) : null),
    wyznaczKurs: (u) => (wyznacz ? wyznacz(u) : null),
    odpowiedz: (t) => (sprawdz ? sprawdz(t) : null),
  };
}
