/**
 * 🛒 Mini-Sklep Pokojów (lada w Mini Katedrze, Opcja B) — karta `karta.wlasna`. Rozlicza MOST tej Katedry
 * (`/api/sklep-pokojow`, Straż: tylko maszyna Suwerena): katalog u Katedry-wydawcy, zakup = dwa przelewy GRV
 * (prowizja wydawcy + cena twórcy), pokój przychodzi jako manifest zgodny z kartą podpisaną przez twórcę.
 * Tu tylko DOM i rozmowa z mostem. Kupiony pokój ląduje w „Moich pokojach” z metką twórcy (`od`).
 */
import { t } from '../jezyk.ts';
import type { ManifestPokoju, Akcja } from './manifest.ts';
import { mojePokoje, zapiszMojPokoj } from './udostepnianie.ts';
import { sprawdzPokojGracza } from './generator.ts';

export interface KartaPokoju {
  id: string; autor: string; wydawca: string; nazwa: string; opis: string; mechaniki: string[]; jezyk: 'pl' | 'en';
  cena: number; prowizja: number; czas: string; zgloszenie?: { stan: string; blad?: string } | null; kupiono?: string;
}
interface StanSklepu { nick: string | null; wydawca: string; prowizjaProc: number; moje: KartaPokoju[]; kupione: KartaPokoju[] }

/** Mechaniki pokoju z jego akcji (każdy pokój — z Kreatora i ręczny) — to widać na karcie w katalogu. */
const MECHANIKI_AKCJI: Partial<Record<Akcja['rodzaj'], [string, string]>> = {
  zagadka: ['🧩 zagadka', '🧩 riddle'], pokretlo: ['🎛️ pokrętła', '🎛️ dials'], kurs: ['🧭 kurs', '🧭 course'],
  receptura: ['⚗️ receptura', '⚗️ recipe'], znicz: ['🕯️ znicze', '🕯️ candles'], wskazowka: ['📜 wskazówki', '📜 clues'],
};
export function mechanikiPokoju(m: ManifestPokoju): string[] {
  const r = new Set<string>();
  for (const o of m.obiekty) { const n = o.akcja && MECHANIKI_AKCJI[o.akcja.rodzaj]; if (n) r.add(t(n[0], n[1])); }
  if (m.skarby?.length) r.add(t(`💎 skarby: ${m.skarby.length}`, `💎 treasures: ${m.skarby.length}`));
  return [...r].slice(0, 12);
}
/** Co zapłaci kupujący (Katedra-wydawca nie płaci prowizji sama sobie). */
export const doZaplaty = (k: Pick<KartaPokoju, 'cena' | 'prowizja' | 'wydawca'>, ja: string | null) => k.cena + (ja === k.wydawca ? 0 : k.prowizja);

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
async function most<T>(sciezka: string, cialo?: unknown, metoda?: string): Promise<{ status: number; d: T & { error?: string } }> {
  const r = await fetch(`/api/sklep-pokojow${sciezka}`, { method: metoda ?? (cialo ? 'POST' : 'GET'), headers: { 'content-type': 'application/json' }, body: cialo ? JSON.stringify(cialo) : undefined });
  let d: T & { error?: string };
  try { d = await r.json(); } catch { d = { error: `HTTP ${r.status}` } as T & { error?: string }; }
  return { status: r.status, d };
}

export interface OpcjeSklepu { graj(m: ManifestPokoju): void }

export function kartaSklepu(el: HTMLElement, _zamknij: () => void, o: OpcjeSklepu) {
  el.append(nowy('b', undefined, t('🛒 Mini-Sklep Pokojów', '🛒 Room Mini-Shop')), nowy('p', undefined,
    t('Pokoje twórców z Katedr OtakOS za GRV. Płacisz cenę twórcy i prowizję wydawcy — dwa podpisane przelewy między Katedrami. Darmowe linki pokojów dalej działają.', 'Rooms by creators from OtakOS Cathedrals, for GRV. You pay the creator’s price and the publisher’s fee — two signed transfers between Cathedrals. Free room links still work.')));
  const wynik = nowy('p', 'wynik');
  const zakladki = nowy('div', 'rzad');
  const tresc = nowy('div', 'lista-pokojow');
  el.append(zakladki, wynik, tresc);
  let stan: StanSklepu | null = null;
  const pisz = (tekst: string, zle = false) => { wynik.className = zle ? 'wynik zle' : 'wynik'; wynik.textContent = tekst; };

  const wczytajStan = async () => {
    const { status, d } = await most<StanSklepu>('');
    if (status === 403 || status === 401) throw new Error(t('Sklep działa tylko w Twojej Katedrze, przy jej komputerze — zakupy GRV wydaje Suweren.', 'The shop works only in your own Cathedral, at its computer — GRV purchases are the Sovereign’s.'));
    if (status !== 200) throw new Error(d.error ?? `HTTP ${status}`);
    stan = d;
    if (!d.nick) pisz(t('⚠ Ta Katedra nie ma nicka wizytówki — bez niego nie podpisze ani zakupu, ani oferty.', '⚠ This Cathedral has no card nick — without it, it cannot sign a purchase or an offer.'), true);
  };

  // ── katalog ──
  const pokazKatalog = async (komunikat?: string) => {
    tresc.innerHTML = '';
    tresc.append(nowy('b', undefined, t('📚 Katalog Katedr', '📚 Cathedrals’ catalogue')));
    pisz('…');
    const { status, d } = await most<{ wydawca: string; prowizjaProc: number | null; pokoje: KartaPokoju[] }>('/katalog');
    if (status !== 200) { pisz(t(`Katalog niedostępny: ${d.error ?? status}`, `Catalogue unavailable: ${d.error ?? status}`), true); return; }
    pisz(komunikat ?? t(`Wydawca: ${d.wydawca} · prowizja ${d.prowizjaProc ?? '?'}% · pokojów: ${d.pokoje.length}`, `Publisher: ${d.wydawca} · fee ${d.prowizjaProc ?? '?'}% · rooms: ${d.pokoje.length}`));
    if (!d.pokoje.length) tresc.append(nowy('p', 'podp', t('Katalog jest jeszcze pusty — wystaw pierwszy pokój.', 'The catalogue is still empty — list the first room.')));
    const kupione = new Set(stan?.kupione.map((k) => k.id));
    for (const k of d.pokoje) {
      const r = nowy('div', 'pokoj-sklepu');
      r.append(nowy('b', undefined, `${k.nazwa}`), nowy('span', 'podp', t(` · 🏛️ ${k.autor}`, ` · 🏛️ ${k.autor}`)));
      if (k.opis) r.append(nowy('p', 'podp', k.opis));
      if (k.mechaniki.length) r.append(nowy('p', 'podp', k.mechaniki.join(' · ')));
      const ja = stan?.nick ?? null;
      const suma = doZaplaty(k, ja);
      if (k.autor === ja) r.append(nowy('p', 'podp', t('✍️ Twój pokój', '✍️ Your room')));
      else if (kupione.has(k.id)) r.append(przycisk(t('✅ Kupiony — do Moich pokojów i ▶', '✅ Bought — to My rooms and ▶'), () => void odbierzZapisany(k.id), 'drugi'));
      else {
        const cenaTekst = k.cena === 0 ? t('za darmo', 'free') : t(`${k.cena} GRV + prowizja ${ja === k.wydawca ? 0 : k.prowizja} = ${suma} GRV`, `${k.cena} GRV + fee ${ja === k.wydawca ? 0 : k.prowizja} = ${suma} GRV`);
        r.append(przycisk(k.cena === 0 ? t('🎁 Weź (za darmo)', '🎁 Take (free)') : t(`💳 Kup · ${cenaTekst}`, `💳 Buy · ${cenaTekst}`), () => void kup(k, suma)));
      }
      tresc.append(r);
    }
  };

  const doMoich = (m: ManifestPokoju, autor: string) => {
    const w = sprawdzPokojGracza(m);
    if (!w.ok) { pisz(t(`Kupiony pokój nie przechodzi sprawdzianów gry: ${w.bledy.slice(0, 3).join(' · ')}`, `The bought room fails the game’s checks: ${w.bledy.slice(0, 3).join(' · ')}`), true); return null; }
    const z = zapiszMojPokoj(w.manifest, autor);
    pisz(z.komunikat, !z.ok);
    return z.ok ? w.manifest : null;
  };
  const graj = (m: ManifestPokoju | null) => { if (m) tresc.prepend(przycisk(t(`▶ Zagraj „${m.nazwa}”`, `▶ Play “${m.nazwa}”`), () => o.graj(m))); };

  /** Zakup przeszedł: do Moich pokojów, katalog od nowa (już „✅ Kupiony”), ▶ na górze. */
  async function poZakupie(manifest: ManifestPokoju, autor: string) {
    const m = doMoich(manifest, autor);
    const tekst = wynik.textContent ?? '';
    await wczytajStan().catch(() => {});
    await pokazKatalog(m ? tekst : undefined);
    graj(m);
  }
  async function kup(k: KartaPokoju, suma: number) {
    if (k.cena > 0 && !confirm(t(`Kupić „${k.nazwa}” od Katedry „${k.autor}”?\n\nCena twórcy: ${k.cena} GRV\nProwizja wydawcy „${k.wydawca}”: ${suma - k.cena} GRV\nRazem z Twojej księgi: ${suma} GRV\n\nTo dwa podpisane przelewy między Katedrami — po potwierdzeniu nie da się ich cofnąć z gry.`, `Buy “${k.nazwa}” from Cathedral “${k.autor}”?\n\nCreator’s price: ${k.cena} GRV\nPublisher “${k.wydawca}” fee: ${suma - k.cena} GRV\nTotal from your ledger: ${suma} GRV\n\nThese are two signed transfers between Cathedrals — once confirmed, they cannot be undone from the game.`))) return;
    pisz(t('💳 Płacę i odbieram pokój…', '💳 Paying and collecting the room…'));
    const { status, d } = await most<{ stan?: string; krok?: string; blad?: string; manifest?: ManifestPokoju; juz?: boolean }>('/kup', { id: k.id, cena: k.cena, prowizja: k.prowizja });
    if (status === 200 && d.manifest) { await poZakupie(d.manifest, k.autor); return; }
    if (status === 202) {
      pisz(`${d.krok === 'odbior' ? '⏳' : '⚠'} ${d.blad ?? d.stan}`, true);
      if (d.krok === 'odbior') tresc.prepend(przycisk(t('↻ Ponów odbiór pokoju', '↻ Retry collecting the room'), () => void ponowOdbior(k)));
      return;
    }
    pisz(t(`Nie kupiłem: ${d.error ?? status}`, `Not bought: ${d.error ?? status}`), true);
  }
  async function ponowOdbior(k: KartaPokoju) {
    pisz('…');
    const { status, d } = await most<{ blad?: string; manifest?: ManifestPokoju }>(`/kup/${k.id}/odbior`, {});
    if (status === 200 && d.manifest) await poZakupie(d.manifest, k.autor);
    else pisz(d.blad ?? d.error ?? `HTTP ${status}`, true);
  }
  async function odbierzZapisany(id: string) {
    const { status, d } = await most<{ manifest?: ManifestPokoju; karta?: KartaPokoju }>(`/kupione/${id}`);
    if (status === 200 && d.manifest && d.karta) graj(doMoich(d.manifest, d.karta.autor));
    else pisz(d.error ?? `HTTP ${status}`, true);
  }

  // ── wystaw ──
  const pokazWystaw = () => {
    tresc.innerHTML = '';
    tresc.append(nowy('b', undefined, t('🏷️ Wystaw swój pokój', '🏷️ List your room')));
    const wlasne = mojePokoje().filter((x) => !x.od);   // kupionych nie odsprzedajemy
    if (!wlasne.length) { tresc.append(nowy('p', 'podp', t('Nie masz własnych pokojów — stwórz pokój przy Stole Kreatora.', 'You have no rooms of your own — create one at the Creator’s table.'))); return; }
    const wybor = nowy('select');
    for (const { manifest: m } of wlasne) wybor.append(new Option(m.nazwa, m.id));
    const cena = nowy('input');
    cena.type = 'number'; cena.min = '0'; cena.max = '100000'; cena.step = '1'; cena.value = '33';
    const opis = nowy('textarea');
    opis.rows = 2; opis.maxLength = 400;
    opis.placeholder = t('Krótki opis dla kupujących (bez zdradzania rozwiązań)', 'A short description for buyers (no spoilers)');
    const podp = nowy('p', 'podp');
    const odswiezPodp = () => {
      const c = Math.max(0, Math.round(Number(cena.value) || 0)), p = stan?.prowizjaProc ?? 10;
      const prow = stan?.nick === stan?.wydawca || c === 0 ? 0 : Math.max(1, Math.round((c * p) / 100));
      podp.textContent = t(`Kupujący zapłaci ${c} GRV Tobie + ${prow} GRV prowizji wydawcy „${stan?.wydawca ?? '?'}”. W katalogu widać tylko kartę — sam pokój dostaje kupujący.`, `The buyer pays you ${c} GRV + ${prow} GRV fee to publisher “${stan?.wydawca ?? '?'}”. The catalogue shows only the card — the room itself goes to the buyer.`);
    };
    cena.addEventListener('input', odswiezPodp);
    odswiezPodp();
    tresc.append(wybor, nowy('span', 'podp', t(' cena GRV: ', ' price GRV: ')), cena, opis, podp, przycisk(t('🏷️ Wystaw w katalogu', '🏷️ List in the catalogue'), async () => {
      const m = wlasne.find((x) => x.manifest.id === wybor.value)?.manifest;
      if (!m) return;
      pisz('…');
      const { status, d } = await most<{ karta?: KartaPokoju; zgloszenie?: { stan: string; blad?: string } }>('/wystaw', { manifest: m, cena: Math.round(Number(cena.value) || 0), opis: opis.value, mechaniki: mechanikiPokoju(m), jezyk: t('pl', 'en') });
      if (status !== 200) { pisz(t(`Nie wystawiłem: ${d.error ?? status}`, `Not listed: ${d.error ?? status}`), true); return; }
      const z = d.zgloszenie;
      pisz(z?.stan === 'w-katalogu' ? t(`🏷️ „${m.nazwa}” jest w katalogu.`, `🏷️ “${m.nazwa}” is in the catalogue.`) : t(`🏷️ Wystawione u Ciebie, ale wydawca jeszcze nie przyjął: ${z?.blad ?? z?.stan}`, `🏷️ Listed here, but the publisher has not accepted it yet: ${z?.blad ?? z?.stan}`), z?.stan !== 'w-katalogu');
      await wczytajStan().catch(() => {});
    }));
  };

  // ── moje oferty i kupione ──
  const pokazMoje = () => {
    tresc.innerHTML = '';
    const s = stan;
    tresc.append(nowy('b', undefined, t(`✍️ Moje oferty (${s?.moje.length ?? 0})`, `✍️ My offers (${s?.moje.length ?? 0})`)));
    for (const k of s?.moje ?? []) {
      const r = nowy('div', 'pokoj-gracza');
      const z = k.zgloszenie?.stan === 'w-katalogu' ? t('w katalogu', 'in catalogue') : t(`czeka: ${k.zgloszenie?.blad ?? k.zgloszenie?.stan ?? '?'}`, `waiting: ${k.zgloszenie?.blad ?? k.zgloszenie?.stan ?? '?'}`);
      r.append(nowy('span', undefined, `${k.nazwa} · ${k.cena} GRV · ${z}`));
      if (k.zgloszenie?.stan !== 'w-katalogu') r.append(przycisk('↻', async () => { const { d } = await most<{ zgloszenie?: { stan: string; blad?: string } }>(`/wystaw/${k.id}/zglos`, {}); pisz(d.zgloszenie?.blad ?? d.zgloszenie?.stan ?? d.error ?? '?', d.zgloszenie?.stan !== 'w-katalogu'); await wczytajStan().catch(() => {}); pokazMoje(); }, 'drugi'));
      r.append(przycisk('🗑️', async () => {
        if (!confirm(t(`Wycofać „${k.nazwa}” ze sklepu? Kupione kopie zostają u kupujących.`, `Withdraw “${k.nazwa}” from the shop? Bought copies stay with buyers.`))) return;
        const { status, d } = await most<{ uWydawcy?: string }>(`/wystaw/${k.id}`, undefined, 'DELETE');
        pisz(status === 200 ? t(`Wycofane (u wydawcy: ${d.uWydawcy}).`, `Withdrawn (at publisher: ${d.uWydawcy}).`) : (d.error ?? `HTTP ${status}`), status !== 200);
        await wczytajStan().catch(() => {}); pokazMoje();
      }, 'drugi'));
      tresc.append(r);
    }
    tresc.append(nowy('b', undefined, t(`🎁 Kupione (${s?.kupione.length ?? 0})`, `🎁 Bought (${s?.kupione.length ?? 0})`)));
    for (const k of s?.kupione ?? []) {
      const r = nowy('div', 'pokoj-gracza');
      r.append(nowy('span', undefined, `${k.nazwa} · 🏛️ ${k.autor}`), przycisk('▶', () => void odbierzZapisany(k.id), 'drugi'));
      tresc.append(r);
    }
  };

  zakladki.append(
    przycisk(t('📚 Katalog', '📚 Catalogue'), () => void pokazKatalog()),
    przycisk(t('🏷️ Wystaw', '🏷️ List'), pokazWystaw, 'drugi'),
    przycisk(t('✍️ Moje i kupione', '✍️ Mine & bought'), pokazMoje, 'drugi'),
  );
  pisz('…');
  wczytajStan().then(() => pokazKatalog()).catch((e: Error) => { pisz(e.message, true); zakladki.remove(); });
}
