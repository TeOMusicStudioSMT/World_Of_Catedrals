/**
 * 🗝️ Karta escape roomu na ekranie (2D, nad grą): wskazówka do obejrzenia albo zagadka z polem odpowiedzi.
 * Odpowiedź porównywana `naOdpowiedz` (bez wielkich liter i polskich znaków) z listą z manifestu.
 * Esc zamyka, Enter sprawdza. Gdy karta jest otwarta, gra stoi (main.ts pyta `otwarta()`).
 */
import { naOdpowiedz, type Akcja } from './manifest.ts';

type Wskazowka = Extract<Akcja, { rodzaj: 'wskazowka' }>;
type Zagadka = Extract<Akcja, { rodzaj: 'zagadka' }>;

export interface Karta {
  /** `plansza` = obraz to plansza tablicy, która już niesie tytuł i tekst: karta szersza, bez powtórzenia tekstu. */
  wskazowka(id: string, a: Wskazowka, adresObrazu: string | null, plansza?: boolean): void;
  /** `rozwiazana` = pokaż od razu rozwiązanie (`po`); `poRozwiazaniu` woła się raz, przy dobrej odpowiedzi. */
  zagadka(id: string, a: Zagadka, rozwiazana: boolean, poRozwiazaniu: () => void): void;
  zamknij(): void;
  otwarta(): string | null;
  /** Dla testów: wpisz i sprawdź odpowiedź. */
  odpowiedz(tekst: string): boolean | null;
}

export function utworzKarte(el: HTMLElement): Karta {
  let biezaca: string | null = null;
  let sprawdz: ((t: string) => boolean) | null = null;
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
  const zamknij = () => { biezaca = null; sprawdz = null; el.hidden = true; el.innerHTML = ''; };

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

    zamknij,
    otwarta: () => biezaca,
    odpowiedz: (t) => (sprawdz ? sprawdz(t) : null),
  };
}
