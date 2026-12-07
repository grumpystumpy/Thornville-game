import { resolveArmies, travelDays } from "./armies";
import { chance, id, nextRng, pick, range } from "./rng";
import { runCityManager } from "./cityManager";
import { applyCombatResult, autoResolve, startCombat, startDefenseCombat, startDragonTerror, startHighwayAmbush, startNamedDefense, startWorldRaid } from "./combat";
import { tickCountries } from "./countries";
import { tickStewards } from "./stewards";
import { EMPTY_BUILDINGS } from "./data/buildings";
import { WORLD, WORLD_BY_ID, DEMON_CITY_ID } from "./data/world";
import { generatePrices, generateQuests, generateWeather } from "./generators";
import {
  clampLabor,
  evenLabor,
  dailyFoodEat,
  dailyGold,
  dailyStanding,
  dailyUpkeep,
  unitUpkeep,
  defenseScore,
  heroStats,
  highwayAmbushChance,
  onHand,
  patrolOf,
  popCap,
  popDelta,
  resourceYield,
  seasonOf,
  threatOf,
} from "./formulas";
import {
  applyWorldRaidToSite,
  applyRaidOutcome,
  beastChance,
  decaySites,
  growSites,
  isDragonDay,
  applyDragonTerror,
  isSettlement,
  hauntQuest,
  highwayRaiders,
  ambushForeignHighway,
  raidOnPlayerChance,
  siteOf,
  wildRaiderChance,
  worldRaidChance,
  worldRaidTargets,
} from "./raid";
import { curseDawn, dawnHardship, rollPressure } from "./hardship";
import { growMyths, livingLairs, respawnWitches, rollDragonStrike, rollWitchHaunt } from "./myths";
import type { GameEvent, GameState, InboundMarch, LogEntry, Resource, SoldierType } from "./types";
import { COALITION_LEVEL } from "./types";
import { RESOURCES } from "./types";

function log(s: GameState, text: string, tone: LogEntry["tone"] = "neutral"): GameState {
  const ident = id("lg", s.rng);
  const entry: LogEntry = { id: ident.id, day: s.day, text, tone };
  return { ...s, rng: ident.state, log: [entry, ...s.log].slice(0, 80) };
}

/** First hit uses the real chance. Another attack the same day only follows when that chance was still high. */
function rollAttacks(s: GameState, p: number): { state: GameState; n: number } {
  if (p <= 0) return { state: s, n: 0 };
  let n = 0;
  let pNow = p;
  while (n < 3) {
    const roll = chance(s.rng, Math.min(0.95, pNow));
    s = { ...s, rng: roll.state };
    if (!roll.hit) break;
    n += 1;
    pNow *= 0.5;
    if (pNow < 0.08) break;
  }
  return { state: s, n };
}

function queueMarch(
  s: GameState,
  spec: {
    fromId: string;
    toId: string;
    kind: InboundMarch["kind"];
    label: string;
    column?: Partial<Record<SoldierType, number>>;
    fly?: boolean;
    hunger?: number;
    dragons?: number;
    ancient?: boolean;
    today?: boolean;
  },
): GameState {
  const inflight = (s.marches ?? []).filter((m) => m.fromId === spec.fromId && m.toId === spec.toId && m.kind === spec.kind).length;
  if (inflight >= 3) return s;
  const trip = travelDays(s, spec.fromId, spec.toId, spec.column, { fly: spec.fly, hunger: spec.hunger });
  const ident = id("march", s.rng);
  const march: InboundMarch = {
    id: ident.id,
    fromId: spec.fromId,
    toId: spec.toId,
    kind: spec.kind,
    arriveDay: spec.today ? s.day : s.day + trip.days,
    label: spec.label,
    hexes: trip.hexes,
    dragons: spec.dragons,
    ancient: spec.ancient,
  };
  const dest = WORLD_BY_ID[spec.toId]?.name ?? "the palisade";
  const text = spec.today
    ? `${spec.label} ${inflight > 0 ? "comes at the palisade again" : "is at the palisade"}.`
    : `${spec.label} sets out for ${dest}. ${trip.hexes} hexes, about ${trip.fr.toLocaleString()} fr, ${trip.days} days on the road.`;
  return log({ ...s, rng: ident.state, marches: [...(s.marches ?? []), march] }, text, "warn");
}

function marchHitsHome(m: InboundMarch): boolean {
  if (m.fromId === "wild" || m.fromId.startsWith("world-") || m.toId === "thornvale") return true;
  const dest = WORLD_BY_ID[m.toId];
  return !dest || !!dest.home;
}

function closeDefense(s: GameState): GameState {
  const c = s.combat;
  if (!c?.result) return s;
  let next = applyCombatResult(s);
  if (
    c.locationId &&
    c.result &&
    !c.questId?.startsWith("defense") &&
    !c.questId?.startsWith("witchhaunt") &&
    !c.questId?.startsWith("dragonstrike") &&
    !c.questId?.startsWith("dragon-")
  ) {
    next = applyRaidOutcome(next, c.locationId, c.result);
  }
  return next;
}

function openHomeMarch(s: GameState, m: InboundMarch): GameState {
  s = { ...s, marches: (s.marches ?? []).filter((x) => x.id !== m.id) };
  if (m.fromId === "wild") {
    const started = startDefenseCombat(s);
    s = {
      ...s,
      rng: started.state,
      combat: { ...started.combat, defending: true },
      event: {
        id: `raiders-${s.day}-${m.id}`,
        title: "Raiders at the Gate",
        body: "Torches on the ditch. They did not send a herald. The palisade is the argument.",
        tone: "bad",
      },
    };
    return log(s, "Raiders strike the palisade.", "bad");
  }
  if (m.fromId === "world-beast" || m.fromId === "world-bandit") {
    const theme = m.fromId === "world-beast" ? "beast" : "bandit";
    const started = startWorldRaid(s, theme);
    const label = theme === "beast" ? "A mythical beast" : "Bandits";
    s = {
      ...s,
      rng: started.state,
      combat: { ...started.combat, defending: true },
      event: {
        id: `worldraid-${s.day}-${m.id}`,
        title: theme === "beast" ? "A Myth in the Fields" : "Bandits at the Gate",
        body:
          theme === "beast"
            ? "Something older than the palisade is in the grain. The dogs will not bark. Steel, or the hamlet is a story."
            : "Torches on the highway. The Black Banner wants the granary, not a parley.",
        tone: "bad",
      },
    };
    return log(s, `${label} strike Thornvale.`, "bad");
  }
  if (m.kind === "dragon") {
    const started = startDragonTerror(s);
    const who = `${m.dragons ?? 1} wyrms`;
    s = {
      ...s,
      rng: started.state,
      combat: { ...started.combat, defending: true },
      event: {
        id: `dragonstrike-${s.day}-${m.id}`,
        title: "Wyrms on the palisade",
        body: `${who} have finished the flight. ${m.hexes ?? "The"} hexes are behind them.`,
        tone: "bad",
      },
    };
    return log(s, `${who} arrive over Thornvale.`, "bad");
  }
  if (m.kind === "witch") {
    const coven = WORLD_BY_ID[m.fromId];
    if (!coven) return s;
    const q = hauntQuest(s, coven);
    const started = startCombat(s, q, {
      guard: Math.min(4, onHand(s, "guard")),
      archer: Math.min(2, s.soldiers.archer ?? 0),
    });
    s = {
      ...s,
      rng: started.state,
      combat: { ...started.combat, defending: true },
      event: {
        id: `witchhaunt-${s.day}-${m.id}`,
        title: `${coven.name} at the gate`,
        body: `${coven.name} has crossed the hexes. Their hex eats armor. The coven itself still stands until you burn it.`,
        tone: "bad",
      },
    };
    return log(s, `${coven.name} arrives.`, "bad");
  }
  const loc = WORLD_BY_ID[m.fromId];
  if (!loc) return s;
  const started = startNamedDefense(s, loc);
  const coalition = (s.hero?.level ?? 0) >= COALITION_LEVEL;
  s = {
    ...s,
    rng: started.state,
    combat: { ...started.combat, defending: true },
    event: {
      id: `raid-${s.day}-${loc.id}-${m.id}`,
      title: coalition ? `${loc.name} Gains Up` : `${loc.name} at the Gate`,
      body: coalition
        ? `${loc.name} has crossed the ground. The seats of the realm are with them.`
        : `A column from ${loc.name} is at the palisade. Hostility ${siteOf(s, loc.id).hostility}.`,
      tone: "bad",
    },
  };
  return log(s, coalition ? `${loc.name} gains up at the palisade.` : `${loc.name} reaches the palisade.`, "bad");
}

function tickVeshaal(s0: GameState): GameState {
  let s = s0;
  const loc = WORLD_BY_ID[DEMON_CITY_ID];
  if (!loc) return s;
  const st = siteOf(s, DEMON_CITY_ID);
  if ((st.lastGrowthDay ?? 0) !== s.day) {
    s = {
      ...s,
      sites: {
        ...(s.sites ?? {}),
        [DEMON_CITY_ID]: { ...st, growth: Math.min(40, (st.growth ?? 0) + 1), lastGrowthDay: s.day },
      },
    };
  }
  if ((s.hero?.level ?? 1) < 50) return s;
  const home = siteOf(s, DEMON_CITY_ID);
  if (home.sackedUntil > s.day) return s;
  const held = WORLD.filter((l) => l.id !== DEMON_CITY_ID && siteOf(s, l.id).demonHeld);
  if (held.length < 8) {
    const roll = chance(s.rng, Math.min(0.22, 0.04 + (home.growth ?? 0) * 0.004));
    s = { ...s, rng: roll.state };
    if (roll.hit) {
      const pool = WORLD.filter(
        (l) => !l.home && !l.myth && l.id !== DEMON_CITY_ID && isSettlement(l.kind) && !siteOf(s, l.id).demonHeld,
      );
      const preferred = pool.filter((l) => l.kind === "city" || l.kind === "castle");
      const choices = (preferred.length ? preferred : pool).slice(0, 6);
      if (choices.length) {
        const choice = pick(s.rng, choices);
        s = { ...s, rng: choice.state };
        const taken = choice.item;
        if (taken) {
          const prev = siteOf(s, taken.id);
          s = {
            ...s,
            demonLeague: (s.demonLeague ?? []).filter((id) => id !== taken.id),
            sites: {
              ...(s.sites ?? {}),
              [taken.id]: { ...prev, demonHeld: true, hostility: Math.max(prev.hostility, 6) },
            },
          };
          const known = (s.hero?.level ?? 1) >= 45;
          s = log(s, known ? `Veshaal takes ${taken.name}. The horde sits in their yard.` : `${taken.name} goes quiet. No rider says why.`, "bad");
        }
      }
    }
  }
  const inbound = (s.marches ?? []).filter((m) => m.toId === "thornvale" && (m.fromId === DEMON_CITY_ID || siteOf(s, m.fromId).demonHeld)).length;
  if (inbound < 2) {
    const fromPool = [loc, ...held];
    const fromRoll = pick(s.rng, fromPool);
    s = { ...s, rng: fromRoll.state };
    const from = fromRoll.item;
    if (from) {
      s = queueMarch(s, {
        fromId: from.id,
        toId: "thornvale",
        kind: "raid",
        label: from.id === DEMON_CITY_ID ? "The Veshaal horde" : `Demons of ${from.name}`,
        column: { demonBrute: 8, demonHulk: 2, demonMaw: 4 },
        hunger: 0,
      });
    }
  }
  return s;
}

function landMarches(s0: GameState): GameState {
  let s = s0;
  const left: InboundMarch[] = [];
  for (const m of s.marches ?? []) {
    if (m.arriveDay > s.day) {
      left.push(m);
      continue;
    }
    if (!marchHitsHome(m)) {
      const dest = WORLD_BY_ID[m.toId];
      if (dest) {
        const prev = siteOf(s, dest.id);
        const wound = m.kind === "dragon" ? m.dragons ?? 1 : 1;
        s = {
          ...s,
          sites: {
            ...(s.sites ?? {}),
            [dest.id]: {
              ...prev,
              raidWounds: (prev.raidWounds ?? 0) + wound,
              growth: Math.max(0, (prev.growth ?? 0) - 1),
              lastWorldRaidDay: s.day,
              lastWorldRaid: m.kind === "dragon" ? "dragon" : m.kind === "witch" ? "witch" : "bandit",
            },
          },
        };
        s = log(s, `${m.label} reaches ${dest.name} after ${m.hexes ?? "several"} hexes.`, "warn");
      }
      continue;
    }
    left.push(m);
  }
  return { ...s, marches: left };
}

/** Fight the attacks that are already here. Auto defense resolves each one, then the next. */
export function resumeDefenses(s0: GameState): GameState {
  let s = s0;
  for (let n = 0; n < 8; n++) {
    if (s.combat && !s.combat.result) {
      if (!(s.autoDefense && s.combat.defending)) return s;
      s = autoResolve(s);
    }
    if (s.combat?.result) {
      if (!(s.autoDefense && s.combat.defending)) return s;
      const title = s.combat.title;
      const won = s.combat.result === "victory";
      s = closeDefense(s);
      s = log(s, won ? `${title} is beaten back.` : `${title} breaks the line.`, won ? "good" : "bad");
    }
    const due = (s.marches ?? []).find((m) => m.arriveDay <= s.day && marchHitsHome(m));
    if (!due) return s;
    s = openHomeMarch(s, due);
  }
  return s;
}

const EVENTS: { title: string; body: string; minThreat: number; tone: GameEvent["tone"]; apply: (s: GameState) => GameState }[] = [
  {
    title: "A Caravan",
    body: "Dust on the highway. Traders want bread, news, and a roof that does not leak.",
    minThreat: 0,
    tone: "good",
    apply: (s) => ({ ...s, gold: s.gold + 6, standing: s.standing + 2, resources: { ...s.resources, food: s.resources.food + 8 } }),
  },
  {
    title: "Wolves",
    body: "A pale pair at the sheepfold. The night is longer than the dogs.",
    minThreat: 0,
    tone: "warn",
    apply: (s) => ({
      ...s,
      animals: Math.max(0, (s.animals ?? 0) - 1),
      resources: { ...s.resources, hide: s.resources.hide + 4, food: Math.max(0, s.resources.food - 6) },
    }),
  },
  {
    title: "Bumper Harvest",
    body: "The fields answer. Even the crows look satisfied.",
    minThreat: 0,
    tone: "good",
    apply: (s) => ({ ...s, resources: { ...s.resources, food: s.resources.food + 18 }, standing: s.standing + 3 }),
  },
  {
    title: "Fever",
    body: "A cough in the cottages. The herbalist is suddenly important.",
    minThreat: 1,
    tone: "bad",
    apply: (s) => {
      const loss = Math.max(1, Math.floor(s.population * (0.04 - s.buildings.herbalist * 0.0004)));
      return { ...s, population: Math.max(5, s.population - loss), standing: Math.max(0, s.standing - 4) };
    },
  },
  {
    title: "Royal Messenger",
    body: "A seal you do not own. The crown has noticed the palisade.",
    minThreat: 1,
    tone: "neutral",
    apply: (s) => ({ ...s, standing: s.standing + 5, gold: Math.max(0, s.gold - 4) }),
  },
  {
    title: "Deserters",
    body: "Three men leave before dawn. They take a kettle and a grudge.",
    minThreat: 0,
    tone: "bad",
    apply: (s) => {
      const soldiers = { ...s.soldiers };
      if (soldiers.guard > 0) soldiers.guard -= 1;
      return { ...s, soldiers, standing: Math.max(0, s.standing - 3) };
    },
  },
  {
    title: "Festival",
    body: "Ale, a fiddle, and a fight that ends in laughter. Standing mends.",
    minThreat: 0,
    tone: "good",
    apply: (s) => ({ ...s, standing: s.standing + 8, gold: Math.max(0, s.gold - 3) }),
  },
  {
    title: "Eclipse",
    body: "Noon goes out. The tower hums. Something in the fen answers.",
    minThreat: 2,
    tone: "warn",
    apply: (s) => {
      if (!s.hero) return s;
      return { ...s, hero: { ...s.hero, mp: s.hero.mp + 12 }, standing: s.standing + 1 };
    },
  },
  {
    title: "Refugees",
    body: "A cart, a child, and a story about fire to the west.",
    minThreat: 1,
    tone: "neutral",
    apply: (s) => ({
      ...s,
      population: s.population + 4,
      standing: s.standing + 2,
      resources: { ...s.resources, food: Math.max(0, s.resources.food - 4) },
    }),
  },
  {
    title: "Bandit Tax",
    body: "Men on the road who are not yours. They name a price.",
    minThreat: 2,
    tone: "bad",
    apply: (s) => ({ ...s, gold: Math.max(0, s.gold - 10), standing: Math.max(0, s.standing - 2) }),
  },
  {
    title: "Rich Vein",
    body: "The mason's boy finds a seam that glints. Ore, then rumor.",
    minThreat: 0,
    tone: "good",
    apply: (s) => ({ ...s, resources: { ...s.resources, ore: s.resources.ore + 12, iron: s.resources.iron + 4 } }),
  },
  {
    title: "Spy",
    body: "A traveler who asks too many questions about the drawbridge.",
    minThreat: 3,
    tone: "warn",
    apply: (s) => ({ ...s, standing: Math.max(0, s.standing - 1) }),
  },
  {
    title: "Stray Herd",
    body: "Sheep without a shepherd. The vale will have them if you do.",
    minThreat: 0,
    tone: "good",
    apply: (s) => ({ ...s, animals: (s.animals ?? 0) + 3, standing: s.standing + 1 }),
  },
  {
    title: "Itinerant Smith",
    body: "A cart of tools and a man who knows when iron lies.",
    minThreat: 0,
    tone: "good",
    apply: (s) => ({ ...s, resources: { ...s.resources, iron: s.resources.iron + 6 }, gold: Math.max(0, s.gold - 2) }),
  },
  {
    title: "Night Fire",
    body: "A roof goes up. The bucket line is slower than rumor.",
    minThreat: 2,
    tone: "bad",
    apply: (s) => ({
      ...s,
      resources: { ...s.resources, wood: Math.max(0, s.resources.wood - 12) },
      standing: Math.max(0, s.standing - 3),
    }),
  },
  {
    title: "Bard's Circuit",
    body: "A song about you that is only half a lie. Standing follows the tune.",
    minThreat: 1,
    tone: "good",
    apply: (s) => ({ ...s, standing: s.standing + 10, gold: s.gold + 2 }),
  },
  {
    title: "Fenlight",
    body: "A pale over the drowned ground. The watch swears it answered them.",
    minThreat: 4,
    tone: "warn",
    apply: (s) => ({ ...s, standing: Math.max(0, s.standing - 2), resources: { ...s.resources, herbs: s.resources.herbs + 6 } }),
  },
];

function desertUnpaid(s: GameState, short: number): { state: GameState; lost: number } {
  const soldiers = { ...s.soldiers };
  let need = short;
  let lost = 0;
  const types = (Object.keys(soldiers) as SoldierType[])
    .filter((id) => (soldiers[id] ?? 0) > 0 && unitUpkeep(id) > 0)
    .sort((a, b) => unitUpkeep(b) - unitUpkeep(a));
  for (const id of types) {
    while (soldiers[id] > 0 && need > 0) {
      soldiers[id] -= 1;
      need -= unitUpkeep(id) * 3;
      lost += 1;
      if (lost > 40) break;
    }
    if (need <= 0 || lost > 40) break;
  }
  return { state: { ...s, soldiers }, lost };
}

export function endDay(s0: GameState): GameState {
  let s = clampLabor({ ...s0 });
  const threat = threatOf(s.day);
  const resources = { ...s.resources };
  for (const r of RESOURCES) {
    resources[r] += resourceYield(s, r);
  }
  const eat = dailyFoodEat(s);
  resources.food -= eat;
  let starved = 0;
  if (resources.food < 0) {
    starved = Math.min(s.population - 5, Math.ceil(-resources.food / 2));
    resources.food = 0;
  }
  s = { ...s, resources };

  const goldGain = dailyGold(s);
  const due = dailyUpkeep(s);
  const purse = s.gold + goldGain;
  if (purse >= due) {
    s = { ...s, gold: purse - due };
  } else {
    const short = due - purse;
    s = { ...s, gold: 0 };
    const unpaid = desertUnpaid(s, short);
    s = unpaid.state;
    if (unpaid.lost > 0) s = log(s, `The pay-chest is empty. ${unpaid.lost} leave the levy.`, "bad");
  }
  s = { ...s, standing: Math.max(0, Math.min(500, s.standing + dailyStanding(s))) };

  let delta = Math.floor(popDelta(s));
  if (starved) delta -= starved;
  const cap = popCap(s);
  s = { ...s, population: Math.max(5, Math.min(cap, s.population + delta)) };
  s = s.autoLabor ? evenLabor(s) : clampLabor(s);

  if (s.cityManager) {
    const managed = runCityManager(s);
    s = managed.state;
    for (const note of managed.notes) s = log(s, note, "good");
  }

  if (s.hero) {
    let wounded = Math.max(0, s.hero.wounded - 1);
    if (wounded > 0 && ((s.buildings.infirmary ?? 0) > 0 || (s.buildings.fieldHospital ?? 0) > 0)) wounded = Math.max(0, wounded - 1);
    const maxHp = heroStats(s).hp;
    const mend = Math.round(maxHp * 0.01 * (s.buildings.infirmary ?? 0));
    const rested = wounded ? s.hero.hp : s.hero.hp + 6;
    s = { ...s, hero: { ...s.hero, wounded, hp: Math.min(maxHp, rested + mend), mp: Math.min(heroStats(s).mp, s.hero.mp + 8) } };
  }
  s = curseDawn(s);

  const w = generateWeather(s.rng, threat, s.weather, s.weatherStreak ?? 0);
  s = { ...s, rng: w.state, weather: w.weather };
  const p = generatePrices(s.rng, s.weather);
  s = { ...s, rng: p.state, prices: p.prices };

  if (s.weather === "storm") {
    const hit = chance(s.rng, 0.35);
    s = { ...s, rng: hit.state };
    if (hit.hit) {
      s = { ...s, resources: { ...s.resources, wood: Math.max(0, s.resources.wood - 6) } };
      s = log(s, "The storm takes timber from the yard.", "warn");
    }
  }
  if (s.weather === "drought") {
    s = { ...s, standing: Math.max(0, s.standing - 1) };
  }
  if (s.weather === "frost" && (s.animals ?? 0) > 0) {
    const hit = chance(s.rng, 0.2);
    s = { ...s, rng: hit.state };
    if (hit.hit) {
      s = { ...s, animals: Math.max(0, s.animals - 1) };
      s = log(s, "Frost takes a beast from the fold.", "bad");
    }
  }

  let choice: GameEvent | undefined;
  const hard = dawnHardship(s);
  s = hard.state;
  if (hard.event) {
    choice = hard.event;
    s = { ...s, event: hard.event };
  }

  const q = generateQuests(s);
  s = { ...s, rng: q.state, quests: q.quests };

  s = { ...s, day: s.day + 1 };
  s = decaySites(s);
  if (isDragonDay(s.day) && seasonOf(s.day) !== "winter" && !s.dragonsExtinct && livingLairs(s).length > 0) {
    const terror = applyDragonTerror(s);
    s = terror.state;
    for (const note of terror.notes) s = log(s, note, "bad");
    if (!s.combat) {
      const started = startDragonTerror(s);
      s = {
        ...s,
        rng: started.state,
        combat: started.combat,
        event: {
          id: `dragon-${s.day}`,
          title: "The Sky Burns",
          body: "A terror leaves the Scorched Peaks. Every fourth dawn it hunts. Hamlets, crowns, and the palisade — nothing on the ground is exempt.",
          tone: "bad",
        },
      };
      s = log(s, "A dragon comes down from the Scorched Peaks.", "bad");
    }
  }
  const grown = growSites(s);
  s = grown.state;
  for (const note of grown.notes) s = log(s, note, "good");
  if (grown.notes[0]) {
    s = {
      ...s,
      event: s.event ?? {
        id: `grow-${s.day}`,
        title: "The realm thickens",
        body: grown.notes[0] + (grown.notes[1] ? ` ${grown.notes[1]}` : ""),
        tone: "good",
      },
    };
  }
  const home = resolveArmies(s);
  s = home.state;
  for (const note of home.notes) s = log(s, note, note.includes("sacks") ? "good" : "bad");
  if (home.notes[0] && !s.event) {
    s = {
      ...s,
      event: {
        id: `army-${s.day}`,
        title: "Word from the column",
        body: home.notes[0] + (home.notes[1] ? ` ${home.notes[1]}` : ""),
        tone: home.notes[0].includes("sacks") ? "good" : "bad",
      },
    };
  }
  const crowns = tickCountries(s);
  s = crowns.state;
  for (const note of crowns.notes) s = log(s, note, note.includes("Thornvale") || note.includes("storms") || note.includes("pillages") ? "warn" : "neutral");
  const agents = tickStewards(s);
  s = agents.state;
  for (const note of agents.notes) s = log(s, note, note.includes("fight") ? "warn" : "good");
  if (crowns.notes[0] && !s.event) {
    s = {
      ...s,
      event: {
        id: `crown-${s.day}`,
        title: "Crowds and crowns",
        body: crowns.notes[0] + (crowns.notes[1] ? ` ${crowns.notes[1]}` : ""),
        tone: crowns.notes[0].includes("Thornvale") ? "bad" : "warn",
      },
    };
  }
  if (crowns.marchId && !s.combat) {
    const loc = WORLD_BY_ID[crowns.marchId];
    if (loc) {
      const started = startNamedDefense(s, loc);
      s = {
        ...s,
        rng: started.state,
        combat: started.combat,
        event: {
          id: `crownraid-${s.day}`,
          title: `${loc.name} Marches`,
          body: `A country column from ${loc.name} has come for the palisade. The crowns do not wait on your leave.`,
          tone: "bad",
        },
      };
      s = log(s, `${loc.name} raids Thornvale in a country's name.`, "bad");
    }
  }
  const newThreat = threatOf(s.day);
  if (newThreat > threat) {
    s = log(s, `The realm hardens. Threat is now ${newThreat}.`, "warn");
  }

  s = log(
    s,
    `Dawn ${s.day}. Tax ${goldGain.toFixed(1)}g. Levy ${due.toFixed(1)}g. ${delta >= 0 ? "+" : ""}${delta} souls. Weather: ${s.weather}.`,
    starved ? "bad" : "neutral",
  );
  if (starved) s = log(s, `${starved} starve. The granary is a rumor.`, "bad");

  const evRoll = chance(s.rng, Math.min(0.92, 0.78 + newThreat * 0.012));
  s = { ...s, rng: evRoll.state };
  if (!s.event?.pending && evRoll.hit) {
    const pressure = rollPressure(s);
    s = { ...s, rng: pressure.state.rng };
    if (pressure.event) {
      choice = choice ?? pressure.event;
      s = { ...s, event: choice };
      s = log(s, pressure.event.title + ". " + pressure.event.body, pressure.event.tone);
    } else {
    const pool = EVENTS.filter((e) => newThreat >= e.minThreat && !["Fever", "Bandit Tax", "Refugees", "Spy"].includes(e.title));
    const picked = pick(s.rng, pool);
    s = { ...s, rng: picked.state };
    const ev = picked.item;
    if (!ev) {
      /* skip */
    } else {
    s = ev.apply(s);
    s = {
      ...s,
      event: { id: `ev-${s.day}`, title: ev.title, body: ev.body, tone: ev.tone },
    };
    s = log(s, ev.title + ". " + ev.body, ev.tone);
    }
    }
  }

  const tradersOnRoad = (s.soldiers.trader ?? 0) + (s.soldiers.merchant ?? 0);
  if (tradersOnRoad > 0 || (s.buildings.highways ?? 0) > 0) {
    const ambush = chance(s.rng, highwayAmbushChance(s));
    s = { ...s, rng: ambush.state };
    if (ambush.hit) {
      const raiders = highwayRaiders(s);
      const picked = raiders.length ? pick(s.rng, raiders) : null;
      if (picked) s = { ...s, rng: picked.state };
      const attacker = picked?.item;
      const patrol = patrolOf(s);
      const name = attacker?.name ?? "Bandits";
      if (patrol >= 1 && !s.combat) {
        const started = startHighwayAmbush(s, attacker);
        s = {
          ...s,
          rng: started.state,
          combat: started.combat,
          event: {
            id: `ambush-${s.day}`,
            title: attacker ? `${name} on the Highway` : "Ambush on the Highway",
            body: `${name} hit the wagons. ${patrol} city guards are on the highway and cannot leave it. The rest of the levy stays at the palisade.`,
            tone: "bad",
          },
        };
        s = log(s, `${name} ambushed the highway. The patrol meets them.`, "bad");
      } else {
        const steal = Math.max(2, 8);
        s = {
          ...s,
          gold: Math.max(0, s.gold - steal),
          soldiers: { ...s.soldiers, trader: Math.max(0, (s.soldiers.trader ?? 0) - (patrol < 1 ? 1 : 0)) },
        };
        s = log(
          s,
          patrol < 1
            ? `${name} ambushed the highway. No patrol was assigned. They take ${steal}g and a trader.`
            : `${name} ambushed the highway while the palisade was already fighting. They take ${steal}g.`,
          "bad",
        );
      }
    }
  }

  const foreignRoad = ambushForeignHighway(s);
  s = foreignRoad.state;
  if (foreignRoad.note) s = log(s, foreignRoad.note, "warn");

  s = landMarches(s);

  const def = defenseScore(s);
  const settlements = WORLD.filter((l) => !l.home && isSettlement(l.kind) && l.id !== DEMON_CITY_ID && !siteOf(s, l.id).demonHeld);
  for (const loc of settlements) {
    const p = raidOnPlayerChance(s, loc, def);
    if (p <= 0) continue;
    const waves = rollAttacks(s, p);
    s = waves.state;
    if (!waves.n) continue;
    const st = siteOf(s, loc.id);
    for (let i = 0; i < waves.n; i++) {
      s = queueMarch(s, {
        fromId: loc.id,
        toId: "thornvale",
        kind: "raid",
        label: loc.name,
        column: { guard: Math.max(4, Math.round(loc.garrison / 4)) },
        hunger: Math.min(1, (st.raidWounds ?? 0) * 0.12),
      });
    }
  }
  if ((s.hero?.level ?? 0) >= 10) {
    const waves = rollAttacks(s, worldRaidChance(s));
    s = waves.state;
    if (waves.n > 0) {
      const beastRoll = chance(s.rng, beastChance(s));
      s = { ...s, rng: beastRoll.state };
      const theme: "bandit" | "beast" = beastRoll.hit ? "beast" : "bandit";
      const homeRoll = chance(s.rng, 0.55 * 0.3);
      s = { ...s, rng: homeRoll.state };
      const preferHome = homeRoll.hit;
      const targets = worldRaidTargets(s);
      const home = targets.find((t) => t.home);
      const others = targets.filter((t) => !t.home);
      let target = preferHome && home ? home : undefined;
      if (!target) {
        const pickT = pick(s.rng, others.length ? others : targets);
        s = { ...s, rng: pickT.state };
        target = pickT.item;
      }
      if (target?.home) {
        const label = theme === "beast" ? "A mythical beast" : "Bandits";
        for (let i = 0; i < waves.n; i++) {
          s = queueMarch(s, {
            fromId: theme === "beast" ? "world-beast" : "world-bandit",
            toId: "thornvale",
            kind: "raid",
            label,
            today: true,
          });
        }
      } else if (target) {
        s = applyWorldRaidToSite(s, target, theme);
        const label = theme === "beast" ? "A mythical beast" : "Bandits";
        const body =
          theme === "beast"
            ? `${label} fell on ${target.name}. The garrison is thinner. The yards are a ruin for a day or two.`
            : `${label} sacked ${target.name}. Their watch is short. Easy pickings — or a neighbor who will remember who did not come.`;
        if (!s.combat) {
          s = {
            ...s,
            event: {
              id: `worldraid-${s.day}-${target.id}`,
              title: `${label} at ${target.name}`,
              body,
              tone: "warn",
            },
          };
        }
        s = log(s, body, "warn");
      }
    }
  }

  const grownMyths = growMyths(s);
  s = grownMyths.state;
  for (const note of grownMyths.notes) s = log(s, note, "warn");
  const risen = respawnWitches(s);
  s = risen.state;
  for (const note of risen.notes) s = log(s, note, "warn");
  const strike = rollDragonStrike(s);
  s = strike.state;
  if (strike.loc && strike.from) {
    const n = strike.dragons;
    const who = `${n} wyrms`;
    const st = siteOf(s, strike.from.id);
    s = queueMarch(s, {
      fromId: strike.from.id,
      toId: strike.loc.id,
      kind: "dragon",
      label: who,
      fly: true,
      hunger: Math.min(1, (st.raidWounds ?? 0) * 0.08),
      dragons: n,
    });
  }
  const haunt = rollWitchHaunt(s);
  s = haunt.state;
  if (haunt.coven) {
    const target = haunt.home || !haunt.site ? "thornvale" : haunt.site.id;
    s = queueMarch(s, {
      fromId: haunt.coven.id,
      toId: target,
      kind: "witch",
      label: haunt.coven.name,
      column: { guard: 6 },
      hunger: 0.15,
    });
  }

  const wild = rollAttacks(s, wildRaiderChance(s));
  s = wild.state;
  for (let i = 0; i < wild.n; i++) {
    s = queueMarch(s, { fromId: "wild", toId: "thornvale", kind: "raid", label: "Raiders", today: true });
  }

  if (s.population <= 0) {
    s = { ...s, gameOver: "The hamlet is empty. Thornvale is a name on a map that no one reads." };
  }
  if (choice) {
    s = { ...s, event: choice };
    if (s.combat && choice.pending) {
      s = {
        ...s,
        combat: {
          ...s.combat,
          log: [`When the steel is done, a matter waits: ${choice.title}.`, ...s.combat.log],
        },
      };
    }
  }
  if (s.combat?.log.some((l) => l.includes("sellswords"))) s = { ...s, mercTurn: 0 };
  if (!s.gameOver) {
    s = tickVeshaal(s);
    s = resumeDefenses(s);
  }
  return s;
}

export function blankResources(): Record<Resource, number> {
  return { food: 70, wood: 60, stone: 40, herbs: 8, ore: 10, iron: 6, hide: 8 };
}

export { EMPTY_BUILDINGS };
