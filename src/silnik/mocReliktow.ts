/**
 * 🌀 Relikty z TeoQuest, które przyszły portalem, mają tu moc. Każdy należy do jednego ze stworków, a stworek wnosi swoją:
 * 1 relikt = I, 3 = II, 5 = III stopień; komplet całej drużyny dokłada każdemu o jeden stopień więcej.
 * Talizman też się liczy: każda jego cecha należy do jednego ze stworków, a im rzadszy talizman, tym za więcej reliktów stoi.
 * Dane daje Przystań GRV mostu (`window.__grv`, zdarzenie `grv:ekwipunek`): relikt jest tylko w jednej grze naraz, więc moc znika
 * tutaj w chwili, gdy drużyna zabierze go z powrotem. Bez mostu, u gościa i na telefonie z tunelu nic się nie zmienia.
 */
export type Stworek = 'krzemik' | 'ksiezycak' | 'morzyk' | 'klepsydrak';
export interface Przybysz { id: string; z: string; przedmiot: { postac?: string; rodzaj?: string; rzadkosc?: string; cechy?: string[] } | null }
export type Moce = Record<Stworek, number>;
const KTO: Stworek[] = ['krzemik', 'ksiezycak', 'morzyk', 'klepsydrak'];
const CZYJA: Record<string, Stworek> = { sila: 'krzemik', oslona: 'krzemik', krytyk: 'ksiezycak', moc: 'ksiezycak', zdrowie: 'morzyk', leczenie: 'morzyk', odnowa: 'morzyk', tempo: 'klepsydrak', iskra: 'klepsydrak' }, ZA_ILE: Record<string, number> = { pospolity: 1, rzadki: 1, epicki: 2, legendarny: 3 };
/** Ile „reliktów” wnosi przedmiot temu stworkowi. */
const waga = (p: NonNullable<Przybysz['przedmiot']>, k: Stworek): number => p.rodzaj === 'talizman' ? (Array.isArray(p.cechy) && p.cechy.some((c) => CZYJA[c] === k) ? ZA_ILE[p.rzadkosc ?? ''] ?? 1 : 0) : p.postac === k ? 1 : 0;

/** Stopnie 0–3 z listy przybyłych reliktów (czysta funkcja, testy). */
export function policzMoce(l: Przybysz[]): Moce {
  const z = l.filter((p) => p.z === 'teoquest' && p.przedmiot), kompletny = z.some((p) => p.przedmiot!.postac === 'druzyna');
  return Object.fromEntries(KTO.map((k) => { const n = z.reduce((a, p) => a + waga(p.przedmiot!, k), 0); return [k, Math.min(3, (n >= 5 ? 3 : n >= 3 ? 2 : n ? 1 : 0) + (kompletny ? 1 : 0))]; })) as Moce;
}
/** Co który stopień daje w Pokojach. Bieg Towarzysza AI liczy się do porównań modeli, więc tam relikty milczą. */
export const bonusBiegu = (st: number) => 1 + st * 0.06;
export const zasiegSzeptu = (st: number) => 4.5 + st * 1.2;
export const zasiegOdsloniecia = (st: number) => 2.2 + st * 0.6;
export function opisMocy(m: Moce): { pl: string; en: string }[] {
  const w: { pl: string; en: string }[] = [], raz = ['', 'jedną pomyłkę', 'dwie pomyłki', 'trzy pomyłki'], raz2 = ['', 'one mistake', 'two mistakes', 'three mistakes'];
  if (m.krzemik) w.push({ pl: `Krzemik: osłania płonące kule, wybaczą ${raz[m.krzemik]} w kolejności.`, en: `Flintling: shields the burning orbs, they forgive ${raz2[m.krzemik]} in the order.` });
  if (m.ksiezycak) w.push({ pl: 'Księżycak: ukryte skarby szepczą z daleka.', en: 'Moonling: hidden treasures whisper from farther away.' });
  if (m.morzyk) w.push({ pl: 'Morzyk: ukryte skarby odsłaniają się wcześniej.', en: 'Tideling: hidden treasures reveal themselves sooner.' });
  if (m.klepsydrak) w.push({ pl: `Klepsydrak: chodzisz o ${m.klepsydrak * 6}% szybciej.`, en: `Hourglassling: you walk ${m.klepsydrak * 6}% faster.` });
  return w;
}
let moce: Moce = policzMoce([]);
export const moc = (k: Stworek): number => moce[k];
/** Uruchamiane raz na starcie gry. Przystań pokazuje w swojej karcie linie z `__grvMoce`. */
export function sluchajPrzystani(): void {
  const okno = window as unknown as { __grv?: { przedmioty: Przybysz[] }; __grvMoce?: { pl: string; en: string }[] };
  const czytaj = () => { moce = policzMoce(okno.__grv?.przedmioty ?? []); okno.__grvMoce = opisMocy(moce); };
  czytaj(); window.addEventListener('grv:ekwipunek', czytaj);
}
