/**
 * 🔊 Szyna dźwięku gry — z niej Nagrywarka Eskapady bierze ścieżkę audio (Suweren 2026-12-16: „nie ma dźwięku w tym nagraniu”).
 *
 * Muzyka pokoju (`muzyka.ts`) i klipy scen (`media.ts`) rejestrują tu swoje elementy <audio>/<video>. Gdy nagrywarka
 * prosi o ścieżkę, każdy GRAJĄCY element oddaje kopię dźwięku przez `captureStream()`; kopie mieszamy w jednym
 * `AudioContext` do `MediaStreamDestination`. Element dalej gra normalnie w głośnikach — nic nie przepinamy, więc szyna
 * nie może zepsuć tego, co gracz słyszy.
 *
 * UCZCIWIE: ramka Spotify i YouTube (iframe) są poza zasięgiem strony — ich dźwięku w nagraniu nie będzie.
 * Wyciszenie gry (🔇 / M) zatrzymuje muzykę, więc nagranie też jest wtedy ciche. Ścieżka istnieje zawsze
 * (cisza, gdy nic nie gra), żeby plik miał stały układ: obraz + dźwięk.
 */
type ZCapture = HTMLMediaElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream };

const zrodla = new Set<HTMLMediaElement>();
const wezly = new WeakMap<HTMLMediaElement, { sciezka: string; wezel: MediaStreamAudioSourceNode }>();
let ctx: AudioContext | null = null;
let cel: MediaStreamAudioDestinationNode | null = null;

function podepnij(el: HTMLMediaElement) {
  if (!ctx || !cel || el.paused) return;
  void ctx.resume().catch(() => { /* bez gestu gracza — spróbujemy przy następnym */ });
  let s: MediaStream | undefined;
  try { s = (el as ZCapture).captureStream?.() ?? (el as ZCapture).mozCaptureStream?.(); } catch { return; }   // np. obcy adres bez CORS
  const tor = s?.getAudioTracks()[0];
  if (!tor) return;
  const stary = wezly.get(el);
  if (stary?.sciezka === tor.id) return;
  stary?.wezel.disconnect();
  const wezel = ctx.createMediaStreamSource(new MediaStream([tor]));
  wezel.connect(cel);
  wezly.set(el, { sciezka: tor.id, wezel });
}

/** Element z dźwiękiem gry (muzyka, klip sceny) — od teraz trafi do nagrania, gdy gra. */
export function zarejestruj(el: HTMLMediaElement) {
  if (zrodla.has(el)) return;
  zrodla.add(el);
  el.addEventListener('playing', () => podepnij(el));
  el.addEventListener('emptied', () => { wezly.get(el)?.wezel.disconnect(); wezly.delete(el); });
  podepnij(el);
}

/** Ścieżka audio do nagrania (cisza, gdy nic nie gra); null = przeglądarka bez Web Audio. */
export function sciezkaNagrania(): MediaStreamTrack | null {
  if (typeof AudioContext === 'undefined') return null;
  ctx ??= new AudioContext();
  if (!cel) {
    cel = ctx.createMediaStreamDestination();
    // 🔇 2026-12-18 (Nocny Bieg w `projekty-ai`: „Nagranie puste (mniej niż 1 KB)” dwa razy z rzędu): pokój, w którym nic
    // nie gra, zostawiał cel BEZ wejścia — Chrome nie liczy wtedy próbek, a MediaRecorder z obrazem + dźwiękiem czeka na
    // dźwięk i nie oddaje NIC, także obrazu. Stałe źródło zera trzyma ścieżkę żywą: prawdziwa cisza, nie szum.
    const cisza = ctx.createConstantSource();
    cisza.offset.value = 0;
    cisza.connect(cel);
    cisza.start();
  }
  void ctx.resume().catch(() => {});
  for (const el of zrodla) podepnij(el);
  return cel.stream.getAudioTracks()[0] ?? null;
}

// AudioContext rusza dopiero po geście gracza — każdy gest go budzi (nic nie gra sam z siebie)
if (typeof addEventListener === 'function') for (const z of ['pointerdown', 'keydown'] as const) addEventListener(z, () => { void ctx?.resume().catch(() => {}); });
