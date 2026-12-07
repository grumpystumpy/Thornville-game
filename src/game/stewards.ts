import { raceOfLoc } from "./data/races";
import { WORLD, WORLD_BY_ID } from "./data/world";
import { countryOfLoc } from "./countries";
import type { GameState, LocationKind, LogEntry, RaceId, Resource, SiteStatus, SiteSteward, StewardMood, StewardPact, WorldLocation } from "./types";
import { SETTLEMENT_KINDS } from "./types";

const LEVY_CAP: Partial<Record<LocationKind, number>> = {
  hamlet: 8,
  town: 16,
  city: 28,
  fort: 20,
  castle: 36,
};

const NAMES: Record<RaceId, string[]> = {
  human: ["Marta", "Col", "Edith", "Harl", "Ness", "Oswin", "Bram", "Lena"],
  orc: ["Bruk", "Gash", "Thok", "Urza", "Mog", "Ruk", "Ska", "Vor"],
  troll: ["Grim", "Hask", "Moor", "Thump", "Yawn", "Boulder"],
  goblin: ["Snik", "Pib", "Krik", "Naggle", "Titch", "Wheeze"],
  dwarf: ["Dorrin", "Bera", "Kold", "Nali", "Torst", "Vetra"],
  elf: ["Sil", "Aera", "Leth", "Ithil", "Soren", "Vael"],
};

const TITLES: Record<RaceId, string[]> = {
  human: ["Reeve", "Bailiff", "Warden"],
  orc: ["Warchief", "Banner"],
  troll: ["Crag", "Bridge-lord"],
  goblin: ["Boss", "Prince"],
  dwarf: ["Thane", "Delver"],
  elf: ["Warden", "Singer"],
};

function hash(id: string): number {
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 33 + id.charCodeAt(i)) >>> 0;
  return n;
}

function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

export function moodFrom(regard: number): StewardMood {
  if (regard >= 68) return "friend";
  if (regard <= 34) return "foe";
  return "neutral";
}

function managedPlace(loc: WorldLocation | undefined): loc is WorldLocation {
  return !!loc && !loc.home && !loc.myth && SETTLEMENT_KINDS.includes(loc.kind);
}

export function normalizeSteward(raw: unknown): SiteSteward | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const s = raw as Partial<SiteSteward>;
  if (s.mood !== "friend" && s.mood !== "neutral" && s.mood !== "foe") return undefined;
  if (typeof s.name !== "string" || !s.name.trim()) return undefined;
  const regard = clamp(Number(s.regard) || 0);
  return {
    name: s.name.trim().slice(0, 48),
    mood: s.mood,
    regard,
    anchor: clamp(Number.isFinite(Number(s.anchor)) ? Number(s.anchor) : regard, 5, 90),
    gold: Math.max(0, Math.floor(Number(s.gold) || 0)),
    levy: Math.max(0, Math.floor(Number(s.levy) || 0)),
    lastGiftDay: Math.max(0, Math.floor(Number(s.lastGiftDay) || 0)),
    pact: s.pact === "trade" || s.pact === "oath" ? s.pact : "none",
  };
}

export function seedSteward(s: GameState, loc: WorldLocation): SiteSteward {
  const n = hash(loc.id);
  const race = raceOfLoc(loc);
  const title = TITLES[race][n % TITLES[race].length] ?? "Reeve";
  const who = NAMES[race][(n >>> 4) % NAMES[race].length] ?? "Col";
  const stance = s.countries?.[countryOfLoc(loc)]?.stance ?? 80;
  let regard = 20 + (n % 61);
  if (stance >= 110) regard += 12;
  if (stance < 70) regard -= 12;
  regard = clamp(regard, 8, 92);
  return {
    name: `${title} ${who}`,
    mood: moodFrom(regard),
    regard,
    anchor: clamp(regard, 8, 90),
    gold: 16 + (n % 28),
    levy: 2 + (n % 4),
    lastGiftDay: 0,
    pact: "none",
  };
}

export function stewardOf(s: GameState, loc: WorldLocation): SiteSteward | null {
  if (!managedPlace(loc)) return null;
  return normalizeSteward(s.sites?.[loc.id]?.steward) ?? seedSteward(s, loc);
}

/** A raid on their yard. They remember, and the mood can turn. */
export function sourSteward(s: GameState, locId: string, result: "victory" | "defeat" | "fled"): GameState {
  const loc = WORLD_BY_ID[locId];
  if (!managedPlace(loc)) return s;
  const prev = s.sites?.[locId];
  const agent = normalizeSteward(prev?.steward) ?? seedSteward(s, loc);
  const regard = result === "victory" ? Math.min(agent.regard, 28) : clamp(agent.regard - 18);
  const anchor = result === "victory" ? Math.min(agent.anchor, 32) : clamp(agent.anchor - 6, 5, 90);
  const steward: SiteSteward = { ...agent, regard, anchor, mood: moodFrom(regard), pact: "none" };
  return {
    ...s,
    sites: {
      ...(s.sites ?? {}),
      [locId]: {
        ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
        steward,
      },
    },
  };
}

export function tickStewards(s0: GameState): { state: GameState; notes: string[] } {
  let s = s0;
  const sites: Record<string, SiteStatus> = { ...(s.sites ?? {}) };
  const notes: string[] = [];
  let gift: { id: string; agent: SiteSteward; place: string } | null = null;
  let tradeGold = 0;

  for (const loc of WORLD) {
    if (!managedPlace(loc)) continue;
    const prev = sites[loc.id];
    const agent0 = normalizeSteward(prev?.steward) ?? seedSteward(s, loc);
    const kind = prev?.promotedKind ?? loc.kind;
    const sacked = (prev?.sackedUntil ?? 0) > s.day;
    let gold = agent0.gold + (sacked ? 1 : 3 + (kind === "city" || kind === "castle" ? 3 : kind === "fort" ? 2 : 0));
    let levy = agent0.levy;
    let wounds = prev?.raidWounds ?? 0;
    let hostility = prev?.hostility ?? 0;
    if (!sacked && wounds > 0 && gold >= 8) {
      gold -= 8;
      wounds -= 1;
    }
    const cap = LEVY_CAP[kind] ?? 12;
    if (!sacked && levy < cap && gold >= 6) {
      gold -= 6;
      levy += 1;
    }

    const crownPact = s.countries?.[countryOfLoc(loc)]?.pact ?? "none";
    let regard = agent0.regard;
    let anchor = agent0.anchor;
    if (regard < anchor) regard += 1;
    else if (regard > anchor) regard -= 1;
    if (crownPact === "treaty") {
      regard += 2;
      anchor = Math.min(85, anchor + 1);
    } else if (crownPact === "trade") regard += 1;
    if (hostility >= 2) {
      regard -= 2;
      anchor = Math.max(8, anchor - 1);
    }
    if ((s.standing ?? 0) >= 130 && hostility <= 0) regard += 1;
    if ((s.standing ?? 0) < 50) regard -= 1;
    if (agent0.pact === "oath") {
      regard += 2;
      anchor = Math.min(88, anchor + 1);
    } else if (agent0.pact === "trade") regard += 1;
    regard = clamp(regard);
    anchor = clamp(anchor, 5, 90);
    let mood = moodFrom(regard);
    let pact: StewardPact = mood === "foe" ? "none" : agent0.pact;
    if (pact === "oath") hostility = 0;
    if (mood === "friend" && hostility > 0) hostility -= 1;
    if (mood === "foe" && !sacked && hostility < 4 && hash(loc.id) % 5 === s.day % 5) {
      hostility += 1;
      if (notes.length < 2) notes.push(`${agent0.name} of ${loc.name} is done being quiet. They mean to fight.`);
    }

    let goldLeft = gold;
    if (pact === "trade" && !sacked && goldLeft >= 4) {
      goldLeft -= 2;
      tradeGold += 2;
    }
    const agent: SiteSteward = { ...agent0, gold: goldLeft, levy, regard, anchor, mood, pact };
    if (mood === "friend" && !sacked && gold >= 20 && s.day - agent.lastGiftDay >= 5) {
      if (!gift || regard > gift.agent.regard) gift = { id: loc.id, agent, place: loc.name };
    }
    sites[loc.id] = {
      ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
      hostility,
      raidWounds: wounds,
      steward: agent,
    };
  }

  if (gift) {
    const paid: SiteSteward = { ...gift.agent, gold: gift.agent.gold - 12, lastGiftDay: s.day };
    const prev = sites[gift.id];
    if (prev) sites[gift.id] = { ...prev, steward: paid };
    s = {
      ...s,
      gold: s.gold + 10,
      resources: { ...s.resources, food: (s.resources.food ?? 0) + 4 },
    };
    notes.unshift(`${paid.name} of ${gift.place} works with Thornvale and sends 10 gold and 4 food.`);
  }
  if (tradeGold > 0) {
    s = { ...s, gold: s.gold + tradeGold };
    notes.unshift(`Trade roads pay ${tradeGold} gold.`);
  }

  return { state: { ...s, sites }, notes: notes.slice(0, 2) };
}

export function moodLabel(mood: StewardMood): string {
  if (mood === "friend") return "works with you";
  if (mood === "foe") return "fights you";
  return "neutral";
}

export function moodBlurb(mood: StewardMood): string {
  if (mood === "friend") return "They will not march on the palisade. Now and then they send coin and food.";
  if (mood === "foe") return "They want a fight. The watch may come for Thornvale.";
  return "They mind their own yards. Raid them, or slight their crown, and that can change.";
}

function placeOf(s: GameState, locId: string): WorldLocation | undefined {
  const loc = WORLD_BY_ID[locId];
  return managedPlace(loc) ? loc : undefined;
}

function writeSteward(s: GameState, locId: string, steward: SiteSteward, hostility?: number): GameState {
  const prev = s.sites?.[locId];
  return {
    ...s,
    sites: {
      ...(s.sites ?? {}),
      [locId]: {
        ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
        ...(hostility == null ? {} : { hostility }),
        steward,
      },
    },
  };
}

function dipLog(s: GameState, locId: string, text: string, tone: LogEntry["tone"]): GameState {
  return {
    ...s,
    log: [{ id: `dip-${s.day}-${locId}-${tone}`, day: s.day, text, tone }, ...(s.log ?? [])].slice(0, 80),
  };
}

function agentAt(s: GameState, loc: WorldLocation): SiteSteward {
  return normalizeSteward(s.sites?.[loc.id]?.steward) ?? seedSteward(s, loc);
}

export function stewardGift(s: GameState, locId: string): GameState {
  const loc = placeOf(s, locId);
  if (!loc || s.gold < 25) return s;
  const agent = agentAt(s, loc);
  const prev = s.sites?.[locId];
  const regard = clamp(agent.regard + 14);
  const anchor = clamp(agent.anchor + 8, 5, 90);
  const hostility = Math.max(0, (prev?.hostility ?? 0) - 1);
  const steward: SiteSteward = {
    ...agent,
    regard,
    anchor,
    mood: moodFrom(regard),
    gold: agent.gold + 12,
  };
  return dipLog(
    writeSteward({ ...s, gold: s.gold - 25, standing: s.standing + 1 }, locId, steward, hostility),
    locId,
    `A gift of 25 gold to ${agent.name} of ${loc.name}. Regard is ${regard}.`,
    "good",
  );
}

export function stewardOfferTrade(s: GameState, locId: string): GameState {
  const loc = placeOf(s, locId);
  if (!loc || s.gold < 40) return s;
  const agent = agentAt(s, loc);
  if (agent.pact !== "none" || agent.mood === "foe" || agent.regard < 42) return s;
  const regard = clamp(agent.regard + 10);
  const anchor = clamp(agent.anchor + 8, 5, 90);
  const steward: SiteSteward = { ...agent, regard, anchor, mood: moodFrom(regard), pact: "trade", gold: agent.gold + 20 };
  return dipLog(
    writeSteward({ ...s, gold: s.gold - 40, standing: s.standing + 2 }, locId, steward, 0),
    locId,
    `${agent.name} of ${loc.name} opens a trade road with Thornvale.`,
    "good",
  );
}

export function stewardOath(s: GameState, locId: string): GameState {
  const loc = placeOf(s, locId);
  if (!loc || s.gold < 80) return s;
  const agent = agentAt(s, loc);
  if (agent.pact === "oath" || agent.regard < 58) return s;
  const regard = clamp(Math.max(agent.regard + 8, 76));
  const anchor = clamp(Math.max(agent.anchor, 80), 5, 90);
  const steward: SiteSteward = { ...agent, regard, anchor, mood: "friend", pact: "oath" };
  return dipLog(
    writeSteward({ ...s, gold: s.gold - 80, standing: s.standing + 4 }, locId, steward, 0),
    locId,
    `${agent.name} of ${loc.name} swears an oath. They will not march on Thornvale.`,
    "good",
  );
}

export function stewardAskPeace(s: GameState, locId: string): GameState {
  const loc = placeOf(s, locId);
  if (!loc || s.gold < 35) return s;
  const agent = agentAt(s, loc);
  const prev = s.sites?.[locId];
  if (agent.mood !== "foe" && (prev?.hostility ?? 0) <= 0) return s;
  const regard = clamp(agent.regard + 16);
  const anchor = clamp(agent.anchor + 8, 5, 90);
  const steward: SiteSteward = { ...agent, regard, anchor, mood: moodFrom(regard) };
  return dipLog(
    writeSteward({ ...s, gold: s.gold - 35, standing: s.standing + 1 }, locId, steward, 0),
    locId,
    `${agent.name} of ${loc.name} agrees to a peace. The watch stands down.`,
    "good",
  );
}

export function stewardBreak(s: GameState, locId: string): GameState {
  const loc = placeOf(s, locId);
  if (!loc) return s;
  const agent = agentAt(s, loc);
  if (agent.pact === "none") return s;
  const regard = clamp(agent.regard - 12);
  const anchor = clamp(agent.anchor - 10, 5, 90);
  const steward: SiteSteward = { ...agent, regard, anchor, mood: moodFrom(regard), pact: "none" };
  return dipLog(
    writeSteward(s, locId, steward),
    locId,
    `Thornvale breaks off with ${agent.name} of ${loc.name}.`,
    "warn",
  );
}

export function stewardBuy(s: GameState, locId: string, r: Resource, amount: number): GameState {
  const loc = placeOf(s, locId);
  if (!loc) return s;
  const agent = agentAt(s, loc);
  if (agent.pact !== "trade" && agent.pact !== "oath") return s;
  const n = Math.max(1, Math.floor(amount));
  const price = Math.max(1, Math.floor((s.prices?.[r] ?? 4) * 0.9 * n));
  if (s.gold < price) return s;
  const regard = clamp(agent.regard + 1);
  const steward: SiteSteward = { ...agent, regard, mood: moodFrom(regard), gold: agent.gold + price };
  return writeSteward(
    { ...s, gold: s.gold - price, resources: { ...s.resources, [r]: (s.resources[r] ?? 0) + n } },
    locId,
    steward,
  );
}

export function stewardSell(s: GameState, locId: string, r: Resource, amount: number): GameState {
  const loc = placeOf(s, locId);
  if (!loc) return s;
  const agent = agentAt(s, loc);
  if (agent.pact !== "trade" && agent.pact !== "oath") return s;
  const n = Math.max(1, Math.min(Math.floor(amount), Math.floor(s.resources?.[r] ?? 0)));
  if (n <= 0) return s;
  const price = Math.max(1, Math.floor((s.prices?.[r] ?? 4) * n));
  const regard = clamp(agent.regard + 1);
  const steward: SiteSteward = {
    ...agent,
    regard,
    mood: moodFrom(regard),
    gold: Math.max(0, agent.gold - Math.min(agent.gold, Math.floor(price * 0.5))),
  };
  return writeSteward(
    { ...s, gold: s.gold + price, resources: { ...s.resources, [r]: s.resources[r] - n } },
    locId,
    steward,
  );
}
