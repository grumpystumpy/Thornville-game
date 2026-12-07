import { BUILDING_BY_ID } from "./data/buildings";
import {
  dailyFoodEat,
  dailyUpkeep,
  popCap,
  resourceYield,
  spendGold,
  upgradeCostN,
} from "./formulas";
import type { BuildingId, GameState } from "./types";
import { MAX_BUILDING } from "./types";

const MAX_STEPS = 4;

function reserve(s: GameState): number {
  return Math.max(180, dailyUpkeep(s) * 5);
}

function canPay(s: GameState, id: BuildingId): boolean {
  const level = s.buildings[id] ?? 0;
  if (level >= MAX_BUILDING) return false;
  const cost = upgradeCostN(id, level, 1, s.race);
  if (cost.levels < 1) return false;
  if (s.gold - cost.gold < reserve(s)) return false;
  return true;
}

function cheapest(s: GameState, ids: BuildingId[]): BuildingId | null {
  const open = ids.filter((id) => canPay(s, id));
  open.sort((a, b) => {
    const ca = upgradeCostN(a, s.buildings[a] ?? 0, 1, s.race);
    const cb = upgradeCostN(b, s.buildings[b] ?? 0, 1, s.race);
    return ca.gold + ca.wood + ca.stone - (cb.gold + cb.wood + cb.stone);
  });
  return open[0] ?? null;
}

/** The settlement's shortage, and the cheapest work that answers it. */
function lackBuilding(s: GameState): BuildingId | null {
  const eat = dailyFoodEat(s);
  const cap = Math.max(1, popCap(s));
  const groups: BuildingId[][] = [];
  if (s.population >= cap * 0.9 || cap - s.population < 12) groups.push(["housing", "commons"]);
  if (s.resources.food < eat || resourceYield(s, "food") < eat) groups.push(["farms", "butcher", "huntersShop"]);
  if (s.resources.wood < 8) groups.push(["woodmanHut", "lumberjack"]);
  if (s.resources.stone < 6) groups.push(["stoneMason"]);
  if ((s.resources.herbs ?? 0) < 2) groups.push(["herbalist"]);
  for (const group of groups) {
    const id = cheapest(s, group);
    if (id) return id;
  }
  return null;
}

function applyOne(s: GameState, id: BuildingId): GameState | null {
  const level = s.buildings[id] ?? 0;
  if (level >= MAX_BUILDING) return null;
  const cost = upgradeCostN(id, level, 1, s.race);
  if (cost.levels < 1 || s.gold - cost.gold < reserve(s)) return null;
  const spent = spendGold(s, cost.gold);
  if (!spent) return null;
  return {
    ...spent,
    resources: {
      ...spent.resources,
      wood: Math.max(0, spent.resources.wood - cost.wood),
      stone: Math.max(0, spent.resources.stone - cost.stone),
    },
    buildings: { ...spent.buildings, [id]: spent.buildings[id] + 1 },
  };
}

export function runCityManager(s: GameState): { state: GameState; notes: string[] } {
  if (!s.cityManager) return { state: s, notes: [] };
  let next = s;
  const raised: Partial<Record<BuildingId, number>> = {};
  for (let i = 0; i < MAX_STEPS; i++) {
    const best = lackBuilding(next);
    if (!best) break;
    const applied = applyOne(next, best);
    if (!applied) break;
    next = applied;
    raised[best] = (raised[best] ?? 0) + 1;
  }
  const notes = (Object.entries(raised) as [BuildingId, number][]).map(([id, n]) => {
    const name = BUILDING_BY_ID[id].name;
    const lvl = next.buildings[id];
    return n > 1 ? `The steward raises ${name} ${n} levels (now ${lvl}).` : `The steward raises ${name} to ${lvl}.`;
  });
  return { state: next, notes };
}
