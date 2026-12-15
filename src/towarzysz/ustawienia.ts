/**
 * ⚙️ Ustawienia Towarzysza (RooM Companion, Faza 1): silnik AI, skórka postaci, kierunek drzewka.
 *
 * 🔑 Klucz API: wszystkie apki Huba stoją pod jednym adresem mostu, więc to, co trafi do localStorage, przeczyta
 * każda z nich. Dlatego klucz domyślnie żyje tylko do zamknięcia karty (sessionStorage); do localStorage idzie
 * dopiero po zaznaczeniu „Zapamiętaj na tym urządzeniu”. Klucz nie wychodzi nigdzie poza „Sprawdź połączenie”,
 * które wysyła go tylko do wybranego dostawcy (nagłówkiem, nigdy w adresie).
 */
import { MOST } from '../silnik/adresy.ts';

export const SILNIKI = ['lokalny', 'gemini', 'groq', 'gpt', 'custom'] as const;
export type Silnik = typeof SILNIKI[number];
export const OPIS_SILNIKA: Record<Silnik, string> = {
  lokalny: '🏠 Lokalny (Most / Ollama)', gemini: '☁️ Gemini', groq: '☁️ Groq', gpt: '☁️ GPT (OpenAI)', custom: '☁️ Własny adres (zgodny z OpenAI)',
};

export const SKORKI = ['pierwotna', 'mosiadz', 'lod', 'obsydian', 'witraz'] as const;
export type Skorka = typeof SKORKI[number];

export interface Ustawienia { silnik: Silnik; model: string; adres: string; skorka: Skorka; zapamietajKlucz: boolean }

const KLUCZ = 'room-companion:ustawienia';
const kluczApi = (s: Silnik) => `room-companion:klucz:${s}`;
const DOMYSLNE: Ustawienia = { silnik: 'lokalny', model: '', adres: '', skorka: 'pierwotna', zapamietajKlucz: false };

export function czytajUstawienia(): Ustawienia {
  let u: Partial<Ustawienia> = {};
  try { const v: unknown = JSON.parse(localStorage.getItem(KLUCZ) ?? '{}'); if (v && typeof v === 'object') u = v as Partial<Ustawienia>; } catch { /* domyślne */ }
  return {
    silnik: SILNIKI.includes(u.silnik as Silnik) ? u.silnik as Silnik : DOMYSLNE.silnik,
    model: typeof u.model === 'string' ? u.model.slice(0, 200) : '',
    adres: typeof u.adres === 'string' ? u.adres.slice(0, 300) : '',
    skorka: SKORKI.includes(u.skorka as Skorka) ? u.skorka as Skorka : DOMYSLNE.skorka,
    zapamietajKlucz: u.zapamietajKlucz === true,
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

export interface WynikPolaczenia { ok: boolean; tekst: string; modele?: string[] }

/** Jedno krótkie zapytanie o listę modeli: czy silnik odpowiada i czy klucz pasuje. Nic nie generuje. */
export async function sprawdzPolaczenie(u: Ustawienia, klucz: string): Promise<WynikPolaczenia> {
  let adres: string, naglowki: Record<string, string> = {};
  if (u.silnik === 'lokalny') adres = `${MOST}/api/ollama/models`;
  else {
    if (!klucz && u.silnik !== 'custom') return { ok: false, tekst: 'Wpisz klucz API.' };
    if (u.silnik === 'gemini') { adres = 'https://generativelanguage.googleapis.com/v1beta/models'; naglowki = { 'x-goog-api-key': klucz }; }
    else if (u.silnik === 'groq') adres = 'https://api.groq.com/openai/v1/models';
    else if (u.silnik === 'gpt') adres = 'https://api.openai.com/v1/models';
    else {
      const baza = poprawnyAdres(u.adres);
      if (!baza) return { ok: false, tekst: 'Adres ma być https://… (albo http://127.0.0.1 / localhost) bez loginu w adresie.' };
      adres = `${baza}/models`;
    }
    if (u.silnik !== 'gemini' && klucz) naglowki = { Authorization: `Bearer ${klucz}` };
  }
  let r: Response;
  try { r = await fetch(adres, { headers: naglowki, signal: AbortSignal.timeout(10_000) }); }
  catch (e) {
    return { ok: false, tekst: u.silnik === 'lokalny' ? 'Most nie odpowiada — czy wiesio-bridge działa?' : `Brak odpowiedzi (sieć albo dostawca nie wpuszcza zapytań z przeglądarki): ${(e as Error).message}` };
  }
  if (r.status === 401 || r.status === 403) return { ok: false, tekst: `Dostawca odrzucił klucz (${r.status}).` };
  if (!r.ok) return { ok: false, tekst: `Dostawca odpowiedział błędem ${r.status}.` };
  let j: Record<string, unknown>;
  try { j = await r.json() as Record<string, unknown>; } catch { return { ok: false, tekst: 'Odpowiedź nie jest JSON-em — to chyba nie ten adres.' }; }
  const modele = (Array.isArray(j.models) ? j.models : Array.isArray(j.data) ? j.data : [])
    .map((x: unknown) => typeof x === 'string' ? x : (x as { id?: string; name?: string })?.id ?? (x as { name?: string })?.name ?? '')
    .filter((x: string) => x).map((x: string) => x.replace(/^models\//, '')).slice(0, 200);
  if (u.silnik === 'lokalny' && typeof j.error === 'string') return { ok: false, tekst: `Most działa, ale Ollama nie: ${j.error}` };
  return { ok: true, tekst: `✓ Połączono — ${modele.length} modeli do wyboru.`, modele };
}
