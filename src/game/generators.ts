import { CLASS_BY_ID } from "./data/classes";
import { REALM_COUNTRY } from "./data/countries";
import { WORLD, WORLD_BY_ID, REALM_BY_ID, DEMON_CITY_ID } from "./data/world";
import { chance, id, nextRng, pick, range } from "./rng";
import type { GameState, HeroClass, Item, Quest, Rarity, Resource, Weather } from "./types";
import { RESOURCES } from "./types";
import { raidSoldierCap, scaledXp, threatOf } from "./formulas";
import { maybeCurse, stampTraps } from "./hardship";

const PREFIX = ["Keen", "Ancient", "Blessed", "Hollow", "Ember", "Frost", "Shadow", "Thorned", "Silent", "Ironbound", "Warden's", "Ashen", "Bright", "Grave"];
const SUFFIX = ["of the Vale", "of Woe", "of Dawn", "of the Wyrm", "of Thorns", "of the Fen", "of Kings", "of Cinders", "of the Watch", "of Night"];
const WEAPONS: Record<HeroClass | "any", string[]> = {
  wizard: ["Staff", "Orb", "Rod", "Grimoire"],
  sorcerer: ["Focus", "Scepter", "Charm-Blade", "Cinder Rod"],
  warrior: ["Longsword", "Axe", "Warhammer", "Greatsword"],
  monk: ["Staff", "Cestus", "Iron Rings", "Nunchaku"],
  rogue: ["Daggers", "Rapier", "Shortbow", "Stiletto"],
  ranger: ["Longbow", "Hunting Spear", "Hand Axe", "Shortbow"],
  cleric: ["Mace", "Warhammer", "Censer", "Staff"],
  barbarian: ["Bearded Axe", "Great Axe", "Club", "Spear"],
  any: ["Blade", "Mace", "Spear"],
};
const ARMOR: Record<HeroClass | "any", string[]> = {
  wizard: ["Robe", "Mantle", "Circlet"],
  sorcerer: ["Weave", "Sash", "Scale-Silk"],
  warrior: ["Mail", "Plate", "Helm"],
  monk: ["Wraps", "Gi", "Sash"],
  rogue: ["Leather", "Cloak", "Hood"],
  ranger: ["Leather", "Hood", "Cloak"],
  cleric: ["Mail", "Vestment", "Helm"],
  barbarian: ["Hide", "Furs", "Iron Rings"],
  any: ["Coat", "Guard"],
};
const PETS: Record<HeroClass, string[]> = {
  wizard: ["Owl Familiar", "Ink Imp", "Star Moth"],
  sorcerer: ["Ember Wisp", "Storm Lizard", "Glass Drake"],
  warrior: ["Warhound", "Mastiff", "Griffon Chick"],
  monk: ["Spirit Crane", "Temple Fox", "Stone Toad"],
  rogue: ["Shadow Raven", "Viper", "Night Cat"],
  ranger: ["Vale Hound", "Hunting Hawk", "Boar"],
  cleric: ["Shrine Dove", "Chapel Hound", "Lamb"],
  barbarian: ["Hill Wolf", "Cave Bear", "War Boar"],
};
const LEGENDARY = [
  "Thorncrown",
  "Ashen Verdict",
  "The Quiet Bell",
  "Wyrmglass",
  "Night's Remainder",
  "King-in-the-Hill",
  "Fenlight",
  "Oathbreaker",
  "The Last Palisade",
  "Cinder Psalm",
];

const WEATHERS: Weather[] = ["clear", "overcast", "rain", "storm", "drought", "fog", "frost", "heat"];

const RARITY_TABLE: { r: Rarity; w: number }[] = [
  { r: "common", w: 48 },
  { r: "uncommon", w: 28 },
  { r: "rare", w: 14 },
  { r: "epic", w: 7 },
  { r: "legendary", w: 3 },
];

function rollRarity(state: number, threat: number, boss: boolean): { state: number; rarity: Rarity } {
  let s = state;
  const { state: s2, value } = nextRng(s);
  s = s2;
  const boost = threat * 0.015 + (boss ? 0.12 : 0);
  let t = value - boost;
  let acc = 0;
  const total = RARITY_TABLE.reduce((n, x) => n + x.w, 0);
  for (const row of RARITY_TABLE) {
    acc += row.w / total;
    if (t <= acc) return { state: s, rarity: row.r };
  }
  return { state: s, rarity: "common" };
}

const STAT_MULT: Record<Rarity, number> = {
  common: 1,
  uncommon: 1.4,
  rare: 2,
  epic: 3.1,
  legendary: 4.6,
};

export function generateItem(
  state: number,
  opts: { classId: HeroClass; threat: number; boss?: boolean; slot?: Item["slot"]; rarity?: Rarity; name?: string },
): { state: number; item: Item } {
  let s = state;
  const slotPick = pick(s, opts.slot ? [opts.slot] : (["weapon", "armor", "pet", "trinket"] as const));
  s = slotPick.state;
  const slot = slotPick.item;
  let rarity: Rarity;
  if (opts.rarity) {
    rarity = opts.rarity;
  } else {
    const rar = rollRarity(s, opts.threat, !!opts.boss);
    s = rar.state;
    rarity = rar.rarity;
  }
  const cls = opts.classId;
  let name: string;
  if (opts.name) {
    name = opts.name;
  } else if (rarity === "legendary") {
    const p = pick(s, LEGENDARY);
    s = p.state;
    name = p.item;
  } else {
    const pre = pick(s, PREFIX);
    s = pre.state;
    const bases =
      slot === "weapon" ? WEAPONS[cls] : slot === "armor" ? ARMOR[cls] : slot === "pet" ? PETS[cls] : ["Amulet", "Ring", "Signet", "Talisman"];
    const b = pick(s, bases);
    s = b.state;
    const suf = pick(s, SUFFIX);
    s = suf.state;
    name = `${pre.item} ${b.item} ${suf.item}`;
  }
  const m = STAT_MULT[rarity] * (1 + opts.threat * 0.08);
  const roll = (min: number, max: number) => {
    const r = range(s, min, max);
    s = r.state;
    return Math.round(r.value * m);
  };
  const stats: Item["stats"] = {};
  if (slot === "weapon") {
    stats.atk = roll(2, 6);
    stats.mag = roll(0, 4);
  } else if (slot === "armor") {
    stats.def = roll(2, 6);
    stats.hp = roll(4, 12);
  } else if (slot === "pet") {
    stats.spd = roll(1, 4);
    stats.atk = roll(1, 3);
    stats.mag = roll(0, 3);
  } else {
    stats.mp = roll(2, 8);
    stats.mag = roll(1, 4);
  }
  const ident = id("it", s);
  s = ident.state;
  const valueCopper = Math.floor((40 + opts.threat * 12) * STAT_MULT[rarity] * 80);
  const made = maybeCurse(s, {
    id: ident.id,
    name,
    slot,
    rarity,
    classReq: slot === "trinket" ? "any" : cls,
    stats,
    valueCopper,
    legendary: rarity === "legendary",
    desc:
      rarity === "legendary"
        ? "A named thing. Songs will lie about it, but not by much."
        : `A ${rarity} ${slot} suited to a ${CLASS_BY_ID[cls].name}.`,
  });
  return { state: made.state, item: made.item };
}

export function startingGear(classId: HeroClass, seed: number): { state: number; items: Item[] } {
  const cls = CLASS_BY_ID[classId];
  let s = seed;
  const mk = (name: string, slot: Item["slot"], stats: Item["stats"]): Item => {
    const ident = id("st", s);
    s = ident.state;
    return {
      id: ident.id,
      name,
      slot,
      rarity: "common",
      classReq: classId,
      stats,
      valueCopper: 250,
      desc: "Issued at the palisade gate.",
    };
  };
  return {
    state: s,
    items: [
      mk(cls.startingWeapon, "weapon", { atk: 3, mag: classId === "wizard" || classId === "sorcerer" || classId === "cleric" ? 3 : 0 }),
      mk(cls.startingArmor, "armor", { def: 2, hp: 6 }),
      mk(cls.startingPet, "pet", { spd: 1, atk: 1 }),
    ],
  };
}

export function generateWeather(
  state: number,
  threat: number,
  prev?: Weather,
  streak = 0,
): { state: number; weather: Weather } {
  const harsh = prev === "drought" || prev === "storm" || prev === "frost" || prev === "heat";
  if (prev && harsh && streak > 0 && streak < 6) {
    const hold = chance(state, streak >= 4 ? 0.34 : 0.7);
    if (hold.hit) return { state: hold.state, weather: prev };
    state = hold.state;
  } else if (prev && streak > 0 && streak < 3) {
    const hold = chance(state, 0.42);
    if (hold.hit) return { state: hold.state, weather: prev };
    state = hold.state;
  }
  const weights = WEATHERS.map((w) => {
    if (w === "clear" || w === "overcast") return 3;
    if (w === "storm" || w === "drought" || w === "frost" || w === "heat") return 1 + threat * 0.15;
    return 2;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  const r = nextRng(state);
  let acc = 0;
  const t = r.value * total;
  for (let i = 0; i < WEATHERS.length; i++) {
    acc += weights[i];
    if (t <= acc) return { state: r.state, weather: WEATHERS[i] };
  }
  return { state: r.state, weather: "clear" };
}

export function generatePrices(state: number, weather: Weather): { state: number; prices: Record<Resource, number> } {
  const base: Record<Resource, number> = {
    food: 2,
    wood: 3,
    stone: 4,
    herbs: 5,
    ore: 6,
    iron: 8,
    hide: 4,
  };
  let s = state;
  const prices = { ...base };
  for (const r of RESOURCES) {
    const n = range(s, 0.7, 1.35);
    s = n.state;
    let m = n.value;
    if (r === "food" && (weather === "drought" || weather === "frost")) m *= 1.4;
    if (r === "wood" && weather === "storm") m *= 1.2;
    prices[r] = Math.max(1, Math.round(base[r] * m * 10) / 10);
  }
  return { state: s, prices };
}

const QUEST_TITLES = {
  gather: ["The Missing Tithe", "Herbs for the Still", "Iron from the Cut", "Salt for the Cellar", "Wood for the Palisade"],
  hunt: ["Wolves on the Pale", "The White Hart", "Boar of the Bramble", "Ravens at Dusk", "The Eel-Wife's Bargain"],
  recruit: ["Oaths at the Crossroads", "Deserters", "The Bannerless", "Levy of the Mill", "Swords for Bread"],
  diplomacy: ["A Word with Millbrook", "Salt and Courtesy", "The Reeve's Feast", "A Letter to the Duke", "Peace at the Ford"],
  raid: [
    "Night on the Palisade",
    "Burn the Stores",
    "Take the Gate",
    "The Road Host",
    "Break the Column",
    "Tax in Steel",
    "The Marcher Levy",
    "Horses at Dawn",
    "Pikes on the Ditch",
    "The Banner Unfurled",
  ],
  boss: [
    "The Thing in the Barrow",
    "Blackspire's Champion",
    "The Fenlight",
    "Keep of the Pale Reeve",
    "Ash Drake's Seat",
    "The Toll-Lord",
    "Oathbreaker at the Gate",
    "Ironvein Horror",
    "Banner-Lord of the March",
    "The Hollow Stag",
    "Warden of Ash",
    "Night's Remainder",
  ],
};

const QUEST_EXTRA: Record<Quest["kind"], string> = {
  gather: "Stores for the yard.",
  hunt: "Beasts, hides, and perhaps a companion.",
  recruit: "Willing steel for the levy.",
  diplomacy: "Courtesy, standing, and rumor.",
  raid: "Coin, spoils, and a thinner reputation.",
  boss: "Named steel sleeps in named graves.",
};

export function generateQuests(s0: GameState): { state: number; quests: Quest[] } {
  let s = s0.rng;
  const threat = threatOf(s0.day);
  const cap = raidSoldierCap(s0);
  const quests: Quest[] = [];
  const taken = new Set<string>();
  const marks = WORLD.filter((l) => !l.home && (l.id !== DEMON_CITY_ID || (s0.hero?.level ?? 1) >= 45));

  const takeLocs = (pool: typeof WORLD, n: number) => {
    const open = pool.filter((l) => !taken.has(l.id));
    const items: typeof WORLD = [];
    for (let i = 0; i < n && open.length; i++) {
      const loc = pick(s, open);
      s = loc.state;
      items.push(loc.item);
      taken.add(loc.item.id);
      const ix = open.indexOf(loc.item);
      if (ix >= 0) open.splice(ix, 1);
    }
    return items;
  };

  const flavors = ["gather", "hunt", "recruit", "diplomacy"] as const;
  for (const loc of takeLocs(marks, 20)) {
    const k = pick(s, flavors);
    s = k.state;
    const title = pick(s, QUEST_TITLES[k.item]);
    s = title.state;
    const ident = id("q", s);
    s = ident.state;
    const diff = loc.difficulty + threat;
    quests.push({
      id: ident.id,
      title: title.item,
      kind: k.item,
      locationId: loc.id,
      desc: `${loc.name}: ${loc.blurb}`,
      threat: diff,
      rewardGold: Math.floor(8 + diff * 6),
      rewardStanding: k.item === "diplomacy" ? 8 + threat : 3,
      rewardXp: scaledXp(s0, 20 + diff * 12),
      soldiersMax: cap,
      extra: QUEST_EXTRA[k.item],
    });
  }

  const armyRoll = range(s, 0, 1);
  s = armyRoll.state;
  const armyCount = armyRoll.value < 0.34 ? 8 : armyRoll.value < 0.67 ? 9 : 10;
  const armyPool = marks;
  for (const loc of takeLocs(armyPool, armyCount)) {
    const titlePick = pick(s, QUEST_TITLES.raid);
    s = titlePick.state;
    const ident = id("qa", s);
    s = ident.state;
    const realm = REALM_BY_ID[loc.realm]?.name ?? "the realm";
    const growth = s0.sites?.[loc.id]?.growth ?? 0;
    const levy = s0.countries?.[REALM_COUNTRY[loc.realm]]?.levy ?? 0;
    const diff = loc.difficulty + threat + Math.floor(growth / 3) + Math.floor(levy / 40);
    const host = loc.kind === "castle" || loc.kind === "city" ? "host" : loc.kind === "fort" ? "column" : "levy";
    quests.push({
      id: ident.id,
      title: `${loc.name} ${host === "host" ? "Host" : host === "column" ? "Column" : "Levy"}`,
      kind: "raid",
      locationId: loc.id,
      desc: `A field army of ${loc.name} in ${realm}. ${loc.blurb} Break the ${host} and take what they carry.`,
      threat: diff,
      rewardGold: loc.goldSpoils + diff * 6 + Math.floor(levy / 8),
      rewardStanding: loc.kind === "city" ? -8 : loc.kind === "castle" ? -5 : loc.kind === "fort" ? -3 : loc.kind === "hamlet" ? -6 : -2,
      rewardXp: scaledXp(s0, 28 + diff * 12 + growth * 4),
      soldiersMax: cap,
      extra: `${titlePick.item}. A normal army — coin, steel, and a garrison that will remember.`,
      spoils: { ...loc.spoils },
    });
  }

  const bossRoll = chance(s, 0.55);
  s = bossRoll.state;
  const bossCount = bossRoll.hit ? 3 : 2;
  const bossPool = marks.filter((l) => l.kind === "castle" || l.kind === "cave" || l.kind === "city" || l.kind === "fort" || l.kind === "region");
  for (const loc of takeLocs(bossPool.length ? bossPool : marks, bossCount)) {
    const title = pick(s, QUEST_TITLES.boss);
    s = title.state;
    const ident = id("qb", s);
    s = ident.state;
    const growth = s0.sites?.[loc.id]?.growth ?? 0;
    const diff = loc.difficulty + threat + 3 + Math.floor(growth / 2);
    quests.push({
      id: ident.id,
      title: title.item,
      kind: "boss",
      locationId: loc.id,
      desc: `A named terror at ${loc.name} in ${REALM_BY_ID[loc.realm]?.name ?? "the realm"}. Legendary steel sleeps in named graves.`,
      threat: diff,
      rewardGold: 48 + diff * 12 + loc.goldSpoils,
      rewardStanding: 12,
      rewardXp: scaledXp(s0, 90 + diff * 22 + growth * 8),
      soldiersMax: cap,
      extra: QUEST_EXTRA.boss,
      spoils: { ...loc.spoils },
    });
  }

  const trapped = stampTraps(s0, quests, s);
  return { state: trapped.state, quests: trapped.quests };
}

export function enemyNames(kind: string, boss: boolean): string[] {
  if (boss) return ["Warden of Ash", "The Pale Reeve", "Ironvein Horror", "Banner-Lord", "Fenlight", "Barrow King", "Keep Champion", "Fort Captain"];
  if (kind === "cave") return ["Cave Thrall", "Mine Wight", "Pale Crawler"];
  if (kind === "castle") return ["Household Knight", "Keep Archer", "Oath Guard"];
  if (kind === "fort") return ["Fort Sergeant", "Watch Pike", "Crossbow Levy", "Gate Ward"];
  if (kind === "city") return ["City Sergeant", "Levy Pike", "Guild Blade"];
  if (kind === "town") return ["Town Watch", "Militia", "Reeve's Man"];
  if (kind === "hamlet") return ["Reeve's Kin", "Billman", "Hedge Blade"];
  if (kind === "region") return ["Outrider", "Wolf-Brother", "Fen Skirmisher"];
  return ["Bandit", "Raider", "Hedge Blade", "Cutpurse"];
}

export function locationOf(id: string) {
  return WORLD_BY_ID[id];
}

export { chance };
