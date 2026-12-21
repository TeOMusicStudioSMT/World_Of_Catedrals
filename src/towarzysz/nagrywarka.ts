/**
 * 🔴 Nagrywarka Eskapady — Studio Eskapad AI, Etap R1 (Suweren 2026-12-16).
 *
 * Jeden pokój = jeden odcinek. Gdy bieg Towarzysza ma włączone nagrywanie (`stan.nagrywaj`, przycisk 🔴 w pasku
 * Trybu Obserwatora), każda strona pokoju sama:
 *   1. zakłada paczkę na Moście Wiesia (`POST /api/eskapady`),
 *   2. nagrywa canvas gry (`captureStream` + `MediaRecorder`, .webm) RAZEM z dźwiękiem gry (muzyka pokoju, klipy scen —
 *      `silnik/szynaDzwieku.ts`; Spotify/YouTube w ramce poza zasięgiem); komentarz dokłada Zebra Studio w R2,
 *   3. zbiera `events.json`: znaczniki czasu (ms od startu) myśli, ruchów, wyników, pauz i końca,
 *   4. na końcu pokoju (drzwi, koniec biegu, limit albo ⏹) wysyła nagranie i scenariusz (`PUT …/nagranie`, `…/zdarzenia`).
 *
 * Dostępna, gdy most zna trasę eskapad i silnik jest gotowy: lokalny po „Sparuj” albo chmura (Gemini / Groq / GPT —
 * Suweren 2026-12-17: „w modelach z api nie ma guzika nagrywania”). Nagranie zawsze idzie do mostu tej maszyny —
 * paczka leży w `_OtakOs_Wymiar/eskapady/<id>/`; do chmury leci tylko to, co i tak dostaje model (opis pokoju).
 */
import { MOST } from '../silnik/adresy.ts';
import { EN } from '../jezyk.ts';
import { czytajUstawienia } from './ustawienia.ts';
import { sciezkaNagrania } from '../silnik/szynaDzwieku.ts';

export type TypZdarzenia = 'start' | 'mysli' | 'ruch' | 'wynik' | 'pauza' | 'wznowienie' | 'odkrycie' | 'koniec' | 'wyjscie' | 'stop' | 'notatka';
/** 🧮 Tokeny: przy ruchu = zapytania od poprzedniego ruchu (z poprawkami), w wyniku = cały odcinek. */
export interface TokenyEskapady { wejscie: number; wyjscie: number; zapytania: number }
export interface ZdarzenieEskapady { t: number; typ: TypZdarzenia; krok?: number; ruch?: string; mysl?: string; tekst?: string; cel?: string; powod?: string; ok?: boolean; postep?: boolean; zuzycie?: TokenyEskapady }
export type PowodKonca = 'koniec' | 'wyjscie' | 'stop' | 'limit';
export interface BiegEskapady { swiat: string; pokoj: string; nazwaPokoju: string; silnik: string; model: string; cialo: string }

/** 🔴 Nagrywarka dostępna: silnik lokalny po parowaniu (Panel → 🔗 Sparuj) albo dowolny silnik chmury. */
export function nagrywarkaDostepna(): boolean {
  const u = czytajUstawienia();
  return u.silnik !== 'lokalny' || !!u.sparowano;
}

/** Czy most tej Katedry zna eskapady (stary most bez restartu = nie). */
export async function mostZnaEskapady(czasMs = 4000): Promise<boolean> {
  try { const r = await fetch(`${MOST}/api/eskapady/stan`, { signal: AbortSignal.timeout(czasMs) }); return r.ok && ((await r.json()) as { success?: boolean }).success === true; } catch { return false; }
}

/** Najlepszy kodek, który ta przeglądarka nagra (czyste — test podaje własne `wspiera`). `zDzwiekiem` = obraz + Opus. */
export function wybierzKodek(wspiera: (t: string) => boolean, zDzwiekiem = false): string {
  const lista = zDzwiekiem ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return lista.find((t) => wspiera(t)) ?? '';
}

/** events.json z zebranych zdarzeń — czyste (test). Czas rośnie, a ostatnie zdarzenie to koniec. */
export function zlozScenariusz(bieg: BiegEskapady, start: string, zdarzenia: readonly ZdarzenieEskapady[], wynik: { powod: PowodKonca; kroki: number; odkrycia: number; dlugoscMs: number; opis: string; zuzycie?: TokenyEskapady }) {
  let t = 0;
  const lista = zdarzenia.map((z) => { t = Math.max(t, Math.round(z.t)); return { ...z, t }; });
  return { wersja: 1 as const, bieg: { ...bieg, jezyk: EN ? 'en' : 'pl', start }, zdarzenia: lista, wynik };
}

export interface Nagrywarka {
  id: string;
  /** Dopisz zdarzenie (czas liczony sam). */
  zdarzenie(z: Omit<ZdarzenieEskapady, 't'>): void;
  /** 🧮 Tokeny jednej odpowiedzi modelu — dopną się do najbliższego ruchu i do wyniku odcinka. */
  tokeny(z: { wejscie: number; wyjscie: number }): void;
  /** Kończy odcinek: zatrzymuje nagrywanie, wysyła paczkę. Drugie wywołanie czeka na pierwsze. */
  zakoncz(powod: PowodKonca, o: { kroki: number; odkrycia: number; opis: string }): Promise<{ ok: boolean; tekst: string }>;
}

/** 🎥 Ile odcinków nagrywa się teraz — arena zbliża wtedy kamerę do gracza (Suweren 2026-12-20). */
let nagrywanych = 0;
export const trwaNagranie = () => nagrywanych > 0;

const json = async (r: Response) => { const j = await r.json().catch(() => ({})) as { success?: boolean; message?: string; paczka?: { id: string } }; if (!r.ok || !j.success) throw new Error(j.message ?? `HTTP ${r.status}`); return j; };

/** Startuje nagrywanie odcinka. Błąd (brak mostu, brak MediaRecordera) = wyjątek z powodem — gra toczy się dalej. */
export async function zacznijNagrywanie(canvas: HTMLCanvasElement, bieg: BiegEskapady): Promise<Nagrywarka> {
  if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) throw new Error(EN ? 'this browser cannot record the canvas' : 'ta przeglądarka nie nagrywa płótna');
  const dzwiek = sciezkaNagrania();   // 🔊 dźwięk gry (cisza, gdy nic nie gra); null = bez Web Audio → sam obraz
  const typ = wybierzKodek((t) => MediaRecorder.isTypeSupported(t), !!dzwiek);
  if (!typ) throw new Error(EN ? 'no WebM codec in this browser' : 'brak kodeka WebM w tej przeglądarce');
  const { paczka } = await json(await fetch(`${MOST}/api/eskapady`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bieg) }));
  const id = paczka!.id;
  const obraz = canvas.captureStream(30);
  const strumien = new MediaStream([...obraz.getVideoTracks(), ...(dzwiek ? [dzwiek.clone()] : [])]);
  const rec = new MediaRecorder(strumien, { mimeType: typ, videoBitsPerSecond: 4_000_000, ...(dzwiek ? { audioBitsPerSecond: 160_000 } : {}) });
  const kawalki: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) kawalki.push(e.data); };
  const t0 = performance.now(), start = new Date().toISOString();
  const zdarzenia: ZdarzenieEskapady[] = [{ t: 0, typ: 'start' }];
  rec.start(1000); nagrywanych++;   // kawałek co sekundę — urwana karta nie gubi całości w pamięci jednego bloba
  let konczy: Promise<{ ok: boolean; tekst: string }> | null = null;
  const nowe = (): TokenyEskapady => ({ wejscie: 0, wyjscie: 0, zapytania: 0 });
  let odRuchu = nowe();
  const razem = nowe();
  return {
    id,
    zdarzenie(z) {
      if (konczy) return;
      const zz: ZdarzenieEskapady = { ...z, t: performance.now() - t0 };
      if (z.typ === 'ruch' && odRuchu.zapytania) { zz.zuzycie = odRuchu; odRuchu = nowe(); }
      zdarzenia.push(zz);
    },
    tokeny(z) {
      if (konczy) return;
      for (const l of [odRuchu, razem]) { l.wejscie += Math.max(0, Math.round(z.wejscie)); l.wyjscie += Math.max(0, Math.round(z.wyjscie)); l.zapytania++; }
    },
    zakoncz(powod, o) {
      konczy ??= (async () => {
        const dlugoscMs = Math.round(performance.now() - t0);
        zdarzenia.push({ t: dlugoscMs, typ: powod === 'wyjscie' ? 'wyjscie' : powod === 'stop' ? 'stop' : 'koniec', tekst: o.opis.slice(0, 300) });
        nagrywanych = Math.max(0, nagrywanych - 1);
        await new Promise<void>((ok) => { if (rec.state === 'inactive') return ok(); rec.onstop = () => ok(); rec.stop(); });
        strumien.getTracks().forEach((t) => t.stop());
        const blob = new Blob(kawalki, { type: typ });
        try {
          await json(await fetch(`${MOST}/api/eskapady/${id}/nagranie`, { method: 'PUT', headers: { 'Content-Type': typ }, body: blob }));
          await json(await fetch(`${MOST}/api/eskapady/${id}/zdarzenia`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(zlozScenariusz(bieg, start, zdarzenia, { powod, kroki: o.kroki, odkrycia: o.odkrycia, dlugoscMs, opis: o.opis, ...(razem.zapytania ? { zuzycie: { ...razem } } : {}) })) }));
          const mb = (blob.size / 1e6).toFixed(1);
          return { ok: true, tekst: EN ? `🎬 Episode saved on the Bridge (${mb} MB, ${Math.round(dlugoscMs / 1000)} s) — queued for Zebra Studio.` : `🎬 Odcinek zapisany w Moście (${mb} MB, ${Math.round(dlugoscMs / 1000)} s) — w kolejce Zebra Studio.` };
        } catch (e) {
          return { ok: false, tekst: EN ? `⚠️ The episode did not reach the Bridge: ${(e as Error).message}` : `⚠️ Odcinek nie dotarł do Mostu: ${(e as Error).message}` };
        }
      })();
      return konczy;
    },
  };
}
