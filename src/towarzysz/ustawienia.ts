/**
 * ⚙️ Ustawienia Towarzysza (RooM Companion, Faza 1): silnik AI, skórka postaci, kierunek drzewka.
 *
 * 🔑 Klucz API: wszystkie apki Huba stoją pod jednym adresem mostu, więc to, co trafi do localStorage, przeczyta
 * każda z nich. Dlatego klucz domyślnie żyje tylko do zamknięcia karty (sessionStorage); do localStorage idzie
 * dopiero po zaznaczeniu „Zapamiętaj na tym urządzeniu”. Klucz nie wychodzi nigdzie poza „Sprawdź połączenie”,
 * które wysyła go tylko do wybranego dostawcy (nagłówkiem, nigdy w adresie).
 *
 * 🏛️ Bez klucza w przeglądarce (Suweren 2026-12-16: „niech najlepiej bierze ze skarbca katedry”) gemini / groq / gpt idą
 * przez most: `/api/towarzysz/*` dzwoni do dostawcy kluczem ze Skarbca 0.00G (albo Kibla) i klucz nie trafia do gry.
 */
import { t } from '../jezyk.ts';
import { MOST, GOSC_PRZEZ_TUNEL } from '../silnik/adresy.ts';

/** 401/403 z mostu oglądanego przez tunel = Straż, nie dostawca. */
const GRA_GOSCIA = location.pathname.match(/\/(?:wizytowka\/gra|apki)\/([a-z0-9-]+)/)?.[1] ?? 'ach-squer';
export const TEKST_GOSCIA = t(
  `🏝️ Grasz jako gość przez tunel — silnik lokalny i klucze ze Skarbca tej Katedry są tylko dla jej właściciela. Wybierz chmurę z własnym kluczem (Gemini, Groq, GPT) albo zagraj na swojej Katedrze: http://127.0.0.1:3001/apki/${GRA_GOSCIA}/`,
  `🏝️ You are playing as a guest through a tunnel — this Cathedral’s local engine and Vault keys are for its owner only. Pick a cloud engine with your own key (Gemini, Groq, GPT) or play on your own Cathedral: http://127.0.0.1:3001/apki/${GRA_GOSCIA}/`);

// 🆓 Turniej 4 chmur (2026-12-21): darmowi dostawcy zgodni z OpenAI — tylko przez most (klucz w Skarbcu albo bez klucza)
export const SILNIKI = ['lokalny', 'gemini', 'groq', 'gpt', 'claude', 'openrouter', 'kilo', 'nvidia', 'cloudflare', 'custom'] as const;
export type Silnik = typeof SILNIKI[number];
export const OPIS_SILNIKA: Record<Silnik, string> = {
  lokalny: t('🏠 Lokalny (Most / Ollama)', '🏠 Local (Bridge / Ollama)'), gemini: '☁️ Gemini', groq: '☁️ Groq', gpt: '☁️ GPT (OpenAI)', claude: t('☁️ Claude (Anthropic, przez Katedrę)', '☁️ Claude (Anthropic, via the Cathedral)'),
  openrouter: t('🆓 OpenRouter :free (przez Katedrę)', '🆓 OpenRouter :free (via the Cathedral)'), kilo: t('🆓 Kilo Gateway (przez Katedrę, bez klucza)', '🆓 Kilo Gateway (via the Cathedral, no key)'),
  nvidia: t('☁️ NVIDIA NIM (przez Katedrę)', '☁️ NVIDIA NIM (via the Cathedral)'), cloudflare: t('☁️ Cloudflare Workers AI (przez Katedrę)', '☁️ Cloudflare Workers AI (via the Cathedral)'), custom: t('☁️ Własny adres (zgodny z OpenAI)', '☁️ Custom address (OpenAI-compatible)'),
};

export const SKORKI = ['pierwotna', 'mosiadz', 'lod', 'obsydian', 'witraz'] as const;
export type Skorka = typeof SKORKI[number];
/** 🧍 Postać człowieka (katalog/postaci/<id>.glb, scripts/zbierz-postaci.mjs); `pionek` = dawna postać z brył i skórek. */
export const POSTACIE = ['kapitan', 'wiesio', 'bella', 'flashbob', 'jadziunia', 'mira', 'zefir', 'oddi', 'isted', 'czulkowiec', 'pionek'] as const;
export type IdPostaci = typeof POSTACIE[number];
/** 🐾 Ciała Towarzysza AI (Mini-TeOgochi, Suweren 2026-12-16: „ludzkie dla opcji ludzkiej, pozostałe — wybiera AI lub losuje”). */
export const STWORKI = ['koralpustynia', 'koralburba', 'fungibulba', 'babelmgla', 'babelswinia', 'pecherzik', 'miniziarna', 'ziemiak', 'babelwielka', 'szronik', 'klepsydrak', 'lsniczek', 'zebatkowiec', 'mroznik', 'mglawiec', 'krzemik', 'ksiezycak', 'morzyk'] as const;
/** 🐾 Stworki AI z własnym ruchem na planszy (Meshy, 2026-12-19) — rywale-boty areny i ciała Towarzysza na arenie. */
export const STWORKI_AI = ['szronik', 'klepsydrak', 'lsniczek', 'zebatkowiec', 'mroznik', 'mglawiec', 'krzemik', 'ksiezycak', 'morzyk'] as const;
export type IdStworka = typeof STWORKI[number];
/** `los` = losowo na sesję, `ai` = model Towarzysza sam wybiera (błąd = los), albo konkretny stworek. */
export type CialoAI = 'los' | 'ai' | IdStworka;

export interface Ustawienia { silnik: Silnik; model: string; adres: string; skorka: Skorka; postac: IdPostaci; cialoAI: CialoAI; zapamietajKlucz: boolean; /** 🔗 kiedy sparowano z własną Katedrą (ISO) */ sparowano?: string }

const KLUCZ = 'room-companion:ustawienia';
const kluczApi = (s: Silnik) => `room-companion:klucz:${s}`;
const DOMYSLNE: Ustawienia = { silnik: 'lokalny', model: '', adres: '', skorka: 'pierwotna', postac: 'kapitan', cialoAI: 'los', zapamietajKlucz: false };

/** Silniki, które bez klucza w przeglądarce biorą klucz ze Skarbca Katedry (most). */
export const ZE_SKARBCA: readonly Silnik[] = ['gemini', 'groq', 'gpt', 'claude', 'openrouter', 'kilo', 'nvidia', 'cloudflare'];
/** ☁️🧠 Claude (D5) idzie ZAWSZE przez most: klucz Anthropic zostaje w Skarbcu, przeglądarka go nie dostaje. */
export const TYLKO_PRZEZ_KATEDRE: readonly Silnik[] = ['claude', 'openrouter', 'kilo', 'nvidia', 'cloudflare'];
/** 🆓 Bez rachunku za tokeny (darmowe progi dostawców) — turniej pokazuje je jako darmowe. */
export const DARMOWE: readonly Silnik[] = ['openrouter', 'kilo'];
export const przezKatedre = (s: Silnik, klucz: string) => TYLKO_PRZEZ_KATEDRE.includes(s) || (!klucz && ZE_SKARBCA.includes(s));

export function czytajUstawienia(): Ustawienia {
  let u: Partial<Ustawienia> = {};
  try { const v: unknown = JSON.parse(localStorage.getItem(KLUCZ) ?? '{}'); if (v && typeof v === 'object') u = v as Partial<Ustawienia>; } catch { /* domyślne */ }
  const silnik = SILNIKI.includes(u.silnik as Silnik) ? u.silnik as Silnik : DOMYSLNE.silnik;
  const model = typeof u.model === 'string' ? u.model.slice(0, 200) : '';
  return {
    silnik,
    // model Ollamy („gemma4:e4b”) został po przełączeniu na Gemini → 404 u Google; Gemini nie ma „:” w nazwach
    model: silnik === 'gemini' && model.includes(':') ? '' : model,
    adres: typeof u.adres === 'string' ? u.adres.slice(0, 300) : '',
    skorka: SKORKI.includes(u.skorka as Skorka) ? u.skorka as Skorka : DOMYSLNE.skorka,
    postac: POSTACIE.includes(u.postac as IdPostaci) ? u.postac as IdPostaci : DOMYSLNE.postac,
    cialoAI: u.cialoAI === 'los' || u.cialoAI === 'ai' || STWORKI.includes(u.cialoAI as IdStworka) ? u.cialoAI as CialoAI : DOMYSLNE.cialoAI,
    zapamietajKlucz: u.zapamietajKlucz === true,
    ...(typeof u.sparowano === 'string' && !Number.isNaN(Date.parse(u.sparowano)) ? { sparowano: u.sparowano } : {}),
  };
}

export function zapiszUstawienia(u: Ustawienia) {
  localStorage.setItem(KLUCZ, JSON.stringify(u));
}

export function czytajKlucz(s: Silnik): string {
  return sessionStorage.getItem(kluczApi(s)) ?? localStorage.getItem(kluczApi(s)) ?? '';
}

/** Zapisuje klucz tam, gdzie każe „Zapamiętaj”; z drugiego magazynu go usuwa. Pusty = zapomnij. */
export function zapiszKlucz(s: Silnik, klucz: string, zapamietaj: boolean) {
  sessionStorage.removeItem(kluczApi(s));
  localStorage.removeItem(kluczApi(s));
  if (klucz) (zapamietaj ? localStorage : sessionStorage).setItem(kluczApi(s), klucz);
}

export function zapomnijWszystkieKlucze() {
  for (const s of SILNIKI) { sessionStorage.removeItem(kluczApi(s)); localStorage.removeItem(kluczApi(s)); }
}

/** Własny adres: https albo lokalny http (127.0.0.1 / localhost). Zwraca bazę bez końcowego „/”. */
export function poprawnyAdres(adres: string): string | null {
  try {
    const u = new URL(adres.trim());
    const lokalny = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && lokalny)) return null;
    if (u.username || u.password) return null;
    return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
  } catch { return null; }
}

export interface WynikPolaczenia { ok: boolean; tekst: string; modele?: string[]; /** model do gry wybrany przez most (Skarbiec) */ domyslny?: string }

/** Jedno krótkie zapytanie o listę modeli: czy silnik odpowiada i czy klucz pasuje. Nic nie generuje. */
export async function sprawdzPolaczenie(u: Ustawienia, klucz: string): Promise<WynikPolaczenia> {
  let adres: string, naglowki: Record<string, string> = {};
  if (przezKatedre(u.silnik, klucz)) return sprawdzSkarbiec(u);
  if (u.silnik === 'lokalny') adres = `${MOST}/api/ollama/models`;
  else {
    if (!klucz && u.silnik !== 'custom') return { ok: false, tekst: t('Wpisz klucz API.', 'Enter an API key.') };
    if (u.silnik === 'gemini') { adres = 'https://generativelanguage.googleapis.com/v1beta/models'; naglowki = { 'x-goog-api-key': klucz }; }
    else if (u.silnik === 'groq') adres = 'https://api.groq.com/openai/v1/models';
    else if (u.silnik === 'gpt') adres = 'https://api.openai.com/v1/models';
    else {
      const baza = poprawnyAdres(u.adres);
      if (!baza) return { ok: false, tekst: t('Adres ma być https://… (albo http://127.0.0.1 / localhost) bez loginu w adresie.', 'The address must be https://… (or http://127.0.0.1 / localhost) with no login in it.') };
      adres = `${baza}/models`;
    }
    if (u.silnik !== 'gemini' && klucz) naglowki = { Authorization: `Bearer ${klucz}` };
  }
  let r: Response;
  try { r = await fetch(adres, { headers: naglowki, signal: AbortSignal.timeout(10_000) }); }
  catch (e) {
    return { ok: false, tekst: u.silnik === 'lokalny' ? t('Most nie odpowiada — czy wiesio-bridge działa?', 'The bridge does not answer — is wiesio-bridge running?') : t(`Brak odpowiedzi (sieć albo dostawca nie wpuszcza zapytań z przeglądarki): ${(e as Error).message}`, `No answer (network, or the provider blocks browser requests): ${(e as Error).message}`) };
  }
  if ((r.status === 401 || r.status === 403) && u.silnik === 'lokalny') return { ok: false, tekst: GOSC_PRZEZ_TUNEL ? TEKST_GOSCIA : t(`Most odmówił (${r.status}) — Straż wpuszcza do Ollamy tylko tę maszynę.`, `The bridge refused (${r.status}) — the Guard lets only this machine use Ollama.`) };
  if (r.status === 401 || r.status === 403) return { ok: false, tekst: t(`Dostawca odrzucił klucz (${r.status}).`, `The provider rejected the key (${r.status}).`) };
  if (!r.ok) return { ok: false, tekst: t(`Dostawca odpowiedział błędem ${r.status}.`, `The provider answered with error ${r.status}.`) };
  let j: Record<string, unknown>;
  try { j = await r.json() as Record<string, unknown>; } catch { return { ok: false, tekst: t('Odpowiedź nie jest JSON-em — to chyba nie ten adres.', 'The answer is not JSON — probably the wrong address.') }; }
  const modele = (Array.isArray(j.models) ? j.models : Array.isArray(j.data) ? j.data : [])
    .map((x: unknown) => typeof x === 'string' ? x : (x as { id?: string; name?: string })?.id ?? (x as { name?: string })?.name ?? '')
    .filter((x: string) => x).map((x: string) => x.replace(/^models\//, '')).slice(0, 200);
  if (u.silnik === 'lokalny' && typeof j.error === 'string') return { ok: false, tekst: t(`Most działa, ale Ollama nie: ${j.error}`, `The bridge works, but Ollama does not: ${j.error}`) };
  return { ok: true, tekst: t(`✓ Połączono — ${modele.length} modeli do wyboru.`, `✓ Connected — ${modele.length} models to choose from.`), modele };
}

/** 🏛️ Klucz ze Skarbca: most sam pyta dostawcę o listę modeli; do gry wraca lista i model domyślny, klucz nigdy. */
async function sprawdzSkarbiec(u: Ustawienia): Promise<WynikPolaczenia> {
  let r: Response;
  try { r = await fetch(`${MOST}/api/towarzysz/modele/${u.silnik}`, { signal: AbortSignal.timeout(20_000) }); }
  catch { return { ok: false, tekst: t('Most nie odpowiada — czy wiesio-bridge działa? (albo wpisz własny klucz)', 'The bridge does not answer — is wiesio-bridge running? (or enter your own key)') }; }
  const j = await r.json().catch(() => ({})) as { success?: boolean; message?: string; modele?: string[]; domyslny?: string };
  if ((r.status === 401 || r.status === 403) && GOSC_PRZEZ_TUNEL) return { ok: false, tekst: TEKST_GOSCIA };
  if (r.status === 404) return { ok: false, tekst: t('Most jeszcze nie zna kluczy ze Skarbca — zrestartuj most (albo wpisz własny klucz).', 'The bridge does not know Vault keys yet — restart the bridge (or enter your own key).') };
  if (!r.ok || !j.success) return { ok: false, tekst: j.message ?? t(`Most odpowiedział błędem ${r.status}.`, `The bridge answered with error ${r.status}.`) };
  const modele = j.modele ?? [];
  return { ok: true, tekst: t(`✓ Klucz ze Skarbca Katedry — ${modele.length} modeli, do gry: ${j.domyslny || '—'}.`, `✓ Key from the Cathedral Vault — ${modele.length} models, for the game: ${j.domyslny || '—'}.`), modele, domyslny: j.domyslny };
}

// ── 🔗 Parowanie z własną Katedrą (Most Wiesia) ──
/** Modele, które nie nadają się do gry: chmura Ollamy (wysyła dane poza maszynę), obrazy, embeddingi. */
const NIE_DO_GRY = /(:cloud|-cloud|embed|image|diffusion|whisper|tts)/i;
/** Kolejność wyboru: szybki i rozsądny po polsku najpierw; wolniejsze i mniejsze dalej. */
const ULUBIONE = ['gemma4:e4b', 'gemma4:12b', 'gemma4:latest', 'bielik', 'qwen3', 'gemma3:12b', 'llama3', 'gemma4:e2b', 'gemma3'];

/** Model do gry z listy Ollamy: obecny, jeśli jest i się nadaje; inaczej pierwszy z ulubionych; inaczej pierwszy, który się nadaje. */
export function wybierzModelGry(modele: readonly string[], obecny = ''): string {
  const dobre = modele.filter((m) => !NIE_DO_GRY.test(m));
  if (obecny && dobre.includes(obecny)) return obecny;
  for (const u of ULUBIONE) { const m = dobre.find((x) => x.toLowerCase() === u || x.toLowerCase().includes(u)); if (m) return m; }
  return dobre[0] ?? '';
}

/** Jedno kliknięcie: silnik lokalny, sprawdzenie mostu i Ollamy, model do gry wybrany i zapamiętany. */
export async function parujZKatedra(): Promise<WynikPolaczenia & { ustawienia: Ustawienia }> {
  const u: Ustawienia = { ...czytajUstawienia(), silnik: 'lokalny' };
  const w = await sprawdzPolaczenie(u, '');
  if (!w.ok) return { ...w, ustawienia: u };
  const model = wybierzModelGry(w.modele ?? [], u.model);
  if (!model) return { ok: false, tekst: t('Most i Ollama działają, ale nie ma modelu do gry (same chmurowe albo obrazowe). Pobierz np. gemma4:e4b.', 'Bridge and Ollama work, but there is no game model (only cloud or image ones). Pull e.g. gemma4:e4b.'), modele: w.modele, ustawienia: u };
  const nowe: Ustawienia = { ...u, model, sparowano: new Date().toISOString() };
  zapiszUstawienia(nowe);
  return { ok: true, tekst: t(`✓ Sparowano z Twoją Katedrą: ${w.modele?.length ?? 0} modeli, do gry: ${model}.`, `✓ Paired with your Cathedral: ${w.modele?.length ?? 0} models, for the game: ${model}.`), modele: w.modele, ustawienia: nowe };
}
