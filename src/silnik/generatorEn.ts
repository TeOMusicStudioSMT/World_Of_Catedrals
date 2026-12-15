/**
 * 🌐 Kreator Nowych Pokojów po angielsku (PL | EN, etap E3): teksty siedmiu motywów.
 *
 * Każda lista ma TYLE SAMO pozycji co polska w MOTYWY (pilnuje test `towarzysz`), więc ziarno trafia w odpowiedniki.
 * Kod pokoju (`g1.…`) daje w obu językach ten sam motyw i te same mechaniki; rozstawienie może się różnić, bo
 * hasło ma inną liczbę liter (tasowanie liter zużywa los). Pokój zapisany lub wysłany linkiem #p= zostaje w języku twórcy.
 * Hasła: same wielkie litery A–Z (odpowiedź = hasło małymi literami).
 */
export interface TekstyMotywu {
  nazwa: string;
  drzwi: string;
  dekory: string[];
  pulpit: string;
  nazwy: { przed: string[]; po: string[] };
  hasla: string[];
  symbole: string[];
  tarcze: { nazwa: string; pozycje: string[] }[];
  skladniki: string[];
  kule: string[];
  zamkniete: string;
  powitanie: string;
}

export const MOTYWY_EN: Record<string, TekstyMotywu> = {
  karczma: {
    nazwa: 'Tavern', drzwi: 'Door to the back room',
    dekory: ['Ale barrel', 'Mead barrel', 'Bench', 'Feast table', 'Crate of tankards'],
    pulpit: 'Bar counter with a sign',
    nazwy: { przed: ['Tavern', 'Inn', 'Taproom'], po: ['of the Golden Tankard', 'of the Merry Boar', 'of the Three Sauces', 'at the Crossroads', 'of the Rooster'] },
    hasla: ['TANKARD', 'CELLAR', 'FEAST', 'BARKEEP', 'MEADHALL', 'HEARTH'],
    symbole: ['tankard', 'jug', 'horn', 'barrel', 'candle', 'bread'],
    tarcze: [{ nazwa: 'Wagon route', pozycje: ['mill', 'forest', 'river', 'market'] }, { nazwa: 'Time', pozycje: ['dawn', 'noon', 'dusk', 'night'] }, { nazwa: 'Toast', pozycje: ['to health', 'to the road', 'to the host'] }],
    skladniki: ['honey', 'hops', 'malt', 'clove', 'cinnamon', 'apple'],
    kule: ['Host’s Orb', 'Wanderer’s Orb', 'Bard’s Orb', 'Cook’s Orb'],
    zamkniete: 'An iron bolt holds the back-room door. Something in the tavern releases it.',
    powitanie: 'The host locked the back room and left puzzles behind. Solve them, and the door will lead you back to the Mini Cathedral.',
  },
  zima: {
    nazwa: 'Winter', drzwi: 'Frosted door',
    dekory: ['Ice seal', 'Bell', 'Bench', 'Candlestick', 'Chest'],
    pulpit: 'Lectern with a book',
    nazwy: { przed: ['Winter', 'Frosty', 'Snowy'], po: ['Chapel', 'Nave', 'Crypt', 'Bell Tower'] },
    hasla: ['FROST', 'BLIZZARD', 'ICICLE', 'KINGFISHER', 'SNOWFLAKE', 'CAROL'],
    symbole: ['snowflake', 'icicle', 'star', 'bell', 'candle', 'fir'],
    tarcze: [{ nazwa: 'Wind', pozycje: ['northern', 'eastern', 'southern', 'western'] }, { nazwa: 'Bell', pozycje: ['quiet', 'middle', 'great'] }, { nazwa: 'Star', pozycje: ['Pole', 'Evening', 'Morning', 'Falling'] }],
    skladniki: ['snow', 'icicle', 'resin', 'berry', 'clove', 'fir needle'],
    kule: ['Orb of Frost', 'Orb of the Blizzard', 'Orb of the Star', 'Orb of the Carol'],
    zamkniete: 'Ice binds the door. It must be melted with a solution.',
    powitanie: 'Snow has buried the way out. Solve the chapel’s puzzles, and the ice will release the door to the Mini Cathedral.',
  },
  skladnica: {
    nazwa: 'Storehouse', drzwi: 'Armoured hatch',
    dekory: ['Archivist’s shelf', 'Archive chest', 'Barrel', 'Crystal on a pedestal', 'Slab'],
    pulpit: 'Archivist’s lectern',
    nazwy: { przed: ['Chamber', 'Archive', 'Vault'], po: ['of Forgotten Models', 'of Crystals', 'of Whispers', 'of Old Maps'] },
    hasla: ['ARCHIVE', 'CRYSTAL', 'PARCHMENT', 'TREASURY', 'INDEX', 'CATALOGUE'],
    symbole: ['key', 'crystal', 'scroll', 'seal', 'eye', 'book'],
    tarcze: [{ nazwa: 'Shelf', pozycje: ['top', 'middle', 'bottom'] }, { nazwa: 'Bookcase', pozycje: ['first', 'second', 'third', 'fourth'] }, { nazwa: 'Colour', pozycje: ['blue', 'violet', 'gold', 'green'] }],
    skladniki: ['ink', 'wax', 'crystal dust', 'parchment', 'sepia', 'sealing wax'],
    kule: ['Orb of the Index', 'Orb of the Seal', 'Orb of the Map', 'Orb of the Scroll'],
    zamkniete: 'The hatch is bolted from the inside. The mechanism waits for a sign.',
    powitanie: 'The archivist bolted the hatch. Read what was left behind, and the hatch will let you out to the Mini Cathedral.',
  },
  statek: {
    nazwa: 'Ship', drzwi: 'Bulkhead',
    dekory: ['Powder barrel', 'Water barrel', 'Cargo crate', 'Captain’s chest', 'Mast'],
    pulpit: 'Navigator’s lectern',
    nazwy: { przed: ['Hold', 'Cabin', 'Deck'], po: ['of the “Golden Gull”', 'of the “Quiet Wave”', 'of the “Wiwu-Wiwu”', 'of the “Star of the Bay”'] },
    hasla: ['ANCHOR', 'COMPASS', 'SAILOR', 'SQUALL', 'BOATSWAIN', 'LANTERN'],
    symbole: ['anchor', 'helm', 'gull', 'wave', 'star', 'rope'],
    tarcze: [{ nazwa: 'Course', pozycje: ['north', 'east', 'south', 'west'] }, { nazwa: 'Star', pozycje: ['Pole Star', 'Sirius', 'Vega', 'Capella'] }, { nazwa: 'Port', pozycje: ['Bay', 'Island', 'Cape'] }],
    skladniki: ['rum', 'salt', 'tar', 'lime', 'pepper', 'ginger'],
    kule: ['Boatswain’s Orb', 'Helmsman’s Orb', 'Captain’s Orb', 'Deckhand’s Orb'],
    zamkniete: 'The bulkhead holds the pressure. The wheel won’t budge until the ship gets a sign.',
    powitanie: 'The storm slammed the bulkheads shut. Solve the hold’s puzzles, and the bulkhead will lead you to the Mini Cathedral.',
  },
  latarnia: {
    nazwa: 'Lighthouse', drzwi: 'Brass door',
    dekory: ['Kerosene barrel', 'Crate of wicks', 'Candlestick', 'Keeper’s table', 'Fog bell'],
    pulpit: 'Keeper’s log',
    nazwy: { przed: ['Lighthouse', 'Watchtower', 'Tower'], po: ['in December', 'of the Misty Cape', 'of the Northern Bay', 'of the Old Keeper'] },
    hasla: ['LENS', 'BEAM', 'FOG', 'HEADLAND', 'KEEPER', 'SIGNAL'],
    symbole: ['beam', 'wave', 'gull', 'star', 'lens', 'ship'],
    tarcze: [{ nazwa: 'Signal', pozycje: ['short', 'long', 'double'] }, { nazwa: 'Fog', pozycje: ['thin', 'thick', 'sea', 'night'] }, { nazwa: 'Direction', pozycje: ['land', 'sea', 'bay', 'cape'] }],
    skladniki: ['kerosene', 'wick', 'oil', 'glass', 'salt', 'brass'],
    kule: ['Orb of Dawn', 'Orb of Fog', 'Orb of Dusk', 'Orb of the Storm'],
    zamkniete: 'The brass cogs stand still. The lighthouse waits for someone to read its signs.',
    powitanie: 'The keeper left signs for the ships. Read them, and the brass door will lead you to the Mini Cathedral.',
  },
  alchemik: {
    nazwa: 'Alchemist', drzwi: 'Crystal door',
    dekory: ['Shelf of elixirs', 'Furnace with an alembic', 'Alchemist’s table', 'Barrel of ash', 'Chest of reagents'],
    pulpit: 'Lectern with a recipe',
    nazwy: { przed: ['Workshop', 'Laboratory', 'Tower'], po: ['of the Alchemist', 'of the Seven Sparks', 'of the Golden Alembic', 'of the Green Flame'] },
    hasla: ['ALEMBIC', 'MERCURY', 'SULPHUR', 'ELIXIR', 'STONE', 'CRUCIBLE'],
    symbole: ['fire', 'water', 'earth', 'air', 'salt', 'mercury'],
    tarcze: [{ nazwa: 'Element', pozycje: ['fire', 'water', 'earth', 'air'] }, { nazwa: 'Phase', pozycje: ['blackening', 'whitening', 'reddening'] }, { nazwa: 'Metal', pozycje: ['lead', 'tin', 'silver', 'gold'] }],
    skladniki: ['sulphur', 'mercury', 'salt', 'ash', 'dew', 'dragon scale'],
    kule: ['Orb of Fire', 'Orb of Water', 'Orb of Earth', 'Orb of Air'],
    zamkniete: 'The lock crystal is cloudy. Only the finished work will clear it.',
    powitanie: 'The alchemist left a work unfinished. Finish it, and the crystal door will lead you to the Mini Cathedral.',
  },
  sanktuarium: {
    nazwa: 'Sanctuary', drzwi: 'Golden door',
    dekory: ['Crystal on a pedestal', 'Column with an orb', 'Round platform', 'Bench'],
    pulpit: 'Lectern with a seal',
    nazwy: { przed: ['Sanctuary', 'Hall', 'Vestibule'], po: ['of the Golden Pause', 'of the Seven Notes', 'of Silence', 'of the Stars'] },
    hasla: ['PAUSE', 'SILENCE', 'HARMONY', 'MARBLE', 'PORTAL', 'GOLD'],
    symbole: ['note', 'star', 'sun', 'moon', 'feather', 'key'],
    tarcze: [{ nazwa: 'Note', pozycje: ['do', 're', 'mi', 'fa', 'sol'] }, { nazwa: 'Star', pozycje: ['first', 'second', 'third'] }, { nazwa: 'Time', pozycje: ['dawn', 'noon', 'midnight'] }],
    skladniki: ['incense', 'myrrh', 'gold dust', 'spring water', 'rose petal', 'wax'],
    kule: ['Orb of Silence', 'Orb of the Pause', 'Orb of Harmony', 'Orb of the Star'],
    zamkniete: 'The golden door is silent. Only the hall’s harmony will open it.',
    powitanie: 'The sanctuary guards its silence. Restore its harmony, and the golden door will lead you to the Mini Cathedral.',
  },
};
