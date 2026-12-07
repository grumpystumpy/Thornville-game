import { BUILDINGS } from "./data/buildings";
import { BOON_BY_ID } from "./data/boons";
import { CLASS_BY_ID } from "./data/classes";
import { SOLDIER_BY_ID } from "./data/soldiers";
import { CLASS_FIVE, findLineage, RACE_FIVE, subclassesOf, subracesOf } from "./data/lineage";
import { raceOf } from "./data/races";
import { roadToll } from "./hex";
import { pick } from "./rng";
import type { BuildingId, GameState, Resource, Season, SoldierType, Stats, Weather } from "./types";
import { MAX_BUILDING, MAX_UNIT_RANK, MAX_VETERAN, RESOURCES } from "./types";

export const COPPER_PER_SILVER = 100;
export const SILVER_PER_GOLD = 100;

export function seasonOf(day: number): Season {
  const n = (Math.max(1, day) - 1) % 100;
  if (n < 20) return "spring";
  if (n < 40) return "summer";
  if (n < 60) return "autumn";
  if (n < 80) return "winter";
  return "mud";
}

export function threatOf(day: number): number {
  return Math.floor(Math.max(0, day - 1) / 10);
}

export function seasonBlurb(day: number): string {
  switch (seasonOf(day)) {
    case "spring":
      return "Spring. The roads dry and the levy remembers its oaths.";
    case "summer":
      return "High summer. Raids come thick. Grain is a weapon.";
    case "autumn":
      return "Autumn. The yards fill, and so do other people's.";
    case "winter":
      return "Winter. The peaks go quiet. The granary does not.";
    case "mud":
      return "Mud-month. Armies stick. The road eats days.";
  }
}

export const WEATHER_BLURB: Record<Weather, string> = {
  clear: "Open sky. The fields work as they should.",
  overcast: "A grey lid. Travelers keep to the road.",
  rain: "Soft rain. Grain drinks; timber sulks.",
  storm: "The palisade leans. Wood and nerves suffer.",
  drought: "The well talks in a whisper. Grain withers.",
  fog: "The watch sees nothing past the mote.",
  frost: "A white bite. Farms and woods both slow.",
  heat: "The air shimmers. Hands tire early.",
};

export function totalBuildingLevels(buildings: GameState["buildings"]): number {
  return BUILDINGS.reduce((n, b) => n + (buildings[b.id] ?? 0), 0);
}

export function settlementLevel(buildings: GameState["buildings"]): number {
  return 1 + Math.floor(totalBuildingLevels(buildings) / 18);
}

export function settlementTitle(level: number): string {
  if (level >= 12) return "Capital";
  if (level >= 8) return "City";
  if (level >= 4) return "Town";
  return "Hamlet";
}

/** Hexes the seat covers. A hamlet is one. It spreads as the works rise. */
export function hamletHexes(buildings: GameState["buildings"]): number {
  const lv = settlementLevel(buildings);
  return Math.min(7, 1 + Math.floor((lv - 1) / 2));
}

/** Passive from the extra ground: production, defense, and the other yards. */
export function sprawlMul(buildings: GameState["buildings"]): number {
  return 1 + (hamletHexes(buildings) - 1) * 0.06;
}

export function popCap(s: GameState): number {
  const b = s.buildings;
  const total = totalBuildingLevels(b);
  const settle = settlementLevel(b);
  return 200 * settle + 200 * (b.fort + b.castle) + 5 * total + 20 * b.housing + 50 * (b.commons ?? 0);
}

export function soldierCap(s: GameState): number {
  const b = s.buildings;
  const total = totalBuildingLevels(b);
  const settle = settlementLevel(b);
  const base = 50 * settle + 50 * (b.fort + b.castle) + 2 * total;
  const bunks = 250 * (b.barracks ?? 0);
  return Math.max(2, Math.floor(base * raceOf(s.race).levyCap) + bunks);
}

export function soldierCount(s: GameState): number {
  return Object.values(s.soldiers).reduce((n, v) => n + v, 0);
}

export function combatSoldierCount(s: GameState): number {
  return (Object.entries(s.soldiers) as [keyof typeof s.soldiers, number][]).reduce((n, [id, c]) => {
    return n + (SOLDIER_BY_ID[id]?.combat ? c : 0);
  }, 0);
}

export function playerPower(s: GameState): number {
  const level = s.hero?.level ?? 1;
  const levy = combatSoldierCount(s);
  const fielded = (s.armies ?? []).reduce((n, a) => {
    return n + Object.values(a.soldiers ?? {}).reduce((x, v) => x + (v ?? 0), 0);
  }, 0);
  const settle = settlementLevel(s.buildings);
  return Math.max(1, 1 + (level - 1) * 0.07 + Math.max(0, levy + fielded - 6) * 0.01 + (settle - 1) * 0.035);
}

export function foeCountMul(s: GameState): number {
  return Math.min(5, 0.7 + playerPower(s) * 0.55);
}

export function scaledXp(s: GameState, base: number): number {
  return Math.max(1, Math.round(base * (0.8 + playerPower(s) * 0.4)));
}

export function buildingDefense(id: BuildingId, level: number, raceMul = 1): number {
  const per = BUILDINGS.find((b) => b.id === id)?.defense ?? 0;
  return Math.round(per * level * raceMul);
}

/** Flat defense added to every defender, per building level, when the settlement itself is attacked. */
export const WORKS_SHELTER: Partial<Record<BuildingId, number>> = {
  fort: 0.6,
  castle: 0.8,
  wall: 0.4,
  mote: 0.5,
  towers: 0.55,
  drawbridge: 0.25,
  battlements: 0.35,
};

export const WALL_BOW_ATK = 0.7;
export const WALL_BOW_DEF = 0.5;

export interface HomeWorks {
  def: number;
  rangedAtk: number;
  rangedDef: number;
  line: string;
}

export function homeDefenseWorks(s: GameState): HomeWorks {
  const mul = raceOf(s.race).buildingDef;
  let cents = 0;
  for (const [id, per] of Object.entries(WORKS_SHELTER) as [BuildingId, number][]) {
    cents += Math.round((per ?? 0) * 100) * (s.buildings[id] ?? 0);
  }
  const def = Math.round(cents * mul) / 100;
  const walls = s.buildings.wall ?? 0;
  const rangedAtk = Math.round(walls * WALL_BOW_ATK * mul * 100) / 100;
  const rangedDef = Math.round(walls * WALL_BOW_DEF * mul * 100) / 100;
  const shelter =
    def > 0
      ? `The works add +${def} defense to every defender.`
      : "No works stand to shelter the line.";
  const bows =
    rangedAtk > 0 || rangedDef > 0
      ? ` Curtain walls give bows +${rangedAtk} attack and +${rangedDef} armor.`
      : "";
  return {
    def,
    rangedAtk,
    rangedDef,
    line: `When the settlement is struck, half the souls arm as city guards for that fight only, then go home. ${shelter}${bows}`,
  };
}

export function sackFallenKeep(s: GameState): { state: GameState; lost: string[] } {
  const built = BUILDINGS.filter((b) => (s.buildings[b.id] ?? 0) > 0);
  if (!built.length) return { state: s, lost: [] };
  const n = Math.max(1, Math.round(built.length * 0.1));
  let rng = s.rng;
  const pool = [...built];
  const buildings = { ...s.buildings };
  const lost: string[] = [];
  for (let i = 0; i < n && pool.length; i++) {
    const p = pick(rng, pool);
    rng = p.state;
    buildings[p.item.id] = 0;
    lost.push(p.item.name);
    const ix = pool.indexOf(p.item);
    if (ix >= 0) pool.splice(ix, 1);
  }
  let next: GameState = { ...s, rng, buildings };
  next = clampLabor(next);
  const cap = popCap(next);
  if (next.population > cap) next = { ...next, population: Math.max(5, cap) };
  return { state: next, lost };
}

export function defenseScore(s: GameState): number {
  const b = s.buildings;
  const worksMul = raceOf(s.race).buildingDef;
  const works = BUILDINGS.reduce((n, d) => n + (d.defense ?? 0) * (b[d.id] ?? 0), 0) * worksMul;
  const homeGuards = onHand(s, "guard");
  const guards = homeGuards * 3 + (s.soldiers.knight ?? 0) * 4 + (s.soldiers.archer ?? 0) * 2 + (s.soldiers.paladin ?? 0) * 3;
  const levy = Math.max(0, combatSoldierCount(s) - patrolOf(s));
  return (works + guards + levy * 0.4) * sprawlMul(s.buildings);
}

export function upgradeCost(id: BuildingId, level: number, race?: GameState["race"]): { gold: number; wood: number; stone: number } {
  const def = BUILDINGS.find((b) => b.id === id)!;
  const m = Math.pow(1.13, level);
  let gold = Math.max(1, Math.floor(def.baseGold * m));
  let wood = Math.max(0, Math.floor(def.wood * m));
  let stone = Math.max(0, Math.floor(def.stone * m));
  if (raceOf(race).id === "dwarf") {
    gold = Math.max(1, Math.floor(gold * 0.88));
    stone = Math.max(0, Math.floor(stone * 0.55));
  }
  return { gold, wood, stone };
}

export function upgradeCostN(
  id: BuildingId,
  from: number,
  n: number,
  race?: GameState["race"],
): { gold: number; wood: number; stone: number; levels: number } {
  let gold = 0;
  let wood = 0;
  let stone = 0;
  let levels = 0;
  for (let i = 0; i < n; i++) {
    if (from + i >= MAX_BUILDING) break;
    const c = upgradeCost(id, from + i, race);
    gold += c.gold;
    wood += c.wood;
    stone += c.stone;
    levels += 1;
  }
  return { gold, wood, stone, levels };
}

export function canUpgradeN(s: GameState, id: BuildingId, n: number): boolean {
  const c = upgradeCostN(id, s.buildings[id] ?? 0, n, s.race);
  if (c.levels < 1) return false;
  return s.gold >= c.gold && s.resources.wood >= c.wood && s.resources.stone >= c.stone;
}

export function canUpgrade(s: GameState, id: BuildingId): boolean {
  return canUpgradeN(s, id, 1);
}

export function weatherFoodMod(w: GameState["weather"]): number {
  switch (w) {
    case "drought":
    case "heat":
      return 0.45;
    case "frost":
      return 0.5;
    case "storm":
      return 0.85;
    case "rain":
      return 1.1;
    default:
      return 1;
  }
}

export function weatherWoodMod(w: GameState["weather"]): number {
  if (w === "storm" || w === "frost") return 0.2;
  if (w === "rain") return 0.9;
  return 1;
}

export function travelerCount(s: GameState): number {
  return 3 * (s.buildings.inn ?? 0) + 5 * (s.buildings.tradingPost ?? 0);
}

export function resourceYield(s: GameState, r: Resource): number {
  const workers = s.labor[r] ?? 0;
  let amount = workers * 0.5;
  const b = s.buildings;
  if (r === "food") {
    amount = s.population * 0.5 + (s.labor.food ?? 0) * 0.5;
    amount *= 1 + b.farms * 0.15;
    amount += 1.5 * b.butcher * Math.max(1, b.huntersShop);
    amount += (s.animals ?? 0) * 0.4;
    amount *= weatherFoodMod(s.weather);
  } else if (r === "wood") {
    amount *= 1 + b.lumberjack * 0.45;
    amount *= 1 + b.woodmanHut * 0.05;
    amount *= weatherWoodMod(s.weather);
  } else if (r === "stone") {
    amount *= 1 + b.stoneMason * 0.05;
  } else if (r === "herbs") {
    amount *= 1 + b.herbalist * 0.05;
  } else if (r === "hide") {
    amount *= 1 + b.huntersShop * 0.05;
  } else if (r === "ore") {
    amount *= 1 + b.stoneMason * 0.02;
  } else if (r === "iron") {
    amount *= 1 + b.blacksmith * 0.04;
  }
  return amount * sprawlMul(s.buildings);
}

export function patrolOf(s: GameState): number {
  return Math.max(0, Math.min(s.patrolGuards ?? 0, s.soldiers.guard ?? 0));
}

/** Guards on the highway are not in the hamlet. Attacks and the wall use this count. */
export function onHand(s: GameState, type: SoldierType): number {
  const have = s.soldiers[type] ?? 0;
  if (type !== "guard") return have;
  return Math.max(0, have - patrolOf(s));
}

/** "4 City Guards, 1 Archer" — empty string when the column is empty. */
export function describeRoster(col: Partial<Record<SoldierType, number>> | undefined): string {
  if (!col) return "";
  return (Object.entries(col) as [SoldierType, number][])
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([type, n]) => {
      const name = SOLDIER_BY_ID[type]?.name ?? type;
      return `${n} ${n === 1 ? name : `${name}s`}`;
    })
    .join(", ");
}

export function garrisonLevy(s: GameState): GameState["soldiers"] {
  return { ...s.soldiers, guard: onHand(s, "guard") };
}

export function clampPatrol(s: GameState): GameState {
  const n = patrolOf(s);
  return n === (s.patrolGuards ?? 0) ? s : { ...s, patrolGuards: n };
}

export function highwayAmbushChance(s: GameState): number {
  const traders = (s.soldiers.trader ?? 0) + (s.soldiers.merchant ?? 0);
  if (traders < 1 && (s.buildings.highways ?? 0) < 1) return 0;
  const patrol = patrolOf(s);
  const threat = threatOf(s.day);
  const chance = 0.04 + threat * 0.01 + traders * 0.005 - patrol * 0.01;
  return Math.max(0, Math.min(0.8, chance));
}

/** Gold the road earns before the patrol is paid. */
export function roadGross(s: GameState): number {
  const traders = (s.soldiers.trader ?? 0) + (s.soldiers.merchant ?? 0);
  const level = s.buildings.highways ?? 0;
  const highways = 0.1 * level * traders;
  const caravan = traders * 0.25;
  return (highways + caravan) * 3.75 * (1 + level * 0.05);
}

/** Half the road's gold, then a quarter of a guard's upkeep comes out for each one on patrol. */
export function roadIncome(s: GameState): number {
  return roadGross(s) / 2 - patrolOf(s) * unitUpkeep("guard") * 0.25;
}

export function unitUpkeep(type: SoldierType): number {
  const d = SOLDIER_BY_ID[type];
  if (!d || d.enemyOnly) return 0;
  if (typeof d.upkeep === "number") return d.upkeep;
  return Math.round(Math.max(0.1, d.goldCost * 0.05) * 10) / 10;
}

export function columnUpkeep(col: Partial<Record<SoldierType, number>> | undefined): number {
  if (!col) return 0;
  let n = 0;
  for (const [type, count] of Object.entries(col) as [SoldierType, number][]) {
    if (!count) continue;
    n += unitUpkeep(type) * count;
  }
  return Math.round(n * 10) / 10;
}

export function dailyUpkeep(s: GameState): number {
  let n = columnUpkeep(s.soldiers);
  n -= patrolOf(s) * unitUpkeep("guard");
  for (const army of s.armies ?? []) n += columnUpkeep(army.soldiers);
  return Math.max(0, Math.round(n * 10) / 10);
}

export function goldMineIncome(level: number): number {
  const lv = Math.max(0, Math.floor(level || 0));
  return Math.min(lv, 7) * 0.5 + Math.max(0, lv - 7) * 5;
}

export function dailyGold(s: GameState): number {
  const popTax = s.population * 0.1;
  const tavern = 0.02 * s.buildings.tavern * s.population;
  const innPop = 0.1 * s.buildings.inn * Math.floor(s.population / 50);
  const innTravelers = 3 * s.buildings.inn * 0.5;
  const postTravelers = 5 * s.buildings.tradingPost * 0.15;
  const road = roadGross(s) / 2 * (s.gatesClosed ? 0.12 : 1) - patrolOf(s) * unitUpkeep("guard") * 0.25;
  const arcane = s.buildings.arcaneShop * 0.4;
  const mine = goldMineIncome(s.buildings.goldMine ?? 0);
  const brewGold = 0.005 * (s.buildings.brewery ?? 0) * s.population;
  const yards = (hamletHexes(s.buildings) - 1) * 0.4;
  const toll = roadToll(s);
  const trade = s.gatesClosed ? 0.12 : 1;
  return popTax * (s.gatesClosed ? 0.85 : 1) + (tavern + innPop + innTravelers + postTravelers) * trade + road + arcane + mine + brewGold + yards + toll;
}

export function dailyFoodEat(s: GameState): number {
  let n = s.population * 0.8 + (s.animals ?? 0) * 0.15;
  if (seasonOf(s.day) === "winter") n *= 1.45;
  const streak = s.weather === "drought" || s.weather === "frost" || s.weather === "heat" ? Math.max(1, s.weatherStreak ?? 1) : 1;
  if (streak > 1) n *= 1 + (streak - 1) * 0.22;
  if ((s.plague ?? 0) > 0 && !s.gatesClosed) n *= 1.12;
  return n;
}

/** 0 fed, 1 starving. Four days of grain in the store is a full belly. */
export function hungerOf(s: GameState): number {
  const need = Math.max(1, dailyFoodEat(s));
  const stocked = (s.resources.food ?? 0) / need;
  if (stocked >= 4) return 0;
  return Math.min(1, 1 - stocked / 4);
}

export function dailyStanding(s: GameState): number {
  const brew = 0.05 * s.buildings.brewery * s.population;
  const inn = s.buildings.inn > 0 ? 5 * Math.floor(s.population / 50) : 0;
  const bard = s.soldiers.bard * 0.2;
  const threat = threatOf(s.day);
  const extra = hamletHexes(s.buildings) - 1;
  return (brew + inn + bard - threat * 0.4) * (1 + extra * 0.04) - (s.buildings.commons ?? 0);
}

export function popDelta(s: GameState): number {
  const join = (totalBuildingLevels(s.buildings) * (s.hero?.level ?? 1)) / 10;
  const stance =
    s.standing >= 100 ? Math.floor(s.standing / 10) : -Math.floor((100 - s.standing) / 5);
  const yard = (s.buildings.newcomersYard ?? 0) * 2;
  const sprawl = hamletHexes(s.buildings) - 1;
  return join + stance + yard + sprawl;
}

export function outlook(s: GameState) {
  const income = dailyGold(s);
  const upkeep = dailyUpkeep(s);
  return {
    gold: income - upkeep,
    income,
    upkeep,
    food: resourceYield(s, "food") - dailyFoodEat(s),
    pop: Math.floor(popDelta(s)),
    standing: dailyStanding(s),
    travelers: travelerCount(s),
    defense: defenseScore(s),
    threat: threatOf(s.day),
  };
}

export function xpToNext(level: number): number {
  return Math.floor(40 * level + 12 * level * level);
}

export const RAID_PER_LEVEL = 20;

export const TREE_GROWTH: Record<"atk" | "def" | "hp", number> = {
  atk: 0.15,
  def: 0.12,
  hp: 1.2,
};

export function treeRanks(s: GameState): Record<string, number> {
  const hero = s.hero;
  if (!hero) return {};
  const cls = CLASS_BY_ID[hero.classId];
  if (!cls) return {};
  const ranks: Record<string, number> = {};
  for (const tree of cls.trees) ranks[tree] = 0;
  for (const skill of cls.skills) {
    ranks[skill.tree] = (ranks[skill.tree] ?? 0) + (hero.skills[skill.id] ?? 0);
  }
  return ranks;
}

export function treeStatBonus(s: GameState): { atk: number; def: number; hp: number; mag: number } {
  const hero = s.hero;
  const empty = { atk: 0, def: 0, hp: 0, mag: 0 };
  if (!hero) return empty;
  const cls = CLASS_BY_ID[hero.classId];
  if (!cls) return empty;
  const ranks = treeRanks(s);
  const lvl = Math.max(1, hero.level);
  const out = { ...empty };
  cls.trees.forEach((tree, i) => {
    const role = cls.treeRoles[i];
    const n = ranks[tree] ?? 0;
    const add = n * TREE_GROWTH[role] * lvl;
    out[role] += add;
    if (role === "atk" && (hero.classId === "wizard" || hero.classId === "sorcerer" || hero.classId === "cleric")) out.mag += add;
  });
  return out;
}

export function hitChance(atkSpd: number, defSpd: number): number {
  return Math.min(0.96, Math.max(0.5, 0.9 + atkSpd * 0.003 - defSpd * 0.007));
}

export function avoidancePct(spd: number): number {
  return Math.round((1 - hitChance(8, spd)) * 100);
}

function addScaled(stats: Stats, part: Partial<Stats> | undefined, n: number) {
  if (!part || n <= 0) return;
  stats.hp += (part.hp ?? 0) * n;
  stats.mp += (part.mp ?? 0) * n;
  stats.atk += (part.atk ?? 0) * n;
  stats.def += (part.def ?? 0) * n;
  stats.spd += (part.spd ?? 0) * n;
  stats.mag += (part.mag ?? 0) * n;
}

export function heroStats(s: GameState): Stats {
  const hero = s.hero;
  if (!hero) return { hp: 1, mp: 0, atk: 1, def: 1, spd: 1, mag: 1 };
  const cls = CLASS_BY_ID[hero.classId];
  if (!cls) return { hp: 24, mp: 10, atk: 8, def: 6, spd: 8, mag: 4 };
  const grown = Math.max(0, hero.level - 1);
  const stats: Stats = {
    hp: cls.base.hp + cls.perLevel.hp * grown,
    mp: cls.base.mp + cls.perLevel.mp * grown,
    atk: cls.base.atk + cls.perLevel.atk * grown,
    def: cls.base.def + cls.perLevel.def * grown,
    spd: cls.base.spd + cls.perLevel.spd * grown,
    mag: cls.base.mag + cls.perLevel.mag * grown,
  };
  const fromTrees = treeStatBonus(s);
  stats.hp += fromTrees.hp;
  stats.atk += fromTrees.atk;
  stats.def += fromTrees.def;
  stats.mag += fromTrees.mag;
  const gear = [hero.weaponId, hero.armorId, hero.petId, hero.trinketId]
    .map((id) => s.inventory.find((i) => i.id === id))
    .filter(Boolean);
  for (const g of gear) {
    if (!g) continue;
    stats.hp += g.stats.hp ?? 0;
    stats.mp += g.stats.mp ?? 0;
    stats.atk += g.stats.atk ?? 0;
    stats.def += g.stats.def ?? 0;
    stats.spd += g.stats.spd ?? 0;
    stats.mag += g.stats.mag ?? 0;
  }
  const spec = cls.specializations.find((x) => x.id === hero.spec);
  if (spec) {
    if (spec.id === "evoker" || spec.id === "tempest" || spec.id === "elemental" || spec.id === "inquisitor") stats.mag *= 1.12;
    if (spec.id === "champion" || spec.id === "openhand" || spec.id === "assassin" || spec.id === "marksman" || spec.id === "reaver") stats.atk *= 1.12;
    if (spec.id === "guardian" || spec.id === "abjurer" || spec.id === "draconic" || spec.id === "chaplain" || spec.id === "bear") {
      stats.def *= 1.12;
      stats.hp *= 1.1;
    }
    if ((spec.id === "berserker" || spec.id === "howler") && hero.hp < stats.hp * 0.5) stats.atk *= 1.25;
    if (spec.id === "thief") stats.spd *= 1.08;
    if (spec.id === "scout" || spec.id === "trailrunner") stats.spd *= 1.1;
    if ((spec.id === "conjurer" || spec.id === "beastmaster") && s.inventory.find((i) => i.id === hero.petId)) {
      stats.atk *= 1.08;
      stats.mag *= 1.08;
    }
  }
  for (const skill of cls.skills) {
    const rank = hero.skills[skill.id] ?? 0;
    if (!rank || !skill.effect.startsWith("passive:")) continue;
    const body = skill.effect.slice("passive:".length);
    const m = body.match(/([a-z]+)\+(\d+)/);
    if (m) {
      const key = m[1] as keyof Stats;
      stats[key] += Number(m[2]) * rank;
    }
  }
  if (s.buildings.wizardsTower && (hero.classId === "wizard" || hero.classId === "sorcerer" || hero.classId === "cleric")) {
    stats.mag += s.buildings.wizardsTower * 0.4;
  }
  if (s.buildings.trainingGround) stats.spd += s.buildings.trainingGround * 0.2;
  for (const id of hero.boons ?? []) {
    const boon = BOON_BY_ID[id];
    if (!boon?.stats) continue;
    stats.hp += boon.stats.hp ?? 0;
    stats.mp += boon.stats.mp ?? 0;
    stats.atk += boon.stats.atk ?? 0;
    stats.def += boon.stats.def ?? 0;
    stats.spd += boon.stats.spd ?? 0;
    stats.mag += boon.stats.mag ?? 0;
  }
  const racial = raceOf(s.race).hero;
  stats.hp += racial.hp;
  stats.atk += racial.atk;
  stats.def += racial.def;
  stats.spd += racial.spd;
  stats.mag += racial.mag;
  const fives = Math.floor(hero.level / 5);
  const tens = Math.floor(hero.level / 10);
  addScaled(stats, RACE_FIVE[s.race ?? "human"]?.stats, fives);
  addScaled(stats, CLASS_FIVE[hero.classId]?.stats, fives);
  addScaled(stats, findLineage(subracesOf(s.race), hero.subrace)?.stats, tens);
  addScaled(stats, findLineage(subclassesOf(s.race), hero.subclass)?.stats, tens);
  return {
    hp: Math.max(1, Math.round(stats.hp)),
    mp: Math.max(0, Math.round(stats.mp)),
    atk: Math.max(1, Math.round(stats.atk * 10) / 10),
    def: Math.max(0, Math.round(stats.def * 10) / 10),
    spd: Math.max(1, Math.round(stats.spd * 10) / 10),
    mag: Math.max(0, Math.round(stats.mag * 10) / 10),
  };
}

export function skillPointsSpent(s: GameState): number {
  if (!s.hero) return 0;
  return Object.values(s.hero.skills).reduce((n, v) => n + v, 0);
}

export function skillPointsFree(s: GameState): number {
  if (!s.hero) return 0;
  return Math.max(0, s.hero.level - skillPointsSpent(s));
}

export function raidSoldierCap(s: GameState): number {
  return Math.max(1, (s.hero?.level ?? 1) * RAID_PER_LEVEL);
}

export function recruitCost(s: GameState, type: keyof GameState["soldiers"]): number {
  const base = SOLDIER_BY_ID[type]?.goldCost ?? 8;
  const disc = Math.max(0.25, 1 - (s.buildings.recruitmentCenter ?? 0) * 0.005);
  const race = raceOf(s.race).recruitCost;
  return Math.max(1, Math.floor(base * disc * race));
}

export function unitRank(s: GameState, type: SoldierType): { hp: number; atk: number; def: number } {
  const r = s.unitRanks?.[type];
  const cap = (n: number | undefined) => Math.max(0, Math.min(MAX_UNIT_RANK, Math.floor(Number(n) || 0)));
  return { hp: cap(r?.hp), atk: cap(r?.atk), def: cap(r?.def) };
}

export function veteranOf(s: GameState, type: SoldierType): number {
  return Math.max(0, Math.min(MAX_VETERAN, Math.floor(Number(s.unitVeterans?.[type]) || 0)));
}

/** Base stats for one soldier of this type, before stack size and race. */
export function trainedBase(s: GameState, type: SoldierType): { hp: number; atk: number; def: number } {
  const d = SOLDIER_BY_ID[type];
  const r = unitRank(s, type);
  const vet = veteranOf(s, type);
  return {
    hp: (d?.stats.hp ?? 1) + r.hp * 8 + vet * 4,
    atk: (d?.stats.atk ?? 1) + r.atk + vet * 0.5,
    def: (d?.stats.def ?? 0) + r.def + vet * 0.4 + (s.buildings.blacksmith ?? 0) * 0.2,
  };
}

/** A type that still has living soldiers after the fight learns from it. */
export function trainSurvivors(
  s: GameState,
  fielded: Partial<Record<SoldierType, number>>,
  losses: Partial<Record<SoldierType, number>>,
): GameState {
  const vets = { ...(s.unitVeterans ?? {}) };
  let changed = false;
  for (const [type, n] of Object.entries(fielded) as [SoldierType, number][]) {
    if (!n) continue;
    const dead = losses[type] ?? 0;
    if (n - dead <= 0) continue;
    const next = Math.min(MAX_VETERAN, (vets[type] ?? 0) + 1);
    if (next !== (vets[type] ?? 0)) {
      vets[type] = next;
      changed = true;
    }
  }
  return changed ? { ...s, unitVeterans: vets } : s;
}

export function unitUpgradeCost(s: GameState, type: SoldierType, stat: "hp" | "atk" | "def"): number {
  const rank = unitRank(s, type)[stat];
  const base = SOLDIER_BY_ID[type]?.goldCost ?? 8;
  const weight = stat === "hp" ? 3 : stat === "atk" ? 4 : 3.5;
  return Math.max(15, Math.round((base + 20) * weight * (1 + rank * 0.75)));
}

export function addCopper(s: GameState, copper: number): GameState {
  let c = s.copper + copper;
  let si = s.silver;
  let g = s.gold;
  while (c >= COPPER_PER_SILVER) {
    c -= COPPER_PER_SILVER;
    si += 1;
  }
  while (c < 0 && si > 0) {
    si -= 1;
    c += COPPER_PER_SILVER;
  }
  while (c < 0 && g > 0) {
    g -= 1;
    si += SILVER_PER_GOLD;
    while (c < 0 && si > 0) {
      si -= 1;
      c += COPPER_PER_SILVER;
    }
  }
  while (si >= SILVER_PER_GOLD) {
    si -= SILVER_PER_GOLD;
    g += 1;
  }
  while (si < 0 && g > 0) {
    g -= 1;
    si += SILVER_PER_GOLD;
  }
  return { ...s, gold: Math.max(0, g), silver: Math.max(0, si), copper: Math.max(0, c) };
}

export function spendGold(s: GameState, gold: number): GameState | null {
  const total = s.gold + s.silver / SILVER_PER_GOLD + s.copper / (SILVER_PER_GOLD * COPPER_PER_SILVER);
  if (total + 1e-9 < gold) return null;
  let g = s.gold - gold;
  let si = s.silver;
  let c = s.copper;
  while (g < 0 && si >= SILVER_PER_GOLD) {
    si -= SILVER_PER_GOLD;
    g += 1;
  }
  while (g < 0 && c >= COPPER_PER_SILVER * SILVER_PER_GOLD) {
    c -= COPPER_PER_SILVER * SILVER_PER_GOLD;
    g += 1;
  }
  if (g < 0) {
    const need = -g;
    const fromSilver = Math.min(si, need * SILVER_PER_GOLD);
    si -= fromSilver;
    g += fromSilver / SILVER_PER_GOLD;
    if (g < 0) {
      const needC = Math.ceil(-g * SILVER_PER_GOLD * COPPER_PER_SILVER);
      if (c < needC) return null;
      c -= needC;
      g = 0;
    }
  }
  return { ...s, gold: Math.round(g * 100) / 100, silver: Math.floor(si), copper: Math.floor(c) };
}

export function wealthCopper(s: GameState): number {
  return s.gold * SILVER_PER_GOLD * COPPER_PER_SILVER + s.silver * COPPER_PER_SILVER + s.copper;
}

export function formatCoin(gold: number, silver = 0, copper = 0): string {
  const parts: string[] = [];
  if (gold) parts.push(`${gold >= 10 ? Math.floor(gold) : Math.round(gold * 10) / 10}g`);
  if (silver) parts.push(`${Math.floor(silver)}s`);
  if (copper || parts.length === 0) parts.push(`${Math.floor(copper)}c`);
  return parts.join(" ");
}

export function idleLabor(s: GameState): number {
  const used = RESOURCES.reduce((n, r) => n + (s.labor[r] ?? 0), 0);
  return Math.max(0, s.population - used);
}

export function laborMax(s: GameState, r: Resource): number {
  const usedOther = RESOURCES.reduce((n, k) => n + (k === r ? 0 : (s.labor[k] ?? 0)), 0);
  return Math.max(0, s.population - usedOther);
}

export function evenLabor(s: GameState): GameState {
  const n = RESOURCES.length;
  const pop = Math.max(0, Math.floor(s.population));
  if (n < 1) return s;
  const each = Math.floor(pop / n);
  let rem = pop - each * n;
  const labor = { ...s.labor };
  for (const r of RESOURCES) {
    labor[r] = each + (rem > 0 ? 1 : 0);
    if (rem > 0) rem -= 1;
  }
  return clampLabor({ ...s, labor });
}

export function clampLabor(s: GameState): GameState {
  const labor = { ...s.labor };
  let used = RESOURCES.reduce((n, r) => n + (labor[r] ?? 0), 0);
  if (used > s.population) {
    const scale = s.population / used;
    for (const r of RESOURCES) labor[r] = Math.floor((labor[r] ?? 0) * scale);
  }
  return { ...s, labor };
}
