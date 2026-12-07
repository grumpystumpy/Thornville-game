import { CLASS_BY_ID } from "./data/classes";
import { ENEMY_BEASTS, SOLDIER_BY_ID } from "./data/soldiers";
import { isArcherType, isSiegeType, raceOf, raceOfLoc, RACE_FOES, SIGNATURE } from "./data/races";
import { generateItem, locationOf } from "./generators";
import { clampPatrol, describeRoster, foeCountMul, garrisonLevy, heroStats, hitChance, homeDefenseWorks, patrolOf, playerPower, sackFallenKeep, scaledXp, settlementLevel, threatOf, trainedBase, trainSurvivors, xpToNext } from "./formulas";
import { dragonCount } from "./myths";
import { coalitionXp, siteOf } from "./raid";
import { DEMON_CITY_ID, WORLD_BY_ID } from "./data/world";
import { curseDawn, dressHost, settleFight } from "./hardship";
import { rollCrownAid } from "./countries";
import { chance, id, nextRng, pick, range } from "./rng";
import type { CombatState, Combatant, GameState, Item, LogEntry, Quest, Resource, SoldierType, WorldLocation } from "./types";
import { COALITION_LEVEL, RESOURCES } from "./types";

function parseActive(effect: string, atk: number, mag: number): number | null {
  if (!effect.startsWith("active:")) return null;
  const body = effect.slice("active:".length);
  const parts = body.split("+");
  let total = 0;
  for (const p of parts) {
    const m = p.match(/(atk|mag)\*([0-9.]+)/);
    if (m) total += (m[1] === "atk" ? atk : mag) * Number(m[2]);
  }
  return total || null;
}

function foeNames(kind: string | undefined, boss: boolean): string[] {
  if (boss) {
    if (kind === "castle") return ["Banner-Lord", "Keep Champion", "Oathbreaker", "The Pale Reeve"];
    if (kind === "city") return ["City Marshal", "Guild Champion", "The Toll-Lord"];
    if (kind === "fort") return ["Fort Captain", "Watch-Master", "Siege Warden"];
    return ["Warden of Ash", "The Pale Reeve", "Ironvein Horror", "Banner-Lord", "Fenlight", "Barrow King", "Keep Champion"];
  }
  switch (kind) {
    case "cave":
      return ["Cave Thrall", "Mine Wight", "Pale Crawler"];
    case "castle":
      return ["Household Knight", "Keep Archer", "Oath Guard"];
    case "fort":
      return ["Fort Sergeant", "Watch Pike", "Crossbow Levy", "Gate Ward"];
    case "city":
      return ["City Sergeant", "Levy Pike", "Guild Blade", "Plaza Guard"];
    case "town":
      return ["Town Watch", "Militia", "Reeve's Man", "Market Blade", "Guild Pike", "Night Watch"];
    case "hamlet":
      return ["Reeve's Kin", "Billman", "Hedge Blade", "Mill Guard", "Field Levy"];
    case "region":
      return ["Outrider", "Wolf-Brother", "Fen Skirmisher", "Heath Runner", "Horn-Bearer"];
    default:
      return ["Bandit", "Raider", "Hedge Blade", "Cutpurse", "Bushwhacker", "Road Tax"];
  }
}

function banditNames(boss: boolean): string[] {
  if (boss) return ["Black Banner", "The Toll-Cutter", "Road-Wolf", "Hedge King", "Nine Knives", "The Red Capo"];
  return [
    "Hedge Blade",
    "Toll-Cutter",
    "Road Wolf",
    "Reaver",
    "Cutpurse",
    "Marsh Raider",
    "Black Banner",
    "Bushwhacker",
    "Ditch Knife",
    "Wagon-Burner",
    "Night Purse",
  ];
}

function beastNames(boss: boolean): string[] {
  if (boss)
    return [
      "Fen Wyrm",
      "The Hollow Stag",
      "Ash Drake",
      "Barrow Hound",
      "Ironvein Horror",
      "Night Mare",
      "Grave Knight",
      "The Hill That Walks",
    ];
  return [
    "Pale Hart",
    "Barrow Hound",
    "Mist-Serpent",
    "Stone Troll",
    "Glass Owl",
    "Fen Wight",
    "Ash Drake cub",
    "Bog Lurker",
    "Frost Warg",
    "Grave Knight",
    "Night Mare",
  ];
}

function dragonNames(boss: boolean): string[] {
  if (boss) return ["Ash-Tyrant", "The Peak That Breathes", "Sky-Terror", "Old Scorch", "Wyrm of the High Stair"];
  return ["Mountain Drake", "Ridge Whelp", "Smoke-Wing", "Peak Drake"];
}

function rollDragonHost(rng: number, threat: number, day: number, power: number, ancient = false): { state: number; units: Combatant[] } {
  const elder = day >= 20 || threat >= 6;
  const bossDef = SOLDIER_BY_ID[elder ? "ashTyrant" : "terrorWyrm"];
  const names = dragonNames(true);
  const nm = pick(rng, names);
  rng = nm.state;
  const ident = id("dr", rng);
  rng = ident.state;
  const bulk = ancient ? 1.3 : 1;
  const scale = (1 + threat * 0.16) * (0.9 + power * 0.08) * bulk;
  const units: Combatant[] = [
    {
      id: ident.id,
      name: ancient ? "Ancient Wyrm" : nm.item,
      side: "enemy",
      hp: Math.round(bossDef.stats.hp * scale),
      maxHp: Math.round(bossDef.stats.hp * scale),
      mp: bossDef.stats.mp,
      maxMp: bossDef.stats.mp,
      atk: Math.round(bossDef.stats.atk * scale * 10) / 10,
      def: Math.round(bossDef.stats.def * bulk * 10) / 10,
      spd: bossDef.stats.spd + (ancient ? 1 : 0),
      mag: Math.round(bossDef.stats.mag * scale * 10) / 10,
      isBoss: true,
      soldierType: bossDef.id,
      count: 1,
    },
  ];
  const nDrakes = 1 + Math.min(8, Math.floor(threat / 4) + Math.max(0, Math.floor(power))) + (ancient ? 1 : 0);
  const drake = SOLDIER_BY_ID.mountainDrake;
  for (let i = 0; i < nDrakes; i++) {
    const identD = id("dk", rng);
    rng = identD.state;
    const drakeScale = (0.9 + threat * 0.08) * bulk;
    units.push({
      id: identD.id,
      name: ancient ? "Pale Drake" : "Mountain Drake",
      side: "enemy",
      hp: Math.round(drake.stats.hp * drakeScale),
      maxHp: Math.round(drake.stats.hp * drakeScale),
      mp: drake.stats.mp,
      maxMp: drake.stats.mp,
      atk: Math.round(drake.stats.atk * (1 + threat * 0.06) * bulk * 10) / 10,
      def: Math.round(drake.stats.def * bulk * 10) / 10,
      spd: drake.stats.spd,
      mag: Math.round(drake.stats.mag * bulk),
      soldierType: "mountainDrake",
      count: 1,
    });
  }
  return { state: rng, units };
}

function beastPool(loc: WorldLocation | undefined) {
  const all = ENEMY_BEASTS.slice();
  if (!loc) return all;
  const prefer =
    loc.kind === "cave"
      ? ["barrowHound", "mistSerpent", "graveKnight", "hollowStag"]
      : loc.realm === "fenreach"
        ? ["fenWyrm", "mistSerpent", "fenWight", "bogLurker"]
        : loc.realm === "northwatch"
          ? ["stoneTroll", "barrowHound", "frostWarg", "graveKnight", "mountainDrake"]
          : loc.realm === "westmarch" || loc.realm === "crownlands"
            ? ["ashDrake", "stoneTroll", "nightMare"]
            : loc.kind === "region"
              ? ["mistSerpent", "barrowHound", "paleHart", "glassOwl"]
              : ["barrowHound", "ashDrake", "paleHart"];
  return [...all.filter((b) => prefer.includes(b.id)), ...all.filter((b) => !prefer.includes(b.id))];
}

function rollEnemyBeasts(
  rng: number,
  loc: WorldLocation | undefined,
  threat: number,
  boss: boolean,
  myth: boolean,
  power = 1,
): { state: number; units: Combatant[] } {
  const pool = beastPool(loc);
  let n = myth ? 2 : boss ? 1 : 0;
  if (threat >= 3) n += 1;
  if (threat >= 6) n += 1;
  if (!myth && !boss) n = Math.max(1, n);
  n += Math.max(0, Math.floor((power - 1) * 1.1));
  n = Math.min(6, Math.max(1, n));
  const units: Combatant[] = [];
  for (let i = 0; i < n && pool.length; i++) {
    const p = pick(rng, pool);
    rng = p.state;
    const def = p.item;
    const identE = id("eb", rng);
    rng = identE.state;
    const scale = (1 + threat * 0.16) * (boss && i === 0 ? 1.35 : 1) * (myth ? 1.25 : 1);
    units.push({
      id: identE.id,
      name: def.name,
      side: "enemy",
      hp: Math.round(def.stats.hp * scale),
      maxHp: Math.round(def.stats.hp * scale),
      mp: Math.round(def.stats.mp * scale),
      maxMp: Math.round(def.stats.mp * scale),
      atk: Math.round(def.stats.atk * scale * 10) / 10,
      def: Math.round(def.stats.def * (0.85 + threat * 0.04) * 10) / 10,
      spd: def.stats.spd,
      mag: Math.round(def.stats.mag * scale * 10) / 10,
      soldierType: def.id,
    });
  }
  return { state: rng, units };
}

function rollSignatureFoes(
  rng: number,
  race: import("./types").RaceId,
  threat: number,
  boss: boolean,
  power = 1,
): { state: number; units: Combatant[] } {
  const ids = SIGNATURE[race] ?? [];
  if (!ids.length) return { state: rng, units: [] };
  const n =
    race === "goblin"
      ? Math.min(8, 4 + Math.floor(power))
      : race === "troll"
        ? Math.min(3, 1 + Math.floor(power / 3))
        : race === "orc"
          ? Math.min(3, 1 + Math.floor(power / 2.5))
          : Math.min(4, 2 + Math.floor((power - 1) / 2));
  const units: Combatant[] = [];
  const kin = raceOf(race);
  for (let i = 0; i < n; i++) {
    const p = pick(rng, ids);
    rng = p.state;
    const def = SOLDIER_BY_ID[p.item];
    if (!def) continue;
    const identE = id("rs", rng);
    rng = identE.state;
    const count = race === "goblin" ? 4 + Math.floor(threat) + Math.floor(power) : 1;
    const scale = (1 + threat * 0.12) * (boss && i === 0 ? 1.3 : 1);
    const bow = isArcherType(def.id) ? kin.archer : 1;
    const siege = isSiegeType(def.id) ? kin.siege : 1;
    units.push({
      id: identE.id,
      name: count > 1 ? `${def.name} ×${count}` : def.name,
      side: "enemy",
      hp: Math.round(def.stats.hp * count * kin.unitHp * scale),
      maxHp: Math.round(def.stats.hp * count * kin.unitHp * scale),
      mp: Math.round(def.stats.mp * count * kin.unitMag),
      maxMp: Math.round(def.stats.mp * count * kin.unitMag),
      atk: Math.round(def.stats.atk * Math.sqrt(count) * kin.unitAtk * bow * siege * scale * 10) / 10,
      def: Math.round(def.stats.def * Math.sqrt(count) * kin.unitDef * 10) / 10 + (kin.ward > 0 ? 6 * kin.ward : 0),
      spd: def.stats.spd * kin.unitSpd,
      mag: Math.round(def.stats.mag * Math.sqrt(count) * kin.unitMag * 10) / 10,
      soldierType: def.id,
      count,
    });
  }
  return { state: rng, units };
}

export function startCombat(
  s: GameState,
  quest: Quest,
  taken: Partial<Record<SoldierType, number>>,
): { state: number; combat: CombatState } {
  let rng = s.rng;
  const loc = locationOf(quest.locationId);
  const stats = heroStats(s);
  const hero = s.hero!;
  const ident = id("c", rng);
  rng = ident.state;
  const allies: Combatant[] = [
    {
      id: "hero",
      name: hero.name,
      side: "player",
      hp: Math.max(1, Math.min(hero.hp, stats.hp)),
      maxHp: stats.hp,
      mp: Math.max(0, Math.min(hero.mp, stats.mp)),
      maxMp: stats.mp,
      atk: stats.atk,
      def: stats.def,
      spd: stats.spd,
      mag: stats.mag,
    },
  ];
  const kin = raceOf(s.race);
  for (const [type, count] of Object.entries(taken) as [SoldierType, number][]) {
    if (!count) continue;
    const def = SOLDIER_BY_ID[type];
    if (!def?.combat) continue;
    const base = trainedBase(s, type);
    const smith = 1 + s.buildings.weaponSmith * 0.012;
    const stable = type === "knight" ? 1 + s.buildings.stable * 0.015 : 1;
    const tower = type === "wizard" ? 1 + s.buildings.wizardsTower * 0.02 : 1;
    const siegeField = loc && (loc.kind === "fort" || loc.kind === "city" || loc.kind === "castle");
    const atkMul =
      kin.unitAtk *
      (isArcherType(type) ? kin.archer : 1) *
      (siegeField && isSiegeType(type) ? kin.siege : 1);
    allies.push({
      id: `u-${type}`,
      name: `${def.name} ×${count}`,
      side: "player",
      hp: base.hp * count * kin.unitHp,
      maxHp: base.hp * count * kin.unitHp,
      mp: def.stats.mp * count * kin.unitMag,
      maxMp: def.stats.mp * count * kin.unitMag,
      atk: base.atk * smith * stable * Math.sqrt(count) * atkMul,
      def: base.def * Math.sqrt(count) * kin.unitDef + (kin.ward > 0 ? def.stats.mag * kin.ward * Math.sqrt(count) : 0),
      spd: def.stats.spd * kin.unitSpd + (s.buildings.trainingGround ?? 0) * 0.2,
      mag: def.stats.mag * tower * Math.sqrt(count) * kin.unitMag,
      soldierType: type,
      count,
    });
  }

  if (isHomeDefense(quest)) {
    const souls = Math.floor(Math.max(0, s.population) * 0.5);
    if (souls > 0) {
      const g = SOLDIER_BY_ID.guard;
      allies.push({
        id: "conscript",
        name: `Conscripted Guard ×${souls}`,
        side: "player",
        hp: g.stats.hp * souls * kin.unitHp,
        maxHp: g.stats.hp * souls * kin.unitHp,
        mp: 0,
        maxMp: 0,
        atk: Math.round(g.stats.atk * Math.sqrt(souls) * kin.unitAtk * 10) / 10,
        def: Math.round(g.stats.def * Math.sqrt(souls) * kin.unitDef * 10) / 10,
        spd: g.stats.spd * kin.unitSpd,
        mag: 0,
        conscript: true,
        count: souls,
      });
    }
  }

  if (kin.ward > 0) {
    for (const a of allies) {
      a.def = Math.round((a.def + 5 + a.mag * kin.ward) * 10) / 10;
    }
  }

  const threat = quest.threat;
  const isBoss = quest.kind === "boss";
  const foeRace = quest.foes === "beast" || quest.foes === "bandit" || quest.foes === "dragon" ? "human" : raceOfLoc(loc);
  const foeRaceDef = raceOf(foeRace);
  let nEnemies = isBoss ? 1 + Math.min(6, 1 + Math.floor(threat / 3)) : 1 + Math.min(8, Math.floor(threat / 2) + 2);
  if (loc?.kind === "fort") nEnemies += 1;
  if (loc?.kind === "city" || loc?.kind === "castle") nEnemies += 2;
  if (quest.kind === "diplomacy") nEnemies = 1;
  if (quest.kind === "gather") nEnemies = Math.min(2, nEnemies);
  nEnemies = Math.max(1, Math.round(nEnemies * foeRaceDef.enemyCount));
  if (quest.kind !== "diplomacy") {
    nEnemies = Math.max(1, Math.round(nEnemies * foeCountMul(s)));
  }
  if (foeRace === "troll") nEnemies = Math.min(6, Math.max(2, nEnemies));
  if (foeRace === "goblin") nEnemies = Math.min(22, Math.max(6, nEnemies * foeRaceDef.swarm));
  if (quest.trap) {
    nEnemies = Math.min(18, nEnemies + 3);
  }
  nEnemies = Math.min(quest.kind === "diplomacy" ? 1 : 18, nEnemies);
  const racialNames = quest.foes ? null : RACE_FOES[foeRace];
  const names =
    quest.foes === "dragon"
      ? dragonNames(isBoss)
      : quest.foes === "beast"
        ? beastNames(isBoss)
        : quest.foes === "bandit"
          ? banditNames(isBoss)
          : racialNames
            ? isBoss
              ? racialNames.boss
              : racialNames.pack
            : foeNames(loc?.kind, isBoss);
  const enemies: Combatant[] = [];
  const demonFight = !!(loc && (loc.id === DEMON_CITY_ID || siteOf(s, loc.id).demonHeld));
  const leagueNotes: string[] = [];
  if (demonFight && loc) {
    const growth = siteOf(s, loc.id === DEMON_CITY_ID ? loc.id : DEMON_CITY_ID).growth ?? 0;
    const ids: SoldierType[] = ["demonBrute", "demonHulk", "demonMaw"];
    const n = Math.min(6, 2 + Math.floor(growth / 10) + (loc.id === DEMON_CITY_ID ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const def = SOLDIER_BY_ID[ids[i % ids.length]!];
      const identE = id("dm", rng);
      rng = identE.state;
      const bulk = 1 + growth * 0.025;
      enemies.push({
        id: identE.id,
        name: def.name,
        side: "enemy",
        hp: Math.round(def.stats.hp * bulk),
        maxHp: Math.round(def.stats.hp * bulk),
        mp: 0,
        maxMp: 0,
        atk: Math.round(def.stats.atk * bulk * 10) / 10,
        def: def.stats.def,
        spd: def.stats.spd,
        mag: def.stats.mag,
        soldierType: def.id,
        isBoss: i === 0 && loc.id === DEMON_CITY_ID,
      });
    }
  } else if (loc?.myth === "witch") {
    const n = Math.min(6, 3 + Math.floor(threat / 5));
    for (let i = 0; i < n; i++) {
      const identE = id("w", rng);
      rng = identE.state;
      const mother = i === 0;
      enemies.push({
        id: identE.id,
        name: mother ? "Coven Mother" : "Hedge Witch",
        side: "enemy",
        hp: mother ? 52 : 30,
        maxHp: mother ? 52 : 30,
        mp: 20,
        maxMp: 20,
        atk: mother ? 18 : 14,
        def: mother ? 3 : 2,
        spd: 8,
        mag: mother ? 18 : 14,
        isBoss: mother,
      });
    }
  } else if (loc?.myth === "dragon") {
    const pack = Math.max(1, Math.min(8, dragonCount(s, loc)));
    const bossDef = SOLDIER_BY_ID.ashTyrant;
    const drake = SOLDIER_BY_ID.mountainDrake;
    const ancient = loc.temper === "ancient";
    const fierce = loc.temper === "aggressive";
    const bulk = ancient ? 1.45 : fierce ? 1.2 : 1;
    for (let i = 0; i < pack; i++) {
      const identE = id("dl", rng);
      rng = identE.state;
      const elder = i === 0;
      const scale = (elder ? 1.15 : 0.85) * bulk;
      enemies.push({
        id: identE.id,
        name: ancient ? (elder ? "Ancient Wyrm" : "Pale Drake") : elder ? "Hoard Wyrm" : "Nest Drake",
        side: "enemy",
        hp: Math.round((elder ? bossDef.stats.hp : drake.stats.hp) * scale),
        maxHp: Math.round((elder ? bossDef.stats.hp : drake.stats.hp) * scale),
        mp: 8,
        maxMp: 8,
        atk: Math.round((elder ? bossDef.stats.atk : drake.stats.atk) * scale * 10) / 10,
        def: Math.round((elder ? bossDef.stats.def : drake.stats.def) * bulk * 10) / 10,
        spd: (elder ? bossDef.stats.spd : drake.stats.spd) + (ancient ? 1 : 0),
        mag: Math.round((elder ? bossDef.stats.mag : drake.stats.mag) * (ancient ? bulk : 1)),
        isBoss: elder,
        count: 1,
      });
    }
  } else if (quest.foes === "dragon") {
    const host = rollDragonHost(rng, threat, s.day, playerPower(s));
    rng = host.state;
    enemies.push(...host.units);
  } else {
  for (let i = 0; i < nEnemies; i++) {
    const boss = isBoss && i === 0;
    const nm = pick(rng, names);
    rng = nm.state;
    const identE = id("e", rng);
    rng = identE.state;
    let scale = (1 + threat * 0.18) * (boss ? 2.4 : 1) * (0.9 + playerPower(s) * 0.08);
    if (loc?.kind === "fort") scale *= 1.08 * (foeRace === "troll" ? foeRaceDef.siege : 1);
    if (loc?.kind === "city") scale *= 1.12 * (foeRace === "troll" ? foeRaceDef.siege : 1);
    if (loc?.kind === "castle") scale *= 1.16 * (foeRace === "troll" ? foeRaceDef.siege : 1);
    if (quest.foes === "beast") scale *= 1.42;
    if (quest.foes === "bandit") scale *= 1.22;
    if (quest.kind === "diplomacy") scale *= 0.55;
    if (quest.kind === "gather") scale *= 0.7;
    if (quest.kind === "recruit") scale *= 0.8;
    const hpR = range(rng, 22, 40);
    rng = hpR.state;
    const atkR = range(rng, 6, 12);
    rng = atkR.state;
    const bow = /archer|bow|quarrel/i.test(nm.item) ? foeRaceDef.archer : 1;
    enemies.push({
      id: identE.id,
      name: nm.item,
      side: "enemy",
      hp: Math.round(hpR.value * scale * (boss ? 3 : 1) * foeRaceDef.unitHp),
      maxHp: Math.round(hpR.value * scale * (boss ? 3 : 1) * foeRaceDef.unitHp),
      mp: boss ? 20 : Math.round(4 * foeRaceDef.unitMag),
      maxMp: boss ? 20 : Math.round(4 * foeRaceDef.unitMag),
      atk: Math.round(atkR.value * scale * bow * foeRaceDef.unitAtk * 10) / 10,
      def: Math.round((4 + threat) * (boss ? 1.6 : 1) * foeRaceDef.unitDef * 10) / 10 + (foeRaceDef.ward > 0 ? 6 * foeRaceDef.ward : 0),
      spd: (6 + threat * 0.3) * foeRaceDef.unitSpd,
      mag: (boss || quest.foes === "beast" ? 8 + threat : 2 + threat * 0.2) * foeRaceDef.unitMag,
      isBoss: boss,
    });
  }

  if (foeRace !== "human") {
    const sig = rollSignatureFoes(rng, foeRace, threat, isBoss, playerPower(s));
    rng = sig.state;
    enemies.push(...sig.units);
  }

  if (foeRace !== "goblin" && (quest.kind === "raid" || quest.kind === "boss" || quest.kind === "hunt" || quest.foes === "beast")) {
    const beasts = rollEnemyBeasts(rng, loc, threat, isBoss || quest.foes === "beast", quest.foes === "beast", playerPower(s));
    rng = beasts.state;
    enemies.push(...beasts.units);
  }
  }

  const aid = rollCrownAid(s, quest, rng);
  rng = aid.state;
  for (const band of aid.bands) {
    const identA = id("aid", rng);
    rng = identA.state;
    allies.push({
      id: identA.id,
      name: band.name,
      side: "player",
      hp: band.hp,
      maxHp: band.hp,
      mp: 0,
      maxMp: 0,
      atk: band.atk,
      def: band.def,
      spd: band.spd,
      mag: band.mag,
    });
  }
  if (demonFight) {
    for (const allyId of s.demonLeague ?? []) {
      const ally = WORLD_BY_ID[allyId];
      if (!ally || siteOf(s, allyId).demonHeld) continue;
      const identA = id("league", rng);
      rng = identA.state;
      allies.push({
        id: identA.id,
        name: `${ally.name} stands ×4`,
        side: "player",
        hp: 150,
        maxHp: 150,
        mp: 0,
        maxMp: 0,
        atk: 12,
        def: 7,
        spd: 6,
        mag: 0,
      });
      leagueNotes.push(`${ally.name} stands with you against the horde.`);
    }
  }

  if ((s.drakeDays ?? 0) > 0) {
    allies.push({
      id: "hired-drake",
      name: "Hired wyrm",
      side: "player",
      hp: 150,
      maxHp: 150,
      mp: 0,
      maxMp: 0,
      atk: 18,
      def: 11,
      spd: 8,
      mag: 6,
    });
  }

  const homeNotes: string[] = [];
  if (isHomeDefense(quest)) {
    const works = homeDefenseWorks(s);
    const levy = allies.find((a) => a.conscript);
    if (levy?.count) {
      homeNotes.push(
        `${levy.count} souls take spears for this fight only. They are not the standing levy. The living go home.`,
      );
    }
    if (works.def > 0 || works.rangedAtk > 0 || works.rangedDef > 0) {
      for (const a of allies) {
        const bow = isArcherType(a.soldierType);
        a.def = Math.round((a.def + works.def + (bow ? works.rangedDef : 0)) * 10) / 10;
        if (bow && works.rangedAtk > 0) a.atk = Math.round((a.atk + works.rangedAtk) * 10) / 10;
      }
      const bits: string[] = [];
      if (works.def > 0) bits.push(`+${Math.round(works.def)} defense on every defender`);
      if (works.rangedAtk > 0 || works.rangedDef > 0) {
        bits.push(`curtain walls give the bows +${Math.round(works.rangedAtk)} attack and +${Math.round(works.rangedDef)} armor`);
      }
      homeNotes.push(`The works hold: ${bits.join("; ")}.`);
    }
  }

  const dressed = dressHost(s, quest, enemies, rng);
  rng = dressed.state;
  const wholeUnit = (u: Combatant): Combatant => ({
    ...u,
    hp: Math.max(0, Math.round(u.hp)),
    maxHp: Math.max(1, Math.round(u.maxHp || u.hp || 1)),
    mp: Math.max(0, Math.round(u.mp)),
    maxMp: Math.max(0, Math.round(u.maxMp)),
    atk: Math.max(0, Math.round(u.atk)),
    def: Math.max(0, Math.round(u.def)),
    spd: Math.max(1, Math.round(u.spd)),
    mag: Math.max(0, Math.round(u.mag)),
  });
  const line = allies.map(wholeUnit);
  const foes = dressed.enemies.map(wholeUnit);
  const offers = rollUnitOffers(rng, line);
  const combat: CombatState = {
    id: ident.id,
    title: quest.title,
    questId: quest.id,
    locationId: quest.locationId,
    round: 1,
    turn: "player",
    allies: line,
    enemies: foes,
    log: [
      `${loc?.name ?? "The field"} — steel is drawn.`,
      ...(kin.ward > 0 ? ["Elven wards settle on the line."] : []),
      ...homeNotes,
      ...dressed.notes,
      ...aid.notes,
      ...leagueNotes,
    ],
    defending: isHomeDefense(quest),
    unitOffers: offers.offers,
    unitUsed: [],
    goldReward: quest.rewardGold,
    xpReward: quest.rewardXp,
    standingReward: quest.rewardStanding,
    extraReward: quest.extra,
  };
  if (s.autoUnitSkills) {
    const fired = fireAutoUnitSkills({ ...s, rng: offers.state }, combat);
    return { state: fired.rng, combat: fired.combat ?? combat };
  }
  return { state: offers.state, combat };
}

function isHomeDefense(quest: { id: string }): boolean {
  const id = quest.id;
  return (
    id === "defense" ||
    id.startsWith("defense-") ||
    id.startsWith("coalition-") ||
    id.startsWith("worldraid-") ||
    id.startsWith("dragon-") ||
    id.startsWith("highway-ambush-") ||
    id.startsWith("witchhaunt-")
  );
}

function fireAutoUnitSkills(s: GameState, c: CombatState): GameState {
  if (!s.autoUnitSkills || c.result) return { ...s, combat: c };
  let cur: GameState = { ...s, combat: c };
  const offers = [...(c.unitOffers ?? [])];
  if (offers.length) c.log.push("The levy spends its craft without waiting.");
  for (const o of offers) {
    if (!cur.combat || cur.combat.result) break;
    if ((cur.combat.unitUsed ?? []).includes(o.soldierType)) continue;
    cur = applyUnitSkill(cur, cur.combat, o.soldierType, o.skillId);
  }
  if (cur.combat && !cur.combat.result) {
    cur = { ...cur, combat: { ...cur.combat, turn: "player" } };
  }
  return cur;
}

function rollUnitOffers(
  rng: number,
  allies: Combatant[],
): { state: number; offers: { soldierType: SoldierType; skillId: string }[] } {
  const types = [
    ...new Set(
      living(allies)
        .map((a) => a.soldierType)
        .filter((t): t is SoldierType => !!t),
    ),
  ];
  const offers: { soldierType: SoldierType; skillId: string }[] = [];
  let state = rng;
  for (const t of types) {
    const skills = SOLDIER_BY_ID[t]?.skills ?? [];
    if (!skills.length) continue;
    const p = pick(state, skills);
    state = p.state;
    if (p.item) offers.push({ soldierType: t, skillId: p.item.id });
  }
  return { state, offers };
}

export function startNamedDefense(s: GameState, loc: WorldLocation): { state: number; combat: CombatState } {
  const coalition = (s.hero?.level ?? 0) >= COALITION_LEVEL;
  const threat = Math.max(
    1,
    threatOf(s.day) + loc.difficulty + siteHostility(s, loc.id) + (coalition ? 5 + Math.floor(((s.hero?.level ?? COALITION_LEVEL) - COALITION_LEVEL) / 3) : 0),
  );
  const fake: Quest = {
    id: coalition ? `coalition-${loc.id}` : `defense-${loc.id}`,
    title: coalition ? `${loc.name} Gains Up` : `${loc.name} at the Gate`,
    kind: coalition ? "boss" : "raid",
    locationId: loc.id,
    desc: coalition
      ? `The seats of the realm have gained up. ${loc.name} marches to unseat you.`
      : `A column from ${loc.name} has come to settle a score.`,
    threat,
    rewardGold: 8 + threat * 5,
    rewardStanding: coalition ? 14 : 6,
    rewardXp: coalition ? scaledXp(s, coalitionXp(s.coalitionSurvived ?? 0)) : defenseXp(s, threat, 55, 26),
    soldiersMax: 999,
    extra: coalition ? "coalition" : undefined,
  };
  return startCombat(s, fake, garrisonLevy(s));
}

function siteHostility(s: GameState, id: string): number {
  return s.sites?.[id]?.hostility ?? 0;
}

function defenseXp(s: GameState, threat: number, base: number, perThreat: number): number {
  const settle = settlementLevel(s.buildings);
  return scaledXp(s, Math.round((base + threat * perThreat) * (1 + settle * 0.12)));
}

export function startWorldRaid(s: GameState, theme: "bandit" | "beast"): { state: number; combat: CombatState } {
  const level = s.hero?.level ?? 10;
  const threat = Math.max(2, threatOf(s.day) + (theme === "beast" ? 3 + Math.floor(level / 5) : 1 + Math.floor(level / 8)));
  const fake: Quest = {
    id: `worldraid-${theme}`,
    title: theme === "beast" ? "A Myth in the Fields" : "Bandits at the Gate",
    kind: theme === "beast" ? "boss" : "raid",
    locationId: "thornvale",
    desc: theme === "beast" ? "Something older than the palisade has come to feed." : "The Black Banner wants the granary, not a parley.",
    threat,
    rewardGold: 10 + threat * 5,
    rewardStanding: theme === "beast" ? 8 : 5,
    rewardXp: defenseXp(s, threat, theme === "beast" ? 72 : 64, 28),
    soldiersMax: 999,
    foes: theme,
  };
  return startCombat(s, fake, garrisonLevy(s));
}

export function startDragonTerror(s: GameState): { state: number; combat: CombatState } {
  const level = s.hero?.level ?? 1;
  const threat = Math.max(4, 4 + threatOf(s.day) + Math.floor(level / 4));
  const fake: Quest = {
    id: `dragon-${s.day}`,
    title: "The Sky Burns",
    kind: "boss",
    locationId: "scorchedpeaks",
    desc: "A terror from the Scorched Peaks. It does not parley. The hard fight is only at the nest.",
    threat,
    rewardGold: 40 + threat * 12,
    rewardStanding: 12,
    rewardXp: defenseXp(s, threat, 90, 30),
    soldiersMax: 999,
    foes: "dragon",
    spoils: { hide: 12, ore: 8 },
  };
  return startCombat(s, fake, garrisonLevy(s));
}

export function startHighwayAmbush(s: GameState, attacker?: WorldLocation): { state: number; combat: CombatState } {
  const patrol = patrolOf(s);
  const roads = s.buildings.highways ?? 0;
  const raw = Math.max(1, threatOf(s.day) + 1 - Math.floor(patrol / 4) - Math.floor(roads / 8));
  const threat = Math.max(1, raw);
  const myth = attacker?.myth;
  const who = attacker?.name ?? "Bandits";
  const fake: Quest = {
    id: `highway-ambush-${s.day}`,
    title: attacker ? `${who} on the Highway` : "Ambush on the Highway",
    kind: myth === "dragon" ? "boss" : "raid",
    locationId: attacker?.id ?? "thornvale",
    desc: `${who} hit the wagons. Only the highway patrol is here. The rest of the levy is still at the palisade.`,
    threat,
    rewardGold: 5 + threat * 3,
    rewardStanding: 3,
    rewardXp: scaledXp(s, 12 + threat * 6),
    soldiersMax: 999,
    foes: myth === "dragon" ? "dragon" : myth === "witch" ? "beast" : attacker ? undefined : "bandit",
  };
  return startCombat(s, fake, { guard: patrol });
}

export function startDefenseCombat(s: GameState): { state: number; combat: CombatState } {
  const threat = Math.max(1, threatOf(s.day));
  const fake: Quest = {
    id: "defense",
    title: "The Palisade Holds",
    kind: "raid",
    locationId: "thornvale",
    desc: "Raiders at the gate.",
    threat,
    rewardGold: 6 + threat * 4,
    rewardStanding: 4,
    rewardXp: defenseXp(s, threat, 48, 24),
    soldiersMax: 999,
  };
  return startCombat(s, fake, garrisonLevy(s));
}

function living(list: Combatant[]) {
  return list.filter((c) => c.hp > 0);
}

function dmgRoll(rng: number, base: number, def: number): { state: number; dmg: number } {
  const r = range(rng, 0.85, 1.15);
  const armor = Math.max(0, def);
  const soaked = armor / (armor + 10);
  const raw = base * r.value * (1 - soaked);
  return { state: r.state, dmg: Math.max(1, Math.round(raw)) };
}

function resolveStrike(
  rng: number,
  atk: number,
  def: number,
  atkSpd: number,
  defSpd: number,
): { state: number; dmg: number; missed: boolean } {
  const ch = chance(rng, hitChance(atkSpd, defSpd));
  if (!ch.hit) return { state: ch.state, dmg: 0, missed: true };
  const roll = dmgRoll(ch.state, atk, def);
  return { state: roll.state, dmg: roll.dmg, missed: false };
}

function applyHit(list: Combatant[], targetId: string, dmg: number): Combatant[] {
  return list.map((c) => (c.id === targetId ? { ...c, hp: Math.max(0, Math.round(c.hp - dmg)) } : c));
}

function applyUnitSkill(s: GameState, c: CombatState, type: SoldierType, skillId: string): GameState {
  let rng = s.rng;
  const used = c.unitUsed ?? [];
  if (used.includes(type)) {
    c.log.push("That levy already spent its craft this round.");
    return { ...s, rng, combat: c };
  }
  const unit = living(c.allies).find((a) => a.soldierType === type);
  const def = SOLDIER_BY_ID[type];
  const skill = def?.skills.find((x) => x.id === skillId);
  if (!unit || !skill) {
    c.log.push("No one answers that call.");
    return { ...s, rng, combat: c };
  }
  c.unitUsed = [...used, type];
  const hero = c.allies.find((a) => a.id === "hero");
  const loc = c.locationId ? locationOf(c.locationId) : undefined;

  const strikeOne = (atk: number, label: string) => {
    const t = pickTarget(rng, c.enemies);
    rng = t.state;
    if (!t.target) {
      c.log.push(`${unit.name} finds no mark.`);
      return;
    }
    const hit = resolveStrike(rng, atk, t.target.def, unit.spd, t.target.spd);
    rng = hit.state;
    if (hit.missed) c.log.push(`${unit.name}'s ${label} misses ${t.target.name}.`);
    else {
      c.enemies = applyHit(c.enemies, t.target.id, hit.dmg);
      c.log.push(`${unit.name} works ${label} on ${t.target.name} for ${hit.dmg}.`);
    }
  };

  switch (skillId) {
    case "pal-heal": {
      if (!hero) break;
      const heal = Math.round(8 + unit.mag * 0.4);
      hero.hp = Math.min(hero.maxHp, hero.hp + heal);
      c.log.push(`${unit.name} heals ${hero.name} for ${heal}.`);
      break;
    }
    case "pal-bless": {
      if (!hero) break;
      hero.def = Math.round(hero.def * 1.25 * 10) / 10;
      hero.maxHp += 10;
      hero.hp += 10;
      c.log.push(`${unit.name} blesses ${hero.name}: +25% defense, +10 temporary HP.`);
      break;
    }
    case "wiz-bolt":
      strikeOne(unit.mag * 1.4, skill.name);
      break;
    case "wiz-summon": {
      if (c.allies.some((a) => a.id.startsWith("summon-"))) {
        c.log.push("A beast is already bound.");
        break;
      }
      const hp = Math.round(18 + unit.mag);
      c.allies.push({
        id: `summon-${c.round}`,
        name: "Bound Beast",
        side: "player",
        hp,
        maxHp: hp,
        mp: 0,
        maxMp: 0,
        atk: Math.round((6 + unit.mag * 0.4) * 10) / 10,
        def: 5,
        spd: 8,
        mag: 0,
      });
      c.log.push(`${unit.name} summons a bound beast (${hp} HP).`);
      break;
    }
    case "arch-volley": {
      for (const foe of living(c.enemies)) {
        const hit = resolveStrike(rng, unit.atk * 0.55, foe.def, unit.spd, foe.spd);
        rng = hit.state;
        if (hit.missed) c.log.push(`Volley misses ${foe.name}.`);
        else {
          c.enemies = applyHit(c.enemies, foe.id, hit.dmg);
          c.log.push(`Volley hits ${foe.name} for ${hit.dmg}.`);
        }
      }
      break;
    }
    case "arch-pin":
      strikeOne(unit.atk * 1.6, skill.name);
      break;
    case "kni-charge":
      strikeOne(unit.atk * 1.7, skill.name);
      break;
    case "kni-cover": {
      if (!hero) break;
      hero.def += 8;
      c.log.push(`${unit.name} covers ${hero.name} (+8 defense).`);
      break;
    }
    case "rog-feint":
      strikeOne(unit.atk * 1.35, skill.name);
      break;
    case "rog-sand": {
      const t = pickTarget(rng, c.enemies);
      rng = t.state;
      if (!t.target) break;
      t.target.def = Math.max(0, t.target.def - 4);
      c.enemies = c.enemies.map((e) => (e.id === t.target!.id ? { ...e, def: t.target!.def } : e));
      c.log.push(`${unit.name} blinds ${t.target.name} (−4 defense).`);
      break;
    }
    case "asn-poison": {
      const t = pickTarget(rng, c.enemies);
      rng = t.state;
      if (!t.target) break;
      const hit = resolveStrike(rng, unit.atk * 1.3, t.target.def, unit.spd, t.target.spd);
      rng = hit.state;
      const venom = 6;
      const dmg = (hit.missed ? 0 : hit.dmg) + venom;
      c.enemies = applyHit(c.enemies, t.target.id, dmg);
      c.log.push(`${unit.name} poisons ${t.target.name} for ${dmg} (${venom} venom).`);
      break;
    }
    case "asn-shadow":
      strikeOne(unit.atk * 1.85, skill.name);
      break;
    case "sct-mark": {
      const t = pickTarget(rng, c.enemies);
      rng = t.state;
      if (!t.target) break;
      t.target.def = Math.max(0, t.target.def * 0.7);
      c.enemies = c.enemies.map((e) => (e.id === t.target!.id ? { ...e, def: t.target!.def } : e));
      c.log.push(`${unit.name} marks ${t.target.name}. The next blows bite deeper.`);
      break;
    }
    case "sct-smoke": {
      c.allies = c.allies.map((a) => ({ ...a, spd: a.spd + 4 }));
      c.log.push(`${unit.name} throws smoke. The line is harder to hit (+4 speed).`);
      break;
    }
    case "eng-breach": {
      const siege = loc?.kind === "castle" || loc?.kind === "city" || loc?.kind === "fort";
      strikeOne(unit.atk * (siege ? 1.9 : 1.5), skill.name);
      break;
    }
    case "eng-caltrop": {
      c.enemies = c.enemies.map((e) => ({ ...e, spd: Math.max(1, e.spd - 3) }));
      c.log.push(`${unit.name} seeds caltrops. Foes lose 3 speed.`);
      break;
    }
    case "rng-aimed":
      strikeOne(unit.atk * 1.65, skill.name);
      break;
    case "rng-companion":
      strikeOne(unit.atk * 0.9, "companion");
      strikeOne(unit.atk * 1.2, skill.name);
      break;
    case "brd-ballad": {
      c.allies = c.allies.map((a) => ({ ...a, atk: a.atk + 3 }));
      c.log.push(`${unit.name} plays a ballad. Allies +3 attack.`);
      break;
    }
    case "brd-dirge":
      strikeOne(unit.mag * 1.3 + unit.atk * 0.4, skill.name);
      break;
    case "guard-wall": {
      c.allies = c.allies.map((a) => ({ ...a, def: Math.round(a.def * 1.25 * 10) / 10 }));
      c.log.push(`${unit.name} forms a shield wall (+25% defense).`);
      break;
    }
    case "guard-hold": {
      unit.def += 12;
      c.allies = c.allies.map((a) => (a.id === unit.id ? { ...a, def: unit.def } : a));
      c.log.push(`${unit.name} holds the gate (+12 defense).`);
      break;
    }
    case "troll-ram": {
      const siege = loc?.kind === "castle" || loc?.kind === "city" || loc?.kind === "fort";
      strikeOne(unit.atk * (siege ? 2.3 : 1.6), skill.name);
      break;
    }
    case "troll-boulder": {
      for (const foe of living(c.enemies)) {
        const hit = resolveStrike(rng, unit.atk * 0.5, foe.def, unit.spd, foe.spd);
        rng = hit.state;
        if (!hit.missed) {
          c.enemies = applyHit(c.enemies, foe.id, hit.dmg);
          c.log.push(`Boulder hits ${foe.name} for ${hit.dmg}.`);
        }
      }
      break;
    }
    case "gob-pile":
      strikeOne(unit.atk * 0.7, "pile");
      strikeOne(unit.atk * 0.7, skill.name);
      break;
    case "red-tide":
    case "elf-rain": {
      for (const foe of living(c.enemies)) {
        const hit = resolveStrike(rng, unit.atk * (skillId === "elf-rain" ? 0.65 : 0.4), foe.def, unit.spd, foe.spd);
        rng = hit.state;
        if (!hit.missed) {
          c.enemies = applyHit(c.enemies, foe.id, hit.dmg);
          c.log.push(`${skill.name} hits ${foe.name} for ${hit.dmg}.`);
        }
      }
      break;
    }
    case "dwf-hold": {
      c.allies = c.allies.map((a) => ({ ...a, def: Math.round(a.def * 1.2 * 10) / 10 }));
      c.log.push(`${unit.name} holds fast (+20% defense).`);
      break;
    }
    case "elf-ward": {
      c.allies = c.allies.map((a) => ({ ...a, def: a.def + 8 + unit.mag * 0.4 }));
      c.log.push(`${unit.name} sings a ward. The line hardens.`);
      break;
    }
    case "elf-hymn": {
      if (!hero) break;
      const heal = Math.round(10 + unit.mag * 0.5);
      hero.hp = Math.min(hero.maxHp, hero.hp + heal);
      c.log.push(`${unit.name} hymns ${hero.name} for ${heal}.`);
      break;
    }
    case "elf-star":
      strikeOne(unit.atk * 2.1, skill.name);
      break;
    case "wyrm-fire":
    case "drake-cinder":
    case "tyrant-ash": {
      const amt = skillId === "tyrant-ash" ? unit.mag * 1.1 : skillId === "wyrm-fire" ? unit.atk * 0.8 + unit.mag * 0.4 : unit.atk * 0.45;
      for (const foe of living(c.enemies)) {
        const hit = resolveStrike(rng, amt, foe.def, unit.spd, foe.spd);
        rng = hit.state;
        if (!hit.missed) {
          c.enemies = applyHit(c.enemies, foe.id, hit.dmg);
          c.log.push(`${skill.name} hits ${foe.name} for ${hit.dmg}.`);
        }
      }
      break;
    }
    case "wyrm-wing": {
      c.enemies = c.enemies.map((e) => ({ ...e, spd: Math.max(1, e.spd - 4) }));
      c.log.push(`${unit.name} beats the air. Foes lose 4 speed.`);
      break;
    }
    case "tyrant-roar": {
      c.allies = c.allies.map((a) => ({ ...a, atk: a.atk + 6 }));
      c.log.push(`${unit.name} roars. The host +6 attack.`);
      break;
    }
    default:
      if (skill.kind === "damage") strikeOne(unit.atk * 1.45, skill.name);
      else if (skill.kind === "heal" && hero) {
        const heal = Math.round(8 + unit.mag * 0.4);
        hero.hp = Math.min(hero.maxHp, hero.hp + heal);
        c.log.push(`${unit.name} mends ${hero.name} for ${heal}.`);
      } else if (skill.kind === "buff") {
        unit.def += 6;
        c.allies = c.allies.map((a) => (a.id === unit.id ? { ...a, def: unit.def } : a));
        c.log.push(`${unit.name} works ${skill.name} (+6 defense).`);
      } else c.log.push("The craft is unknown.");
  }
  return finishIfDone({ ...s, rng }, c);
}

function pickTarget(rng: number, list: Combatant[]): { state: number; target: Combatant | null } {
  const live = living(list);
  if (!live.length) return { state: rng, target: null };
  const weights = live.map((u) => {
    const w = Math.max(0.35, u.def);
    return u.id === "hero" ? w * 0.3 : w;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  const roll = nextRng(rng);
  let acc = 0;
  const mark = roll.value * total;
  for (let i = 0; i < live.length; i++) {
    acc += weights[i]!;
    if (mark <= acc) return { state: roll.state, target: live[i]! };
  }
  return { state: roll.state, target: live[live.length - 1]! };
}

export type CombatAction =
  | { type: "attack" }
  | { type: "defend" }
  | { type: "skill"; skillId: string }
  | { type: "unitSkill"; soldierType: SoldierType; skillId: string }
  | { type: "flee" };

export function resolvePlayerAction(s: GameState, action: CombatAction): GameState {
  if (!s.combat || s.combat.result || s.combat.turn !== "player") return s;
  let rng = s.rng;
  const c: CombatState = {
    ...s.combat,
    allies: s.combat.allies.map((a) => ({ ...a })),
    enemies: s.combat.enemies.map((e) => ({ ...e })),
    log: [...s.combat.log],
  };
  const hero = c.allies.find((a) => a.id === "hero");
  if (!hero || hero.hp <= 0) return finishIfDone({ ...s, rng }, c);

  if (action.type === "unitSkill") {
    const next = applyUnitSkill({ ...s, rng }, c, action.soldierType, action.skillId);
    if (!next.combat) return next;
    if (next.combat.result) return next;
    return { ...next, combat: { ...next.combat, turn: "player" } };
  }

  if (action.type === "flee") {
    const ch = chance(rng, 0.45 + hero.spd / 80);
    rng = ch.state;
    if (ch.hit) {
      c.result = "fled";
      c.log.push("You break from the field. Pride stays behind.");
      return { ...s, rng, combat: c };
    }
    c.log.push("The way is shut. You are forced to stand.");
  } else if (action.type === "defend") {
    c.defending = true;
    c.log.push(`${hero.name} sets a guard (+25% defense).`);
  } else if (action.type === "skill") {
    const def = CLASS_BY_ID[s.hero!.classId].skills.find((x) => x.id === action.skillId);
    const rank = s.hero!.skills[action.skillId] ?? 0;
    if (!def || !rank || def.passive) {
      c.log.push("Nothing answers.");
    } else {
      const cost = (def.mpCost ?? 4) + rank - 1;
      if (hero.mp < cost) {
        c.log.push("The well is dry.");
      } else {
        hero.mp -= cost;
        const parsed = parseActive(def.effect, hero.atk, hero.mag);
        const base = (parsed ?? hero.mag * 1.1) * (1 + (rank - 1) * 0.12);
        const t = pickTarget(rng, c.enemies);
        rng = t.state;
        if (!t.target) {
          c.log.push("No foe remains.");
        } else {
          const hit = resolveStrike(rng, base, t.target.def, hero.spd, t.target.spd);
          rng = hit.state;
          if (hit.missed) {
            c.log.push(`${hero.name}'s ${def.name} misses ${t.target.name}.`);
          } else {
            c.enemies = applyHit(c.enemies, t.target.id, hit.dmg);
            c.log.push(`${hero.name} works ${def.name} on ${t.target.name} for ${hit.dmg}.`);
          }
        }
      }
    }
  } else {
    const t = pickTarget(rng, c.enemies);
    rng = t.state;
    if (!t.target) {
      c.log.push("No foe remains.");
    } else {
      const hit = resolveStrike(rng, hero.atk, t.target.def, hero.spd, t.target.spd);
      rng = hit.state;
      if (hit.missed) {
        c.log.push(`${hero.name} misses ${t.target.name}.`);
      } else {
        c.enemies = applyHit(c.enemies, t.target.id, hit.dmg);
        c.log.push(`${hero.name} strikes ${t.target.name} for ${hit.dmg}.`);
      }
    }
  }

  c.turn = "enemy";
  return resolveEnemyTurn({ ...s, rng }, c);
}

function resolveEnemyTurn(s: GameState, c: CombatState): GameState {
  let rng = s.rng;
  if (living(c.enemies).length === 0) return finishIfDone({ ...s, rng }, c);

  for (const unit of living(c.allies).filter((a) => a.id !== "hero")) {
    if (living(c.enemies).length === 0) break;
    const t = pickTarget(rng, c.enemies);
    rng = t.state;
    if (!t.target) break;
    let atk = unit.atk;
    const loc = c.locationId ? locationOf(c.locationId) : undefined;
    if (unit.soldierType === "engineer" && (loc?.kind === "castle" || loc?.kind === "city" || loc?.kind === "fort")) atk *= 1.25;
    if (unit.soldierType === "ranger" && (loc?.kind === "cave" || loc?.kind === "region")) atk *= 1.2;
    if (unit.soldierType === "assassin") atk *= 1.15;
    if (unit.soldierType === "wizard") atk = unit.atk + unit.mag * 0.6;
    if (unit.soldierType === "bard") atk *= 1.05;
    const hit = resolveStrike(rng, atk, t.target.def, unit.spd, t.target.spd);
    rng = hit.state;
    if (hit.missed) {
      c.log.push(`${unit.name} misses ${t.target.name}.`);
    } else {
      c.enemies = applyHit(c.enemies, t.target.id, hit.dmg);
      c.log.push(`${unit.name} hits ${t.target.name} for ${hit.dmg}.`);
    }
  }

  if (living(c.enemies).length === 0) return finishIfDone({ ...s, rng }, c);

  const paladin = living(c.allies).find((a) => a.soldierType === "paladin");
  if (paladin && paladin.hp > 0) {
    const heal = Math.round(4 + paladin.mag * 0.15);
    c.allies = c.allies.map((a) =>
      a.id === "hero" ? { ...a, hp: Math.min(a.maxHp, a.hp + heal) } : a,
    );
    c.log.push(`${paladin.name} knits a wound (+${heal}).`);
  }

  const defMul = c.defending ? 1.25 : 1;
  for (const foe of living(c.enemies)) {
    if (living(c.allies).length === 0) break;
    const t = pickTarget(rng, c.allies);
    rng = t.state;
    if (!t.target) break;
    const hit = resolveStrike(rng, foe.atk + (foe.isBoss ? foe.mag * 0.3 : 0), t.target.def * defMul, foe.spd, t.target.spd);
    rng = hit.state;
    if (hit.missed) {
      c.log.push(`${foe.name} misses ${t.target.name}.`);
    } else {
      c.allies = applyHit(c.allies, t.target.id, hit.dmg);
      if (/witch/i.test(foe.name)) {
        c.allies = c.allies.map((a) =>
          a.id === t.target!.id ? { ...a, atk: Math.max(1, a.atk - 2), def: Math.max(0, a.def - 3) } : a,
        );
        c.log.push(`${foe.name} hexes ${t.target.name}. Attack and armor dull.`);
      }
      c.log.push(`${foe.name} hits ${t.target.name} for ${hit.dmg}.`);
    }
  }

  c.defending = false;
  c.round += 1;
  c.turn = "player";
  const offers = rollUnitOffers(rng, c.allies);
  rng = offers.state;
  c.unitOffers = offers.offers;
  c.unitUsed = [];
  if (c.log.length > 80) c.log = c.log.slice(-80);
  const done = finishIfDone({ ...s, rng }, c);
  if (!done.combat || done.combat.result || !s.autoUnitSkills) return done;
  return fireAutoUnitSkills(done, done.combat);
}

function finishIfDone(s: GameState, c: CombatState): GameState {
  let rng = s.rng;
  const hero = c.allies.find((a) => a.id === "hero");
  if (hero && hero.hp <= 0) {
    c.result = "defeat";
    c.log.push("You fall. The field does not.");
    return { ...s, rng, combat: c };
  }
  if (living(c.enemies).length === 0 && !c.result) {
    c.result = "victory";
    const quest = s.quests.find((q) => q.id === c.questId);
    const threat = quest?.threat ?? threatOf(s.day);
    const loot = [];
    const loc = c.locationId ? locationOf(c.locationId) : undefined;
    const namedKeep = loc?.kind === "castle" || loc?.kind === "city" || loc?.kind === "fort";
    const n = quest?.kind === "boss" || namedKeep ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const g = generateItem(rng, {
        classId: s.hero!.classId,
        threat,
        boss: quest?.kind === "boss" || c.enemies.some((e) => e.isBoss) || loc?.kind === "castle",
      });
      rng = g.state;
      loot.push(g.item);
    }
    const extra = chance(rng, 0.25 + (s.soldiers.scout + s.soldiers.rogue) * 0.01);
    rng = extra.state;
    if (extra.hit) {
      const g = generateItem(rng, { classId: s.hero!.classId, threat });
      rng = g.state;
      loot.push(g.item);
    }
    if (quest?.kind === "hunt") {
      const pet = generateItem(rng, { classId: s.hero!.classId, threat, slot: "pet" });
      rng = pet.state;
      loot.push(pet.item);
    }
    c.loot = loot;
    c.goldReward = quest?.rewardGold ?? c.goldReward ?? 8;
    if (s.hero?.spec === "thief") c.goldReward = Math.round((c.goldReward ?? 0) * 1.25);
    c.xpReward = quest?.rewardXp ?? c.xpReward ?? scaledXp(s, 20);
    c.standingReward = quest?.rewardStanding ?? c.standingReward ?? 2;
    c.extraReward = quest?.extra ?? c.extraReward;
    if (c.questId?.startsWith("coalition-")) {
      const slots: Item["slot"][] = ["weapon", "armor", "pet", "trinket"];
      const area = loc?.name ?? "the realm";
      const forced: Item[] = [];
      for (const slot of slots) {
        const g = generateItem(rng, {
          classId: s.hero!.classId,
          threat: Math.max(6, threat),
          boss: true,
          slot,
          rarity: "legendary",
          name: `${area} ${slot === "weapon" ? "Verdict" : slot === "armor" ? "Aegis" : slot === "pet" ? "Whelp" : "Signet"}`,
        });
        rng = g.state;
        forced.push(g.item);
      }
      c.loot = forced;
      c.xpReward = scaledXp(s, coalitionXp(s.coalitionSurvived ?? 0));
      c.log.push(`The host of ${area} breaks. Four named things, one for each craft, and a lesson written in blood.`);
    }
    c.log.push("The field is yours.");
  }
  return { ...s, rng, combat: c };
}

export function applyCombatResult(s: GameState): GameState {
  const c = s.combat;
  if (!c?.result || !s.hero) return { ...s, combat: null };
  const heroUnit = c.allies.find((a) => a.id === "hero");
  const quest = s.quests.find((q) => q.id === c.questId);
  let next: GameState = {
    ...s,
    hero: {
      ...s.hero,
      hp: Math.max(1, heroUnit?.hp ?? 1),
      mp: Math.max(0, heroUnit?.mp ?? 0),
      wounded: c.result === "defeat" ? Math.max(1, 2 - Math.floor((s.buildings.infirmary ?? 0) / 4)) : s.hero.wounded,
    },
    combat: null,
    quests: c.result === "victory" ? s.quests.filter((q) => q.id !== c.questId) : s.quests,
  };

  let saveLeft = (s.buildings.fieldHospital ?? 0) * 10;
  const saveP = (s.buildings.infirmary ?? 0) * 0.0009;
  const spare = (wouldDie: number) => {
    const saved = Math.min(wouldDie, saveLeft, Math.round(wouldDie * saveP));
    saveLeft -= saved;
    return wouldDie - saved;
  };
  const losses: Partial<Record<SoldierType, number>> = {};
  for (const u of c.allies) {
    if (!u.soldierType || !u.count) continue;
    const ratio = u.maxHp <= 0 ? 1 : u.hp / u.maxHp;
    const would = Math.floor(u.count * (1 - Math.max(0, ratio)) * (c.result === "defeat" ? 0.7 : 0.35));
    const dead = spare(would);
    if (dead > 0) losses[u.soldierType] = dead;
  }
  const soldiers = { ...next.soldiers };
  for (const [k, v] of Object.entries(losses) as [SoldierType, number][]) {
    soldiers[k] = Math.max(0, (soldiers[k] ?? 0) - v);
  }
  next = { ...next, soldiers };
  const fielded: Partial<Record<SoldierType, number>> = {};
  for (const u of c.allies) {
    if (u.soldierType && u.count) fielded[u.soldierType] = (fielded[u.soldierType] ?? 0) + u.count;
  }
  next = trainSurvivors(next, fielded, losses);

  let militiaDead = 0;
  let militiaFielded = 0;
  for (const u of c.allies) {
    if (!u.conscript || !u.count) continue;
    militiaFielded += u.count;
    const ratio = u.maxHp <= 0 ? 1 : u.hp / u.maxHp;
    militiaDead += spare(Math.floor(u.count * (1 - Math.max(0, ratio)) * (c.result === "defeat" ? 0.7 : 0.35)));
  }
  if (militiaFielded > 0) {
    const ident = id("lg", next.rng);
    next = {
      ...next,
      rng: ident.state,
      population: Math.max(5, next.population - militiaDead),
      log: [
        {
          id: ident.id,
          day: next.day,
          text:
            militiaDead > 0
              ? `${militiaDead} conscripted souls do not come home. The rest lay down the spears.`
              : "The conscripts lay down their spears and go back to the hearths.",
          tone: militiaDead > 0 ? "warn" : "neutral",
        } satisfies LogEntry,
        ...next.log,
      ].slice(0, 80),
    };
  }

  if (c.questId?.startsWith("highway-ambush") && c.result === "defeat") {
    const steal = 8 + Math.floor((quest?.threat ?? 1) * 2);
    next = {
      ...next,
      gold: Math.max(0, next.gold - steal),
      soldiers: {
        ...next.soldiers,
        trader: Math.max(0, next.soldiers.trader - 1),
      },
      standing: Math.max(0, next.standing - 4),
    };
  }

  if (c.result === "victory") {
    next.inventory = [...next.inventory, ...(c.loot ?? [])];
    const place = c.locationId ? locationOf(c.locationId) : undefined;
    if (place?.myth === "dragon" && c.questId?.startsWith("raze-") && next.hero) {
      const pieces = Math.min(4, 1 + Math.floor((s.sites?.[place.id]?.hoard ?? 3) / 3));
      let rng = next.rng;
      const hoard: Item[] = [];
      for (let i = 0; i < pieces; i++) {
        const g = generateItem(rng, {
          classId: next.hero.classId,
          threat: 8,
          boss: true,
          rarity: i === 0 ? "legendary" : "epic",
          name: i === 0 ? `${place.name} Hoard` : undefined,
        });
        rng = g.state;
        hoard.push(g.item);
      }
      next = {
        ...next,
        rng,
        inventory: [...next.inventory, ...hoard],
        log: [
          {
            id: `hoard-${next.day}-${place.id}`,
            day: next.day,
            text: `The hoard at ${place.name} yields ${hoard.map((i) => i.name).join(", ")}. The nest will not grow back.`,
            tone: "good" as const,
          },
          ...next.log,
        ].slice(0, 80),
      };
    }
    next.gold += c.goldReward ?? 0;
    next.standing = Math.max(0, Math.min(500, next.standing + (c.standingReward ?? 0)));
    next = grantXp(next, c.xpReward ?? 0);
    if (c.questId?.startsWith("coalition-")) {
      next = { ...next, coalitionSurvived: (next.coalitionSurvived ?? 0) + 1 };
    }
    let extraBits: string[] = [];
    if (quest?.spoils) {
      const resources = { ...next.resources };
      for (const [r, amt] of Object.entries(quest.spoils) as [Resource, number | undefined][]) {
        if (!amt) continue;
        resources[r] = (resources[r] ?? 0) + amt;
        extraBits.push(`${amt} ${r}`);
      }
      next = { ...next, resources };
    }
    if (quest?.kind === "recruit") {
      const pool: SoldierType[] = ["guard", "archer", "scout", "ranger"];
      const p = pick(next.rng, pool);
      next = { ...next, rng: p.state };
      const n = 1 + Math.floor((quest.threat ?? 1) / 4);
      next = { ...next, soldiers: { ...next.soldiers, [p.item]: next.soldiers[p.item] + n } };
      extraBits.push(`${n} ${p.item}${n > 1 ? "s" : ""} take the oath`);
    }
    if (quest?.kind === "hunt") {
      const n = 1 + Math.floor((quest.threat ?? 1) / 5);
      next = {
        ...next,
        animals: (next.animals ?? 0) + n,
        resources: { ...next.resources, hide: next.resources.hide + 3 + (quest.threat ?? 0) },
      };
      extraBits.push(`${n} beasts and hides`);
    }
    if (quest?.kind === "gather") {
      const r = pick(next.rng, RESOURCES);
      next = { ...next, rng: r.state };
      const amt = 8 + (quest.threat ?? 0) * 2;
      const key = r.item as Resource;
      next = { ...next, resources: { ...next.resources, [key]: next.resources[key] + amt } };
      extraBits.push(`${amt} ${key}`);
    }
    if (quest?.kind === "diplomacy") {
      next = { ...next, standing: Math.min(500, next.standing + 4) };
      extraBits.push("a courteous rumor");
    }
    const extra = extraBits.length ? ` Also: ${extraBits.join(", ")}.` : "";
    const ident = id("lg", next.rng);
    next = { ...next, rng: ident.state };
    const entry: LogEntry = {
      id: ident.id,
      day: next.day,
      text: `Victory at ${c.title}. ${c.loot?.map((i) => i.name).join(", ") || "No named steel."}${extra}`,
      tone: "good",
    };
    next.log = [entry, ...next.log].slice(0, 80);
  } else if (c.result === "defeat") {
    next.standing = Math.max(0, next.standing - 8);
    const deadId = id("lgd", next.rng);
    next = { ...next, rng: deadId.state };
    const entry: LogEntry = { id: deadId.id, day: next.day, text: `Defeat. ${c.title} remains unfinished.`, tone: "bad" };
    next.log = [entry, ...next.log].slice(0, 80);
    if (c.questId === "defense" || c.questId?.startsWith("defense-") || c.questId?.startsWith("coalition-") || c.questId?.startsWith("worldraid-") || c.questId?.startsWith("dragon-")) {
      const steal = Math.min(next.gold, 22 + threatOf(next.day) * 6);
      next.gold = Math.max(0, next.gold - steal);
      next.population = Math.max(5, Math.floor(next.population * 0.85));
      next.resources = { ...next.resources, food: Math.floor(next.resources.food * 0.7) };
      const sacked = sackFallenKeep(next);
      next = sacked.state;
      const wreck = sacked.lost.length ? ` Works fall: ${sacked.lost.join(", ")}.` : "";
      next.log = [
        {
          id: `lg-${next.day}-sack`,
          day: next.day,
          text: `The keep falls. They take ${steal.toFixed(0)}g and grain.${wreck}`,
          tone: "bad",
        } satisfies LogEntry,
        ...next.log,
      ].slice(0, 80);
    }
    if (c.questId?.startsWith("dragon-")) {
      const steal = Math.min(next.gold, 40 + threatOf(next.day) * 8);
      next.gold = Math.max(0, next.gold - steal);
      next.population = Math.max(5, Math.floor(next.population * 0.8));
      next.resources = {
        ...next.resources,
        food: Math.floor(next.resources.food * 0.6),
        wood: Math.max(0, Math.floor(next.resources.wood * 0.7)),
      };
      next.animals = Math.max(0, (next.animals ?? 0) - 2);
      next.log = [
        {
          id: `lg-${next.day}-wyrm`,
          day: next.day,
          text: `The wyrm feeds. ${steal.toFixed(0)}g, grain, timber, and two beasts from the fold.`,
          tone: "bad",
        } satisfies LogEntry,
        ...next.log,
      ].slice(0, 80);
    }
  } else {
    next.standing = Math.max(0, next.standing - 3);
    const entry: LogEntry = { id: `lg-${next.day}-f`, day: next.day, text: "You fled the field.", tone: "warn" };
    next.log = [entry, ...next.log].slice(0, 80);
  }
  next = settleFight(next, c.result, c.enemies.some((e) => e.id === "rival"));
  const named = describeRoster(losses);
  if (named) {
    const fall = id("fall", next.rng);
    next = {
      ...next,
      rng: fall.state,
      log: [
        {
          id: fall.id,
          day: next.day,
          text: `${named} did not come back from ${c.title}.`,
          tone: "bad",
        } satisfies LogEntry,
        ...next.log,
      ].slice(0, 80),
    };
  }
  return clampPatrol(next);
}

export function grantXp(s: GameState, amount: number): GameState {
  if (!s.hero) return s;
  let xp = s.hero.xp + amount;
  let level = s.hero.level;
  const leveled = { from: s.hero.level };
  while (level < 100 && xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level += 1;
  }
  const stats = heroStats({ ...s, hero: { ...s.hero, level } });
  return {
    ...s,
    hero: {
      ...s.hero,
      xp,
      level,
      hp: level > leveled.from ? stats.hp : s.hero.hp,
      mp: level > leveled.from ? stats.mp : s.hero.mp,
    },
  };
}

export function autoResolve(s: GameState): GameState {
  let cur = s;
  let guard = 0;
  while (cur.combat && !cur.combat.result && guard < 240) {
    cur = resolvePlayerAction(cur, { type: "attack" });
    guard += 1;
  }
  return cur;
}
