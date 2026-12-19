/**
 * ✨ Ołtarz Słowa: bryła z mostu materializuje się na oczach gracza. Słowo → `POST /api/swiaty-katedry/slowo` (Sculta
 * liczy w moście z przepisu warsztatu) → GLB → rośnie od zera do `wysokosc` w ~1,2 s, z błyskiem złotego światła
 * i obrotem. Nowe słowo zastępuje poprzednią bryłę; nic się nie zapisuje (żyje do przeładowania).
 * Most śpi albo odmawia (tunel: Straż 403, brak Sculty 503) = komunikat z powodem, nic nie udajemy.
 *
 * 🆕 Wolne słowo (Fala 1, F1b): słowa, którego most nie zna (404 `nowe`), nie odrzucamy — pytamy model AI gracza
 * (`model`, ten sam co Towarzysz: lokalny przez most albo chmura wprost z przeglądarki) o przepis JSON
 * (przepisSlowa.ts) i odsyłamy go mostowi. Most odrzucił (422) albo model odpowiedział bzdurą = JEDNA poprawka z powodami;
 * w poprawce most bierze dobre części (`czesciowo`, ≥ 2) i mówi, ile pominął; znowu źle albo model milczy = zalążek
 * (kryształ z hasza słowa) i uczciwy komunikat, dlaczego.
 */
import { t } from '../jezyk.ts';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { doWysokosci } from './pokoj.ts';
import type { Wektor3 } from './manifest.ts';
import { SYSTEM_RZEZBIARZA, pytanieOPrzepis, czytajPrzepis } from './przepisSlowa.ts';

export interface WynikSlowa { ok: boolean; slowo?: string; komunikat: string; ms?: number; zPamieci?: boolean; slowa?: string[]; zrodlo?: string }
/** Model AI gracza: (system, polecenie) → surowy tekst odpowiedzi; błąd = wyjątek z powodem. */
export type ModelRzezbiarza = (system: string, prompt: string) => Promise<string>;
/** `zalazekBezModelu`: nieznane słowo bez modelu gracza = od razu zalążek (arena ACH SQUER — przedmiot ma cechy, bryła to oprawa). */
export interface OpcjeSlowa { model?: ModelRzezbiarza; postep?: (tekst: string) => void; zalazekBezModelu?: boolean }
interface OdpowiedzMostu { adres?: string; slowo?: string; ms?: number; zPamieci?: boolean; zrodlo?: string; pominiete?: number; message?: string; slowa?: string[]; nowe?: boolean; bledy?: string[] }
export interface OltarzSlowa {
  stworz(slowo: string, miejsce: Wektor3, wysokosc: number, opcje?: OpcjeSlowa): Promise<WynikSlowa>;
  slowa(): Promise<string[] | null>;
  krok(dt: number, czas: number): void;
  /** Słowo bryły, która teraz stoi (do testów). */
  obecne(): string | null;
  /** Grupa bryły, która teraz stoi (arena przenosi ją na Piedestał). */
  grupa(): THREE.Group | null;
}

const CZAS_WZROSTU = 1.2;

export function utworzOltarzSlowa(scena: THREE.Scene): OltarzSlowa {
  const loader = new GLTFLoader();
  let biezaca: { slowo: string; grupa: THREE.Group; swiatlo: THREE.PointLight; t: number } | null = null;
  let pamiecSlow: string[] | null = null;

  const usun = () => {
    if (!biezaca) return;
    scena.remove(biezaca.grupa);
    biezaca.grupa.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    biezaca = null;
  };

  return {
    async slowa() {
      if (pamiecSlow) return pamiecSlow;
      try {
        const r = await fetch('/api/swiaty-katedry/slowa');
        const j = await r.json();
        if (r.ok && Array.isArray(j.slowa)) pamiecSlow = [...j.slowa as string[], ...(Array.isArray(j.wlasne) ? j.wlasne as string[] : [])];
      } catch { /* most śpi */ }
      return pamiecSlow;
    },
    async stworz(slowo, miejsce, wysokosc, opcje = {}) {
      const wyslij = async (body: Record<string, unknown>): Promise<{ r: Response; j: OdpowiedzMostu } | null> => {
        try {
          const r = await fetch('/api/swiaty-katedry/slowo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
          return { r, j: await r.json().catch(() => ({})) as OdpowiedzMostu };
        } catch { return null; }
      };
      const milczy = { ok: false, komunikat: t('Ołtarz milczy: most Katedry nie odpowiada.', 'The altar is silent: the Cathedral bridge does not answer.') };
      let o = await wyslij({ slowo });
      if (!o) return milczy;
      let uwaga = '';
      // 🆕 nieznane słowo → przepis od modelu gracza (jedna poprawka), potem zalążek
      if (o.r.status === 404 && o.j.nowe && opcje.model) {
        let bledy: string[] | undefined;
        let gotowe: { r: Response; j: OdpowiedzMostu } | null = null;
        for (let proba = 0; proba < 2 && !gotowe; proba++) {
          opcje.postep?.(proba ? t('🔁 Model poprawia przepis…', '🔁 The model is fixing its recipe…') : t('🤖 Ołtarz pyta Twój model AI o kształt…', '🤖 The altar asks your AI model for a shape…'));
          let tekst: string;
          try { tekst = await opcje.model(SYSTEM_RZEZBIARZA, pytanieOPrzepis(slowo, bledy)); }
          catch (e) { uwaga = t(`Model AI nie odpowiedział (${(e as Error).message}).`, `The AI model did not answer (${(e as Error).message}).`); break; }
          const przepis = czytajPrzepis(tekst);
          if (!przepis) { bledy = [t('odpowiedź nie była obiektem JSON', 'the answer was not a JSON object')]; continue; }
          opcje.postep?.(t('🗿 Sculta rzeźbi…', '🗿 Sculta is sculpting…'));
          const w = await wyslij({ slowo, przepis, opis: slowo, ...(proba ? { czesciowo: true } : {}) });
          if (!w) return milczy;
          if (w.r.status === 422) { bledy = w.j.bledy?.length ? w.j.bledy : [w.j.message ?? '422']; continue; }
          gotowe = w;
        }
        if (gotowe) o = gotowe;
        else {
          if (!uwaga) uwaga = t(`Model dwa razy pomylił przepis (${(bledy ?? []).slice(0, 2).join('; ')}).`, `The model got the recipe wrong twice (${(bledy ?? []).slice(0, 2).join('; ')}).`);
          opcje.postep?.(t('💎 Ołtarz kładzie zalążek…', '💎 The altar lays a seed crystal…'));
          const z = await wyslij({ slowo, zalazek: true });
          if (!z) return milczy;
          o = z;
        }
      }
      if (o.r.status === 404 && o.j.nowe && !opcje.model && opcje.zalazekBezModelu) {
        opcje.postep?.(t('💎 Ołtarz kładzie zalążek…', '💎 The altar lays a seed crystal…'));
        const z = await wyslij({ slowo, zalazek: true });
        if (!z) return milczy;
        o = z;
      }
      const { r, j } = o;
      if (r.status === 403) return { ok: false, komunikat: t('Ołtarz słucha tylko na komputerze Katedry.', 'The altar listens only on the Cathedral computer.') };
      if (!r.ok || !j.adres) return { ok: false, komunikat: [uwaga, j.message || t(`Ołtarz milczy (${r.status}).`, `The altar is silent (${r.status}).`)].filter(Boolean).join(' '), slowa: j.slowa };
      let model: THREE.Object3D;
      try { model = (await loader.loadAsync(j.adres)).scene; }
      catch { return { ok: false, komunikat: t('Bryła przyszła, ale nie dała się wczytać.', 'The model arrived but would not load.') }; }
      usun();
      const grupa = new THREE.Group();
      const w = doWysokosci(model, wysokosc);
      w.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      grupa.add(w);
      grupa.position.set(miejsce[0], miejsce[1], miejsce[2]);
      grupa.scale.setScalar(0.001);
      grupa.name = `slowo-${j.slowo}`;
      const swiatlo = new THREE.PointLight('#ffd98a', 0, 5, 1.6);
      swiatlo.position.set(0, wysokosc * 0.6, 0);
      grupa.add(swiatlo);
      scena.add(grupa);
      biezaca = { slowo: j.slowo!, grupa, swiatlo, t: 0 };
      const komunikat = j.zrodlo === 'zalazek'
        ? t(`💎 ${uwaga} Ołtarz dał zalążek słowa „${j.slowo}”.`, `💎 ${uwaga} The altar gave a seed crystal for “${j.slowo}”.`)
        : j.zrodlo === 'model'
          ? t(`✨ Twój model AI wyrzeźbił słowo „${j.slowo}”${j.pominiete ? ` (pominięte złe części: ${j.pominiete})` : ''}. Ołtarz je zapamiętał.`, `✨ Your AI model sculpted the word “${j.slowo}”${j.pominiete ? ` (bad parts left out: ${j.pominiete})` : ''}. The altar remembers it.`)
          : t(`✨ Słowo „${j.slowo}” staje się bryłą.`, `✨ The word “${j.slowo}” becomes a shape.`);
      return { ok: true, slowo: j.slowo, ms: j.ms, zPamieci: j.zPamieci, zrodlo: j.zrodlo, komunikat };
    },
    krok(dt, czas) {
      if (!biezaca) return;
      biezaca.t += dt;
      const p = Math.min(1, biezaca.t / CZAS_WZROSTU);
      const e = 1 - Math.pow(1 - p, 3);   // wyhamowuje pod koniec
      biezaca.grupa.scale.setScalar(Math.max(0.001, e));
      biezaca.grupa.rotation.y = (1 - e) * Math.PI * 2 + Math.sin(czas * 0.6) * 0.12 * e;
      // błysk przy narodzinach, potem spokojny blask
      biezaca.swiatlo.intensity = p < 1 ? 6 * Math.sin(p * Math.PI) + 1.2 * p : 1.2 + Math.sin(czas * 2) * 0.25;
    },
    obecne: () => biezaca?.slowo ?? null,
    grupa: () => biezaca?.grupa ?? null,
  };
}
