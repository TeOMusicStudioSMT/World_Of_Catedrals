/**
 * 📜 Karta „Księga Projektów AI” (przy Stole Kreatora w Mini Katedrze): wpisy Towarzyszy z końca biegów
 * i ich projekty pokojów. Projekt czeka → 👁 Podgląd (ten sam generator, pokój gracza, nic nie zapisuje),
 * 🔨 Zbuduj (generator gry → manifest → most stawia go w świecie `projekty-ai`), ✕ Odrzuć.
 * Zbudowany → ▶ Zagraj albo 🤖 Puść Towarzysza (nowy bieg od tego pokoju). Dane leżą w Moście (`/api/swiaty-katedry/ksiega`).
 */
import { t } from '../jezyk.ts';
import { MOST } from '../silnik/adresy.ts';
import { generujPokoj, MOTYWY, OPIS_MECHANIK, type IdMotywu, type Mechanika } from '../silnik/generator.ts';
import type { ManifestPokoju } from '../silnik/manifest.ts';
import { adresGry } from '../start/ekranStartowy.ts';
import { SWIAT_PROJEKTOW, zapiszZbudowany, zbudujZBlueprintu } from './ksiegaAI.ts';
import { zapomnijBieg } from './ogladanie.ts';

export interface WpisZKsiegi { id: string; czas: string; model: string; kroki: number; odkrycia: number; koniec: string; pokoje: string[]; wrazenia: string; najciekawsze: string; najtrudniejsze: string; projekt: string | null; uwagaBlueprintu: string | null }
export interface ProjektZKsiegi { id: string; czas: string; tytul: string; opis: string; motyw: IdMotywu; mechaniki: Mechanika[]; ziarno: number; kod: string; model: string; stan: 'czeka' | 'zbudowany' | 'odrzucony'; pokoj: string | null }

const nowy = <K extends keyof HTMLElementTagNameMap>(tag: K, klasa?: string, tekst?: string) => { const e = document.createElement(tag); if (klasa) e.className = klasa; if (tekst !== undefined) e.textContent = tekst; return e; };
const przycisk = (napis: string, akcja: () => void, klasa?: string) => { const b = nowy('button', klasa, napis); b.type = 'button'; b.addEventListener('click', akcja); return b; };
const data = (iso: string) => { try { return new Date(iso).toLocaleString(t('pl-PL', 'en-GB'), { dateStyle: 'medium', timeStyle: 'short' }); } catch { return iso; } };

export async function czytajKsiege(): Promise<{ wpisy: WpisZKsiegi[]; projekty: ProjektZKsiegi[] }> {
  const r = await fetch(`${MOST}/api/swiaty-katedry/ksiega`);
  const j = await r.json().catch(() => ({})) as { success?: boolean; message?: string; wpisy?: WpisZKsiegi[]; projekty?: ProjektZKsiegi[] };
  if (r.status === 404 && !j.message) throw new Error(t('most nie zna jeszcze Księgi — zrestartuj most', 'the bridge does not know the Book yet — restart it'));
  if (!r.ok || !j.success) throw new Error(j.message ?? `HTTP ${r.status}`);
  return { wpisy: j.wpisy ?? [], projekty: j.projekty ?? [] };
}

export function kartaKsiegiAI(el: HTMLElement, zamknij: () => void, o: { graj(m: ManifestPokoju): void }) {
  el.append(nowy('b', undefined, t('📜 Księga Projektów AI', '📜 AI Project Book')), nowy('p', 'podp',
    t('Na koniec biegu Towarzysz wpisuje się tutaj i zostawia projekt następnego pokoju. Projekt to wygląd + 1–2 zagadki z listy Kreatora — rozstawia je ten sam generator, więc każdy pokój da się przejść.',
      'At the end of a run the Companion signs here and leaves a design for the next room. A design is a look + 1–2 puzzles from the Creator’s list — the same generator lays them out, so every room is solvable.')));
  const tresc = nowy('div', 'lista-pokojow');
  const wynik = nowy('p', 'wynik');
  const pisz = (tekst: string, dobrze = true) => { wynik.className = `wynik ${dobrze ? 'dobrze' : 'zle'}`; wynik.textContent = tekst; };

  const zbuduj = async (p: ProjektZKsiegi) => {
    const b = zbudujZBlueprintu(p, p.ziarno, p.id);
    if (!b.ok) return pisz(t(`Generator nie postawił pokoju: ${b.bledy.slice(0, 3).join(' · ')}`, `The generator could not lay out the room: ${b.bledy.slice(0, 3).join(' · ')}`), false);
    pisz('🔨 …');
    try { await zapiszZbudowany(p.id, b.manifest); pisz(t(`🔨 Zbudowany: ${p.tytul}`, `🔨 Built: ${p.tytul}`)); await odswiez(); }
    catch (e) { pisz(t(`Most nie postawił pokoju: ${(e as Error).message}`, `The bridge did not build the room: ${(e as Error).message}`), false); }
  };
  const odrzuc = async (p: ProjektZKsiegi) => {
    if (!confirm(t(`Odrzucić projekt „${p.tytul}”?`, `Reject the design “${p.tytul}”?`))) return;
    const r = await fetch(`${MOST}/api/swiaty-katedry/ksiega/projekt/${encodeURIComponent(p.id)}/odrzuc`, { method: 'POST' });
    const j = await r.json().catch(() => ({})) as { success?: boolean; message?: string };
    if (!j.success) pisz(j.message ?? `HTTP ${r.status}`, false); else await odswiez();
  };
  const podglad = (p: ProjektZKsiegi) => {
    const g = generujPokoj({ motyw: p.motyw, mechaniki: p.mechaniki, ziarno: p.ziarno });
    if (g.ok) o.graj(g.manifest); else pisz(g.bledy.join(' · '), false);
  };

  async function odswiez() {
    tresc.innerHTML = '';
    let d;
    try { d = await czytajKsiege(); }
    catch (e) { tresc.append(nowy('p', 'zle', t(`Nie czytam Księgi: ${(e as Error).message}`, `Cannot read the Book: ${(e as Error).message}`))); return; }
    tresc.append(nowy('b', undefined, t(`🗂️ Projekty (${d.projekty.length})`, `🗂️ Designs (${d.projekty.length})`)));
    if (!d.projekty.length) tresc.append(nowy('p', 'podp', t('Jeszcze żadnego — puść Towarzysza na bieg do końca.', 'None yet — let the Companion finish a run.')));
    for (const p of d.projekty.slice(0, 20)) {
      const r = nowy('div', 'pokoj-gracza');
      const mot = MOTYWY[p.motyw];
      const opis = `${mot ? `${mot.emoji} ` : ''}${p.tytul} · ${p.mechaniki.map((m) => OPIS_MECHANIK[m]?.emoji ?? m).join('')} · ${p.model}`;
      const stan = p.stan === 'zbudowany' ? '✅' : p.stan === 'odrzucony' ? '✕' : '⏳';
      r.append(nowy('span', undefined, `${stan} ${opis}`));
      r.title = `${p.opis}\n${p.kod} · ${data(p.czas)}`;
      if (p.stan === 'czeka') r.append(przycisk('👁', () => podglad(p), 'drugi'), przycisk(t('🔨 Zbuduj', '🔨 Build'), () => void zbuduj(p)), przycisk('✕', () => void odrzuc(p), 'drugi'));
      if (p.stan === 'zbudowany') r.append(
        przycisk('▶', () => { location.href = adresGry({ swiat: SWIAT_PROJEKTOW, pokoj: p.id }); }, 'drugi'),
        przycisk('🤖', () => { zapomnijBieg(); location.href = adresGry({ swiat: SWIAT_PROJEKTOW, pokoj: p.id, towarzysz: '1' }); }, 'drugi'));
      tresc.append(r);
    }
    tresc.append(nowy('b', undefined, t(`✍️ Wpisy Towarzyszy (${d.wpisy.length})`, `✍️ Companions’ entries (${d.wpisy.length})`)));
    for (const w of d.wpisy.slice(0, 10)) {
      const k = nowy('div', 'wpis-ksiegi');
      k.append(nowy('p', 'podp', `${data(w.czas)} · ${w.model} · ${t(`${w.kroki} kroków · odkrycia: ${w.odkrycia}`, `${w.kroki} steps · discoveries: ${w.odkrycia}`)}${w.pokoje.length ? ` · ${w.pokoje.join(' → ')}` : ''}`),
        nowy('p', undefined, `„${w.wrazenia}”`));
      if (w.najciekawsze) k.append(nowy('p', 'podp', `✨ ${w.najciekawsze}`));
      if (w.najtrudniejsze) k.append(nowy('p', 'podp', `🧗 ${w.najtrudniejsze}`));
      if (!w.projekt && w.uwagaBlueprintu) k.append(nowy('p', 'podp', t(`(bez projektu: ${w.uwagaBlueprintu})`, `(no design: ${w.uwagaBlueprintu})`)));
      tresc.append(k);
    }
  }
  void odswiez();
  el.append(tresc, wynik, przycisk(t('Zamknij (Esc)', 'Close (Esc)'), zamknij, 'drugi'));
}
