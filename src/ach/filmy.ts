/**
 * 🎬 Filmy ACH SQUER (Suweren 2026-12-20, Składnica `Filmy/Ach_Squer`): lekkie kopie w `katalog/filmy/ach-squer/`
 * (scripts/zbierz-muzyke-ach.mjs):
 *   · sala.mp4       — ASq1, przegląd Sali Areny: ciche tło menu w pętli,
 *   · zwiastun.mp4   — ASq2+3 (Piec, kość, Kula → kolumna Piedestału): przycisk „🎬 Zwiastun” w menu, z dźwiękiem,
 *   · piedestal.mp4  — ASq3 (złota kolumna na Piedestale): raz po wygranej meczu, przed kartą końca.
 * Brak pliku (świeży klon bez katalogu) = nic się nie pokazuje, gra idzie dalej.
 */
import { t } from '../jezyk.ts';
import { zarejestruj } from '../silnik/szynaDzwieku.ts';

export const FILM = (nazwa: 'sala' | 'zwiastun' | 'piedestal') => `katalog/filmy/ach-squer/${nazwa}.mp4`;

/** Ciche wideo w pętli jako tło (menu). Zwraca element albo null, gdy pliku nie ma. */
export function tloFilmowe(rodzic: HTMLElement): HTMLVideoElement {
  const v = document.createElement('video');
  v.className = 'ach-tlo-film';
  Object.assign(v, { muted: true, loop: true, playsInline: true, autoplay: true, preload: 'auto' });
  v.src = FILM('sala');
  v.addEventListener('error', () => v.remove());
  v.addEventListener('playing', () => v.classList.add('gra'));
  rodzic.prepend(v);
  void v.play().catch(() => { /* autoplay wyciszonego wideo zwykle wolno; jak nie — zostaje pierwsza klatka */ });
  return v;
}

/** Film na cały ekran z dźwiękiem; klik / Esc / „Pomiń” kończy. `przy` — wstrzymaj/wznów muzykę gry. */
export function pokazFilm(adres: string, przy?: { start(): void; koniec(): void }): Promise<void> {
  return new Promise((gotowe) => {
    const nakladka = document.createElement('div');
    nakladka.className = 'ach-film';
    const v = document.createElement('video');
    Object.assign(v, { playsInline: true, autoplay: true, preload: 'auto' });
    v.src = adres;
    zarejestruj(v);   // 🔴 dźwięk filmu trafia do nagrania
    const pomin = document.createElement('button');
    pomin.type = 'button';
    pomin.textContent = t('⏭ Pomiń', '⏭ Skip');
    nakladka.append(v, pomin);
    document.body.append(nakladka);
    przy?.start();
    let po = false;
    const koniec = () => {
      if (po) return; po = true;
      v.pause(); nakladka.remove(); removeEventListener('keydown', klawisz); przy?.koniec(); gotowe();
    };
    const klawisz = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); koniec(); } };
    addEventListener('keydown', klawisz);
    v.addEventListener('ended', koniec);
    v.addEventListener('error', koniec);
    nakladka.addEventListener('click', koniec);
    void v.play().catch(() => { v.muted = true; void v.play().catch(koniec); });   // bez gestu: wyciszony zamiast żadnego
  });
}
