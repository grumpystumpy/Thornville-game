import { WORLD, rememberRoosts, DEMON_CITY_ID } from "./data/world";
import { settlementLevel } from "./formulas";
import { chance, nextRng } from "./rng";
import type { GameState, LairTemper, WorldLocation } from "./types";
import { MAX_LEVEL } from "./types";

const GONE_FOREVER = 1_000_000;
const LAIR_CAP = 9;
const SPLIT_CROWDED = 3;

const TEMPERS: LairTemper[] = ["passive", "neutral", "aggressive"];
const ANCIENT_CHANCE = 0.01;

const ANCIENT_NAMES = ["Pale Crown", "Bone Stair", "Winterscale", "Ashen King", "First Flame", "The Old Hoard"];

const ROOST_NAMES = [
  "Cinder Roost",
  "Ash Daughter",
  "Goldspill",
  "Black Tooth",
  "Sister Nest",
  "Coin Crack",
  "Smoking Shelf",
  "Red Daughter",
  "Pale Split",
  "Ember Nest",
  "Low Stair",
  "Hoardkin",
];

export function mythOf(loc: WorldLocation | undefined): "dragon" | "witch" | null {
  return loc?.myth ?? null;
}

const roostIdCache = new WeakMap<WorldLocation[], Set<string>>();

function roostIds(roosts: WorldLocation[] | undefined): Set<string> {
  const list = roosts ?? [];
  const cached = roostIdCache.get(list);
  if (cached) return cached;
  const set = new Set(list.map((r) => r.id));
  if (list.length) roostIdCache.set(list, set);
  return set;
}

export function placeLive(s: GameState, loc: WorldLocation): boolean {
  if (loc.id === DEMON_CITY_ID && (s.hero?.level ?? 1) < 45) return false;
  if (!loc.myth) return true;
  if (loc.id.startsWith("roost-") && !roostIds(s.roosts).has(loc.id)) return false;
  const until = s.sites?.[loc.id]?.goneUntil ?? 0;
  return until <= s.day;
}

function dragonPlaces(s: GameState): WorldLocation[] {
  rememberRoosts(s.roosts);
  const ids = new Set((s.roosts ?? []).map((r) => r.id));
  return WORLD.filter((l) => l.myth === "dragon" && (!l.id.startsWith("roost-") || ids.has(l.id)));
}

export function dragonCount(s: GameState, loc: WorldLocation): number {
  const n = s.sites?.[loc.id]?.dragons;
  if (n != null) return n;
  if (loc.temper === "ancient") return 4;
  if (loc.temper === "aggressive") return 3;
  if (loc.temper === "passive") return 1;
  return 2;
}

export function hoardCount(s: GameState, loc: WorldLocation): number {
  const fallback = loc.myth === "dragon" ? (loc.temper === "ancient" ? 6 : 3) : 0;
  return s.sites?.[loc.id]?.hoard ?? fallback;
}

/** 0 until level 15, then 10%, rising to 40% at level 100. */
export function dragonStackChance(level: number): number {
  if (level < 15) return 0;
  const t = Math.min(1, (level - 15) / Math.max(1, MAX_LEVEL - 15));
  return 0.1 + t * 0.3;
}

export function worldPeople(s: GameState): number {
  let n = s.population;
  for (const c of Object.values(s.countries ?? {})) n += c?.souls ?? 0;
  return n;
}

/** More people, more witches and rogue wizards. The wait shrinks. */
export function witchRespawnDays(s: GameState): number {
  return Math.max(4, Math.round(26 - worldPeople(s) / 120));
}

export function livingLairs(s: GameState): WorldLocation[] {
  return dragonPlaces(s).filter((l) => placeLive(s, l));
}

export function livingCovens(s: GameState): WorldLocation[] {
  return WORLD.filter((l) => l.myth === "witch" && placeLive(s, l));
}

/** Hamlets, towns, and cities. Bigger gleam draws more of the hunt. */
export function dragonQuarry(s: GameState): { loc: WorldLocation; weight: number }[] {
  const out: { loc: WorldLocation; weight: number }[] = [];
  for (const loc of WORLD) {
    if (loc.myth) continue;
    const kind = s.sites?.[loc.id]?.promotedKind ?? loc.kind;
    if (kind !== "hamlet" && kind !== "town" && kind !== "city") continue;
    const growth = s.sites?.[loc.id]?.growth ?? 0;
    const kindW = kind === "city" ? 4 : kind === "town" ? 2.2 : 1;
    const home = loc.home ? 0.6 + settlementLevel(s.buildings) * 0.35 : 0;
    let weight = kindW + growth * 0.18 + home;
    if (loc.home) weight *= 0.3;
    out.push({ loc, weight: Math.max(0.4, weight) });
  }
  return out;
}

export function quarryShare(s: GameState, locId: string): number {
  const rows = dragonQuarry(s);
  const total = rows.reduce((n, r) => n + r.weight, 0);
  const row = rows.find((r) => r.loc.id === locId);
  if (!row || total <= 0) return 0;
  const lairs = livingLairs(s).filter((l) => l.temper !== "passive");
  if (!lairs.length) return 0;
  const fierce = lairs.some((l) => l.temper === "aggressive" || l.temper === "ancient");
  const p = dragonStackChance(s.hero?.level ?? 1) * (fierce ? 1 : 0.65);
  return (row.weight / total) * Math.min(0.72, p);
}

function seedLair(s: GameState, loc: WorldLocation): GameState {
  const prev = s.sites?.[loc.id];
  if (prev && (prev.dragons != null || prev.goneUntil)) return s;
  const dragons = loc.temper === "ancient" ? 4 : loc.temper === "aggressive" ? 3 : loc.temper === "passive" ? 1 : 2;
  return {
    ...s,
    sites: {
      ...(s.sites ?? {}),
      [loc.id]: {
        ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
        dragons,
        hoard: prev?.hoard ?? (loc.temper === "ancient" ? 6 : 3),
      },
    },
  };
}

function dragonsGone(s: GameState): boolean {
  const lairs = dragonPlaces(s);
  if (!lairs.length) return false;
  return lairs.every((l) => (s.sites?.[l.id]?.goneUntil ?? 0) > s.day);
}

function aloneLongEnough(s: GameState, lastRaidDay: number): boolean {
  if (!lastRaidDay) return true;
  return s.day - lastRaidDay >= 24;
}

function roostName(s: GameState): { state: number; name: string } {
  const taken = new Set(WORLD.map((l) => l.name));
  const roll = nextRng(s.rng);
  const base = ROOST_NAMES[Math.floor(roll.value * ROOST_NAMES.length)] ?? "New Roost";
  if (!taken.has(base)) return { state: roll.state, name: base };
  const n = (s.roosts?.length ?? 0) + 2;
  const numbered = `${base} ${n}`;
  if (!taken.has(numbered)) return { state: roll.state, name: numbered };
  return { state: roll.state, name: `${base} ${n}-${Math.floor(roll.value * 1000)}` };
}

function roostSpot(s: GameState, parent: WorldLocation): { state: number; x: number; y: number } {
  const taken = WORLD.map((l) => ({ x: l.x, y: l.y }));
  let state = s.rng;
  for (let i = 0; i < 20; i++) {
    const a = nextRng(state);
    state = a.state;
    const b = nextRng(state);
    state = b.state;
    const x = Math.max(6, Math.min(94, parent.x + (a.value - 0.5) * 40));
    const y = Math.max(6, Math.min(94, parent.y + (b.value - 0.5) * 40));
    if (Math.hypot(x - parent.x, y - parent.y) < 6) continue;
    if (!taken.some((p) => Math.hypot(p.x - x, p.y - y) < 5)) return { state, x, y };
  }
  const a = nextRng(state);
  return {
    state: a.state,
    x: Math.max(6, Math.min(94, parent.x + 12)),
    y: Math.max(6, Math.min(94, parent.y + (a.value * 16 - 8))),
  };
}

/** Two nests is a small chance. Each extra nest raises it, up to 85% of dawns. */
export function roostFeudChance(living: number): number {
  if (living < 2) return 0;
  return Math.min(0.85, 0.06 + (living - 2) * 0.035);
}

function roostFeud(s0: GameState): { state: GameState; notes: string[] } {
  const lairs = livingLairs(s0);
  const p = roostFeudChance(lairs.length);
  if (p <= 0) return { state: s0, notes: [] };
  const roll = chance(s0.rng, p);
  let s: GameState = { ...s0, rng: roll.state };
  if (!roll.hit) return { state: s, notes: [] };
  const aRoll = nextRng(s.rng);
  s = { ...s, rng: aRoll.state };
  const bRoll = nextRng(s.rng);
  s = { ...s, rng: bRoll.state };
  const i = Math.floor(aRoll.value * lairs.length);
  let j = Math.floor(bRoll.value * (lairs.length - 1));
  if (j >= i) j += 1;
  const a = lairs[i]!;
  const b = lairs[j]!;
  const ac = dragonCount(s, a);
  const bc = dragonCount(s, b);
  let aDead = 1 + (bc > ac ? 1 : 0);
  let bDead = 1 + (ac > bc ? 1 : 0);
  if (ac - aDead <= 0 && bc - bDead <= 0) {
    if (ac >= bc) aDead = Math.max(0, ac - 1);
    else bDead = Math.max(0, bc - 1);
  }
  const aLeft = Math.max(0, ac - aDead);
  const bLeft = Math.max(0, bc - bDead);
  const wound = (loc: WorldLocation, left: number) => {
    const prev = s.sites?.[loc.id];
    s = {
      ...s,
      sites: {
        ...(s.sites ?? {}),
        [loc.id]: {
          ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
          dragons: left,
          crowded: 0,
        },
      },
    };
  };
  if (aLeft <= 0) s = clearMyth(s, a);
  else wound(a, aLeft);
  if (bLeft <= 0) s = clearMyth(s, b);
  else wound(b, bLeft);
  const victor = aLeft > 0 && bLeft <= 0 ? a : bLeft > 0 && aLeft <= 0 ? b : null;
  const spoils = aLeft <= 0 ? ac : bLeft <= 0 ? bc : 0;
  if (victor && spoils > 0) {
    const prev = s.sites?.[victor.id];
    s = {
      ...s,
      sites: {
        ...(s.sites ?? {}),
        [victor.id]: {
          ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
          hoard: Math.min(14, hoardCount(s, victor) + Math.max(1, Math.floor(spoils / 2))),
        },
      },
    };
  }
  const deadBit =
    aLeft <= 0
      ? `${a.name} is torn apart. It will not return.`
      : bLeft <= 0
        ? `${b.name} is torn apart. It will not return.`
        : `${a.name} has ${aLeft} left. ${b.name} has ${bLeft}.`;
  return { state: s, notes: [`${a.name} falls on ${b.name}. No roost is a friend. ${deadBit}`] };
}

/** New roosts: 1% ancient. The rest roll passive, neutral, or aggressive evenly. */
export function rollRoostTemper(rng: number): { state: number; temper: LairTemper } {
  const rare = nextRng(rng);
  if (rare.value < ANCIENT_CHANCE) return { state: rare.state, temper: "ancient" };
  const temperRoll = nextRng(rare.state);
  const temper = TEMPERS[Math.floor(temperRoll.value * TEMPERS.length)] ?? "neutral";
  return { state: temperRoll.state, temper };
}

function ancientName(rng: number, taken: Set<string>, nth: number): { state: number; name: string } {
  const roll = nextRng(rng);
  const base = ANCIENT_NAMES[Math.floor(roll.value * ANCIENT_NAMES.length)] ?? "Pale Crown";
  if (!taken.has(base)) return { state: roll.state, name: base };
  const numbered = `${base} ${nth}`;
  if (!taken.has(numbered)) return { state: roll.state, name: numbered };
  return { state: roll.state, name: `${base} ${nth}-${Math.floor(roll.value * 1000)}` };
}

function trySplit(
  s: GameState,
  parent: WorldLocation,
  dragons: number,
  hoard: number,
): { state: GameState; note: string; parentDragons: number; parentHoard: number } {
  const roosts = s.roosts ?? [];
  const named = roostName(s);
  let rng = named.state;
  const rolled = rollRoostTemper(rng);
  rng = rolled.state;
  const temper = rolled.temper;
  let name = named.name;
  if (temper === "ancient") {
    const pale = ancientName(rng, new Set(WORLD.map((l) => l.name)), roosts.length + 2);
    rng = pale.state;
    name = pale.name;
  }
  const spot = roostSpot({ ...s, rng }, parent);
  rng = spot.state;
  let childDragons = Math.max(2, dragons - 5);
  let parentDragons = Math.max(1, dragons - childDragons);
  let childHoard = Math.max(1, Math.floor(hoard / 2));
  let parentHoard = Math.max(1, hoard - childHoard);
  if (temper === "ancient" && parentDragons > 2) {
    parentDragons -= 1;
    childDragons += 1;
  }
  if (temper === "ancient" && hoard > 1) {
    childHoard = Math.min(hoard - 1, Math.max(childHoard + 2, Math.ceil(hoard * 0.7)));
    parentHoard = Math.max(1, hoard - childHoard);
  }
  const id = `roost-${parent.id}-${roosts.length + 1}`;
  const ancient = temper === "ancient";
  const loc: WorldLocation = {
    id,
    name,
    kind: "cave",
    realm: parent.realm,
    x: spot.x,
    y: spot.y,
    blurb: ancient
      ? `Split from ${parent.name}. An ancient roost. Pale scales, a deeper hoard. No nest calls another friend.`
      : `Split from ${parent.name}. A ${temper} roost. No nest calls another friend.`,
    difficulty: Math.min(12, parent.difficulty + (ancient ? 2 : 0)),
    garrison: childDragons,
    goldSpoils: ancient ? 56 + childDragons * 8 : 28 + childDragons * 4,
    spoils: ancient ? { ore: 10, hide: 10 } : { ore: 6, hide: 6 },
    myth: "dragon",
    temper,
  };
  rememberRoosts([loc]);
  return {
    state: {
      ...s,
      rng,
      roosts: [...roosts, loc],
      sites: {
        ...(s.sites ?? {}),
        [id]: {
          sackedUntil: 0,
          hostility: 0,
          lastRaidDay: 0,
          dragons: childDragons,
          hoard: childHoard,
          crowded: 0,
        },
      },
    },
    note: ancient
      ? `${parent.name} was left too long. ${childDragons} pale wyrms split off and found ${loc.name}, an ancient roost.`
      : `${parent.name} was left too long. ${childDragons} wyrms split off and found ${loc.name}, a ${temper} roost.`,
    parentDragons,
    parentHoard,
  };
}

export function growMyths(s0: GameState): { state: GameState; notes: string[] } {
  rememberRoosts(s0.roosts);
  let s = s0;
  const notes: string[] = [];
  if ((s.drakeDays ?? 0) > 0) s = { ...s, drakeDays: Math.max(0, (s.drakeDays ?? 0) - 1) };
  if (s.dragonsExtinct || dragonsGone(s)) {
    if (!s.dragonsExtinct && dragonsGone(s)) {
      s = { ...s, dragonsExtinct: true };
      notes.push("The last wyrm is dead. The peaks stay silent. No nest will return.");
    }
    return { state: s, notes };
  }
  for (const loc of dragonPlaces(s)) {
    if (loc.myth === "dragon") s = seedLair(s, loc);
  }
  const feud = roostFeud(s);
  s = feud.state;
  notes.push(...feud.notes);
  if (s.dragonsExtinct || dragonsGone(s)) {
    if (!s.dragonsExtinct && dragonsGone(s)) {
      s = { ...s, dragonsExtinct: true };
      notes.push("The last wyrm is dead. The peaks stay silent. No nest will return.");
    }
    return { state: s, notes };
  }
  if (s.day % 8 !== 0) return { state: s, notes };
  for (const loc of livingLairs(s)) {
    const prev = s.sites?.[loc.id];
    const before = dragonCount(s, loc);
    const alone = aloneLongEnough(s, prev?.lastRaidDay ?? 0);
    let dragons = before;
    let hoard = Math.min(14, hoardCount(s, loc));
    let crowded = prev?.crowded ?? 0;
    if (before >= LAIR_CAP) {
      if (!alone) {
        if (crowded > 0) notes.push(`${loc.name} was stirred. The clutch stays in one roost.`);
        crowded = 0;
      } else {
        crowded += 1;
        if (crowded >= SPLIT_CROWDED) {
          const split = trySplit(s, loc, before, hoard);
          s = split.state;
          dragons = split.parentDragons;
          hoard = split.parentHoard;
          crowded = 0;
          notes.push(split.note);
        } else if (crowded === 1) {
          notes.push(`${loc.name} is full. ${before} wyrms. Left alone, the nest will split.`);
        }
      }
    } else if ((prev?.lastRaidDay ?? 0) > 0 && s.day - (prev?.lastRaidDay ?? 0) < 24) {
      dragons = before;
      notes.push(`${loc.name} was raided. The clutch does not grow.`);
    } else {
      dragons = before + 1;
      hoard = Math.min(14, hoard + 1);
      crowded = 0;
      notes.push(
        loc.temper === "ancient"
          ? `${loc.name} breeds. ${dragons} pale wyrms now sleep on the hoard.`
          : `${loc.name} breeds. ${dragons} wyrms now sleep on the hoard.`,
      );
    }
    const site = s.sites?.[loc.id];
    s = {
      ...s,
      sites: {
        ...(s.sites ?? {}),
        [loc.id]: {
          ...(site ?? prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
          dragons,
          hoard,
          crowded,
        },
      },
    };
  }
  return { state: s, notes };
}

export function respawnWitches(s0: GameState): { state: GameState; notes: string[] } {
  let s = s0;
  const notes: string[] = [];
  const wait = witchRespawnDays(s);
  for (const loc of WORLD) {
    if (loc.myth !== "witch") continue;
    const prev = s.sites?.[loc.id];
    const until = prev?.goneUntil ?? 0;
    if (until > 0 && until <= s.day) {
      s = {
        ...s,
        sites: {
          ...(s.sites ?? {}),
          [loc.id]: {
            ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
            goneUntil: 0,
          },
        },
      };
      notes.push(`${loc.name} is lit again. Where people thicken, a witch goes rogue. The world holds ${worldPeople(s)} souls; the next rise takes about ${wait} dawns.`);
    }
  }
  return { state: s, notes };
}

export function slowLair(s: GameState, loc: WorldLocation): GameState {
  const prev = s.sites?.[loc.id];
  return {
    ...s,
    sites: {
      ...(s.sites ?? {}),
      [loc.id]: {
        ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
        lastRaidDay: s.day,
        dragons: Math.max(1, dragonCount(s, loc)),
        crowded: 0,
        hostility: (prev?.hostility ?? 0) + 1,
      },
    },
    log: [
      {
        id: `stir-${s.day}-${loc.id}`,
        day: s.day,
        text: `${loc.name} is stirred. The wyrms live. They will not breed until the nest is left alone. Raze it if you mean to end them.`,
        tone: "warn" as const,
      },
      ...s.log,
    ].slice(0, 80),
  };
}

export function clearMyth(s: GameState, loc: WorldLocation): GameState {
  const prev = s.sites?.[loc.id];
  const goneUntil = loc.myth === "dragon" ? GONE_FOREVER : s.day + witchRespawnDays(s);
  let next: GameState = {
    ...s,
    sites: {
      ...(s.sites ?? {}),
      [loc.id]: {
        ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
        hostility: (prev?.hostility ?? 0) + 1,
        lastRaidDay: s.day,
        dragons: loc.myth === "dragon" ? 0 : prev?.dragons,
        hoard: loc.myth === "dragon" ? 0 : prev?.hoard,
        crowded: 0,
        goneUntil,
      },
    },
  };
  if (loc.myth === "dragon" && dragonsGone(next)) {
    next = {
      ...next,
      dragonsExtinct: true,
      log: [
        {
          id: `extinct-${s.day}-${loc.id}`,
          day: s.day,
          text: "The last wyrm is dead. The peaks stay silent. No nest will return.",
          tone: "good" as const,
        },
        ...next.log,
      ].slice(0, 80),
    };
  }
  return next;
}

export interface DragonStrike {
  state: GameState;
  loc?: WorldLocation;
  from?: WorldLocation;
  dragons: number;
  temper?: LairTemper;
}

/** One roll for the whole realm. The chance is split by how brightly each place gleams. */
export function rollDragonStrike(s0: GameState): DragonStrike {
  const lairs = livingLairs(s0).filter((l) => l.temper !== "passive");
  if (!lairs.length) return { state: s0, dragons: 0 };
  const fierce = lairs.some((l) => l.temper === "aggressive" || l.temper === "ancient");
  const p = dragonStackChance(s0.hero?.level ?? 1) * (fierce ? 1 : 0.65);
  const roll = chance(s0.rng, p);
  let s: GameState = { ...s0, rng: roll.state };
  if (!roll.hit || p <= 0) return { state: s, dragons: 0 };
  const rows = dragonQuarry(s);
  const total = rows.reduce((n, r) => n + r.weight, 0);
  if (!rows.length || total <= 0) return { state: s, dragons: 0 };
  const spin = nextRng(s.rng);
  s = { ...s, rng: spin.state };
  let cursor = 0;
  let loc = rows[rows.length - 1]!.loc;
  for (const row of rows) {
    cursor += row.weight / total;
    if (spin.value <= cursor) {
      loc = row.loc;
      break;
    }
  }
  const ancients = lairs.filter((l) => l.temper === "ancient");
  const pool = ancients.length ? ancients : lairs;
  const src =
    pool.reduce((best, l) => (dragonCount(s, l) > dragonCount(s, best) ? l : best)) ??
    lairs.find((l) => l.temper === "aggressive") ??
    lairs[0]!;
  const dragons = Math.max(1, Math.min(8, dragonCount(s, src)));
  return { state: s, loc, from: src, dragons, temper: src.temper };
}

export function rollWitchHaunt(s0: GameState): { state: GameState; coven?: WorldLocation; home: boolean; site?: WorldLocation } {
  const covens = livingCovens(s0);
  if (!covens.length) return { state: s0, home: false };
  const roll = chance(s0.rng, 0.2);
  let s: GameState = { ...s0, rng: roll.state };
  if (!roll.hit) return { state: s, home: false };
  const which = nextRng(s.rng);
  s = { ...s, rng: which.state };
  const coven = covens[Math.floor(which.value * covens.length)] ?? covens[0]!;
  const home = chance(s.rng, 0.55);
  s = { ...s, rng: home.state };
  if (home.hit) return { state: s, coven, home: true };
  const sites = WORLD.filter((l) => !l.myth && !l.home && l.realm === coven.realm && (l.kind === "hamlet" || l.kind === "town" || l.kind === "city" || l.kind === "fort"));
  if (!sites.length) return { state: s, coven, home: true };
  const siteRoll = nextRng(s.rng);
  s = { ...s, rng: siteRoll.state };
  const site = sites[Math.floor(siteRoll.value * sites.length)] ?? sites[0]!;
  return { state: s, coven, home: false, site };
}
