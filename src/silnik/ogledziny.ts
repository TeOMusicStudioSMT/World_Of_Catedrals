/**
 * 🔎 Oględziny z bliska (Suweren 2026-12-16: „sceny podniesienia przedmiotu i oglądania z bliska… można napisać, na co
 * Bot/Companion powinien patrzeć… pisana lub mówiona… można zacząć rozmowę o obiekcie… podstawowy button »opisz obiekt«”).
 *
 * Klawisz O (albo zaraz po zebraniu skarbu): postać gra ruch `oglada` (podnosi i ogląda; bez klipu — samo podniesienie),
 * a karta pokazuje obiekt z bliska na obracającym się podeście (kopia brył z pokoju, ta sama geometria — nic się nie
 * pobiera drugi raz). Pod spodem rozmowa z Towarzyszem o obiekcie: pole tekstu, 🎙️ mowa (Web Speech, gdy przeglądarka
 * ją ma), „📝 Opisz obiekt”. Model dostaje TYLKO fakty z manifestu (nazwa, kształt, kolor, teksty, które gracz i tak
 * czyta) — bez odpowiedzi zagadek i bez kluczy przejść, więc rozmowa nie zdradza rozwiązań.
 */
import * as THREE from 'three';
import { EN, t } from '../jezyk.ts';
import type { ElementPokoju } from './pokoj.ts';
import type { Obiekt, Skarb } from './manifest.ts';

/** Fakty o obiekcie dla modelu — czyste (test). Bez haseł, odpowiedzi, receptur i flag. */
export function faktyObiektu(el: Pick<ElementPokoju, 'rodzaj' | 'def'>, maly = el.rodzaj === 'skarb'): string[] {
  const d = el.def as Partial<Obiekt & Skarb>;
  const f = [`${t('nazwa', 'name')}: ${d.nazwa || d.id}`];
  f.push(maly ? t('mały — trzymasz go w rękach', 'small — you hold it in your hands') : t('duży — nie podniesiesz go, stoisz tuż przy nim i patrzysz z bliska', 'large — you cannot lift it, you stand right next to it and look closely'));
  if (el.rodzaj === 'skarb') f.push(t('to skarb z tego pokoju', 'it is a treasure from this room'));
  if (d.ksztalt) f.push(`${t('kształt', 'shape')}: ${d.ksztalt}`);
  if (d.kolor) f.push(`${t('barwa', 'colour')}: ${d.kolor}`);
  if (d.bryla) f.push(`${t('bryła 3D', '3D model')}: ${String(d.bryla).split('/').slice(-2, -1)[0] ?? d.bryla}`);
  if (typeof d.wysokosc === 'number') f.push(`${t('wysokość', 'height')}: ${d.wysokosc} m`);
  const a = d.akcja as { rodzaj?: string; tekst?: string; tytul?: string } | null | undefined;
  if (a?.rodzaj === 'opis' && a.tekst) f.push(`${t('opis w grze', 'in-game description')}: ${a.tekst.slice(0, 600)}`);
  if (a?.rodzaj === 'wskazowka') f.push(`${t('napis na nim', 'writing on it')}: ${[a.tytul, a.tekst].filter(Boolean).join(' — ').slice(0, 600)}`);
  if (a?.rodzaj && !['opis', 'wskazowka'].includes(a.rodzaj)) f.push(`${t('da się go użyć (E)', 'it can be used (E)')}: ${a.rodzaj}`);
  return f;
}

export const SYSTEM_OGLEDZIN = EN
  ? `You are the Companion in the game “RooM Companion”. You look at an object up close — in your hands if it is small, standing right next to it if it is large.
Speak in English, warmly, in the first person, 2–4 sentences. Describe ONLY what follows from the facts given (name, shape, colour, writing) and what can be seen — do not invent game mechanics, and never reveal passwords or puzzle solutions; if the player asks for a solution, encourage them to keep looking.
Answer ONLY with JSON: {"tekst": "..."}`
  : `Jesteś Towarzyszem w grze „RooM Companion”. Oglądasz obiekt z bliska — w rękach, gdy jest mały, a stojąc tuż przy nim, gdy jest duży.
Mówisz po polsku, ciepło, w pierwszej osobie, 2–4 zdaniami. Opisujesz TYLKO to, co wynika z podanych faktów (nazwa, kształt, barwa, napisy) i co widać — nie wymyślasz mechanizmów gry i nigdy nie zdradzasz haseł ani rozwiązań zagadek; gdy gracz pyta o rozwiązanie, zachęć go do szukania.
Odpowiadasz WYŁĄCZNIE JSON-em: {"tekst": "..."}`;

/** Prompt rozmowy o obiekcie — czysty (test). */
export function promptOgledzin(fakty: string[], pytanie: string, historia: readonly { kto: 'ja' | 'on'; tekst: string }[]): string {
  return [
    t('OBIEKT, KTÓRY OGLĄDASZ:', 'THE OBJECT YOU ARE LOOKING AT:'), ...fakty.map((x) => `- ${x}`),
    ...(historia.length ? ['', t('ROZMOWA DOTĄD:', 'CONVERSATION SO FAR:'), ...historia.slice(-6).map((h) => `${h.kto === 'ja' ? t('Gracz', 'Player') : t('Ty', 'You')}: ${h.tekst}`)] : []),
    '', `${t('Gracz', 'Player')}: ${pytanie}`,
  ].join('\n');
}

/** Tekst z odpowiedzi modelu: {"tekst"} / {"text"} albo surowy tekst. */
export function czytajOdpowiedz(surowa: string): string {
  const s = surowa.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  try { const j = JSON.parse(s) as Record<string, unknown>; const v = j.tekst ?? j.text ?? j.odpowiedz ?? j.answer; if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 1200); } catch { /* nie JSON */ }
  return s.slice(0, 1200);
}

type Rozpoznawanie = { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start(): void; stop(): void };
const Mowa = (globalThis as unknown as { SpeechRecognition?: new () => Rozpoznawanie; webkitSpeechRecognition?: new () => Rozpoznawanie }).SpeechRecognition
  ?? (globalThis as unknown as { webkitSpeechRecognition?: new () => Rozpoznawanie }).webkitSpeechRecognition;

/** Obracający się podgląd kopii obiektu; sam się sprząta, gdy karta zniknie z dokumentu. */
function podgladZBliska(plotno: HTMLCanvasElement, zrodlo: THREE.Object3D) {
  const renderer = new THREE.WebGLRenderer({ canvas: plotno, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scena = new THREE.Scene();
  scena.add(new THREE.HemisphereLight(0xfff1d6, 0x241a10, 1.8));
  const swiatlo = new THREE.DirectionalLight(0xffffff, 1.8);
  swiatlo.position.set(2, 3, 2.5);
  scena.add(swiatlo);
  const kopia = zrodlo.clone(true);
  kopia.position.set(0, 0, 0);
  kopia.rotation.set(0, 0, 0);
  kopia.traverse((o) => { o.visible = true; });
  const box = new THREE.Box3().setFromObject(kopia);
  const rozmiar = box.getSize(new THREE.Vector3()), srodek = box.getCenter(new THREE.Vector3());
  const nosnik = new THREE.Group();
  kopia.position.sub(srodek);
  nosnik.add(kopia);
  scena.add(nosnik);
  const r = Math.max(rozmiar.x, rozmiar.y, rozmiar.z, 0.05);
  const kamera = new THREE.PerspectiveCamera(32, 1, r / 100, r * 50);
  kamera.position.set(0, r * 0.35, r * 2.1);
  kamera.lookAt(0, 0, 0);
  const w = plotno.clientWidth || 260;
  renderer.setSize(w, Math.round(w * 0.62), false);
  kamera.aspect = 1 / 0.62;
  kamera.updateProjectionMatrix();
  const zegar = new THREE.Clock();
  let ramka = 0;
  const petla = () => {
    if (!plotno.isConnected) { cancelAnimationFrame(ramka); renderer.dispose(); return; }   // karta zamknięta
    ramka = requestAnimationFrame(petla);
    nosnik.rotation.y = zegar.getElapsedTime() * 0.7;
    nosnik.rotation.x = Math.sin(zegar.getElapsedTime() * 0.5) * 0.15;
    renderer.render(scena, kamera);
  };
  ramka = requestAnimationFrame(petla);
}

export interface OpcjeOgledzin {
  /** Zapytanie do modelu Towarzysza (silnik z Panelu); błąd = wyjątek z powodem. */
  zapytaj: (system: string, prompt: string) => Promise<string>;
  /** Kto ogląda (imię postaci) — tylko do nagłówka. */
  kto: string;
}

/** Buduje kartę oględzin w elemencie karty (karta.wlasna). */
/** Mały = da się podnieść (skarb albo bryła do ~0,8 m): postać gra „oglada”, a model „trzyma go w rękach”. */
export const daSiePodniesc = (el: Pick<ElementPokoju, 'rodzaj' | 'aabb'>) =>
  el.rodzaj === 'skarb' || Math.max(...el.aabb.getSize(new THREE.Vector3()).toArray()) <= 0.8;

export function kartaOgledzin(k: HTMLElement, zamknij: () => void, el: ElementPokoju, o: OpcjeOgledzin) {
  const pudlo = document.createElement('div');
  pudlo.className = 'ogledziny';
  const fakty = faktyObiektu(el, daSiePodniesc(el));
  const naglowek = document.createElement('h3');
  naglowek.textContent = t(`🔎 ${o.kto} ogląda z bliska: ${el.def.nazwa || el.id}`, `🔎 ${o.kto} looks closely at: ${el.def.nazwa || el.id}`);
  const plotno = document.createElement('canvas');
  plotno.className = 'podglad-ogledzin';
  const rozmowa = document.createElement('div');
  rozmowa.className = 'rozmowa-ogledzin';
  rozmowa.setAttribute('aria-live', 'polite');
  const historia: { kto: 'ja' | 'on'; tekst: string }[] = [];
  const dopisz = (kto: 'ja' | 'on' | 'blad', tekst: string) => {
    const p = document.createElement('p');
    p.className = kto;
    p.textContent = `${kto === 'ja' ? '🧍 ' : kto === 'on' ? '🤖 ' : '⚠️ '}${tekst}`;
    rozmowa.append(p);
    rozmowa.scrollTop = rozmowa.scrollHeight;
  };
  const pole = document.createElement('input');
  pole.type = 'text';
  pole.maxLength = 300;
  pole.placeholder = t('Na co ma spojrzeć Towarzysz? Zapytaj o obiekt…', 'What should the Companion look at? Ask about the object…');
  pole.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') void pytaj(pole.value); });
  const przycisk = (napis: string, akcja: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = napis; b.addEventListener('click', akcja); return b; };
  let trwa = false;
  const pytaj = async (pytanie: string) => {
    const q = pytanie.trim();
    if (!q || trwa) return;
    trwa = true;
    pole.value = '';
    dopisz('ja', q);
    const czeka = document.createElement('p');
    czeka.className = 'czeka';
    czeka.textContent = t('🤖 patrzy…', '🤖 looking…');
    rozmowa.append(czeka);
    try {
      const odp = czytajOdpowiedz(await o.zapytaj(SYSTEM_OGLEDZIN, promptOgledzin(fakty, q, historia)));
      czeka.remove();
      if (!odp) throw new Error(t('model nic nie powiedział', 'the model said nothing'));
      historia.push({ kto: 'ja', tekst: q }, { kto: 'on', tekst: odp });
      dopisz('on', odp);
    } catch (e) {
      czeka.remove();
      dopisz('blad', t(`Towarzysz nie odpowiedział: ${(e as Error).message}. Sprawdź silnik w Panelu Katedry AI.`, `The Companion did not answer: ${(e as Error).message}. Check the engine in the Cathedral AI Panel.`));
    } finally { trwa = false; }
  };
  const opisz = przycisk(t('📝 Opisz obiekt', '📝 Describe the object'), () => void pytaj(t('Opisz ten obiekt — co widzisz z bliska?', 'Describe this object — what do you see up close?')));
  const wyslij = przycisk(t('Zapytaj', 'Ask'), () => void pytaj(pole.value));
  const rzad = document.createElement('div');
  rzad.className = 'rzad-ogledzin';
  rzad.append(pole, wyslij);
  if (Mowa) {
    const mic = przycisk('🎙️', () => {
      const r = new Mowa();
      r.lang = EN ? 'en-US' : 'pl-PL';
      r.interimResults = false;
      mic.disabled = true;
      mic.textContent = '🔴';
      r.onresult = (e) => { const s = e.results[0]?.[0]?.transcript ?? ''; if (s) void pytaj(s); };
      r.onend = r.onerror = () => { mic.disabled = false; mic.textContent = '🎙️'; };
      try { r.start(); } catch { mic.disabled = false; mic.textContent = '🎙️'; }
    });
    mic.title = t('Powiedz pytanie (mowa przeglądarki)', 'Say your question (browser speech)');
    rzad.append(mic);
  }
  const podpis = document.createElement('p');
  podpis.className = 'podp';
  podpis.textContent = t('Towarzysz zna tylko to, co widać i co napisano na obiekcie — rozwiązań zagadek nie zdradzi.', 'The Companion knows only what can be seen and what is written on the object — it will not give away puzzle solutions.');
  pudlo.append(naglowek, plotno, opisz, rozmowa, rzad, podpis, przycisk(t('Odłóż (Esc)', 'Put it down (Esc)'), zamknij));
  k.append(pudlo);
  podgladZBliska(plotno, el.grupa);
  setTimeout(() => pole.focus(), 0);
}
