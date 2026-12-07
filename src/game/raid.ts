import { PLAYER_SOLDIERS } from "./data/soldiers";
import { raceAllows, raceOf, raceOfLoc } from "./data/races";
import { REALM_BY_ID, WORLD, WORLD_BY_ID, DEMON_CITY_ID } from "./data/world";
import { onHand, raidSoldierCap, scaledXp, seasonOf, threatOf } from "./formulas";
import { applyPlayerRaidToCountry, countryOfLoc, pactBlocksRaid } from "./countries";
import { normalizeSteward, sourSteward, stewardOf } from "./stewards";
import type { CountryId, GameState, LocationKind, Quest, Resource, SiteStatus, SoldierType, WorldLocation } from "./types";
import { chance, pick } from "./rng";
import { clearMyth, placeLive, slowLair } from "./myths";
import { COALITION_LEVEL, SETTLEMENT_KINDS } from "./types";

export function isSettlement(kind: LocationKind): boolean {
  return SETTLEMENT_KINDS.includes(kind);
}

export function siteOf(s: GameState, id: string): SiteStatus {
  const st = (s.sites ?? {})[id];
  return {
    sackedUntil: st?.sackedUntil ?? 0,
    hostility: st?.hostility ?? 0,
    lastRaidDay: st?.lastRaidDay ?? 0,
    growth: st?.growth ?? 0,
    raidWounds: st?.raidWounds ?? 0,
    lastGrowthDay: st?.lastGrowthDay ?? 0,
    promotedKind: st?.promotedKind,
    lastWorldRaidDay: st?.lastWorldRaidDay ?? 0,
    lastWorldRaid: st?.lastWorldRaid,
    dragons: st?.dragons,
    hoard: st?.hoard,
    goneUntil: st?.goneUntil ?? 0,
    crowded: st?.crowded,
    demonHeld: st?.demonHeld,
    steward: normalizeSteward(st?.steward),
  };
}

export function effectiveKind(s: GameState, loc: WorldLocation): LocationKind {
  return siteOf(s, loc.id).promotedKind ?? loc.kind;
}

export function liveLocation(s: GameState, loc: WorldLocation): WorldLocation {
  const st = siteOf(s, loc.id);
  return {
    ...loc,
    kind: st.promotedKind ?? loc.kind,
    garrison: garrisonOf(s, loc),
    difficulty: loc.difficulty + Math.floor((st.growth ?? 0) / 3),
  };
}

export function garrisonOf(s: GameState, loc: WorldLocation): number {
  const st = siteOf(s, loc.id);
  const kind = effectiveKind(s, loc);
  const per = kind === "city" || kind === "castle" ? 6 : kind === "fort" ? 5 : kind === "town" ? 4 : 3;
  const crown = s.countries?.[countryOfLoc(loc)];
  const fromCrown = crown ? Math.floor((crown.levy ?? 0) / 8) + Math.floor((crown.souls ?? 0) / 22) + (crown.works?.wall ?? 0) : 0;
  const fromAgent = Math.floor((st.steward?.levy ?? 0) / 3);
  const raw = loc.garrison + st.hostility * 4 + (st.growth ?? 0) * per + fromCrown + fromAgent - (st.raidWounds ?? 0) * 5;
  return Math.max(0, Math.round(raw * raceOf(raceOfLoc(loc)).garrison));
}

export function realmPower(s: GameState, loc: WorldLocation): number {
  const st = siteOf(s, loc.id);
  const crown = s.countries?.[countryOfLoc(loc)];
  const works = crown ? crown.works.wall + crown.works.barracks + crown.works.farms + crown.works.market : 0;
  return (
    1 +
    (st.growth ?? 0) * 0.08 +
    (crown ? (crown.levy ?? 0) / 70 + (crown.souls ?? 0) / 280 + works / 18 : 0)
  );
}

export function raidThreat(s: GameState, loc: WorldLocation): number {
  const st = siteOf(s, loc.id);
  const kind = effectiveKind(s, loc);
  const kindBonus = kind === "city" || kind === "castle" ? 2 : kind === "fort" ? 1 : 0;
  const power = realmPower(s, loc);
  return loc.difficulty + threatOf(s.day) + st.hostility + kindBonus + Math.floor((st.growth ?? 0) / 2) + Math.floor(power * 2);
}

export function standingHit(loc: WorldLocation): number {
  switch (loc.kind) {
    case "hamlet":
      return -8;
    case "town":
      return -6;
    case "city":
      return -10;
    case "fort":
      return -3;
    case "castle":
      return -5;
    default:
      return 2;
  }
}

export function sackDuration(loc: WorldLocation): number {
  return 2 + loc.difficulty;
}

export function canRaid(
  s: GameState,
  loc: WorldLocation,
): { ok: boolean; reason?: string } {
  if (loc.home) return { ok: false, reason: "This is the palisade. Raid elsewhere." };
  if (!placeLive(s, loc)) {
    if (loc.id === DEMON_CITY_ID) return { ok: false, reason: "Nothing by that name is on your map." };
    return {
      ok: false,
      reason: loc.myth === "dragon" ? "The nest is dead. Wyrms do not return." : `The coven is gone until day ${s.sites?.[loc.id]?.goneUntil ?? s.day}.`,
    };
  }
  if (!s.hero) return { ok: false, reason: "Name a warden first." };
  if (s.hero.wounded > 0) return { ok: false, reason: "The warden is wounded and cannot march." };
  if (s.combat) return { ok: false, reason: "Steel is already drawn." };
  const st = siteOf(s, loc.id);
  if (st.sackedUntil > s.day) {
    return { ok: false, reason: `Sacked. The garrison reforms on day ${st.sackedUntil}.` };
  }
  return { ok: true };
}

export function raidQuest(s: GameState, loc: WorldLocation): Quest {
  const threat = raidThreat(s, loc);
  const power = realmPower(s, loc);
  const settlement = isSettlement(loc.kind);
  const myth = loc.myth;
  const boss = loc.myth !== "dragon" && (loc.kind === "castle" || loc.kind === "city" || (loc.kind === "fort" && loc.difficulty >= 6));
  const realm = REALM_BY_ID[loc.realm]?.name ?? "the realm";
  const spoils: Partial<Record<Resource, number>> = {};
  for (const [r, n] of Object.entries(loc.spoils)) {
    if (n) spoils[r as Resource] = Math.max(1, Math.round(n * power));
  }
  return {
    id: `raid-${loc.id}-${s.day}`,
    title: settlement ? `Raid on ${loc.name}` : `Expedition: ${loc.name}`,
    kind: boss ? "boss" : "raid",
    locationId: loc.id,
    desc: myth === "dragon"
      ? `${loc.name} hoards steel and sleeps on it. A raid only slows the clutch. Raze the nest if you mean to end it.`
      : myth === "witch"
        ? `${loc.name}. Weak flesh, a strong hex. Burn it out. A thicker world breeds another.`
        : `${realm}. ${loc.blurb}`,
    threat,
    rewardGold: Math.round((loc.goldSpoils + loc.difficulty * 6 + threat * 2) * power),
    rewardStanding: myth ? Math.abs(standingHit(loc)) : standingHit(loc),
    rewardXp: scaledXp(s, Math.round((24 + loc.difficulty * 14 + (boss ? 28 : 0)) * power)),
    soldiersMax: raidSoldierCap(s),
    foes: myth === "dragon" ? "dragon" : undefined,
    extra: myth === "dragon"
      ? "The hoard stays. Stirring the nest only keeps the wyrms from breeding."
      : myth === "witch"
        ? "Their hex bites armor. The wood grows another coven when the world is full of people."
        : settlement
      ? loc.kind === "castle" || loc.kind === "city"
        ? "Named steel may sleep in the keep. The crown will notice."
        : loc.kind === "fort"
          ? "A military store: iron, stone, and a thinner garrison."
          : "Spoils from the yard. Standing will suffer."
      : "Wilderness spoils and rumor.",
    spoils,
  };
}

export function applyRaidOutcome(s: GameState, locId: string, result: "victory" | "defeat" | "fled"): GameState {
  const loc = WORLD_BY_ID[locId];
  if (!loc || loc.home) return s;
  if (result === "victory" && loc.myth === "witch") return clearMyth(s, loc);
  if (result === "victory" && loc.myth === "dragon") return slowLair(s, loc);
  const prev = siteOf(s, locId);
  const hostility =
    result === "victory" ? prev.hostility + 3 : result === "defeat" ? prev.hostility + 2 : prev.hostility + 2;
  const sackedUntil = result === "victory" ? s.day + sackDuration(loc) : prev.sackedUntil;
  return sourSteward(
    applyPlayerRaidToCountry(
      {
        ...s,
        sites: {
          ...(s.sites ?? {}),
          [locId]: {
            ...prev,
            sackedUntil,
            hostility,
            lastRaidDay: s.day,
            demonHeld: result === "victory" && loc.id !== DEMON_CITY_ID ? false : prev.demonHeld,
            crowded: loc.myth === "dragon" ? 0 : prev.crowded,
          },
        },
      },
      locId,
      result,
    ),
    locId,
    result,
  );
}

export function raidOnPlayerChance(s: GameState, loc: WorldLocation, defense: number): number {
  const st = siteOf(s, loc.id);
  if (st.sackedUntil > s.day) return 0;
  const mood = stewardOf(s, loc)?.mood;
  if (mood === "friend") return 0;
  if (mood === "neutral" && st.hostility <= 0) return 0;
  const level = s.hero?.level ?? 1;
  const kindRate =
    loc.kind === "castle" ? 0.14 : loc.kind === "city" ? 0.12 : loc.kind === "fort" ? 0.11 : loc.kind === "town" ? 0.08 : 0.06;
  if (level >= COALITION_LEVEL) {
    const pact = pactBlocksRaid(s, loc) ? 0.45 : 1;
    const raw =
      0.05 +
      kindRate * 0.9 +
      (level - COALITION_LEVEL) * 0.01 +
      threatOf(s.day) * 0.02 +
      st.hostility * 0.05;
    return Math.max(0.03, Math.min(0.72, (raw * pact) / (1 + defense * 0.003))) * 0.3;
  }
  if (st.hostility <= 0) return 0;
  if (pactBlocksRaid(s, loc)) return 0;
  const raw = st.hostility * kindRate + threatOf(s.day) * 0.02;
  return Math.max(0, Math.min(0.78, raw / (1 + defense * 0.004))) * 0.3;
}

export function coalitionXp(survived: number): number {
  return Math.round(25000 * Math.pow(1.5, Math.max(0, survived)));
}

export function decaySites(s: GameState): GameState {
  const sites = { ...(s.sites ?? {}) };
  let changed = false;
  for (const [id, st] of Object.entries(sites)) {
    let hostility = st.hostility;
    let sackedUntil = st.sackedUntil;
    let raidWounds = st.raidWounds ?? 0;
    if (s.day > st.sackedUntil && hostility > 0 && s.day % 14 === 0) {
      hostility = Math.max(0, hostility - 1);
      changed = true;
    }
    if (sackedUntil > 0 && s.day >= sackedUntil) {
      sackedUntil = 0;
      changed = true;
    }
    if (raidWounds > 0 && s.day % 6 === 0) {
      raidWounds -= 1;
      changed = true;
    }
    if (hostility !== st.hostility || sackedUntil !== st.sackedUntil || raidWounds !== (st.raidWounds ?? 0)) {
      sites[id] = { ...st, hostility, sackedUntil, raidWounds };
    }
  }
  return changed ? { ...s, sites } : s;
}

const GROW_INTERVAL: Record<LocationKind, number> = {
  hamlet: 1,
  town: 1,
  fort: 1,
  city: 1,
  castle: 1,
  cave: 2,
  region: 2,
};

export function growSites(s: GameState): { state: GameState; notes: string[] } {
  const sites = { ...(s.sites ?? {}) };
  const notes: string[] = [];
  for (const loc of WORLD) {
    if (loc.home) continue;
    if (loc.myth) continue;
    if (!isSettlement(loc.kind)) continue;
    const prev = siteOf(s, loc.id);
    if (prev.sackedUntil > s.day) continue;
    const kind = prev.promotedKind ?? loc.kind;
    const interval = GROW_INTERVAL[kind] ?? 0;
    if (interval <= 0) continue;
    const last = prev.lastGrowthDay ?? 0;
    if (last !== 0 && s.day - last < interval) continue;
    if (last === 0 && interval > 1 && s.day < interval + (loc.id.length % 5)) continue;
    const growth = (prev.growth ?? 0) + 1;
    let promotedKind = prev.promotedKind;
    if (kind === "hamlet" && growth >= 8) {
      promotedKind = "town";
      notes.push(`${loc.name} has swollen from a hamlet into a town. Palisades go up. The mill takes a second wheel.`);
    } else if (
      (kind === "town" || promotedKind === "town") &&
      kind !== "city" &&
      kind !== "castle" &&
      kind !== "fort" &&
      growth >= 20
    ) {
      promotedKind = "city";
      notes.push(`${loc.name} now styles itself a city. Markets, a charter, and a thicker watch.`);
    } else if (growth % 4 === 0 && notes.length < 2) {
      notes.push(`${loc.name} raises new works. The garrison is thicker than last season.`);
    }
    sites[loc.id] = {
      ...prev,
      growth,
      lastGrowthDay: s.day,
      promotedKind,
    };
  }
  return { state: { ...s, sites }, notes };
}

const WORLD_RAID_KINDS: LocationKind[] = ["hamlet", "town", "city", "castle"];

export function worldRaidTargets(s: GameState): WorldLocation[] {
  return WORLD.filter((l) => WORLD_RAID_KINDS.includes(effectiveKind(s, l)));
}

export function worldRaidChance(s: GameState): number {
  const level = s.hero?.level ?? 0;
  if (level < 10) return 0;
  const threat = threatOf(s.day);
  const season = seasonOf(s.day);
  let p = 0.28 + threat * 0.035 + (level - 10) * 0.018;
  if (season === "summer") p *= 1.5;
  if (season === "winter") p *= 0.45;
  if (season === "mud") p *= 0.65;
  return Math.min(0.78, p);
}

export function beastChance(s: GameState): number {
  const level = s.hero?.level ?? 0;
  return Math.min(0.82, 0.32 + Math.max(0, level - 10) * 0.035 + threatOf(s.day) * 0.04);
}

export function wildRaiderChance(s: GameState): number {
  const threat = threatOf(s.day);
  const level = s.hero?.level ?? 1;
  return Math.min(0.42, 0.08 + threat * 0.04 + Math.max(0, level - 1) * 0.006);
}

export function applyWorldRaidToSite(
  s: GameState,
  loc: WorldLocation,
  theme: "bandit" | "beast",
): GameState {
  if (loc.home) return s;
  const prev = siteOf(s, loc.id);
  const wounds = (prev.raidWounds ?? 0) + (theme === "beast" ? 2 : 1);
  const growth = Math.max(0, (prev.growth ?? 0) - (theme === "beast" ? 1 : 0));
  const sackedUntil = Math.max(prev.sackedUntil, s.day + (theme === "beast" ? 2 : 1));
  return {
    ...s,
    sites: {
      ...(s.sites ?? {}),
      [loc.id]: {
        ...prev,
        raidWounds: wounds,
        growth,
        sackedUntil,
        lastWorldRaidDay: s.day,
        lastWorldRaid: theme,
      },
    },
  };
}

export function isDragonDay(day: number): boolean {
  return day > 1 && day % 4 === 0;
}

export function applyDragonTerror(s: GameState): { state: GameState; notes: string[] } {
  const notes: string[] = [];
  let next = s;
  for (const loc of WORLD) {
    if (loc.home || loc.id === "scorchedpeaks") continue;
    if (!isSettlement(loc.kind) && loc.kind !== "fort" && loc.kind !== "cave" && loc.kind !== "region") continue;
    const prev = siteOf(next, loc.id);
    next = {
      ...next,
      sites: {
        ...(next.sites ?? {}),
        [loc.id]: {
          ...prev,
          raidWounds: (prev.raidWounds ?? 0) + 2,
          growth: Math.max(0, (prev.growth ?? 0) - 1),
          sackedUntil: Math.max(prev.sackedUntil, next.day + 3),
          lastWorldRaidDay: next.day,
          lastWorldRaid: "dragon",
        },
      },
    };
  }
  notes.push("Fire on every roof the peaks can see.");
  if (next.countries) {
    const countries = { ...next.countries };
    for (const id of Object.keys(countries) as CountryId[]) {
      const st = countries[id];
      countries[id] = {
        ...st,
        levy: Math.max(0, st.levy - 8),
        gold: Math.max(0, st.gold - 30),
        souls: Math.max(8, st.souls - 14),
      };
    }
    next = { ...next, countries };
    notes.push("The five crowns bleed livestock and levy.");
  }
  next = {
    ...next,
    standing: Math.max(0, next.standing - 6),
    animals: Math.max(0, (next.animals ?? 0) - 1),
    resources: {
      ...next.resources,
      food: Math.max(0, Math.floor(next.resources.food * 0.88)),
      wood: Math.max(0, next.resources.wood - 10),
    },
  };
  notes.push("Ash in the granary. A beast gone from the fold.");
  return { state: next, notes };
}

export function autoColumn(s: GameState, cap: number): Partial<Record<SoldierType, number>> {
  const owned = PLAYER_SOLDIERS.filter((d) => (s.soldiers[d.id] ?? 0) > 0 && raceAllows(s.race, d.id));
  if (!owned.length || cap <= 0) return {};
  const shares = s.columnShare ?? {};
  const weighted = owned.map((d) => ({ d, w: Math.max(0, shares[d.id] ?? 0), have: onHand(s, d.id) }));
  const weightSum = weighted.reduce((n, x) => n + x.w, 0);
  const use = weightSum > 0 ? weighted.filter((x) => x.w > 0) : weighted.map((x) => ({ ...x, w: 1 }));
  const sum = use.reduce((n, x) => n + x.w, 0) || 1;
  const taken: Partial<Record<SoldierType, number>> = {};
  let left = cap;
  const pool = use.map((x) => ({
    id: x.d.id,
    have: x.have,
    want: Math.floor((cap * x.w) / sum),
  }));
  for (const p of pool) {
    const n = Math.min(p.have, p.want, left);
    if (n > 0) {
      taken[p.id] = n;
      left -= n;
      p.have -= n;
    }
  }
  let guard = 0;
  while (left > 0 && guard < cap + 8) {
    guard += 1;
    let gave = false;
    for (const p of pool) {
      if (left <= 0) break;
      if (p.have <= 0) continue;
      taken[p.id] = (taken[p.id] ?? 0) + 1;
      p.have -= 1;
      left -= 1;
      gave = true;
    }
    if (!gave) break;
  }
  if (left > 0) {
    for (const d of owned) {
      if (left <= 0) break;
      const have = onHand(s, d.id) - (taken[d.id] ?? 0);
      const n = Math.min(have, left);
      if (n > 0) {
        taken[d.id] = (taken[d.id] ?? 0) + n;
        left -= n;
      }
    }
  }
  return taken;
}

export function highwayRaiders(s: GameState): WorldLocation[] {
  return WORLD.filter(
    (l) => !l.home && placeLive(s, l) && (isSettlement(l.kind) || l.myth === "witch" || l.myth === "dragon"),
  );
}

/** One foreign highway is struck each dawn when the roll hits. Any seat, coven, or roost may be the knife. */
export function ambushForeignHighway(s: GameState): { state: GameState; note?: string } {
  const attackers = highwayRaiders(s);
  const targets = WORLD.filter((l) => !l.home && isSettlement(l.kind) && placeLive(s, l));
  if (!attackers.length || !targets.length) return { state: s };
  const roll = chance(s.rng, 0.28);
  s = { ...s, rng: roll.state };
  if (!roll.hit) return { state: s };
  const a = pick(s.rng, attackers);
  s = { ...s, rng: a.state };
  if (!a.item) return { state: s };
  const pool = targets.filter((t) => t.id !== a.item!.id);
  if (!pool.length) return { state: s };
  const t = pick(s.rng, pool);
  s = { ...s, rng: t.state };
  if (!t.item) return { state: s };
  const prev = siteOf(s, t.item.id);
  const kind = a.item.myth === "dragon" ? "wyrms from" : a.item.myth === "witch" ? "the coven of" : "a column from";
  return {
    state: {
      ...s,
      sites: {
        ...(s.sites ?? {}),
        [t.item.id]: {
          ...prev,
          raidWounds: (prev.raidWounds ?? 0) + 1,
          lastWorldRaidDay: s.day,
          lastWorldRaid: a.item.myth === "dragon" ? "dragon" : a.item.myth === "witch" ? "witch" : "bandit",
        },
      },
    },
    note: `${kind} ${a.item.name} ambushed the highway of ${t.item.name}.`,
  };
}

export function evenArmyColumn(s: GameState, cap: number): Partial<Record<SoldierType, number>> {
  return autoColumn({ ...s, columnShare: {} }, cap);
}

export function hauntQuest(s: GameState, loc: WorldLocation): Quest {
  const q = raidQuest(s, loc);
  return {
    ...q,
    id: `witchhaunt-${loc.id}-${s.day}`,
    title: `${loc.name} on the road`,
    desc: `${loc.name} has left the wood. Their hex walks the road. Killing this party does not burn the coven.`,
    rewardStanding: 4,
  };
}

export function kindLabel(kind: LocationKind): string {
  switch (kind) {
    case "hamlet":
      return "Hamlet";
    case "town":
      return "Town";
    case "city":
      return "City";
    case "castle":
      return "Castle";
    case "fort":
      return "Fort";
    case "cave":
      return "Cave";
    case "region":
      return "Wilds";
  }
}
