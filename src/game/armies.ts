import { grantXp } from "./combat";
import { SOLDIER_BY_ID } from "./data/soldiers";
import { WORLD_BY_ID } from "./data/world";
import { hungerOf, onHand, raidSoldierCap, seasonOf, trainedBase, trainSurvivors } from "./formulas";
import { HEX_FR, allLinks, hexesApart, progressOf } from "./hex";
import { mudDelay } from "./hardship";
import { applyRaidOutcome, canRaid, garrisonOf, raidQuest } from "./raid";
import { chance, id, range } from "./rng";
import type { FieldArmy, GameState, SoldierType } from "./types";

export function armySlots(s: GameState): number {
  return Math.max(1, s.hero?.level ?? 1);
}

export function armySoldierCap(s: GameState): number {
  return raidSoldierCap(s);
}

export function fieldedArmies(s: GameState): FieldArmy[] {
  return Array.isArray(s.armies) ? s.armies : [];
}

function countCol(col: Partial<Record<SoldierType, number>>): number {
  return Object.values(col).reduce((n, v) => n + (v ?? 0), 0);
}

function columnPower(s: GameState, col: Partial<Record<SoldierType, number>>): number {
  let p = 0;
  for (const [type, n] of Object.entries(col) as [SoldierType, number][]) {
    if (!n) continue;
    const def = SOLDIER_BY_ID[type];
    if (!def?.combat) continue;
    const base = trainedBase(s, type);
    p += n * (base.atk + base.def + base.hp / 8);
  }
  return p;
}

export function canSendArmy(
  s: GameState,
  locId: string,
  taken: Partial<Record<SoldierType, number>>,
): { ok: boolean; reason?: string } {
  const loc = WORLD_BY_ID[locId];
  if (!loc) return { ok: false, reason: "No such mark." };
  const gate = canRaid(s, loc);
  if (!gate.ok) return gate;
  if (loc.realm === "vale" && loc.home) return { ok: false, reason: "This is the palisade." };
  const field = fieldedArmies(s);
  if (field.length >= armySlots(s)) {
    return { ok: false, reason: `Only ${armySlots(s)} ${armySlots(s) === 1 ? "army" : "armies"} (1 × level) may be in the field.` };
  }
  const used = countCol(taken);
  if (used <= 0) return { ok: false, reason: "An army needs souls." };
  if (used > armySoldierCap(s)) {
    return { ok: false, reason: `An army may take ${armySoldierCap(s)} (20 × level).` };
  }
  for (const [k, v] of Object.entries(taken) as [SoldierType, number][]) {
    if (onHand(s, k) < v) return { ok: false, reason: k === "guard" ? "Those guards are on the highway." : "The levy is short." };
    if (v && (!SOLDIER_BY_ID[k]?.combat || SOLDIER_BY_ID[k].enemyOnly)) return { ok: false, reason: "Traders, merchants, and myth-beasts stay home." };
  }
  return { ok: true };
}

function columnPace(col?: Partial<Record<SoldierType, number>>): number {
  if (!col) return 1.6;
  let slow = 99;
  let any = false;
  for (const [type, n] of Object.entries(col) as [SoldierType, number][]) {
    if (!n) continue;
    any = true;
    const spd = SOLDIER_BY_ID[type]?.stats.spd ?? 6;
    const pace = Math.max(0.55, spd / 5);
    if (pace < slow) slow = pace;
  }
  return any ? slow : 1.6;
}

function weatherMul(s: GameState): number {
  let n = 1;
  switch (s.weather) {
    case "storm":
      n = 1.28;
      break;
    case "frost":
      n = 1.22;
      break;
    case "rain":
      n = 1.12;
      break;
    case "drought":
    case "heat":
      n = 1.1;
      break;
    case "fog":
      n = 1.08;
      break;
    default:
      n = 1;
  }
  if (seasonOf(s.day) === "mud") n *= 1.25;
  return n;
}

/** One-way march. The slowest soldier sets the pace. Hunger, weather, ground, and roads change it. */
export function travelDays(
  s: GameState,
  fromId: string,
  toId: string,
  column?: Partial<Record<SoldierType, number>>,
  extra?: { fly?: boolean; hunger?: number },
): { hexes: number; fr: number; days: number } {
  const hexes = hexesApart(fromId, toId);
  const pace = extra?.fly ? 4.5 : columnPace(column);
  const link = allLinks().find((l) => (l.a === fromId && l.b === toId) || (l.b === fromId && l.a === toId));
  let road = 1;
  if (link) {
    const p = progressOf(s, link);
    if (p.built >= link.hexes.length && link.hexes.length > 0) {
      road = p.grade >= 3 ? 0.62 : p.grade >= 2 ? 0.75 : 0.88;
    } else if (p.built > 0 && link.hexes.length > 0) {
      road = 1 - 0.12 * (p.built / link.hexes.length);
    }
  }
  const loc = WORLD_BY_ID[toId];
  let terrain = 1;
  if (loc?.kind === "cave" || loc?.kind === "region") terrain = 1.28;
  else if (loc?.kind === "castle" || loc?.kind === "fort") terrain = 1.12;
  else if (loc?.myth === "dragon" || loc?.myth === "witch") terrain = 1.18;
  const hunger = extra?.hunger ?? hungerOf(s);
  const days = Math.max(1, Math.round((hexes / Math.max(0.4, pace)) * weatherMul(s) * terrain * road * (1 + hunger * 0.7)));
  return { hexes, fr: hexes * HEX_FR, days };
}

export function marchDays(s: GameState, locId: string, column?: Partial<Record<SoldierType, number>>): number {
  return travelDays(s, "thornvale", locId, column).days * 2;
}

export function sendArmy(s: GameState, locId: string, taken: Partial<Record<SoldierType, number>>): GameState {
  const gate = canSendArmy(s, locId, taken);
  if (!gate.ok) return s;
  const loc = WORLD_BY_ID[locId]!;
  const soldiers: Partial<Record<SoldierType, number>> = {};
  const nextSoldiers = { ...s.soldiers };
  for (const [k, v] of Object.entries(taken) as [SoldierType, number][]) {
    if (!v) continue;
    soldiers[k] = v;
    nextSoldiers[k] = Math.max(0, (nextSoldiers[k] ?? 0) - v);
  }
  const ident = id("army", s.rng);
  const trip = travelDays(s, "thornvale", locId, soldiers);
  const army: FieldArmy = {
    id: ident.id,
    locationId: locId,
    realm: loc.realm,
    soldiers,
    sentDay: s.day,
    returnDay: s.day + trip.days * 2,
    hexes: trip.hexes,
    oneWay: trip.days,
  };
  const entry = {
    id: `army-out-${s.day}-${ident.id}`,
    day: s.day,
    text: `An army of ${countCol(soldiers)} marches on ${loc.name}. ${trip.hexes} hexes, about ${trip.fr.toLocaleString()} fr. ${trip.days} days each way. Home on day ${army.returnDay}.`,
    tone: "warn" as const,
  };
  return {
    ...s,
    rng: ident.state,
    soldiers: nextSoldiers,
    armies: [...fieldedArmies(s), army],
    log: [entry, ...s.log].slice(0, 80),
  };
}

export function resolveArmies(s0: GameState): { state: GameState; notes: string[] } {
  let s = s0;
  const notes: string[] = [];
  const stay: FieldArmy[] = [];
  for (const army of fieldedArmies(s)) {
    let cur = army;
    const oneWay = cur.oneWay && cur.oneWay > 0 ? cur.oneWay : Math.max(1, Math.round((cur.returnDay - cur.sentDay) / 2));
    const arrive = cur.sentDay + oneWay;
    if (!cur.fought && s.day >= arrive) {
      const loc = WORLD_BY_ID[cur.locationId];
      if (!loc) {
        cur = { ...cur, fought: true, soldiers: {} };
        notes.push("An army found no mark. They turn for home.");
      } else {
        const quest = raidQuest(s, loc);
        const atkR = range(s.rng, 0.88, 1.14);
        s = { ...s, rng: atkR.state };
        const atk = columnPower(s, cur.soldiers) * atkR.value;
        const def = garrisonOf(s, loc) * 2.2 + quest.threat * 3;
        const winRoll = chance(s.rng, Math.min(0.92, atk / Math.max(8, def + 6)));
        s = { ...s, rng: winRoll.state };
        const result: "victory" | "defeat" = winRoll.hit ? "victory" : "defeat";
        const lossR = range(s.rng, result === "victory" ? 0.08 : 0.45, result === "victory" ? 0.22 : 0.75);
        s = { ...s, rng: lossR.state };
        const lossRate = lossR.value;
        const survivors: Partial<Record<SoldierType, number>> = {};
        let dead = 0;
        for (const [k, v] of Object.entries(cur.soldiers) as [SoldierType, number][]) {
          if (!v) continue;
          const lost = Math.min(v, Math.floor(v * lossRate + (result === "defeat" && v > 0 ? 1 : 0)));
          const keep = v - lost;
          dead += lost;
          if (keep) survivors[k] = keep;
        }
        const lostMap: Partial<Record<SoldierType, number>> = {};
        for (const [k, v] of Object.entries(cur.soldiers) as [SoldierType, number][]) {
          if (!v) continue;
          const keep = survivors[k] ?? 0;
          if (v - keep > 0) lostMap[k] = v - keep;
        }
        s = trainSurvivors(s, cur.soldiers, lostMap);
        s = applyRaidOutcome(s, loc.id, result);
        cur = { ...cur, fought: true, soldiers: survivors };
        if (result === "victory") {
          const gold = Math.round(quest.rewardGold * 0.7);
          s = { ...s, gold: s.gold + gold, standing: Math.max(0, s.standing + quest.rewardStanding) };
          s = grantXp(s, Math.round(quest.rewardXp * 0.7));
          if (quest.spoils) {
            const res = { ...s.resources };
            for (const [r, n] of Object.entries(quest.spoils)) {
              if (n) res[r as keyof typeof res] = (res[r as keyof typeof res] ?? 0) + Math.max(1, Math.round(n * 0.7));
            }
            s = { ...s, resources: res };
          }
          notes.push(`The army reaches ${loc.name} and sacks it. +${gold}g. ${dead ? `${dead} fell.` : "The column holds."} They are not home yet.`);
        } else {
          notes.push(`The army reaches ${loc.name} and breaks. ${dead} lost. The living start home.`);
        }
      }
    }
    if (cur.returnDay > s.day) {
      if (seasonOf(s.day) === "mud" && cur.fought) {
        const stuck = mudDelay(s, cur.returnDay);
        s = stuck.state;
        if (stuck.returnDay > cur.returnDay) {
          cur = { ...cur, returnDay: stuck.returnDay };
          notes.push(`Mud holds the army bound for ${WORLD_BY_ID[cur.locationId]?.name ?? "the mark"}. They will be late.`);
        }
      }
      stay.push(cur);
      continue;
    }
    s = returnSoldiers(s, cur.soldiers);
    notes.push(`The army comes home from ${WORLD_BY_ID[cur.locationId]?.name ?? "the mark"}.`);
  }
  return { state: { ...s, armies: stay }, notes };
}

function returnSoldiers(s: GameState, col: Partial<Record<SoldierType, number>>): GameState {
  const soldiers = { ...s.soldiers };
  for (const [k, v] of Object.entries(col) as [SoldierType, number][]) {
    if (v) soldiers[k] = (soldiers[k] ?? 0) + v;
  }
  return { ...s, soldiers };
}
