import type { CountryDef, CountryId, CountryRelation, CountryState, RealmId } from "../types";

export const COUNTRIES: CountryDef[] = [
  {
    id: "vale",
    name: "The Vale Freeholds",
    realm: "vale",
    capital: "brambleford",
    adjective: "Valish",
    race: "human",
    blurb: "Human mills, palisades, and reeves who argue in the same hall. Thornvale sits in their shadow, not their pocket.",
  },
  {
    id: "redbanner",
    name: "Red Banner March",
    realm: "westmarch",
    capital: "redbanner",
    adjective: "Marcher",
    race: "orc",
    blurb: "Orc knights who raid for sport. Few tusks, heavy steel. The west road is a tax they collect in blood.",
  },
  {
    id: "highcourt",
    name: "The High Court",
    realm: "crownlands",
    capital: "highcourt",
    adjective: "Crown",
    race: "elf",
    blurb: "Elven spires, charters, and a duke who taxes the rain. Thin ranks, wards on every gate, bows that do not argue.",
  },
  {
    id: "fenprinces",
    name: "The Fen Princes",
    realm: "fenreach",
    capital: "bogkeep",
    adjective: "Fen",
    race: "goblin",
    blurb: "Goblin peat-holds. Weak steel in great tides — five blades for every human one. They remember every slight the water does not.",
  },
  {
    id: "palecrown",
    name: "The Pale Crown",
    realm: "northwatch",
    capital: "northkeep",
    adjective: "Pale",
    race: "dwarf",
    blurb: "Dwarven granite, a frozen ditch, and a lord who has not come south in years. Few in the levy. The walls outlast them.",
  },
];

export const COUNTRY_BY_ID: Record<CountryId, CountryDef> = Object.fromEntries(COUNTRIES.map((c) => [c.id, c])) as Record<
  CountryId,
  CountryDef
>;

export const REALM_COUNTRY: Record<RealmId, CountryId> = {
  vale: "vale",
  westmarch: "redbanner",
  crownlands: "highcourt",
  fenreach: "fenprinces",
  northwatch: "palecrown",
};

export function seedCountryStates(): Record<CountryId, CountryState> {
  return {
    vale: { gold: 420, levy: 28, souls: 140, works: { wall: 2, barracks: 2, farms: 3, market: 2 }, stance: 118, pact: "none", lastActDay: 0 },
    redbanner: { gold: 540, levy: 22, souls: 160, works: { wall: 3, barracks: 3, farms: 2, market: 1 }, stance: 68, pact: "none", lastActDay: 0 },
    highcourt: { gold: 860, levy: 24, souls: 280, works: { wall: 4, barracks: 3, farms: 3, market: 4 }, stance: 92, pact: "none", lastActDay: 0 },
    fenprinces: { gold: 360, levy: 120, souls: 420, works: { wall: 2, barracks: 2, farms: 2, market: 1 }, stance: 78, pact: "none", lastActDay: 0 },
    palecrown: { gold: 500, levy: 18, souls: 150, works: { wall: 6, barracks: 2, farms: 1, market: 1 }, stance: 74, pact: "none", lastActDay: 0 },
  };
}

export function seedRelations(): CountryRelation[] {
  return [
    { a: "redbanner", b: "vale", status: "war", until: 0, heat: 3 },
    { a: "fenprinces", b: "highcourt", status: "war", until: 0, heat: 2 },
    { a: "palecrown", b: "redbanner", status: "war", until: 0, heat: 2 },
    { a: "highcourt", b: "vale", status: "trade", until: 0, heat: 0 },
    { a: "fenprinces", b: "palecrown", status: "truce", until: 14, heat: 1 },
    { a: "highcourt", b: "redbanner", status: "truce", until: 10, heat: 1 },
    { a: "fenprinces", b: "vale", status: "trade", until: 0, heat: 0 },
    { a: "highcourt", b: "palecrown", status: "treaty", until: 0, heat: 0 },
    { a: "palecrown", b: "vale", status: "truce", until: 8, heat: 0 },
    { a: "fenprinces", b: "redbanner", status: "war", until: 0, heat: 1 },
  ];
}
