/**
 * 🎲 Kreator Nowych Pokojów (Mini Katedra v3, Suweren 2026-12-15). Czysty, bez three.js i bez sieci: ten sam
 * motyw + mechaniki + ziarno = ten sam pokój, w przeglądarce i w teście Node.
 *
 * Pokój składa się z motywu wyglądu B (7 zestawów niżej) i 1–2 mechanik Core. Odpowiedzi losuje ziarno, a niesie je
 * wskazówka na ścianie — gracz nie zgaduje. Druga mechanika jest zamknięta, dopóki gracz nie rozwiąże pierwszej;
 * drzwi powrotu do Mini Katedry otwierają się po obu.
 *
 * Każdy pokój przechodzi trzy sprawdziany, zanim ktokolwiek go zobaczy:
 *   1. `oczyscManifest` (ten sam walidator, co pokoje z dysku),
 *   2. `sprawdzLancuch` (flagi: każdą zamkniętą rzecz da się otworzyć),
 *   3. `sprawdzDojscie` (podłoga: gracz dojdzie do każdej rzeczy z akcją).
 * Nie przeszedł = następna próba z tego samego ziarna (inne rozstawienie). Po PROB_MAX porażkach — odmowa z powodem.
 *
 * Bryły TYLKO z lekkiego katalogu (katalogObrysow.ts), muzyka tylko z 0.00G Christmas — gość przez tunel nie ma
 * dostępu do Składnicy, więc pokój do udostępnienia nie może z niej brać.
 *
 * ⚠️ WERSJA_GENERATORA: kod pokoju (`g1.…`) odtwarza pokój z ziarna, więc KAŻDA zmiana, która zmienia wynik dla
 * tego samego ziarna, podnosi wersję. Stare kody dostają wtedy odmowę zamiast innego pokoju pod tą samą nazwą.
 */
import { t, EN } from '../jezyk.ts';
import { MOTYWY_EN } from './generatorEn.ts';
import { oczyscManifest, type ManifestPokoju, type Obiekt, type Skarb, type Swiatlo, type Wiazka, type Akcja, type Motyw, type Ksztalt } from './manifest.ts';
import { sprawdzLancuch } from './lancuch.ts';
import { sprawdzDojscie, prostokat, type Prostokat } from './dojscie.ts';

export const WERSJA_GENERATORA = 1;
/** Świat pokojów gracza (nie ma go na dysku: pokoje żyją w przeglądarce i w linkach). */
export const SWIAT_GRACZA = 'moje-pokoje';
export const POWROT = { swiat: 'one-jo-puso', pokoj: 'mini-katedra' } as const;
export const PROB_MAX = 20;

export const MECHANIKI = ['zagadka', 'pokretlo', 'kurs', 'receptura', 'znicz', 'skarb', 'lustra'] as const;
export type Mechanika = (typeof MECHANIKI)[number];
export const OPIS_MECHANIK: Record<Mechanika, { nazwa: string; emoji: string }> = {
  zagadka: { nazwa: t('Zagadka z hasłem', 'Password riddle'), emoji: '🔤' },
  pokretlo: { nazwa: t('Pokrętła', 'Dials'), emoji: '🔁' },
  kurs: { nazwa: t('Astrolabium', 'Astrolabe'), emoji: '🧭' },
  receptura: { nazwa: t('Receptura', 'Recipe'), emoji: '⚗️' },
  znicz: { nazwa: t('Kule w kolejności', 'Orbs in order'), emoji: '🕯️' },
  skarb: { nazwa: t('Ukryty klucz', 'Hidden key'), emoji: '💎' },
  lustra: { nazwa: t('Lustra i promień', 'Mirrors and beam'), emoji: '🔆' },
};

const B = (id: string) => `skladnica:bryly/${id}/model.glb`;
const MUZ = (u: string) => `muzyka:Spotify_Releases/0.00G Christmas/${u}/original.mp3`;

interface Dekor { nazwa: string; ksztalt?: Ksztalt; bryla?: string; wysokosc: number; kolor?: string }
interface ZestawMotywu {
  nazwa: string; emoji: string;
  bok: { x: [number, number]; z: [number, number] }; wys: number;
  wyglad: ManifestPokoju['wyglad']; motyw: Motyw;
  otoczenie: { kolor: string; moc: number }; latarnia: string;
  muzyka: string;
  drzwi: { bryla: string; wysokosc: number; nazwa: string };
  /** stoi przy ścianach */
  dekory: Dekor[];
  /** pulpit zagadki i wskazówek */
  pulpit: Dekor;
  nazwy: { przed: string[]; po: string[] };
  hasla: string[];
  symbole: string[];
  tarcze: { nazwa: string; pozycje: string[] }[];
  skladniki: string[];
  kule: string[];
  zamkniete: string;
  powitanie: string;
}

/** 🎨 Siedem zestawów wyglądu B — kolory, materiały i światła wzięte z pokojów, które już stoją. */
export const MOTYWY: Record<string, ZestawMotywu> = {
  karczma: {
    nazwa: 'Karczma', emoji: '🍺', bok: { x: [10, 13], z: [9, 11] }, wys: 4,
    wyglad: { podloga: '#5a4029', sciany: '#6e4c2f', sufit: '#2a1c12', tlo: '#070504', mgla: 0 },
    motyw: { podloga: 'deski', sciany: 'deski', cokol: 'kamien', cokolWys: 1, belki: true, cienie: false, ekspozycja: 1.2 },
    otoczenie: { kolor: '#ffd9a8', moc: 0.6 }, latarnia: '#ffb35c', muzyka: MUZ('07_Simply Home'),
    drzwi: { bryla: B('drzwi-mosiezne-z-zebatkami'), wysokosc: 2.4, nazwa: 'Drzwi na zaplecze' },
    dekory: [
      { nazwa: 'Beczka piwa', ksztalt: 'beczka', wysokosc: 1, kolor: '#7a5230' }, { nazwa: 'Beczka miodu', ksztalt: 'beczka', wysokosc: 0.9, kolor: '#8a6036' },
      { nazwa: 'Ława', ksztalt: 'lawa', wysokosc: 0.5, kolor: '#6b4a2b' }, { nazwa: 'Stół biesiadny', ksztalt: 'stol', wysokosc: 0.8, kolor: '#7a5532' },
      { nazwa: 'Skrzynia z kuflami', bryla: B('skrzynia'), wysokosc: 0.6 },
    ],
    pulpit: { nazwa: 'Szynkwas z tabliczką', ksztalt: 'pulpit', wysokosc: 1.2, kolor: '#6b4a2b' },
    nazwy: { przed: ['Karczma', 'Gospoda', 'Szynk'], po: ['pod Złotym Kuflem', 'pod Wesołym Dzikiem', 'Trzech Sosów', 'na Rozstajach', 'pod Kogutem'] },
    hasla: ['KUFEL', 'PIWNICA', 'BIESIADA', 'SZYNKWAS', 'MIODOSYT', 'GOSPODA'],
    symbole: ['kufel', 'dzban', 'róg', 'beczka', 'świeca', 'chleb'],
    tarcze: [{ nazwa: 'Kurs wozu', pozycje: ['młyn', 'las', 'rzeka', 'targ'] }, { nazwa: 'Pora', pozycje: ['świt', 'południe', 'zmierzch', 'noc'] }, { nazwa: 'Toast', pozycje: ['za zdrowie', 'za drogę', 'za gospodarza'] }],
    skladniki: ['miód', 'chmiel', 'słód', 'goździk', 'cynamon', 'jabłko'],
    kule: ['Kula Gospodarza', 'Kula Wędrowca', 'Kula Barda', 'Kula Kucharza'],
    zamkniete: 'Drzwi na zaplecze trzyma żelazna zasuwa. Coś w karczmie ją zwalnia.',
    powitanie: 'Gospodarz zamknął zaplecze i zostawił zagadki. Rozwiąż je, a drzwi zaprowadzą Cię z powrotem do Mini Katedry.',
  },
  zima: {
    nazwa: 'Zima', emoji: '❄️', bok: { x: [10, 12], z: [10, 13] }, wys: 6,
    wyglad: { podloga: '#7f848c', sciany: '#8c9097', sufit: '#1b1f27', tlo: '#05070b', mgla: 0.08 },
    motyw: { podloga: 'kamien', sciany: 'kamien', cokol: null, cokolWys: 0, belki: true, cienie: false, ekspozycja: 1.15, snieg: 0.5 },
    otoczenie: { kolor: '#b8c8e8', moc: 0.7 }, latarnia: '#ffb46b', muzyka: MUZ('02_Silent Cathedral'),
    drzwi: { bryla: B('drzwi-alchemiczne'), wysokosc: 2.5, nazwa: 'Oszronione drzwi' },
    dekory: [
      { nazwa: 'Lodowa pieczęć', bryla: B('postument-z-lodowa-pieczecia'), wysokosc: 1.2 }, { nazwa: 'Dzwon', bryla: B('mosiezny-dzwon'), wysokosc: 0.7 },
      { nazwa: 'Ława', ksztalt: 'lawa', wysokosc: 0.5, kolor: '#5a4632' }, { nazwa: 'Świecznik', ksztalt: 'swiecznik', wysokosc: 1.4, kolor: '#8a7a5a' },
      { nazwa: 'Skrzynia', bryla: B('skrzynia'), wysokosc: 0.6 },
    ],
    pulpit: { nazwa: 'Pulpit z księgą', ksztalt: 'pulpit', wysokosc: 1.25, kolor: '#5a4632' },
    nazwy: { przed: ['Zimowa', 'Mroźna', 'Śnieżna'], po: ['Kaplica', 'Nawa', 'Krypta', 'Wieża Dzwonów'] },
    hasla: ['SZRON', 'ZAMIEC', 'SOPEL', 'ZIMORODEK', 'GWIAZDKA', 'KOLEDA'],
    symbole: ['płatek', 'sopel', 'gwiazda', 'dzwon', 'świeca', 'jodła'],
    tarcze: [{ nazwa: 'Wiatr', pozycje: ['północny', 'wschodni', 'południowy', 'zachodni'] }, { nazwa: 'Dzwon', pozycje: ['cichy', 'średni', 'wielki'] }, { nazwa: 'Gwiazda', pozycje: ['Polarna', 'Wieczorna', 'Poranna', 'Spadająca'] }],
    skladniki: ['śnieg', 'sopel', 'żywica', 'jagoda', 'goździk', 'igła jodły'],
    kule: ['Kula Szronu', 'Kula Zamieci', 'Kula Gwiazdy', 'Kula Kolędy'],
    zamkniete: 'Drzwi skuwa lód. Trzeba go stopić rozwiązaniem.',
    powitanie: 'Śnieg zasypał wyjście. Rozwiąż zagadki kaplicy, a lód puści drzwi do Mini Katedry.',
  },
  skladnica: {
    nazwa: 'Składnica', emoji: '📚', bok: { x: [11, 14], z: [10, 12] }, wys: 5.5,
    wyglad: { podloga: '#6e4c31', sciany: '#857a6d', sufit: '#2a1f17', tlo: '#0b0806', mgla: 0 },
    motyw: { podloga: 'deski', sciany: 'kamien', cokol: null, cokolWys: 0, belki: true, cienie: false, ekspozycja: 1.2 },
    otoczenie: { kolor: '#ffe2bf', moc: 0.6 }, latarnia: '#ffb062', muzyka: MUZ('03_Wiwu-Wiwu in the Snow'),
    drzwi: { bryla: B('pancerny-wlaz-skarbca'), wysokosc: 2.4, nazwa: 'Pancerny właz' },
    dekory: [
      { nazwa: 'Regał archiwisty', bryla: B('regal-archiwisty-z-krysztalami'), wysokosc: 2.2 }, { nazwa: 'Skrzynia archiwum', bryla: B('skrzynia'), wysokosc: 0.7 },
      { nazwa: 'Beczka', ksztalt: 'beczka', wysokosc: 0.9, kolor: '#6e4c31' }, { nazwa: 'Kryształ na postumencie', bryla: B('postument-z-krysztalem'), wysokosc: 1.1 },
      { nazwa: 'Płyta', ksztalt: 'plyta', wysokosc: 1.6, kolor: '#7a6a5a' },
    ],
    pulpit: { nazwa: 'Pulpit archiwisty', ksztalt: 'pulpit', wysokosc: 1.2, kolor: '#5c4330' },
    nazwy: { przed: ['Komnata', 'Archiwum', 'Skarbiec'], po: ['Zapomnianych Brył', 'Kryształów', 'Szeptów', 'Starych Map'] },
    hasla: ['ARCHIWUM', 'KRYSZTAL', 'PERGAMIN', 'SKARBIEC', 'INDEKS', 'KATALOG'],
    symbole: ['klucz', 'kryształ', 'zwój', 'pieczęć', 'oko', 'księga'],
    tarcze: [{ nazwa: 'Półka', pozycje: ['górna', 'środkowa', 'dolna'] }, { nazwa: 'Regał', pozycje: ['pierwszy', 'drugi', 'trzeci', 'czwarty'] }, { nazwa: 'Barwa', pozycje: ['błękit', 'fiolet', 'złoto', 'zieleń'] }],
    skladniki: ['tusz', 'wosk', 'pył kryształu', 'pergamin', 'sepia', 'laka'],
    kule: ['Kula Indeksu', 'Kula Pieczęci', 'Kula Mapy', 'Kula Zwoju'],
    zamkniete: 'Właz jest zaryglowany od środka. Mechanizm czeka na znak.',
    powitanie: 'Archiwista zaryglował właz. Odczytaj, co zostawił, a właz wypuści Cię do Mini Katedry.',
  },
  statek: {
    nazwa: 'Statek', emoji: '⚓', bok: { x: [11, 14], z: [9, 12] }, wys: 4.6,
    wyglad: { podloga: '#5c3e27', sciany: '#4d3423', sufit: '#1d130b', tlo: '#070504', mgla: 0.04 },
    motyw: { podloga: 'deski', sciany: 'deski', cokol: null, cokolWys: 0, belki: true, cienie: false, ekspozycja: 1.35 },
    otoczenie: { kolor: '#ffd9b0', moc: 0.8 }, latarnia: '#ffb062', muzyka: MUZ('01_The Simple Light'),
    drzwi: { bryla: B('drzwi-grodziowe-z-kolem-sterowym'), wysokosc: 2.45, nazwa: 'Grodź' },
    dekory: [
      { nazwa: 'Beczka prochu', ksztalt: 'beczka', wysokosc: 1, kolor: '#5c3e27' }, { nazwa: 'Beczka wody', ksztalt: 'beczka', wysokosc: 0.9, kolor: '#4a3a2a' },
      { nazwa: 'Skrzynia ładunku', ksztalt: 'skrzynia', wysokosc: 0.7, kolor: '#6a4a2a' }, { nazwa: 'Skrzynia kapitana', bryla: B('skrzynia'), wysokosc: 0.7 },
      { nazwa: 'Maszt', ksztalt: 'kolumna', wysokosc: 4.4, kolor: '#5a3c22' },
    ],
    pulpit: { nazwa: 'Pulpit nawigatora', ksztalt: 'pulpit', wysokosc: 1.2, kolor: '#4d3423' },
    nazwy: { przed: ['Ładownia', 'Kajuta', 'Pokład'], po: ['„Złotej Mewy”', '„Cichej Fali”', '„Wiwu-Wiwu”', '„Gwiazdy Zatoki”'] },
    hasla: ['KOTWICA', 'BUSOLA', 'MARYNARZ', 'SZKWAL', 'BOSMAN', 'LATARNIA'],
    symbole: ['kotwica', 'ster', 'mewa', 'fala', 'gwiazda', 'lina'],
    tarcze: [{ nazwa: 'Kurs', pozycje: ['północ', 'wschód', 'południe', 'zachód'] }, { nazwa: 'Gwiazda', pozycje: ['Polarna', 'Syriusz', 'Wega', 'Kapella'] }, { nazwa: 'Port', pozycje: ['Zatoka', 'Wyspa', 'Przylądek'] }],
    skladniki: ['rum', 'sól', 'smoła', 'limonka', 'pieprz', 'imbir'],
    kule: ['Kula Bosmana', 'Kula Sternika', 'Kula Kapitana', 'Kula Majtka'],
    zamkniete: 'Grodź trzyma ciśnienie. Koło ani drgnie, dopóki statek nie dostanie znaku.',
    powitanie: 'Sztorm zatrzasnął grodzie. Rozwiąż zagadki ładowni, a grodź zaprowadzi Cię do Mini Katedry.',
  },
  latarnia: {
    nazwa: 'Latarnia', emoji: '🗼', bok: { x: [10, 13], z: [10, 12] }, wys: 5,
    wyglad: { podloga: '#6a4a2e', sciany: '#7d7468', sufit: '#22190f', tlo: '#05070c', mgla: 0.03 },
    motyw: { podloga: 'deski', sciany: 'kamien', cokol: null, cokolWys: 0, belki: true, cienie: false, ekspozycja: 1.3 },
    otoczenie: { kolor: '#c9d6ff', moc: 0.7 }, latarnia: '#ffb062', muzyka: MUZ('05_The Lighthouse in December'),
    drzwi: { bryla: B('drzwi-mosiezne-z-zebatkami'), wysokosc: 2.55, nazwa: 'Mosiężne drzwi' },
    dekory: [
      { nazwa: 'Beczka nafty', ksztalt: 'beczka', wysokosc: 0.9, kolor: '#5a4a3a' }, { nazwa: 'Skrzynia knotów', ksztalt: 'skrzynia', wysokosc: 0.6, kolor: '#6a4a2e' },
      { nazwa: 'Świecznik', ksztalt: 'swiecznik', wysokosc: 1.4, kolor: '#8a7a5a' }, { nazwa: 'Stół latarnika', ksztalt: 'stol', wysokosc: 0.8, kolor: '#5c4330' },
      { nazwa: 'Dzwon mgłowy', bryla: B('mosiezny-dzwon'), wysokosc: 0.7 },
    ],
    pulpit: { nazwa: 'Dziennik latarnika', ksztalt: 'pulpit', wysokosc: 1.2, kolor: '#5c4330' },
    nazwy: { przed: ['Latarnia', 'Strażnica', 'Wieża'], po: ['w Grudniu', 'Mglistego Przylądka', 'Północnej Zatoki', 'Starego Latarnika'] },
    hasla: ['SOCZEWKA', 'PROMIEN', 'MGLA', 'PRZYLADEK', 'LATARNIK', 'SYGNAL'],
    symbole: ['promień', 'fala', 'mewa', 'gwiazda', 'soczewka', 'statek'],
    tarcze: [{ nazwa: 'Sygnał', pozycje: ['krótki', 'długi', 'podwójny'] }, { nazwa: 'Mgła', pozycje: ['rzadka', 'gęsta', 'morska', 'nocna'] }, { nazwa: 'Kierunek', pozycje: ['ląd', 'morze', 'zatoka', 'przylądek'] }],
    skladniki: ['nafta', 'knot', 'olej', 'szkło', 'sól', 'mosiądz'],
    kule: ['Kula Świtu', 'Kula Mgły', 'Kula Zmierzchu', 'Kula Burzy'],
    zamkniete: 'Mosiężne zębatki stoją. Latarnia czeka, aż ktoś odczyta jej znaki.',
    powitanie: 'Latarnik zostawił znaki dla statków. Odczytaj je, a mosiężne drzwi zaprowadzą Cię do Mini Katedry.',
  },
  alchemik: {
    nazwa: 'Alchemik', emoji: '⚗️', bok: { x: [11, 13], z: [10, 12] }, wys: 5,
    wyglad: { podloga: '#5e4a36', sciany: '#7a7266', sufit: '#1f170f', tlo: '#05070c', mgla: 0.025 },
    motyw: { podloga: 'deski', sciany: 'kamien', cokol: null, cokolWys: 0, belki: true, cienie: false, ekspozycja: 1.4 },
    otoczenie: { kolor: '#ffe2b8', moc: 0.7 }, latarnia: '#ffb062', muzyka: MUZ('06_Seven Sparks Around the Fire'),
    drzwi: { bryla: B('drzwi-alchemiczne'), wysokosc: 2.5, nazwa: 'Kryształowe drzwi' },
    dekory: [
      { nazwa: 'Regał z eliksirami', bryla: B('regal-z-eliksirami'), wysokosc: 2 }, { nazwa: 'Piec z alembikiem', bryla: B('piec-z-alembikiem'), wysokosc: 1.8 },
      { nazwa: 'Stół alchemika', ksztalt: 'stol', wysokosc: 0.8, kolor: '#5e4a36' }, { nazwa: 'Beczka popiołu', ksztalt: 'beczka', wysokosc: 0.8, kolor: '#4a3a2a' },
      { nazwa: 'Skrzynia odczynników', ksztalt: 'skrzynia', wysokosc: 0.6, kolor: '#5c4330' },
    ],
    pulpit: { nazwa: 'Pulpit z recepturą', ksztalt: 'pulpit', wysokosc: 1.2, kolor: '#4a3a2a' },
    nazwy: { przed: ['Pracownia', 'Laboratorium', 'Wieża'], po: ['Alchemika', 'Siedmiu Iskier', 'Złotego Alembiku', 'Zielonego Płomienia'] },
    hasla: ['ALEMBIK', 'RTEC', 'SIARKA', 'ELIKSIR', 'KAMIEN', 'TYGIEL'],
    symbole: ['ogień', 'woda', 'ziemia', 'powietrze', 'sól', 'rtęć'],
    tarcze: [{ nazwa: 'Żywioł', pozycje: ['ogień', 'woda', 'ziemia', 'powietrze'] }, { nazwa: 'Faza', pozycje: ['czernienie', 'bielenie', 'czerwienienie'] }, { nazwa: 'Metal', pozycje: ['ołów', 'cyna', 'srebro', 'złoto'] }],
    skladniki: ['siarka', 'rtęć', 'sól', 'popiół', 'rosa', 'smocza łuska'],
    kule: ['Kula Ognia', 'Kula Wody', 'Kula Ziemi', 'Kula Powietrza'],
    zamkniete: 'Kryształ zamka jest mętny. Rozjaśni go tylko dokończone dzieło.',
    powitanie: 'Alchemik zostawił niedokończone dzieło. Dokończ je, a kryształowe drzwi poprowadzą Cię do Mini Katedry.',
  },
  sanktuarium: {
    nazwa: 'Sanktuarium', emoji: '🏛️', bok: { x: [11, 14], z: [10, 13] }, wys: 6,
    wyglad: { podloga: '#e4dccd', sciany: '#b7a88f', sufit: '#2a2218', tlo: '#05060a', mgla: 0.015 },
    motyw: { podloga: 'marmur', sciany: 'kamien', cokol: null, cokolWys: 0, belki: true, cienie: false, ekspozycja: 1.2 },
    otoczenie: { kolor: '#ffe9c4', moc: 0.85 }, latarnia: '#ffc27a', muzyka: MUZ('04_Golden Pause at Midnight'),
    drzwi: { bryla: B('drzwi-alchemiczne'), wysokosc: 2.5, nazwa: 'Złote drzwi' },
    dekory: [
      { nazwa: 'Kryształ na postumencie', bryla: B('postument-z-krysztalem'), wysokosc: 1.1 }, { nazwa: 'Kolumna z kulą', bryla: B('kolumna-z-kula'), wysokosc: 3 },
      { nazwa: 'Okrągły podest', bryla: B('okragly-podest'), wysokosc: 0.15 }, { nazwa: 'Ława', ksztalt: 'lawa', wysokosc: 0.5, kolor: '#8a7a5a' },
    ],
    pulpit: { nazwa: 'Pulpit z pieczęcią', bryla: B('postument-z-krysztalem'), wysokosc: 1.2 },
    nazwy: { przed: ['Sanktuarium', 'Sala', 'Przedsionek'], po: ['Złotej Pauzy', 'Siedmiu Nut', 'Ciszy', 'Gwiazd'] },
    hasla: ['PAUZA', 'CISZA', 'HARMONIA', 'MARMUR', 'PORTAL', 'ZLOTO'],
    symbole: ['nuta', 'gwiazda', 'słońce', 'księżyc', 'pióro', 'klucz'],
    tarcze: [{ nazwa: 'Nuta', pozycje: ['do', 're', 'mi', 'fa', 'sol'] }, { nazwa: 'Gwiazda', pozycje: ['pierwsza', 'druga', 'trzecia'] }, { nazwa: 'Pora', pozycje: ['świt', 'południe', 'północ'] }],
    skladniki: ['kadzidło', 'mirra', 'złoty pył', 'woda źródlana', 'płatek róży', 'wosk'],
    kule: ['Kula Ciszy', 'Kula Pauzy', 'Kula Harmonii', 'Kula Gwiazdy'],
    zamkniete: 'Złote drzwi milczą. Otworzy je dopiero harmonia sali.',
    powitanie: 'Sanktuarium strzeże swojej ciszy. Przywróć jej harmonię, a złote drzwi zaprowadzą Cię do Mini Katedry.',
  },
};
export type IdMotywu = keyof typeof MOTYWY;
/** Polskie hasła sprzed nakładki EN — `haslaPoPolsku` (nakładka EN pokoju zbudowanego po polsku). */
const HASLA_PL: Record<string, string[]> = Object.fromEntries(Object.entries(MOTYWY).map(([id, m]) => [id, [...m.hasla]]));
// 🌐 EN: te same motywy, podpisane po angielsku (listy tej samej długości — szczegóły w generatorEn.ts)
if (EN) for (const [id, m] of Object.entries(MOTYWY)) {
  const e = MOTYWY_EN[id];
  if (!e) continue;
  m.nazwa = e.nazwa; m.drzwi.nazwa = e.drzwi; m.pulpit.nazwa = e.pulpit;
  m.dekory.forEach((d, i) => { d.nazwa = e.dekory[i] ?? d.nazwa; });
  Object.assign(m, { nazwy: e.nazwy, hasla: e.hasla, symbole: e.symbole, tarcze: e.tarcze, skladniki: e.skladniki, kule: e.kule, zamkniete: e.zamkniete, powitanie: e.powitanie });
}

export const ID_MOTYWOW = Object.keys(MOTYWY) as IdMotywu[];

/**
 * 🌐 Hasła z powrotem po polsku (tylko proces nakładki EN, Budowniczy 2026-12-18). Angielskie hasło ma inną liczbę
 * liter, a tasowanie liter zużywa los — rozstawienie by się rozjechało. Z polskim hasłem EN-owy generator stawia TEN
 * SAM pokój co polski (te same id, pozycje, odpowiedzi), różnią się tylko napisy — z nich powstaje `<pokój>.en.json`.
 */
export function haslaPoPolsku(): void {
  for (const [id, m] of Object.entries(MOTYWY)) if (HASLA_PL[id]) m.hasla = [...HASLA_PL[id]];
}

/** mulberry32 — mały, szybki i ten sam w każdej przeglądarce */
function generatorLiczb(ziarno: number) {
  let a = ziarno >>> 0;
  const los = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const zakres = (a0: number, a1: number) => a0 + los() * (a1 - a0);
  const calk = (a0: number, a1: number) => Math.floor(zakres(a0, a1 + 1));
  const wybierz = <T>(l: readonly T[]): T => l[Math.floor(los() * l.length)];
  const tasuj = <T>(l: readonly T[]): T[] => { const k = [...l]; for (let i = k.length - 1; i > 0; i--) { const j = Math.floor(los() * (i + 1)); [k[i], k[j]] = [k[j], k[i]]; } return k; };
  return { los, zakres, calk, wybierz, tasuj };
}
type Los = ReturnType<typeof generatorLiczb>;

const r2 = (n: number) => Math.round(n * 100) / 100 || 0;   // bez -0 (JSON i tak by go zgubił)
const zachodzi = (a: Prostokat, b: Prostokat, odstep: number) =>
  a.x0 < b.x1 + odstep && b.x0 < a.x1 + odstep && a.z0 < b.z1 + odstep && b.z0 < a.z1 + odstep;

export interface ZamowieniePokoju { motyw: IdMotywu | string; mechaniki: Mechanika[]; ziarno: number }
export type WynikGeneratora =
  | { ok: true; manifest: ManifestPokoju; proby: number; kod: string }
  | { ok: false; manifest: null; proby: number; bledy: string[] };

/** Kod pokoju do wpisania lub podania dalej: `g1.karczma.zagadka+znicz.483920`. */
export const kodPokoju = (z: ZamowieniePokoju) => `g${WERSJA_GENERATORA}.${z.motyw}.${z.mechaniki.join('+')}.${z.ziarno >>> 0}`;
export function czytajKod(kod: string): ZamowieniePokoju | { blad: string } {
  const m = kod.trim().match(/^g(\d+)\.([a-z]+)\.([a-z+]+)\.(\d{1,10})$/);
  if (!m) return { blad: t('To nie jest kod pokoju (wygląda tak: g1.karczma.zagadka+znicz.483920).', 'This is not a room code (it looks like this: g1.karczma.zagadka+znicz.483920).') };
  if (Number(m[1]) !== WERSJA_GENERATORA) return { blad: t(`Ten kod jest z generatora w wersji ${m[1]}, a gra ma wersję ${WERSJA_GENERATORA} — poproś o link z całym pokojem albo plik .json.`, `This code comes from generator version ${m[1]}, but the game has version ${WERSJA_GENERATORA} — ask for a link with the whole room or a .json file.`) };
  const mech = m[3].split('+');
  const blad = zlyZamowienie({ motyw: m[2], mechaniki: mech as Mechanika[], ziarno: Number(m[4]) });
  return blad ? { blad } : { motyw: m[2], mechaniki: mech as Mechanika[], ziarno: Number(m[4]) >>> 0 };
}
function zlyZamowienie(z: ZamowieniePokoju): string | null {
  if (!(z.motyw in MOTYWY)) return t(`nie znam motywu „${z.motyw}” (są: ${ID_MOTYWOW.join(', ')})`, `unknown theme “${z.motyw}” (available: ${ID_MOTYWOW.join(', ')})`);
  if (!Array.isArray(z.mechaniki) || z.mechaniki.length < 1 || z.mechaniki.length > 2) return t('wybierz 1 albo 2 mechaniki', 'choose 1 or 2 mechanics');
  for (const x of z.mechaniki) if (!(MECHANIKI as readonly string[]).includes(x)) return t(`nie znam mechaniki „${x}”`, `unknown mechanic “${x}”`);
  if (z.mechaniki.length === 2 && z.mechaniki[0] === z.mechaniki[1]) return t('dwie różne mechaniki', 'two different mechanics');
  if (!Number.isInteger(z.ziarno) || z.ziarno < 0 || z.ziarno > 0xffffffff) return 'ziarno: liczba całkowita 0…4294967295';
  return null;
}

/** Losowe zamówienie (przycisk „🎲 Losuj”). */
export function losoweZamowienie(los = Math.random): ZamowieniePokoju {
  const motyw = ID_MOTYWOW[Math.floor(los() * ID_MOTYWOW.length)];
  const pierwsza = MECHANIKI[Math.floor(los() * MECHANIKI.length)];
  const reszta = MECHANIKI.filter((m) => m !== pierwsza);
  const mechaniki: Mechanika[] = los() < 0.6 ? [pierwsza, reszta[Math.floor(los() * reszta.length)]] : [pierwsza];
  return { motyw, mechaniki, ziarno: Math.floor(los() * 0x100000000) >>> 0 };
}

export function generujPokoj(z: ZamowieniePokoju): WynikGeneratora {
  const zly = zlyZamowienie(z);
  if (zly) return { ok: false, manifest: null, proby: 0, bledy: [zly] };
  const ostatnie: string[] = [];
  for (let proba = 0; proba < PROB_MAX; proba++) {
    const m = sprobuj(z, generatorLiczb((z.ziarno ^ Math.imul(proba + 1, 0x9e3779b1)) >>> 0));
    if (typeof m === 'string') { ostatnie.push(m); continue; }
    const w = sprawdzPokojGracza(m);
    if (w.ok) return { ok: true, manifest: w.manifest, proby: proba + 1, kod: kodPokoju(z) };
    ostatnie.push(w.bledy[0]);
  }
  return { ok: false, manifest: null, proby: PROB_MAX, bledy: [t(`${PROB_MAX} prób rozstawienia nie przeszło sprawdzianów`, `${PROB_MAX} layout attempts failed the checks`), ...[...new Set(ostatnie)].slice(0, 5)] };
}

/**
 * ✅ Wszystkie trzy sprawdziany pokoju gracza (z Kreatora, linku albo pliku). Do tego: tylko świat gracza, bryły
 * i muzyka tylko z lekkiego katalogu, żadnych dialogów, obrazów i bram (one sięgają do plików, których gość nie ma).
 */
export function sprawdzPokojGracza(surowy: unknown): { ok: true; manifest: ManifestPokoju; bledy: [] } | { ok: false; manifest: null; bledy: string[] } {
  const w = oczyscManifest(surowy);
  if (!w.ok) return w;
  const m = w.manifest, bledy: string[] = [];
  if (m.swiat !== SWIAT_GRACZA) bledy.push(`świat: pokój gracza należy do „${SWIAT_GRACZA}” (jest „${m.swiat}”)`);
  for (const o of m.obiekty) {
    const a = o.akcja;
    if (a?.rodzaj === 'dialog' || a?.rodzaj === 'brama' || a?.rodzaj === 'stworz_ze_slowa' || a?.rodzaj === 'sklep_pokojow') bledy.push(`${o.id}: akcja „${a.rodzaj}” nie działa w pokoju gracza`);
    if (a?.rodzaj === 'wskazowka' && a.obraz) bledy.push(`${o.id}: obraz wskazówki nie działa w pokoju gracza`);
    if (a?.rodzaj === 'przejscie' && !(a.swiat === POWROT.swiat && a.pokoj === POWROT.pokoj)) bledy.push(`${o.id}: drzwi pokoju gracza prowadzą tylko do Mini Katedry`);
  }
  if (m.muzyka && !Object.values(MOTYWY).some((t) => t.muzyka === m.muzyka!.plik)) bledy.push('muzyka: tylko utwory lekkiego katalogu');
  // 🎧🎬 Spotify i sceny tylko w pokojach Katedry: link do pokoju gracza nie może pokazać dowolnego albumu ani filmu
  if (m.spotify) bledy.push('spotify: odtwarzacz Spotify nie działa w pokoju gracza');
  if (m.filmy?.length) bledy.push('filmy: sceny z YouTube nie działają w pokoju gracza');
  const l = sprawdzLancuch({ start: m.id, pokoje: new Map([[m.id, m]]) });
  bledy.push(...l.problemy);
  const d = sprawdzDojscie(m);
  bledy.push(...d.problemy);   // tu też „bryła spoza katalogu”
  return bledy.length ? { ok: false, manifest: null, bledy: bledy.slice(0, 20) } : { ok: true, manifest: m, bledy: [] };
}

// ─────────────────────────────── składanie pokoju ───────────────────────────────

interface Plac {
  pX: number; pZ: number; zajete: { p: Prostokat; id: string }[];
  /** strefy, których nic na podłodze nie zastawi: start, przed drzwiami, przed tablicami */
  wolne: Prostokat[];
  scianowe: { sciana: 'tyl' | 'lewa' | 'prawa'; od: number; do: number }[];
}

function sprobuj(z: ZamowieniePokoju, L: Los): ManifestPokoju | string {
  const T = MOTYWY[z.motyw as IdMotywu];
  const X = Math.round(L.zakres(...T.bok.x) * 2) / 2, Z = Math.round(L.zakres(...T.bok.z) * 2) / 2;
  const pX = X / 2, pZ = Z / 2;
  const plac: Plac = { pX, pZ, zajete: [], wolne: [], scianowe: [] };
  const obiekty: Obiekt[] = [], skarby: Skarb[] = [];
  const id = `g${WERSJA_GENERATORA}-${z.motyw}-${z.mechaniki.join("-")}-${(z.ziarno >>> 0).toString(36)}`;
  const nazwa = `${L.wybierz(T.nazwy.przed)} ${L.wybierz(T.nazwy.po)}`;

  // start z przodu, patrzy w głąb (−z)
  const start = { x: r2(L.zakres(-pX + 1.5, pX - 1.5)), z: r2(pZ - 1.2), obrot: 0 };
  plac.wolne.push({ x0: start.x - 1.2, x1: start.x + 1.2, z0: start.z - 1.2, z1: pZ });

  // drzwi powrotu w tylnej ścianie
  const ob = prostokat({ poz: [0, 0, 0], wysokosc: T.drzwi.wysokosc, bryla: T.drzwi.bryla, ksztalt: null });
  if (!ob) return 'drzwi spoza katalogu';
  const glebDrzwi = ob.z1 - ob.z0, szerDrzwi = ob.x1 - ob.x0;
  const dx = r2(L.zakres(-pX + 1.6, pX - 1.6));
  const drzwi: Obiekt = {
    id: 'drzwi-powrotu', nazwa: T.drzwi.nazwa, bryla: T.drzwi.bryla, ksztalt: null, kolor: null,
    poz: [dx, 0, r2(-pZ + glebDrzwi / 2 + 0.03)], obrot: 0, wysokosc: T.drzwi.wysokosc, kolizja: true,
    akcja: { rodzaj: 'przejscie', pokoj: POWROT.pokoj, swiat: POWROT.swiat },
  };
  obiekty.push(drzwi);
  postaw(plac, drzwi);
  plac.wolne.push({ x0: dx - szerDrzwi / 2 - 0.5, x1: dx + szerDrzwi / 2 + 0.5, z0: -pZ, z1: -pZ + glebDrzwi + 1.6 });
  plac.scianowe.push({ sciana: 'tyl', od: dx - szerDrzwi / 2 - 0.2, do: dx + szerDrzwi / 2 + 0.2 });

  // powitanie na tylnej ścianie
  const powitanie = naScianie(plac, L, 'tyl', 1.35, 'powitanie', {
    nazwa, ksztalt: 'tablica', kolor: '#e8d4a8', wysokosc: 0.9, y: 1.4,
    akcja: { rodzaj: 'wskazowka', tytul: nazwa, tekst: `${T.powitanie}\n${z.mechaniki.map((x) => `${OPIS_MECHANIK[x].emoji} ${OPIS_MECHANIK[x].nazwa}`).join(' · ')}`, obraz: null },
  });
  if (!powitanie) return 'brak miejsca na powitanie';
  obiekty.push(powitanie);

  // mechaniki: druga czeka na pierwszą
  const kontekst: Kontekst = { T, L, plac, obiekty, skarby, wiazki: [], drzwi, wymaga: [] };
  const koncowe: string[] = [];
  for (const [i, mech] of z.mechaniki.entries()) {
    kontekst.wymaga = i === 0 ? [] : [...koncowe];
    const f = MECHANIKA[mech](kontekst, i);
    if (typeof f === 'string') return `${mech}: ${f}`;
    koncowe.push(...f);
  }
  drzwi.akcja = { ...drzwi.akcja!, wymaga: [...new Set(koncowe)].slice(0, 6), zamkniete: T.zamkniete } as Akcja;

  // dekoracje przy ścianach (nie przed tablicami, drzwiami ani na starcie)
  const ileDekorow = L.calk(4, 7);
  for (let i = 0; i < ileDekorow; i++) {
    const d = L.wybierz(T.dekory);
    const o = przyScianie(plac, L, `dekor-${i + 1}`, d);
    if (o) obiekty.push(o);
  }

  // światła: poświata + latarnie przy ścianach bocznych
  const wys = T.wys;
  const swiatla: Swiatlo[] = [{ id: 'poswiata', rodzaj: 'polkula', kolor: T.otoczenie.kolor, moc: T.otoczenie.moc, poz: null, zasieg: null }];
  const yL = r2(Math.min(2.3, wys - 0.8));
  for (const [i, [x, zz]] of [[-pX + 0.3, -pZ / 2], [pX - 0.3, -pZ / 2], [-pX + 0.3, pZ / 2], [pX - 0.3, pZ / 2]].entries()) {
    swiatla.push({ id: `latarnia-${i + 1}`, rodzaj: 'punkt', kolor: T.latarnia, moc: 3, poz: [r2(x), yL, r2(zz)], zasieg: 10, latarnia: true });
  }
  swiatla.push({ id: 'blask-srodka', rodzaj: 'punkt', kolor: T.latarnia, moc: 1.6, poz: [0, r2(wys - 0.6), 0], zasieg: 12 });

  return {
    format: 'pokoj-1', id, swiat: SWIAT_GRACZA, nazwa, wersja: 1,
    wymiary: { x: X, z: Z, wys }, wyglad: { ...T.wyglad }, start, swiatla,
    obiekty, skarby, muzyka: { plik: T.muzyka, glosnosc: 0.45 }, autor_zmiany: `Kreator ${kodPokoju(z)}`,
    motyw: { ...T.motyw }, ...(kontekst.wiazki.length ? { wiazki: kontekst.wiazki } : {}),
  } as ManifestPokoju;
}

function postaw(plac: Plac, o: Pick<Obiekt, 'id' | 'poz' | 'wysokosc' | 'bryla' | 'ksztalt' | 'obrot'>) {
  const p = prostokat(o);
  if (p) plac.zajete.push({ p, id: o.id });
}

/** Rzecz na podłodze w głębi pokoju (≥ 1 m od ścian), z odstępem na przejście od innych rzeczy. */
function naPodlodze(plac: Plac, L: Los, o: Omit<Obiekt, 'poz'> & { y?: number }, odstep = 1): Obiekt | null {
  for (let i = 0; i < 60; i++) {
    const poz: [number, number, number] = [r2(L.zakres(-plac.pX + 1, plac.pX - 1)), o.y ?? 0, r2(L.zakres(-plac.pZ + 1.2, plac.pZ - 1.4))];
    const { y: _, ...bez } = o;
    const kand: Obiekt = { ...bez, poz };
    const p = prostokat(kand);
    if (!p) return null;
    if (p.x0 < -plac.pX + 0.9 || p.x1 > plac.pX - 0.9 || p.z0 < -plac.pZ + 0.9 || p.z1 > plac.pZ - 0.9) continue;
    if (plac.zajete.some((z) => zachodzi(p, z.p, odstep))) continue;
    if (plac.wolne.some((w) => zachodzi(p, w, 0))) continue;
    plac.zajete.push({ p, id: kand.id });
    return kand;
  }
  return null;
}

/** Tablica na ścianie (tył / lewa / prawa), bez nakładania na inne rzeczy na tej ścianie. Zostawia wolne miejsce przed sobą. */
function naScianie(plac: Plac, L: Los, sciana: 'tyl' | 'lewa' | 'prawa' | 'bok', szer: number, id: string,
  o: { nazwa: string; ksztalt: Ksztalt; kolor: string; wysokosc: number; y: number; akcja: Akcja }): Obiekt | null {
  for (let i = 0; i < 40; i++) {
    const s = sciana === 'bok' ? L.wybierz(['lewa', 'prawa'] as const) : sciana;
    const dl = s === 'tyl' ? plac.pX : plac.pZ;
    const c = r2(L.zakres(-dl + szer / 2 + 0.5, dl - szer / 2 - 0.5));
    if (plac.scianowe.some((w) => w.sciana === s && c + szer / 2 + 0.3 > w.od && c - szer / 2 - 0.3 < w.do)) continue;
    const poz: [number, number, number] = s === 'tyl' ? [c, o.y, r2(-plac.pZ + 0.06)] : [s === 'lewa' ? r2(-plac.pX + 0.06) : r2(plac.pX - 0.06), o.y, c];
    const obrot = s === 'tyl' ? 0 : s === 'lewa' ? 90 : -90;
    const przed: Prostokat = s === 'tyl' ? { x0: c - szer / 2, x1: c + szer / 2, z0: -plac.pZ, z1: -plac.pZ + 1.4 }
      : s === 'lewa' ? { x0: -plac.pX, x1: -plac.pX + 1.4, z0: c - szer / 2, z1: c + szer / 2 } : { x0: plac.pX - 1.4, x1: plac.pX, z0: c - szer / 2, z1: c + szer / 2 };
    if (plac.zajete.some((z) => zachodzi(przed, z.p, 0.1))) continue;
    plac.scianowe.push({ sciana: s, od: c - szer / 2 - 0.1, do: c + szer / 2 + 0.1 });
    plac.wolne.push(przed);
    return { id, nazwa: o.nazwa, bryla: null, ksztalt: o.ksztalt, kolor: o.kolor, poz, obrot, wysokosc: o.wysokosc, kolizja: false, akcja: o.akcja };
  }
  return null;
}

/** Dekoracja plecami do ściany bocznej albo tylnej. */
function przyScianie(plac: Plac, L: Los, id: string, d: Dekor): Obiekt | null {
  for (let i = 0; i < 30; i++) {
    const s = L.wybierz(['lewa', 'prawa', 'tyl'] as const);
    const obrot = s === 'tyl' ? 0 : s === 'lewa' ? 90 : -90;
    const baza: Obiekt = { id, nazwa: d.nazwa, bryla: d.bryla ?? null, ksztalt: d.ksztalt ?? null, kolor: d.kolor ?? null, poz: [0, 0, 0], obrot, wysokosc: d.wysokosc, kolizja: true, akcja: null };
    const p0 = prostokat(baza);
    if (!p0) return null;
    const pol = s === 'tyl' ? (p0.z1 - p0.z0) / 2 : (p0.x1 - p0.x0) / 2;
    const dl = s === 'tyl' ? plac.pX : plac.pZ, wzdl = s === 'tyl' ? (p0.x1 - p0.x0) / 2 : (p0.z1 - p0.z0) / 2;
    if (dl - wzdl - 0.2 <= -dl + wzdl + 0.2) continue;
    const c = r2(L.zakres(-dl + wzdl + 0.2, dl - wzdl - 0.2));
    baza.poz = s === 'tyl' ? [c, 0, r2(-plac.pZ + pol + 0.12)] : [s === 'lewa' ? r2(-plac.pX + pol + 0.12) : r2(plac.pX - pol - 0.12), 0, c];
    const p = prostokat(baza)!;
    if (plac.zajete.some((z) => zachodzi(p, z.p, 0.7)) || plac.wolne.some((w) => zachodzi(p, w, 0.1))) continue;
    plac.zajete.push({ p, id });
    return baza;
  }
  return null;
}

// ─────────────────────────────── mechaniki ───────────────────────────────

interface Kontekst {
  T: ZestawMotywu; L: Los; plac: Plac; obiekty: Obiekt[]; skarby: Skarb[]; wiazki: Wiazka[]; drzwi: Obiekt;
  /** flagi pierwszej mechaniki — druga jest zamknięta, dopóki ich nie ma */
  wymaga: string[];
}
/** Zwraca flagi, które musi mieć gracz, żeby mechanika była rozwiązana, albo powód porażki. */
type Budowniczy = (k: Kontekst, nr: number) => string[] | string;

const ZAMKNIETA = t('Jeszcze nie teraz — najpierw rozwiąż pierwszą zagadkę pokoju.', 'Not yet — solve the room’s first puzzle first.');
const warunek = (k: Kontekst) => (k.wymaga.length ? { wymaga: [...k.wymaga], zamkniete: ZAMKNIETA } : {});
const wskazowka = (k: Kontekst, id: string, tytul: string, tekst: string): string | null => {
  const tab = naScianie(k.plac, k.L, 'bok', 1.3, id, { nazwa: tytul, ksztalt: 'tablica', kolor: '#e8d4a8', wysokosc: 0.85, y: 1.35, akcja: { rodzaj: 'wskazowka', tytul, tekst, obraz: null } });
  if (!tab) return 'brak miejsca na wskazówkę';
  k.obiekty.push(tab);
  return null;
};
const wpis = (k: Kontekst, o: Obiekt | null): o is Obiekt => { if (o) k.obiekty.push(o); return !!o; };
const nr2 = (nr: number) => (nr ? '-2' : '');

const MECHANIKA: Record<Mechanika, Budowniczy> = {
  zagadka(k, nr) {
    const haslo = k.L.wybierz(k.T.hasla);
    const wspak = k.L.los() < 0.5;
    const tekst = wspak
      ? t('Hasło zapisano wspak, żeby nie przeczytał go byle kto:', 'The password was written backwards, so not just anyone could read it:') + `\n${[...haslo].reverse().join('')}`
      : t('Litery hasła rozsypały się. Ułóż je według numerów:', 'The letters of the password got scattered. Arrange them by their numbers:') + `\n${k.L.tasuj([...haslo].map((l, i) => `${i + 1}·${l}`)).join('  ')}`;
    const flaga = `haslo${nr2(nr)}`;
    const p = k.T.pulpit;
    if (!wpis(k, naPodlodze(k.plac, k.L, { id: `pulpit-hasla${nr2(nr)}`, nazwa: p.nazwa, bryla: p.bryla ?? null, ksztalt: p.ksztalt ?? null, kolor: p.kolor ?? null, obrot: 0, wysokosc: p.wysokosc, kolizja: true,
      akcja: { rodzaj: 'zagadka', pytanie: t('Jakie hasło otwiera ten zamek?', 'What password opens this lock?'), odpowiedzi: [haslo.toLowerCase()], podpowiedz: t('Przeczytaj tablicę z hasłem na ścianie.', 'Read the password board on the wall.'), po: t('✨ Zamek szczęka. Hasło przyjęte.', '✨ The lock clicks. Password accepted.'), daje: flaga, ...warunek(k) } }))) return 'brak miejsca na pulpit';
    return wskazowka(k, `tablica-hasla${nr2(nr)}`, t('Tablica z hasłem', 'Password board'), tekst) ?? [flaga];
  },
  pokretlo(k, nr) {
    const symbole = k.L.tasuj(k.T.symbole).slice(0, 4);
    const ile = 2, flagi: string[] = [], linie: string[] = [];
    for (let i = 0; i < ile; i++) {
      const start = 0, dobra = k.L.calk(1, symbole.length - 1);
      const nazwa = i ? t('Prawe pokrętło', 'Right dial') : t('Lewe pokrętło', 'Left dial');
      const flaga = `pokretlo${nr2(nr)}-${i + 1}`;
      if (!wpis(k, naPodlodze(k.plac, k.L, { id: `pokretlo${nr2(nr)}-${i + 1}`, nazwa, bryla: B('postument-obrotowy'), ksztalt: null, kolor: null, obrot: 180, wysokosc: 0.85, kolizja: true,
        akcja: { rodzaj: 'pokretlo', pozycje: symbole, dobra, start, po: t(`✨ ${nazwa} zaskakuje na znaku: ${symbole[dobra]}.`, `✨ ${nazwa} clicks into the sign: ${symbole[dobra]}.`), daje: flaga, ...warunek(k) } }))) return 'brak miejsca na pokrętło';
      flagi.push(flaga);
      linie.push(`${nazwa}: ${symbole[dobra]}`);
    }
    return wskazowka(k, `tablica-pokretel${nr2(nr)}`, t('Znaki pokręteł', 'Dial signs'), t('Ustaw oba pokrętła na właściwe znaki:', 'Set both dials to the right signs:') + `\n${linie.join('\n')}`) ?? flagi;
  },
  kurs(k, nr) {
    const tarcze = k.L.tasuj(k.T.tarcze).slice(0, k.L.calk(2, 3)).map((t) => ({ nazwa: t.nazwa, pozycje: [...t.pozycje], dobra: k.L.calk(0, t.pozycje.length - 1) }));
    if (tarcze.every((t) => t.dobra === 0)) tarcze[0].dobra = 1;
    const flaga = `kurs${nr2(nr)}`;
    if (!wpis(k, naPodlodze(k.plac, k.L, { id: `astrolabium${nr2(nr)}`, nazwa: t('Astrolabium', 'Astrolabe'), bryla: B('astrolabium-nawigatora'), ksztalt: null, kolor: null, obrot: 0, wysokosc: 1, kolizja: true,
      akcja: { rodzaj: 'kurs', tarcze, po: t('✨ Pierścienie astrolabium ruszają — kurs wyznaczony.', '✨ The astrolabe rings move — the course is set.'), daje: flaga, ...warunek(k) } }))) return 'brak miejsca na astrolabium';
    return wskazowka(k, `tablica-kursu${nr2(nr)}`, t('Zapisany kurs', 'Recorded course'), t('Tarcze astrolabium ustaw tak:', 'Set the astrolabe dials like this:') + `\n${tarcze.map((t) => `${t.nazwa}: ${t.pozycje[t.dobra]}`).join('\n')}`) ?? [flaga];
  },
  receptura(k, nr) {
    const skladniki = k.L.tasuj(k.T.skladniki).slice(0, 5);
    const kolejnosc = k.L.tasuj([0, 1, 2, 3, 4]).slice(0, k.L.calk(3, 4));
    const flaga = `receptura${nr2(nr)}`;
    if (!wpis(k, naPodlodze(k.plac, k.L, { id: `kociolek${nr2(nr)}`, nazwa: t('Kociołek', 'Cauldron'), bryla: B('kociolek-alchemika'), ksztalt: null, kolor: null, obrot: 0, wysokosc: 0.9, kolizja: true,
      akcja: { rodzaj: 'receptura', skladniki, kolejnosc, po: t('✨ Wywar rozjaśnia się na złoto.', '✨ The brew brightens to gold.'), daje: flaga, ...warunek(k) } }))) return 'brak miejsca na kociołek';
    return wskazowka(k, `tablica-receptury${nr2(nr)}`, t('Receptura', 'Recipe'), t('Wrzucaj po kolei:', 'Add in this order:') + `\n${kolejnosc.map((i, n) => `${n + 1}. ${skladniki[i]}`).join('\n')}`) ?? [flaga];
  },
  znicz(k, nr) {
    const ile = k.L.calk(3, 4);
    const nazwy = k.L.tasuj(k.T.kule).slice(0, ile);
    const kolejnosc = k.L.tasuj(nazwy.map((_, i) => i + 1));
    const flaga = `kule${nr2(nr)}`;
    for (let i = 0; i < ile; i++) {
      const ostatni = kolejnosc[i] === ile;
      if (!wpis(k, naPodlodze(k.plac, k.L, { id: `kula${nr2(nr)}-${i + 1}`, nazwa: nazwy[i], bryla: B('kolumna-z-kula'), ksztalt: null, kolor: null, obrot: 0, wysokosc: 2.2, kolizja: true,
        akcja: { rodzaj: 'znicz', grupa: `kule${nr2(nr)}`, kolejnosc: kolejnosc[i], po: '', ...(ostatni ? { daje: flaga } : {}), ...warunek(k) } }, 0.9))) return 'brak miejsca na kule';
    }
    const porzadek = nazwy.map((n, i) => ({ n, k: kolejnosc[i] })).sort((a, b) => a.k - b.k).map((x) => x.n);
    return wskazowka(k, `tablica-kul${nr2(nr)}`, t('Kolejność kul', 'Order of the orbs'), t('Zapalaj kule po kolei — pomyłka gasi wszystkie:', 'Light the orbs in order — a mistake puts them all out:') + `\n${porzadek.map((n, i) => `${i + 1}. ${n}`).join('\n')}`) ?? [flaga];
  },
  skarb(k, nr) {
    // klucz leży obok jednej z rzeczy w pokoju; tablica mówi, przy której. Skarb nie ma „wymaga” — jako druga
    // mechanika klucz można znaleźć wcześniej, ale drzwi i tak chcą obu rozwiązań.
    const d = k.L.wybierz(k.T.dekory.filter((x) => x.wysokosc < 1.5));
    const kryjowka = naPodlodze(k.plac, k.L, { id: `kryjowka${nr2(nr)}`, nazwa: d.nazwa, bryla: d.bryla ?? null, ksztalt: d.ksztalt ?? null, kolor: d.kolor ?? null, wysokosc: d.wysokosc, obrot: 0, kolizja: true, akcja: null }, 1.3);
    if (!kryjowka) return 'brak miejsca na kryjówkę';
    k.obiekty.push(kryjowka);
    const p = prostokat(kryjowka)!;
    const flaga = `klucz${nr2(nr)}`;
    const strona = k.L.calk(0, 3);
    const [x, z] = strona === 0 ? [p.x0 - 0.35, (p.z0 + p.z1) / 2] : strona === 1 ? [p.x1 + 0.35, (p.z0 + p.z1) / 2] : strona === 2 ? [(p.x0 + p.x1) / 2, p.z0 - 0.35] : [(p.x0 + p.x1) / 2, p.z1 + 0.35];
    const klucz: Skarb = { id: `klucz${nr2(nr)}`, nazwa: t('Złoty klucz', 'Golden key'), bryla: null, ksztalt: 'kula', kolor: '#ffcf4a', poz: [r2(x), 0, r2(z)], wysokosc: 0.22, ukryty: true,
      podpowiedz: t(`Coś pobłyskuje przy: ${kryjowka.nazwa}.`, `Something glints by: ${kryjowka.nazwa}.`), daje: flaga };
    const pk = prostokat(klucz)!;
    if (k.plac.zajete.some((q) => q.id !== kryjowka.id && zachodzi(pk, q.p, 0.05))) return 'klucz wpadł w inną rzecz';
    k.skarby.push(klucz);
    return wskazowka(k, `tablica-klucza${nr2(nr)}`, t('Gdzie klucz?', 'Where is the key?'), t(`Ktoś schował tu złoty klucz.\nSzukaj przy: ${kryjowka.nazwa}.`, `Someone hid a golden key here.\nLook by: ${kryjowka.nazwa}.`)) ?? [flaga];
  },
  lustra(k, nr) {
    const lampa = naPodlodze(k.plac, k.L, { id: `latarnia-promienia${nr2(nr)}`, nazwa: t('Latarnia z soczewką', 'Lantern with a lens'), bryla: B('latarnia-fresnela'), ksztalt: null, kolor: null, obrot: 0, wysokosc: 1.3, kolizja: true,
      akcja: { rodzaj: 'opis', tekst: t('Soczewka rzuca złoty promień. Ustaw lustra, by doszedł do drzwi.', 'The lens casts a golden beam. Set the mirrors so it reaches the door.') } });
    if (!wpis(k, lampa)) return 'brak miejsca na latarnię';
    const kier = EN ? ['north', 'east', 'south', 'west'] : ['północ', 'wschód', 'południe', 'zachód'];
    const flagi: string[] = [], linie: string[] = [];
    const lustra: Obiekt[] = [];
    for (let i = 0; i < 2; i++) {
      const dobra = k.L.calk(1, 3), nazwa = i ? t('Drugie lustro', 'Second mirror') : t('Pierwsze lustro', 'First mirror');
      const flaga = `lustro${nr2(nr)}-${i + 1}`;
      const o = naPodlodze(k.plac, k.L, { id: `lustro${nr2(nr)}-${i + 1}`, nazwa, bryla: B('lustro-obrotowe'), ksztalt: null, kolor: null, obrot: 180, wysokosc: 1.4, kolizja: true,
        akcja: { rodzaj: 'pokretlo', pozycje: kier, dobra, start: 0, po: t(`✨ ${nazwa} łapie promień i odbija go dalej.`, `✨ ${nazwa} catches the beam and sends it on.`), daje: flaga, ...warunek(k) } });
      if (!wpis(k, o)) return 'brak miejsca na lustro';
      lustra.push(o); flagi.push(flaga); linie.push(`${nazwa}: ${kier[dobra]}`);
    }
    const y = 1.05, pt = (o: Obiekt): [number, number, number] => [o.poz[0], y, o.poz[2]];
    k.wiazki.push(
      { id: `promien${nr2(nr)}-1`, od: [lampa!.poz[0], 1.0, lampa!.poz[2]], do: pt(lustra[0]), kolor: '#ffd27a', ...(k.wymaga.length ? { wymaga: [...k.wymaga] } : {}) },
      { id: `promien${nr2(nr)}-2`, od: pt(lustra[0]), do: pt(lustra[1]), kolor: '#ffd27a', wymaga: [...k.wymaga, flagi[0]] },
      { id: `promien${nr2(nr)}-3`, od: pt(lustra[1]), do: [k.drzwi.poz[0], 1.4, r2(k.drzwi.poz[2] + 0.1)], kolor: '#ffd27a', wymaga: [...k.wymaga, ...flagi] },
    );
    return wskazowka(k, `tablica-luster${nr2(nr)}`, t('Droga promienia', 'Path of the beam'), t('Promień dojdzie do drzwi, gdy:', 'The beam will reach the door when:') + `\n${linie.join('\n')}`) ?? flagi;
  },
};
