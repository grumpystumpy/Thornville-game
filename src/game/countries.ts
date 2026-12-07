import { COUNTRIES, COUNTRY_BY_ID, REALM_COUNTRY, seedCountryStates, seedRelations } from "./data/countries";
import { raceOf } from "./data/races";
import { WORLD, WORLD_BY_ID } from "./data/world";
import { chance, pick, range } from "./rng";
import type {
  CountryId,
  CountryRelation,
  CountryState,
  DipStatus,
  GameState,
  PlayerPact,
  Quest,
  Resource,
  SiteStatus,
  WorldLocation,
} from "./types";
import { SETTLEMENT_KINDS } from "./types";

export { COUNTRIES, COUNTRY_BY_ID, REALM_COUNTRY };

export function countryOfLoc(loc: WorldLocation): CountryId {
  return REALM_COUNTRY[loc.realm];
}

export function ensureCountries(s: GameState): GameState {
  const seed = seedCountryStates();
  const countries: Record<CountryId, CountryState> = { ...seed };
  for (const id of Object.keys(seed) as CountryId[]) {
    const cur = s.countries?.[id] ?? seed[id];
    countries[id] = {
      gold: Number(cur.gold) || seed[id].gold,
      levy: Number(cur.levy) || seed[id].levy,
      souls: Number.isFinite(cur.souls) ? cur.souls : seed[id].souls,
      works: {
        wall: cur.works?.wall ?? seed[id].works.wall,
        barracks: cur.works?.barracks ?? seed[id].works.barracks,
        farms: cur.works?.farms ?? seed[id].works.farms,
        market: cur.works?.market ?? seed[id].works.market,
      },
      stance: Number.isFinite(cur.stance) ? cur.stance : seed[id].stance,
      pact: cur.pact === "trade" || cur.pact === "treaty" ? cur.pact : "none",
      lastActDay: Number(cur.lastActDay) || 0,
    };
  }
  const relations = Array.isArray(s.relations) && s.relations.length ? s.relations.map(normRel) : seedRelations();
  return { ...s, countries, relations };
}

function normRel(r: CountryRelation): CountryRelation {
  const [a, b] = r.a < r.b ? [r.a, r.b] : [r.b, r.a];
  const status: DipStatus =
    r.status === "war" || r.status === "truce" || r.status === "treaty" || r.status === "trade" ? r.status : "truce";
  return { a, b, status, until: Number(r.until) || 0, heat: Number(r.heat) || 0 };
}

export function relationOf(s: GameState, a: CountryId, b: CountryId): CountryRelation {
  if (a === b) return { a, b, status: "treaty", until: 0, heat: 0 };
  const [x, y] = a < b ? [a, b] : [b, a];
  const found = (s.relations ?? []).find((r) => r.a === x && r.b === y);
  return found ?? { a: x, b: y, status: "truce", until: 0, heat: 0 };
}

export function setRelation(s: GameState, a: CountryId, b: CountryId, patch: Partial<CountryRelation>): GameState {
  const next = normRel({ ...relationOf(s, a, b), ...patch, a, b });
  const rest = (s.relations ?? []).filter((r) => !(r.a === next.a && r.b === next.b));
  return { ...s, relations: [...rest, next] };
}

export function foesOf(s: GameState, id: CountryId): CountryId[] {
  return COUNTRIES.map((c) => c.id).filter((other) => other !== id && relationOf(s, id, other).status === "war");
}

export function crownAllies(s: GameState, id: CountryId): CountryId[] {
  return COUNTRIES.map((c) => c.id).filter((other) => {
    if (other === id) return false;
    const st = relationOf(s, id, other).status;
    return st === "treaty" || st === "trade";
  });
}

export function playerAllies(s: GameState): CountryId[] {
  return COUNTRIES.map((c) => c.id).filter((id) => {
    const p = s.countries?.[id]?.pact;
    return p === "treaty" || p === "trade";
  });
}

export interface AidBand {
  name: string;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  mag: number;
}

export function rollCrownAid(
  s0: GameState,
  quest: Quest,
  rng: number,
): { state: number; bands: AidBand[]; notes: string[] } {
  const s = ensureCountries(s0);
  const loc = WORLD_BY_ID[quest.locationId];
  const defending = !loc || !!loc.home || quest.id.startsWith("defense") || quest.id.startsWith("worldraid");
  const targetCid = loc && !loc.home ? countryOfLoc(loc) : null;
  const bands: AidBand[] = [];
  const notes: string[] = [];
  for (const def of COUNTRIES) {
    const st = s.countries![def.id];
    if (st.pact !== "treaty" && st.pact !== "trade") continue;
    if (st.levy < 6) continue;
    let p = 0;
    if (defending) p = st.pact === "treaty" ? 0.62 : 0.24;
    else if (targetCid && targetCid !== def.id) {
      const rel = relationOf(s, def.id, targetCid);
      if (st.pact === "treaty" && rel.status === "war") p = 0.48;
      else if (st.pact === "treaty") p = 0.2;
    }
    if (p <= 0) continue;
    const roll = chance(rng, p);
    rng = roll.state;
    if (!roll.hit) continue;
    const n = (st.pact === "treaty" ? 2 : 1) + Math.floor(st.works.barracks / 10);
    const scale = st.pact === "treaty" ? 1.2 : 0.9;
    bands.push({
      name: `${def.adjective} host ×${n}`,
      hp: Math.round(38 * n * scale),
      atk: Math.round((8 + st.works.barracks * 0.4) * scale * 10) / 10,
      def: Math.round((7 + st.works.wall * 0.35) * scale * 10) / 10,
      spd: 7,
      mag: Math.round(st.works.barracks * 0.2),
    });
    notes.push(
      defending
        ? `${def.name} sends a host to stand with Thornvale.`
        : `${def.name} sends a host to aid the raid on ${loc?.name ?? "the mark"}.`,
    );
  }
  return { state: rng, bands, notes };
}

export function holdings(id: CountryId): WorldLocation[] {
  return WORLD.filter((l) => !l.home && REALM_COUNTRY[l.realm] === id && SETTLEMENT_KINDS.includes(l.kind));
}

function sitePeek(s: GameState, id: string): SiteStatus {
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
    crowded: st?.crowded,
    demonHeld: st?.demonHeld,
  };
}

function woundSite(s: GameState, loc: WorldLocation, heavy: boolean): GameState {
  const prev = sitePeek(s, loc.id);
  return {
    ...s,
    sites: {
      ...(s.sites ?? {}),
      [loc.id]: {
        ...prev,
        raidWounds: (prev.raidWounds ?? 0) + (heavy ? 2 : 1),
        sackedUntil: Math.max(prev.sackedUntil, s.day + (heavy ? 2 : 1)),
        lastWorldRaidDay: s.day,
        lastWorldRaid: heavy ? "beast" : "bandit",
      },
    },
  };
}

function putCountry(s: GameState, id: CountryId, patch: Partial<CountryState>): GameState {
  const all: Record<CountryId, CountryState> = { ...seedCountryStates(), ...(s.countries as Record<CountryId, CountryState> | undefined) };
  const cur = all[id];
  all[id] = { ...cur, ...patch, works: { ...cur.works, ...(patch.works ?? {}) } };
  return { ...s, countries: all };
}

export function dipLabel(status: DipStatus): string {
  return status === "war" ? "War" : status === "trade" ? "Trade" : status === "treaty" ? "Treaty" : "Truce";
}

export function tickCountries(s0: GameState): { state: GameState; notes: string[]; marchId?: string } {
  let s = ensureCountries(s0);
  const notes: string[] = [];
  let marchId: string | undefined;

  for (const rel of s.relations ?? []) {
    if ((rel.status === "truce" || rel.status === "treaty") && rel.until > 0 && s.day >= rel.until) {
      const a = COUNTRY_BY_ID[rel.a].name;
      const b = COUNTRY_BY_ID[rel.b].name;
      s = setRelation(s, rel.a, rel.b, { status: "war", until: 0, heat: Math.max(1, rel.heat) });
      notes.push(`The ${rel.status} between ${a} and ${b} dies. Steel comes back to the road.`);
    }
  }

  for (const def of COUNTRIES) {
    const st = s.countries![def.id];
    const income = 12 + st.works.market * 5 + st.works.farms * 4;
    const souls = st.souls + 4 + st.works.farms * 2 + Math.floor(st.levy / 6);
    const grow = raceOf(COUNTRY_BY_ID[def.id].race).levyGrow;
    const levy = st.levy + Math.max(1, Math.round((2 + Math.floor(st.works.barracks / 2)) * grow));
    s = putCountry(s, def.id, { gold: st.gold + income, souls, levy });
  }

  for (const def of COUNTRIES) {
    let st = s.countries![def.id];
    const buildRoll = chance(s.rng, 0.62);
    s = { ...s, rng: buildRoll.state };
    if (buildRoll.hit && st.gold >= 24) {
      const keys = ["wall", "barracks", "farms", "market"] as const;
      const lowest = keys.reduce((a, b) => (st.works[a] <= st.works[b] ? a : b));
      const cost = 18 + st.works[lowest] * 7;
      if (st.gold >= cost && st.works[lowest] < 40) {
        s = putCountry(s, def.id, {
          gold: st.gold - cost,
          works: { ...st.works, [lowest]: st.works[lowest] + 1 },
          lastActDay: s.day,
        });
        if (notes.length < 3) notes.push(`${def.name} raises ${lowest} works.`);
        st = s.countries![def.id];
      }
    }

    st = s.countries![def.id];
    const trainRoll = chance(s.rng, 0.7);
    s = { ...s, rng: trainRoll.state };
    if (trainRoll.hit && st.gold >= 14) {
      const n = 3 + st.works.barracks;
      s = putCountry(s, def.id, { gold: st.gold - 14, levy: st.levy + n, lastActDay: s.day });
      st = s.countries![def.id];
    }

    const foes = foesOf(s, def.id);
    if (foes.length && st.levy >= 8) {
      const act = chance(s.rng, Math.min(0.72, 0.38 + relationOf(s, def.id, foes[0]).heat * 0.04));
      s = { ...s, rng: act.state };
      if (act.hit) {
        const foePick = pick(s.rng, foes);
        s = { ...s, rng: foePick.state };
        const foe = foePick.item;
        if (foe) {
          const kindRoll = range(s.rng, 0, 1);
          s = { ...s, rng: kindRoll.state };
          const kind = kindRoll.value < 0.34 ? "raid" : kindRoll.value < 0.67 ? "attack" : "pillage";
          const result = countryStrike(s, def.id, foe, kind);
          s = result.state;
          if (result.note) notes.push(result.note);
        }
      }
    }

    st = s.countries![def.id];
    if (st.pact !== "treaty" && st.stance < 36 && st.levy >= 10 && !marchId && !s.combat) {
      const p = chance(s.rng, Math.min(0.28, 0.06 + (40 - st.stance) * 0.006));
      s = { ...s, rng: p.state };
      if (p.hit) {
        const caps = holdings(def.id);
        const locPick = pick(s.rng, caps.length ? caps : WORLD.filter((l) => !l.home));
        s = { ...s, rng: locPick.state };
        if (locPick.item) {
          marchId = locPick.item.id;
          notes.push(`${def.name} marches on Thornvale.`);
        }
      }
    }
  }

  for (const def of COUNTRIES) {
    const pals = crownAllies(s, def.id);
    const foes = foesOf(s, def.id);
    if (!pals.length || !foes.length) continue;
    const aidRoll = chance(s.rng, 0.4);
    s = { ...s, rng: aidRoll.state };
    if (!aidRoll.hit) continue;
    const palPick = pick(s.rng, pals);
    s = { ...s, rng: palPick.state };
    const pal = palPick.item;
    if (!pal || s.countries![pal].levy < 10) continue;
    const foePick = pick(s.rng, foes);
    s = { ...s, rng: foePick.state };
    const foe = foePick.item;
    if (!foe) continue;
    const result = countryStrike(s, pal, foe, "raid");
    s = result.state;
    if (result.note && notes.length < 5) {
      notes.push(`${COUNTRY_BY_ID[pal].name} sends a host to aid ${COUNTRY_BY_ID[def.id].name}. ${result.note}`);
    }
  }

  for (const def of COUNTRIES) {
    const st = s.countries![def.id];
    if (st.pact !== "treaty" && st.pact !== "trade") continue;
    if (st.levy < 10) continue;
    const p = st.pact === "treaty" ? 0.36 : 0.14;
    const roll = chance(s.rng, p);
    s = { ...s, rng: roll.state };
    if (!roll.hit) continue;
    const marks = WORLD.filter((l) => {
      if (l.home || !SETTLEMENT_KINDS.includes(l.kind)) return false;
      const cid = countryOfLoc(l);
      if (cid === def.id) return false;
      return (s.sites?.[l.id]?.hostility ?? 0) > 0 || (s.countries?.[cid]?.stance ?? 100) < 85;
    });
    const foeId = foesOf(s, def.id)[0];
    const pool = marks.length ? marks : foeId ? holdings(foeId) : [];
    if (!pool.length) continue;
    const locPick = pick(s.rng, pool);
    s = { ...s, rng: locPick.state };
    const loc = locPick.item;
    if (!loc) continue;
    s = woundSite(s, loc, st.pact === "treaty");
    s = putCountry(s, def.id, { levy: Math.max(0, st.levy - 4), lastActDay: s.day });
    if (notes.length < 5) notes.push(`${def.name} sends a host to aid Thornvale against ${loc.name}.`);
  }

  for (const def of COUNTRIES) {
    const foes = foesOf(s, def.id);
    for (const foe of foes) {
      if (def.id > foe) continue;
      const rel = relationOf(s, def.id, foe);
      const us = s.countries![def.id];
      const them = s.countries![foe];
      if (us.levy < 16 && them.levy < 16) {
        const truce = chance(s.rng, 0.45);
        s = { ...s, rng: truce.state };
        if (truce.hit) {
          s = setRelation(s, def.id, foe, { status: "truce", until: s.day + 8, heat: Math.max(0, rel.heat - 1) });
          notes.push(`${COUNTRY_BY_ID[def.id].name} and ${COUNTRY_BY_ID[foe].name} take a truce of eight days.`);
        }
      } else if (rel.heat >= 8) {
        const peace = chance(s.rng, 0.18);
        s = { ...s, rng: peace.state };
        if (peace.hit) {
          s = setRelation(s, def.id, foe, { status: "treaty", until: s.day + 20, heat: 0 });
          notes.push(`${COUNTRY_BY_ID[def.id].name} and ${COUNTRY_BY_ID[foe].name} sign a weary treaty.`);
        }
      }
    }
  }

  for (const def of COUNTRIES) {
    for (const other of COUNTRIES) {
      if (other.id <= def.id) continue;
      const rel = relationOf(s, def.id, other.id);
      if (rel.status === "trade") {
        const a = s.countries![def.id];
        const b = s.countries![other.id];
        s = putCountry(s, def.id, { gold: a.gold + 6 + a.works.market });
        s = putCountry(s, other.id, { gold: b.gold + 6 + b.works.market });
        if (def.id === "vale" || other.id === "vale") {
          const bonus = 2 + Math.floor(((s.countries!.vale.works.market ?? 0) + (s.buildings.tradingPost ?? 0)) / 4);
          s = { ...s, gold: s.gold + bonus };
        }
      } else if (rel.status === "truce" || rel.status === "treaty") {
        const flip = chance(s.rng, rel.status === "treaty" ? 0.04 : 0.08);
        s = { ...s, rng: flip.state };
        if (flip.hit) {
          s = setRelation(s, def.id, other.id, { status: "trade", until: 0, heat: 0 });
          if (notes.length < 4) notes.push(`${COUNTRY_BY_ID[def.id].name} and ${COUNTRY_BY_ID[other.id].name} open a trade road.`);
        }
      }
    }
  }

  return { state: s, notes: notes.slice(0, 4), marchId };
}

function countryStrike(
  s: GameState,
  attacker: CountryId,
  defender: CountryId,
  kind: "raid" | "attack" | "pillage",
): { state: GameState; note: string } {
  const holds = holdings(defender);
  if (!holds.length) return { state: s, note: "" };
  const locPick = pick(s.rng, holds);
  s = { ...s, rng: locPick.state };
  const loc = locPick.item;
  if (!loc) return { state: s, note: "" };
  const atk = s.countries![attacker];
  const defn = s.countries![defender];
  const siege = raceOf(COUNTRY_BY_ID[attacker].race).siege;
  const atkLoss = Math.round((kind === "attack" ? 5 : kind === "pillage" ? 4 : 3) / Math.max(0.5, siege * 0.7));
  const defLoss = Math.round((kind === "attack" ? 7 : kind === "pillage" ? 5 : 3) * siege);
  const steal = Math.round((kind === "pillage" ? 28 + atk.works.market * 2 : kind === "attack" ? 16 : 10) * (siege > 1 ? 1 + (siege - 1) * 0.4 : 1));
  s = woundSite(s, loc, kind === "attack");
  s = putCountry(s, attacker, {
    levy: Math.max(0, atk.levy - atkLoss),
    gold: atk.gold + Math.min(defn.gold, steal),
    lastActDay: s.day,
  });
  s = putCountry(s, defender, {
    levy: Math.max(0, defn.levy - defLoss),
    gold: Math.max(0, defn.gold - steal),
  });
  const rel = relationOf(s, attacker, defender);
  s = setRelation(s, attacker, defender, { heat: rel.heat + (kind === "pillage" ? 2 : 1) });
  const verb = kind === "pillage" ? "pillages" : kind === "attack" ? "storms" : "raids";
  const note = `${COUNTRY_BY_ID[attacker].name} ${verb} ${loc.name} (${COUNTRY_BY_ID[defender].name}).`;
  return { state: s, note };
}

export function applyPlayerRaidToCountry(s: GameState, locId: string, result: "victory" | "defeat" | "fled"): GameState {
  s = ensureCountries(s);
  const loc = WORLD_BY_ID[locId];
  if (!loc || loc.home) return s;
  const cid = countryOfLoc(loc);
  const st = s.countries![cid];
  const hit = result === "victory" ? 12 : result === "defeat" ? 6 : 8;
  let stance = Math.max(0, st.stance - hit);
  let pact: PlayerPact = st.pact;
  if (pact !== "none") pact = "none";
  s = putCountry(s, cid, { stance, pact, levy: Math.max(0, st.levy - (result === "victory" ? 4 : 1)) });
  for (const foe of foesOf(s, cid)) {
    if (foe === "vale") {
      const v = s.countries!.vale;
      s = putCountry(s, "vale", { stance: Math.min(200, v.stance + 5) });
    }
  }
  return s;
}

export function countryTribute(s: GameState, id: CountryId): GameState {
  s = ensureCountries(s);
  if (s.gold < 40) return s;
  const st = s.countries![id];
  s = { ...s, gold: s.gold - 40 };
  return putCountry(s, id, { stance: Math.min(200, st.stance + 14), gold: st.gold + 40 });
}

export function countryOfferTrade(s: GameState, id: CountryId): GameState {
  s = ensureCountries(s);
  const st = s.countries![id];
  if (st.pact === "trade" || st.pact === "treaty") return s;
  if (s.gold < 60 || st.stance < 70) return s;
  s = { ...s, gold: s.gold - 60, standing: s.standing + 3 };
  return putCountry(s, id, { pact: "trade", stance: Math.min(200, st.stance + 8), gold: st.gold + 30 });
}

export function countryOfferTreaty(s: GameState, id: CountryId): GameState {
  s = ensureCountries(s);
  const st = s.countries![id];
  if (st.pact === "treaty") return s;
  if (s.gold < 100 || st.stance < 50) return s;
  s = { ...s, gold: s.gold - 100, standing: s.standing + 6 };
  s = putCountry(s, id, { pact: "treaty", stance: Math.min(200, st.stance + 16) });
  const holds = holdings(id);
  const sites = { ...(s.sites ?? {}) };
  for (const loc of holds) {
    const prev = sitePeek(s, loc.id);
    sites[loc.id] = { ...prev, hostility: Math.max(0, prev.hostility - 3) };
  }
  return { ...s, sites };
}

export function countryBroker(s: GameState, a: CountryId, b: CountryId): GameState {
  s = ensureCountries(s);
  if (a === b) return s;
  if (s.gold < 150 || s.standing < 110) return s;
  const rel = relationOf(s, a, b);
  if (rel.status !== "war") return s;
  s = { ...s, gold: s.gold - 150, standing: s.standing + 8 };
  s = setRelation(s, a, b, { status: "truce", until: s.day + 12, heat: Math.max(0, rel.heat - 2) });
  s = putCountry(s, a, { stance: Math.min(200, s.countries![a].stance + 6) });
  s = putCountry(s, b, { stance: Math.min(200, s.countries![b].stance + 6) });
  return s;
}

export function countryTradeBuy(s: GameState, id: CountryId, r: Resource, amount: number): GameState {
  s = ensureCountries(s);
  const st = s.countries![id];
  if (st.pact === "none" && st.stance < 95) return s;
  const n = Math.max(1, Math.floor(amount));
  const price = Math.max(1, Math.floor((s.prices[r] ?? 4) * 0.85 * n));
  if (s.gold < price) return s;
  s = { ...s, gold: s.gold - price, resources: { ...s.resources, [r]: s.resources[r] + n } };
  return putCountry(s, id, { gold: st.gold + price, stance: Math.min(200, st.stance + 1) });
}

export function countryTradeSell(s: GameState, id: CountryId, r: Resource, amount: number): GameState {
  s = ensureCountries(s);
  const st = s.countries![id];
  if (st.pact === "none" && st.stance < 95) return s;
  const n = Math.max(1, Math.min(Math.floor(amount), s.resources[r]));
  if (n <= 0) return s;
  const price = Math.max(1, Math.floor((s.prices[r] ?? 4) * 1.1 * n));
  s = { ...s, gold: s.gold + price, resources: { ...s.resources, [r]: s.resources[r] - n } };
  return putCountry(s, id, { gold: Math.max(0, st.gold - Math.min(st.gold, Math.floor(price * 0.4))), stance: Math.min(200, st.stance + 1) });
}

export function pactBlocksRaid(s: GameState, loc: WorldLocation): boolean {
  const countries = s.countries;
  if (!countries) return false;
  const cid = countryOfLoc(loc);
  return countries[cid]?.pact === "treaty";
}
