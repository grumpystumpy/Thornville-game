import { COUNTRY_BY_ID, REALM_COUNTRY } from "./countries";
import { SOLDIER_BY_ID } from "./soldiers";
import type { RaceId, SoldierType, WorldLocation } from "../types";

export interface RaceDef {
  id: RaceId;
  name: string;
  plural: string;
  blurb: string;
  unitAtk: number;
  unitDef: number;
  unitHp: number;
  unitMag: number;
  unitSpd: number;
  levyCap: number;
  recruitCost: number;
  buildingDef: number;
  enemyCount: number;
  garrison: number;
  levyGrow: number;
  siege: number;
  archer: number;
  ward: number;
  swarm: number;
  allowed?: SoldierType[];
  hero: { hp: number; atk: number; def: number; spd: number; mag: number };
}

export const RACES: RaceDef[] = [
  {
    id: "human",
    name: "Human",
    plural: "Humans",
    blurb: "The measure of the Vale. Mixed levy, honest works, no great gift and no great curse.",
    unitAtk: 1,
    unitDef: 1,
    unitHp: 1,
    unitMag: 1,
    unitSpd: 1,
    levyCap: 1,
    recruitCost: 1,
    buildingDef: 1,
    enemyCount: 1,
    garrison: 1,
    levyGrow: 1,
    siege: 1,
    archer: 1,
    ward: 0,
    swarm: 1,
    allowed: [
      "guard",
      "wizard",
      "archer",
      "knight",
      "rogue",
      "assassin",
      "trader",
      "merchant",
      "paladin",
      "scout",
      "engineer",
      "ranger",
      "bard",
    ],
    hero: { hp: 0, atk: 0, def: 0, spd: 0, mag: 0 },
  },
  {
    id: "orc",
    name: "Orc",
    plural: "Orcs",
    blurb: "Strong arms, thin ranks. A few tusks hold a gate that would take a human company.",
    unitAtk: 1.4,
    unitDef: 1.25,
    unitHp: 1.3,
    unitMag: 0.7,
    unitSpd: 0.95,
    levyCap: 0.55,
    recruitCost: 1.25,
    buildingDef: 1,
    enemyCount: 0.55,
    garrison: 0.6,
    levyGrow: 0.55,
    siege: 1.1,
    archer: 0.9,
    ward: 0,
    swarm: 1,
    allowed: ["guard", "orcBrute", "wargRider", "trader", "merchant"],
    hero: { hp: 4, atk: 3, def: 1, spd: 0, mag: -2 },
  },
  {
    id: "troll",
    name: "Troll",
    plural: "Trolls",
    blurb: "Very few, and each a siege. They unmake walls. They will not fill a yard with types.",
    unitAtk: 1.7,
    unitDef: 1.55,
    unitHp: 1.9,
    unitMag: 0.4,
    unitSpd: 0.7,
    levyCap: 0.32,
    recruitCost: 1.8,
    buildingDef: 1.1,
    enemyCount: 0.35,
    garrison: 0.38,
    levyGrow: 0.35,
    siege: 1.7,
    archer: 0.6,
    ward: 0,
    swarm: 1,
    allowed: ["guard", "siegeTroll", "bridgeTroll", "trader", "merchant"],
    hero: { hp: 10, atk: 4, def: 3, spd: -2, mag: -3 },
  },
  {
    id: "goblin",
    name: "Goblin",
    plural: "Goblins",
    blurb: "The weakest steel in the five realms — five blades or more for every human one.",
    unitAtk: 0.58,
    unitDef: 0.55,
    unitHp: 0.55,
    unitMag: 0.5,
    unitSpd: 1.2,
    levyCap: 5,
    recruitCost: 0.35,
    buildingDef: 0.75,
    enemyCount: 1,
    garrison: 2.4,
    levyGrow: 3.2,
    siege: 0.8,
    archer: 0.85,
    ward: 0,
    swarm: 5,
    allowed: ["guard", "goblinStabber", "redcap", "trader", "merchant"],
    hero: { hp: -4, atk: -1, def: -2, spd: 3, mag: 0 },
  },
  {
    id: "dwarf",
    name: "Dwarf",
    plural: "Dwarves",
    blurb: "Works that outlast kings. Few in the levy, each with a deep chest and a deeper wall.",
    unitAtk: 1.1,
    unitDef: 1.25,
    unitHp: 1.55,
    unitMag: 0.8,
    unitSpd: 0.8,
    levyCap: 0.5,
    recruitCost: 1.35,
    buildingDef: 1.75,
    enemyCount: 0.5,
    garrison: 0.55,
    levyGrow: 0.5,
    siege: 1.15,
    archer: 1,
    ward: 0,
    swarm: 1,
    allowed: ["guard", "ironbreaker", "quarreler", "trader", "merchant"],
    hero: { hp: 8, atk: 1, def: 3, spd: -1, mag: 0 },
  },
  {
    id: "elf",
    name: "Elf",
    plural: "Elves",
    blurb: "Thin blood, a thin line. Wards that turn steel, and bows that do not miss their argument.",
    unitAtk: 1.05,
    unitDef: 1.15,
    unitHp: 0.7,
    unitMag: 1.7,
    unitSpd: 1.2,
    levyCap: 0.5,
    recruitCost: 1.4,
    buildingDef: 1.05,
    enemyCount: 0.5,
    garrison: 0.5,
    levyGrow: 0.5,
    siege: 0.75,
    archer: 1.85,
    ward: 0.45,
    swarm: 1,
    allowed: ["guard", "moonArcher", "wardSinger", "trader", "merchant"],
    hero: { hp: -5, atk: 1, def: 1, spd: 2, mag: 5 },
  },
];

export const RACE_BY_ID: Record<RaceId, RaceDef> = Object.fromEntries(RACES.map((r) => [r.id, r])) as Record<RaceId, RaceDef>;

export const SITE_RACE: Record<string, RaceId> = {
  hartmoor: "troll",
  ironholt: "troll",
  rimehold: "troll",
  barrow: "troll",
  ironvein: "troll",
};

export function raceOf(id: RaceId | undefined | null): RaceDef {
  return RACE_BY_ID[id ?? "human"] ?? RACE_BY_ID.human;
}

export function raceOfLoc(loc: WorldLocation | undefined): RaceId {
  if (!loc) return "human";
  if (SITE_RACE[loc.id]) return SITE_RACE[loc.id];
  if (loc.kind === "cave") return "troll";
  const cid = REALM_COUNTRY[loc.realm];
  return COUNTRY_BY_ID[cid]?.race ?? "human";
}

export function raceAllows(race: RaceId | undefined, type: SoldierType): boolean {
  const kin = raceOf(race);
  const def = SOLDIER_BY_ID[type];
  if (def?.race && def.race !== kin.id) return false;
  if (!kin.allowed) return true;
  return kin.allowed.includes(type);
}

export function startingLevy(race: RaceId): Partial<Record<SoldierType, number>> {
  switch (race) {
    case "orc":
      return { orcBrute: 2, wargRider: 1 };
    case "troll":
      return { siegeTroll: 1, bridgeTroll: 1 };
    case "goblin":
      return { goblinStabber: 20, redcap: 8 };
    case "dwarf":
      return { ironbreaker: 2, quarreler: 1 };
    case "elf":
      return { moonArcher: 2, wardSinger: 1 };
    default:
      return { guard: 4, archer: 2 };
  }
}

export function isArcherType(type: SoldierType | undefined): boolean {
  return type === "archer" || type === "ranger" || type === "scout" || type === "moonArcher" || type === "quarreler";
}

export function isSiegeType(type: SoldierType | undefined): boolean {
  return type === "engineer" || type === "knight" || type === "siegeTroll";
}

export const SIGNATURE: Record<RaceId, SoldierType[]> = {
  human: [],
  orc: ["orcBrute", "wargRider"],
  troll: ["siegeTroll", "bridgeTroll"],
  goblin: ["goblinStabber", "redcap"],
  dwarf: ["ironbreaker", "quarreler"],
  elf: ["moonArcher", "wardSinger"],
};

export const RACE_FOES: Record<RaceId, { pack: string[]; boss: string[] }> = {
  human: {
    pack: ["Town Watch", "Militia", "Levy Pike", "Household Knight"],
    boss: ["Banner-Lord", "Keep Champion", "The Pale Reeve"],
  },
  orc: {
    pack: ["Orc Raider", "Tusker", "Warg Rider", "Skull Guard"],
    boss: ["War-Chief", "Iron Tusk", "Banner-Breaker"],
  },
  troll: {
    pack: ["Bridge Troll", "Siege Troll", "Stone-Eater"],
    boss: ["Gate-Cracker", "The Hill That Walks", "Old Bridge"],
  },
  goblin: {
    pack: ["Goblin Stabbers", "Snotling Tide", "Redcap Swarm", "Cave Goblins"],
    boss: ["Goblin King", "The Nine Knives", "Snot-Lord"],
  },
  dwarf: {
    pack: ["Hearth Guard", "Ironbreaker", "Quarreler", "Stonewarden"],
    boss: ["Thanelord", "Deep Warden", "Anvil-King"],
  },
  elf: {
    pack: ["Moon Archer", "Ward-Singer", "Blade Dancer", "Green Watch"],
    boss: ["Star-Marshal", "The Pale Bow", "Grove Warden"],
  },
};
