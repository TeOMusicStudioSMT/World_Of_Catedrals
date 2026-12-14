/**
 * 💬 Dialogi świata (public/swiaty/<swiat>/dialogi.json): { <id>: { kto, start, wezly: { <węzeł>: { tekst, opcje: [{ tekst, dalej }] } } } }.
 * `dalej: null` kończy rozmowę. Brakujący dialog albo węzeł = rozmowa urywa się z komunikatem, nie zgaduje.
 * Klawisze 1–9 wybierają opcję, Esc zamyka.
 */
export interface Opcja { tekst: string; dalej: string | null }
export interface Wezel { tekst: string; opcje?: Opcja[] }
export interface Dialog { kto: string; start: string; wezly: Record<string, Wezel> }
export type Dialogi = Record<string, Dialog>;

export interface OknoDialogu {
  otworz(id: string): void;
  zamknij(): void;
  otwarty(): string | null;
}

export function utworzOknoDialogu(el: HTMLElement, dialogi: Dialogi, poKoncu: () => void): OknoDialogu {
  let biezacy: string | null = null;
  let opcje: Opcja[] = [];
  const pokaz = (id: string, wezel: string) => {
    const d = dialogi[id];
    const w = d?.wezly?.[wezel];
    if (!d || !w || typeof w.tekst !== 'string') {
      el.innerHTML = '';
      const p = document.createElement('p');
      p.className = 'urwane';
      p.textContent = `Rozmowa się urwała: brak ${!d ? `dialogu „${id}”` : `węzła „${wezel}” w dialogu „${id}”`} w dialogi.json.`;
      el.append(p, przycisk('Zamknij', () => zamknij()));
      opcje = [];
      return;
    }
    opcje = Array.isArray(w.opcje) && w.opcje.length ? w.opcje : [{ tekst: 'Dalej', dalej: null }];
    el.innerHTML = '';
    const kto = document.createElement('b');
    kto.textContent = d.kto;
    const tekst = document.createElement('p');
    tekst.textContent = w.tekst;
    const lista = document.createElement('div');
    lista.className = 'opcje';
    opcje.forEach((o, i) => lista.append(przycisk(`${i + 1}. ${o.tekst}`, () => wybierz(i))));
    el.append(kto, tekst, lista);
  };
  const przycisk = (napis: string, akcja: () => void) => {
    const b = document.createElement('button');
    b.textContent = napis;
    b.addEventListener('click', akcja);
    return b;
  };
  const wybierz = (i: number) => {
    const o = opcje[i];
    if (!o || !biezacy) return;
    if (o.dalej) pokaz(biezacy, o.dalej); else zamknij();
  };
  const zamknij = () => {
    if (!biezacy) return;
    biezacy = null;
    el.hidden = true;
    poKoncu();
  };
  addEventListener('keydown', (e) => {
    if (!biezacy) return;
    if (e.key === 'Escape') { zamknij(); e.preventDefault(); return; }
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= 9) { wybierz(n - 1); e.preventDefault(); }
  });
  return {
    otworz(id) {
      biezacy = id;
      el.hidden = false;
      pokaz(id, dialogi[id]?.start ?? 'start');
    },
    zamknij,
    otwarty: () => biezacy,
  };
}
