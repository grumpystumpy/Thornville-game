import { create } from "zustand";
import { applyCombatResult, autoResolve, resolvePlayerAction, startCombat, type CombatAction } from "./combat";
import { availableBoons, BOON_BY_ID, boonSlots } from "./data/boons";
import { CLASS_BY_ID } from "./data/classes";
import { BUILDINGS } from "./data/buildings";
import { seedCountryStates, seedRelations } from "./data/countries";
import { EMPTY_SOLDIERS, PLAYER_SOLDIERS, SOLDIER_BY_ID } from "./data/soldiers";
import { subclassesOf, subracesOf } from "./data/lineage";
import { raceAllows, startingLevy } from "./data/races";
import { WORLD_BY_ID } from "./data/world";
import {
  canUpgradeN,
  clampLabor,
  clampPatrol,
  describeRoster,
  evenLabor,
  heroStats,
  laborMax,
  onHand,
  popCap,
  raidSoldierCap,
  recruitCost,
  soldierCap,
  soldierCount,
  spendGold,
  unitRank,
  unitUpgradeCost,
  upgradeCostN,
} from "./formulas";
import { generateItem, generatePrices, generateQuests, startingGear } from "./generators";
import { clearMyth, placeLive } from "./myths";
import { cleanseItem, ensureRival, identifyItem, openGates, resolveChoice, withholdLevy } from "./hardship";
import { applyRaidOutcome, autoColumn, canRaid, evenArmyColumn, raidQuest, siteOf } from "./raid";
import { armySoldierCap, sendArmy, travelDays } from "./armies";
import { workRoad as applyRoadWork } from "./hex";
import { runCityManager } from "./cityManager";
import {
  countryBroker,
  countryOfferTrade,
  countryOfferTreaty,
  countryTradeBuy,
  countryTradeSell,
  countryTribute,
  ensureCountries,
} from "./countries";
import {
  stewardAskPeace,
  stewardBreak,
  stewardBuy,
  stewardGift,
  stewardOath,
  stewardOfferTrade,
  stewardSell,
  stewardOf,
} from "./stewards";
import {
  autosave,
  captureLive,
  capturePlay,
  loadAnySave,
  loadAnySaveAsync,
  loadAutosave,
  loadAutosaveAsync,
  loadSlotAsync,
  saveSlot,
  snapshot,
} from "./save";
import { blankResources, endDay, resumeDefenses } from "./tick";
import type { BuildingId, CountryId, GameState, HeroClass, LogEntry, PlayTab, RaceId, Resource, SoldierType } from "./types";
import { MAX_UNIT_RANK, SAVE_VERSION } from "./types";

function seedFrom(): number {
  return (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
}

export function createFresh(tutorial: boolean): GameState {
  const seed = seedFrom() || 1;
  const prices = generatePrices(seed, "clear");
  return {
    version: SAVE_VERSION,
    seed,
    rng: prices.state,
    day: 1,
    screen: "create",
    tab: "settlement",
    tutorial,
    tutorialStep: 0,
    weather: "clear",
    standing: 100,
    gold: 7500,
    silver: 500,
    copper: 2000,
    resources: blankResources(),
    prices: prices.prices,
    labor: { food: 12, wood: 8, stone: 4, herbs: 2, ore: 2, iron: 1, hide: 1 },
    population: 30,
    animals: 4,
    buildings: Object.fromEntries(
      BUILDINGS.map((b) => [b.id, b.id === "mote" || b.id === "castle" ? 0 : 1]),
    ) as GameState["buildings"],
    soldiers: { ...EMPTY_SOLDIERS, guard: 4, archer: 2 },
    hero: null,
    inventory: [],
    quests: [],
    combat: null,
    event: null,
    log: [
      {
        id: "start",
        day: 1,
        text: "Every common work stands at one — no moat, no castle. Five crowns already quarrel. 7500 gold. The rest is weather and will.",
        tone: "neutral",
      },
    ],
    sites: {},
    gameOver: undefined,
    autoUnitSkills: false,
    autoDeploy: false,
    autoEvenArmy: false,
    autoDefense: false,
    autoLabor: false,
    cityManager: false,
    columnShare: {},
    countries: seedCountryStates(),
    relations: seedRelations(),
    armies: [],
    patrolGuards: 2,
    race: "human",
    coalitionSurvived: 0,
    weatherStreak: 0,
    plague: 0,
    gatesClosed: false,
    merc: null,
    mercTurn: 0,
    rival: null,
    unitRanks: {},
    unitVeterans: {},
    drakeDays: 0,
    roosts: [],
    dragonsExtinct: false,
    roads: {},
  };
}

interface GameStore extends GameState {
  hydrate: () => void;
  newGame: (tutorial: boolean) => void;
  toTitle: () => void;
  createHero: (name: string, classId: HeroClass, race?: RaceId) => void;
  setTab: (tab: PlayTab) => void;
  setTutorial: (on: boolean) => void;
  nextTutorial: () => void;
  dismissEvent: () => void;
  chooseEvent: (id: string) => void;
  identifyItem: (id: string) => void;
  cleanseItem: (id: string) => void;
  openGates: () => void;
  upgradeBuilding: (id: BuildingId, n?: number) => void;
  setLabor: (r: Resource, n: number) => void;
  setAutoLabor: (on: boolean) => void;
  setCityManager: (on: boolean) => void;
  setPatrol: (n: number) => void;
  recruit: (type: SoldierType, n?: number) => void;
  upgradeUnit: (type: SoldierType, stat: "hp" | "atk" | "def") => void;
  bargainLair: (id: string) => void;
  razeLair: (id: string) => void;
  hireLair: (id: string) => void;
  buyResource: (r: Resource, amount: number) => void;
  sellResource: (r: Resource, amount: number) => void;
  sellItem: (id: string) => void;
  equipItem: (id: string) => void;
  autoEquip: () => void;
  sellUnworn: () => void;
  unlockSkill: (id: string) => void;
  chooseSpec: (id: string) => void;
  chooseSubclass: (id: string) => void;
  chooseSubrace: (id: string) => void;
  chooseBoon: (id: string) => void;
  setAutoUnitSkills: (on: boolean) => void;
  setAutoDeploy: (on: boolean) => void;
  setAutoEvenArmy: (on: boolean) => void;
  setAutoDefense: (on: boolean) => void;
  joinDemonLeague: (locationId: string) => void;
  setColumnShare: (type: SoldierType, pct: number) => void;
  evenColumnShares: () => void;
  convertUp: () => void;
  beginQuest: (questId: string, taken: Partial<Record<SoldierType, number>>) => void;
  runErrands: () => void;
  raidLocation: (locationId: string, taken: Partial<Record<SoldierType, number>>) => void;
  sendArmy: (locationId: string, taken: Partial<Record<SoldierType, number>>) => void;
  countryTribute: (id: CountryId) => void;
  countryTradePact: (id: CountryId) => void;
  countryTreaty: (id: CountryId) => void;
  countryBroker: (a: CountryId, b: CountryId) => void;
  countryBuy: (id: CountryId, r: Resource, amount: number) => void;
  countrySell: (id: CountryId, r: Resource, amount: number) => void;
  stewardGift: (locationId: string) => void;
  stewardTrade: (locationId: string) => void;
  stewardOath: (locationId: string) => void;
  stewardPeace: (locationId: string) => void;
  stewardBreak: (locationId: string) => void;
  stewardBuy: (locationId: string, r: Resource, amount: number) => void;
  stewardSell: (locationId: string, r: Resource, amount: number) => void;
  workRoad: (linkId: string, act: "expand" | "improve") => void;
  combatAct: (action: CombatAction) => void;
  combatAuto: () => void;
  finishCombat: () => void;
  restDay: () => void;
  saveTo: (n: number) => Promise<boolean>;
  loadFrom: (n: number) => Promise<boolean>;
  loadAuto: () => Promise<boolean>;
  applyState: (s: GameState) => void;
}

function persist(s: GameState): boolean {
  try {
    if (s.hero) capturePlay(s);
    else captureLive(s);
    return autosave(snapshot(s));
  } catch (err) {
    console.error(err);
    return false;
  }
}

function flag(key: string, on: boolean) {
  try {
    if (typeof sessionStorage === "undefined") return;
    if (on) sessionStorage.setItem(key, "1");
    else sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function hasFlag(key: string): boolean {
  try {
    return typeof sessionStorage !== "undefined" && sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function markPlaying(on: boolean) {
  flag("thornvale.playing", on);
  if (on) {
    flag("thornvale.wantTitle", false);
    flag("thornvale.creating", false);
  }
}

function bumpLive() {
  /* kept so load/new game paths stay distinct from stale async reads */
}

function pickResume(): GameState | null {
  return loadAnySave() ?? loadAutosave();
}

function playSlice(loaded: GameState, screen: GameState["screen"]): Partial<GameStore> {
  const snap = snapshot(loaded);
  return {
    ...snap,
    screen,
    gameOver: loaded.gameOver,
    event: loaded.event ?? null,
    combat: loaded.combat ?? null,
    sites: loaded.sites ?? {},
    autoUnitSkills: !!loaded.autoUnitSkills,
    autoDeploy: !!loaded.autoDeploy,
    autoEvenArmy: !!loaded.autoEvenArmy,
    autoDefense: !!loaded.autoDefense,
    autoLabor: !!loaded.autoLabor,
    cityManager: !!loaded.cityManager,
    columnShare: loaded.columnShare ?? {},
    countries: loaded.countries,
    relations: loaded.relations,
    armies: loaded.armies ?? [],
    patrolGuards: loaded.patrolGuards ?? 0,
    race: loaded.race ?? "human",
    coalitionSurvived: loaded.coalitionSurvived ?? 0,
  };
}

export const useGame = create<GameStore>((set, get) => ({
  ...createFresh(true),
  screen: "title",
  gameOver: undefined,

  hydrate: () => {
    try {
      const cur = get();
      if (cur.screen === "play" && cur.hero) {
        markPlaying(true);
        persist(cur);
        return;
      }
      if (cur.screen === "create") {
        flag("thornvale.creating", true);
        captureLive(cur);
        return;
      }
      const resume = pickResume();
      if (resume?.hero) {
        markPlaying(true);
        set(playSlice(resume, "play"));
        persist(resume);
        return;
      }
      void loadAnySaveAsync()
        .then((auto) => {
          if (!auto?.hero) return;
          const now = get();
          if (now.screen === "play" && now.hero) return;
          if (now.screen === "create") return;
          markPlaying(true);
          set(playSlice(auto, "play"));
          persist(auto);
        })
        .catch((err) => console.error(err));
    } catch (err) {
      console.error(err);
      markPlaying(false);
      set({ screen: "title", combat: null, event: null });
    }
  },

  newGame: (tutorial) => {
    bumpLive();
    markPlaying(false);
    flag("thornvale.wantTitle", false);
    flag("thornvale.creating", true);
    const next = { ...snapshot(createFresh(tutorial)), screen: "create" as const, gameOver: undefined, combat: null, event: null };
    captureLive(next);
    set(next);
  },

  toTitle: () => {
    const s = get();
    persist(s);
    markPlaying(false);
    flag("thornvale.creating", false);
    flag("thornvale.wantTitle", true);
    set({ screen: "title" });
  },

  createHero: (name, classId, race = "human") => {
    const s = get();
    const cls = CLASS_BY_ID[classId];
    const gear = startingGear(classId, s.rng);
    const levy = startingLevy(race);
    const hero = {
      name: name.trim() || "Warden",
      classId,
      level: 1,
      xp: 0,
      hp: cls.base.hp + (race === "troll" ? 10 : race === "dwarf" ? 8 : race === "orc" ? 4 : race === "goblin" ? -4 : race === "elf" ? -5 : 0),
      mp: cls.base.mp,
      wounded: 0,
      skills: {} as Record<string, number>,
      boons: [] as string[],
      weaponId: gear.items[0]?.id,
      armorId: gear.items[1]?.id,
      petId: gear.items[2]?.id,
    };
    hero.hp = Math.max(8, hero.hp);
    const withHero: GameState = ensureRival({
      ...s,
      rng: gear.state,
      hero,
      race,
      soldiers: { ...EMPTY_SOLDIERS, ...levy },
      patrolGuards: Math.min(2, levy.guard ?? 0),
      inventory: gear.items,
      screen: "play",
      log: [
        {
          id: "oath",
          day: 1,
          text: `${hero.name} takes the palisade for the ${race} hamlet of Thornvale.`,
          tone: "good",
        },
        ...s.log,
      ],
    });
    const q = generateQuests(withHero);
    const next = { ...withHero, rng: q.state, quests: q.quests };
    bumpLive();
    markPlaying(true);
    set(next);
    persist(next);
  },

  setTab: (tab) => set({ tab }),
  setTutorial: (on) => set({ tutorial: on, tutorialStep: on ? 0 : 99 }),
  nextTutorial: () => set({ tutorialStep: get().tutorialStep + 1, tutorial: get().tutorialStep + 1 < 7 }),
  dismissEvent: () => {
    const s = get();
    if (s.event?.pending && s.event.choices?.length) {
      const fallback = s.event.choices[s.event.choices.length - 1]!.id;
      const next = resolveChoice(s, fallback);
      set(next);
      persist(next);
      return;
    }
    set({ event: null });
  },

  chooseEvent: (id) => {
    const next = resolveChoice(get(), id);
    set(next);
    persist(next);
  },

  identifyItem: (id) => {
    const next = identifyItem(get(), id);
    set(next);
    persist(next);
  },

  cleanseItem: (id) => {
    const next = cleanseItem(get(), id);
    set(next);
    persist(next);
  },

  openGates: () => {
    const next = openGates(get());
    set(next);
    persist(next);
  },

  upgradeBuilding: (id, n = 1) => {
    let cur: GameState = get();
    const steps = Math.max(1, Math.floor(n));
    if (!canUpgradeN(cur, id, 1)) return;
    for (let i = 0; i < steps; i++) {
      if (!canUpgradeN(cur, id, 1)) break;
      const cost = upgradeCostN(id, cur.buildings[id], 1, cur.race);
      const spent = spendGold(cur, cost.gold);
      if (!spent) break;
      cur = {
        ...spent,
        resources: {
          ...spent.resources,
          wood: spent.resources.wood - cost.wood,
          stone: spent.resources.stone - cost.stone,
        },
        buildings: { ...spent.buildings, [id]: spent.buildings[id] + 1 },
      };
    }
    set(cur);
    persist(cur);
  },

  setLabor: (r, n) => {
    const s = get();
    if (s.autoLabor) return;
    const max = laborMax(s, r);
    const labor = { ...s.labor, [r]: Math.max(0, Math.min(max, Math.floor(n))) };
    const next = clampLabor({ ...s, labor });
    set(next);
  },

  setAutoLabor: (on) => {
    const s = get();
    const next = on ? evenLabor({ ...s, autoLabor: true }) : { ...s, autoLabor: false };
    set(next);
    persist(next);
  },

  setCityManager: (on) => {
    const s = get();
    let next: GameState = { ...s, cityManager: on };
    if (on) {
      const ran = runCityManager(next);
      next = ran.state;
    }
    set(next);
    persist(next);
  },

  setPatrol: (n) => {
    const s = get();
    const cap = s.soldiers.guard ?? 0;
    const next: GameState = { ...s, patrolGuards: Math.max(0, Math.min(cap, Math.round(n))) };
    set(next);
    persist(next);
  },

  recruit: (type, n = 1) => {
    const s = get();
    if (SOLDIER_BY_ID[type]?.enemyOnly) return;
    if (!raceAllows(s.race, type)) return;
    if (s.buildings.barracks < 1 && s.buildings.recruitmentCenter < 1 && type !== "guard") return;
    const cost = recruitCost(s, type) * n;
    if (soldierCount(s) + n > soldierCap(s)) return;
    const spent = spendGold(s, cost);
    if (!spent) return;
    const next: GameState = { ...spent, soldiers: { ...spent.soldiers, [type]: spent.soldiers[type] + n } };
    set(next);
    persist(next);
  },

  upgradeUnit: (type, stat) => {
    const s = get();
    const def = SOLDIER_BY_ID[type];
    if (!def?.combat || def.enemyOnly) return;
    if (!raceAllows(s.race, type)) return;
    const ranks = unitRank(s, type);
    if (ranks[stat] >= MAX_UNIT_RANK) return;
    const spent = spendGold(s, unitUpgradeCost(s, type, stat));
    if (!spent) return;
    const prev = unitRank(spent, type);
    const next: GameState = {
      ...spent,
      unitRanks: {
        ...(spent.unitRanks ?? {}),
        [type]: { ...prev, [stat]: prev[stat] + 1 },
      },
    };
    set(next);
    persist(next);
  },

  bargainLair: (id) => {
    const s = get();
    const loc = WORLD_BY_ID[id];
    if (!loc || loc.myth !== "dragon" || loc.temper !== "passive" || !placeLive(s, loc)) return;
    const hoard = s.sites?.[id]?.hoard ?? 3;
    if (hoard < 1 || s.gold < 80) return;
    const spent = spendGold(s, 80);
    if (!spent || !spent.hero) return;
    const g = generateItem(spent.rng, { classId: spent.hero.classId, threat: 6, boss: true, rarity: "rare", name: `${loc.name} Shine` });
    const prev = spent.sites?.[id];
    const next: GameState = {
      ...spent,
      rng: g.state,
      inventory: [...spent.inventory, g.item],
      sites: {
        ...(spent.sites ?? {}),
        [id]: {
          ...(prev ?? { sackedUntil: 0, hostility: 0, lastRaidDay: 0 }),
          hoard: hoard - 1,
          dragons: prev?.dragons ?? 1,
        },
      },
    };
    set(next);
    persist(next);
  },

  razeLair: (id) => {
    const s = get();
    const loc = WORLD_BY_ID[id];
    if (!loc || loc.myth !== "dragon" || !placeLive(s, loc)) return;
    if (!s.hero || s.hero.wounded > 0 || s.combat) return;
    const quest = {
      ...raidQuest(s, loc),
      id: `raze-${loc.id}`,
      title: `Raze ${loc.name}`,
      kind: "boss" as const,
      desc: `Burn ${loc.name} to the stone. A raid only slows the clutch. This ends the nest.`,
    };
    const col = autoColumn(s, raidSoldierCap(s));
    const held = withholdLevy(s, col);
    const started = startCombat(held.state, quest, held.taken);
    const next: GameState = { ...held.state, rng: started.state, combat: started.combat };
    set(next);
    persist(next);
  },

  hireLair: (id) => {
    const s = get();
    const loc = WORLD_BY_ID[id];
    if (!loc || loc.myth !== "dragon" || loc.temper !== "passive" || !placeLive(s, loc)) return;
    if ((s.drakeDays ?? 0) > 0 || s.gold < 160) return;
    const spent = spendGold(s, 160);
    if (!spent) return;
    const next: GameState = { ...spent, drakeDays: 4 };
    set(next);
    persist(next);
  },

  buyResource: (r, amount) => {
    const s = get();
    if (s.buildings.constructionSupplier < 1) return;
    const gold = s.prices[r] * amount;
    const spent = spendGold(s, gold);
    if (!spent) return;
    const next: GameState = { ...spent, resources: { ...spent.resources, [r]: spent.resources[r] + amount } };
    set(next);
    persist(next);
  },

  sellResource: (r, amount) => {
    const s = get();
    if (s.buildings.market < 1) return;
    if (s.resources[r] < amount) return;
    const gold = s.prices[r] * amount * 0.7;
    const next: GameState = {
      ...s,
      gold: s.gold + gold,
      resources: { ...s.resources, [r]: s.resources[r] - amount },
    };
    set(next);
    persist(next);
  },

  sellItem: (id) => {
    const s = get();
    const item = s.inventory.find((i) => i.id === id);
    if (!item) return;
    const equipped = s.hero && [s.hero.weaponId, s.hero.armorId, s.hero.petId, s.hero.trinketId].includes(id);
    if (equipped) return;
    const gold = Math.max(1, item.valueCopper / 1000);
    const next: GameState = {
      ...s,
      gold: s.gold + Math.max(0.5, gold),
      inventory: s.inventory.filter((i) => i.id !== id),
    };
    set(next);
    persist(next);
  },

  equipItem: (id) => {
    const s = get();
    if (!s.hero) return;
    const item = s.inventory.find((i) => i.id === id);
    if (!item) return;
    if (item.classReq !== "any" && item.classReq !== s.hero.classId) return;
    const slotKey =
      item.slot === "weapon" ? "weaponId" : item.slot === "armor" ? "armorId" : item.slot === "pet" ? "petId" : "trinketId";
    const next: GameState = { ...s, hero: { ...s.hero, [slotKey]: id } };
    const stats = heroStats(next);
    next.hero = { ...next.hero!, hp: Math.min(next.hero!.hp, stats.hp), mp: Math.min(next.hero!.mp, stats.mp) };
    set(next);
    persist(next);
  },

  autoEquip: () => {
    const s = get();
    if (!s.hero) return;
    const hero = { ...s.hero };
    const slots = ["weapon", "armor", "pet", "trinket"] as const;
    const key = { weapon: "weaponId", armor: "armorId", pet: "petId", trinket: "trinketId" } as const;
    const rank = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
    const power = (it: (typeof s.inventory)[number]) => {
      const st = it.stats;
      return (st.atk ?? 0) * 4 + (st.def ?? 0) * 4 + (st.mag ?? 0) * 3 + (st.spd ?? 0) * 3 + (st.hp ?? 0) + (st.mp ?? 0) * 0.5;
    };
    const better = (a: (typeof s.inventory)[number], b: (typeof s.inventory)[number]) => {
      const d = power(a) - power(b);
      if (d !== 0) return d > 0 ? a : b;
      const r = rank[a.rarity] - rank[b.rarity];
      if (r !== 0) return r > 0 ? a : b;
      return a.valueCopper >= b.valueCopper ? a : b;
    };
    let changed = false;
    for (const slot of slots) {
      const options = s.inventory.filter(
        (it) => it.slot === slot && !it.cursed && (it.classReq === "any" || it.classReq === hero.classId),
      );
      if (!options.length) continue;
      const best = options.reduce((a, b) => better(a, b));
      if (hero[key[slot]] === best.id) continue;
      const worn = s.inventory.find((i) => i.id === hero[key[slot]]);
      if (worn && !worn.cursed && (worn.classReq === "any" || worn.classReq === hero.classId) && better(worn, best) === worn) continue;
      hero[key[slot]] = best.id;
      changed = true;
    }
    if (!changed) return;
    const next: GameState = { ...s, hero };
    const stats = heroStats(next);
    next.hero = { ...next.hero!, hp: Math.min(next.hero!.hp, stats.hp), mp: Math.min(next.hero!.mp, stats.mp) };
    set(next);
    persist(next);
  },

  sellUnworn: () => {
    const s = get();
    const worn = new Set([s.hero?.weaponId, s.hero?.armorId, s.hero?.petId, s.hero?.trinketId].filter((id): id is string => !!id));
    const keep = s.inventory.filter((it) => worn.has(it.id));
    if (keep.length === s.inventory.length) return;
    let gold = s.gold;
    for (const item of s.inventory) {
      if (worn.has(item.id)) continue;
      gold += Math.max(0.5, Math.max(1, item.valueCopper / 1000));
    }
    const next: GameState = { ...s, gold, inventory: keep };
    set(next);
    persist(next);
  },

  unlockSkill: (id) => {
    const s = get();
    if (!s.hero) return;
    const def = CLASS_BY_ID[s.hero.classId].skills.find((x) => x.id === id);
    if (!def) return;
    const rank = s.hero.skills[id] ?? 0;
    if (rank >= def.maxRank) return;
    if (s.hero.level < def.reqLevel) return;
    const spent = Object.values(s.hero.skills).reduce((n, v) => n + v, 0);
    if (spent >= s.hero.level) return;
    const next: GameState = { ...s, hero: { ...s.hero, skills: { ...s.hero.skills, [id]: rank + 1 } } };
    set(next);
    persist(next);
  },

  chooseSpec: (id) => {
    const s = get();
    if (!s.hero || s.hero.level < 10 || s.hero.spec) return;
    const ok = CLASS_BY_ID[s.hero.classId].specializations.some((x) => x.id === id);
    if (!ok) return;
    const next: GameState = { ...s, hero: { ...s.hero, spec: id } };
    set(next);
    persist(next);
  },

  chooseSubclass: (id) => {
    const s = get();
    const hero = s.hero;
    if (!hero || hero.level < 10) return;
    const list = subclassesOf(s.race);
    if (!list.some((x) => x.id === id)) return;
    if (hero.subclass && list.some((x) => x.id === hero.subclass)) return;
    const next: GameState = { ...s, hero: { ...hero, subclass: id } };
    set(next);
    persist(next);
  },

  chooseSubrace: (id) => {
    const s = get();
    const hero = s.hero;
    if (!hero || hero.level < 10) return;
    const list = subracesOf(s.race);
    if (!list.some((x) => x.id === id)) return;
    if (hero.subrace && list.some((x) => x.id === hero.subrace)) return;
    const next: GameState = { ...s, hero: { ...hero, subrace: id } };
    set(next);
    persist(next);
  },

  chooseBoon: (id) => {
    const s = get();
    if (!s.hero) return;
    const taken = s.hero.boons ?? [];
    if (taken.length >= boonSlots(s.hero.level)) return;
    const pool = availableBoons(s.hero.classId, s.hero.level, taken);
    if (!pool.some((b) => b.id === id)) return;
    const next: GameState = { ...s, hero: { ...s.hero, boons: [...taken, id] } };
    const stats = heroStats(next);
    const gift = BOON_BY_ID[id];
    next.hero = {
      ...next.hero!,
      hp: Math.min(stats.hp, next.hero!.hp + (gift?.stats?.hp ?? 0)),
      mp: Math.min(stats.mp, next.hero!.mp + (gift?.stats?.mp ?? 0)),
    };
    set(next);
    persist(next);
  },

  setAutoUnitSkills: (on) => {
    const next: GameState = { ...get(), autoUnitSkills: on };
    set(next);
    persist(next);
  },

  setAutoDeploy: (on) => {
    const next: GameState = { ...get(), autoDeploy: on };
    set(next);
    persist(next);
  },

  setAutoEvenArmy: (on) => {
    const next: GameState = { ...get(), autoEvenArmy: on };
    set(next);
    persist(next);
  },

  setAutoDefense: (on) => {
    let next: GameState = { ...get(), autoDefense: on };
    if (on) next = resumeDefenses(next);
    set(next);
    persist(next);
  },

  joinDemonLeague: (locationId) => {
    const s = get();
    if ((s.hero?.level ?? 1) < 50) return;
    if (locationId === "veshaal" || siteOf(s, locationId).demonHeld) return;
    const loc = WORLD_BY_ID[locationId];
    if (!loc) return;
    const agent = stewardOf(s, loc);
    if (!agent || agent.mood === "foe") return;
    if ((s.demonLeague ?? []).includes(locationId)) return;
    const name = WORLD_BY_ID[locationId]?.name ?? "A neighbor";
    const next: GameState = {
      ...s,
      demonLeague: [...(s.demonLeague ?? []), locationId],
      log: [
        {
          id: `league-${s.day}-${locationId}`,
          day: s.day,
          text: `${name} will stand with Thornvale against Veshaal.`,
          tone: "good" as const,
        },
        ...s.log,
      ].slice(0, 80),
    };
    set(next);
    persist(next);
  },

  setColumnShare: (type, pct) => {
    const n = Math.max(0, Math.min(100, Math.round(pct)));
    const next: GameState = { ...get(), columnShare: { ...(get().columnShare ?? {}), [type]: n } };
    set(next);
    persist(next);
  },

  evenColumnShares: () => {
    const s = get();
    const types = PLAYER_SOLDIERS.filter((d) => (s.soldiers[d.id] ?? 0) > 0 && raceAllows(s.race, d.id));
    const share: Partial<Record<SoldierType, number>> = {};
    if (types.length) {
      const each = Math.floor(100 / types.length);
      const rem = 100 - each * types.length;
      types.forEach((d, i) => {
        share[d.id] = each + (i === 0 ? rem : 0);
      });
    }
    const next: GameState = { ...s, columnShare: share };
    set(next);
    persist(next);
  },

  convertUp: () => {
    const s = get();
    let { gold, silver, copper } = s;
    silver += Math.floor(copper / 100);
    copper = copper % 100;
    gold += Math.floor(silver / 100);
    silver = silver % 100;
    const next = { ...s, gold, silver, copper };
    set(next);
    persist(next);
  },

  beginQuest: (questId, taken) => {
    const s = get();
    if (!s.hero || s.hero.wounded > 0 || s.combat) return;
    const quest = s.quests.find((q) => q.id === questId);
    if (!quest) return;
    let col = taken;
    let used = Object.values(col).reduce((n, v) => n + (v ?? 0), 0);
    if (s.autoDeploy && used === 0) {
      col = autoColumn(s, raidSoldierCap(s));
      used = Object.values(col).reduce((n, v) => n + (v ?? 0), 0);
    }
    if (used > raidSoldierCap(s)) return;
    for (const [k, v] of Object.entries(col) as [SoldierType, number][]) {
      if (onHand(s, k) < (v ?? 0)) return;
    }
    const held = withholdLevy(s, col);
    col = held.taken;
    const started = startCombat(held.state, quest, col);
    const spent = started.combat.log.some((l) => l.includes("sellswords"));
    const next: GameState = { ...held.state, rng: started.state, combat: started.combat, mercTurn: spent ? 0 : held.state.mercTurn };
    set(next);
    persist(next);
  },

  runErrands: () => {
    let s: GameState = get();
    if (!s.hero || s.hero.wounded > 0) return;
    if (s.combat) {
      try {
        let open = s;
        if (!open.combat?.result) open = autoResolve(open);
        if (open.combat && !open.combat.result) {
          const allies = open.combat.allies.reduce((n, u) => n + Math.max(0, u.hp), 0);
          const foes = open.combat.enemies.reduce((n, u) => n + Math.max(0, u.hp), 0);
          open = { ...open, combat: { ...open.combat, result: allies >= foes ? "victory" : "defeat" } };
        }
        const stuck = open.combat;
        if (stuck?.result) {
          s = applyCombatResult(open);
          if (stuck.result !== "victory" && stuck.questId) {
            s = { ...s, quests: s.quests.filter((q) => q.id !== stuck.questId) };
          }
          if (
            stuck.questId?.startsWith("raze-") &&
            stuck.result === "victory" &&
            stuck.locationId &&
            WORLD_BY_ID[stuck.locationId]
          ) {
            s = clearMyth(s, WORLD_BY_ID[stuck.locationId]!);
          } else if (
            stuck.locationId &&
            !stuck.questId?.startsWith("defense") &&
            !stuck.questId?.startsWith("witchhaunt") &&
            !stuck.questId?.startsWith("dragonstrike") &&
            !stuck.questId?.startsWith("dragon-")
          ) {
            s = applyRaidOutcome(s, stuck.locationId, stuck.result);
          }
        } else {
          s = { ...open, combat: null };
        }
      } catch (err) {
        console.error(err);
        s = { ...s, combat: null };
      }
    }
    const ids = s.quests
      .filter((q) => q.kind !== "boss")
      .sort((a, b) => (a.kind === "raid" ? 1 : 0) - (b.kind === "raid" ? 1 : 0))
      .map((q) => q.id);
    let done = 0;
    let wins = 0;
    let marched = 0;
    let stayed = 0;
    const fallen: Partial<Record<SoldierType, number>> = {};
    const rode: Partial<Record<SoldierType, number>> = {};
    const takeDrop = (
      bag: Partial<Record<SoldierType, number>>,
      before: GameState["soldiers"],
      after: GameState["soldiers"],
    ) => {
      for (const k of Object.keys(before) as SoldierType[]) {
        const d = (before[k] ?? 0) - (after[k] ?? 0);
        if (d > 0) bag[k] = (bag[k] ?? 0) + d;
      }
    };
    if (!ids.length) {
      const entry: LogEntry = {
        id: `errands-none-${s.day}-boss`,
        day: s.day,
        text: "Nothing on the board but bosses. The line leaves those.",
        tone: "neutral",
      };
      s = { ...s, log: [entry, ...s.log].slice(0, 80) };
      set(s);
      persist(s);
      return;
    }
    try {
      for (const questId of ids) {
        if (!s.hero || s.hero.wounded > 0 || s.combat) break;
        const quest = s.quests.find((q) => q.id === questId);
        if (!quest) continue;
        const col = autoColumn(s, raidSoldierCap(s));
        const used = Object.values(col).reduce((n, v) => n + (v ?? 0), 0);
        if (used > raidSoldierCap(s)) continue;
        let short = false;
        for (const [k, v] of Object.entries(col) as [SoldierType, number][]) {
          if (onHand(s, k) < (v ?? 0)) short = true;
        }
        if (used < 1) {
          stayed += 1;
          continue;
        }
        if (short) continue;
        try {
          if (quest.kind === "raid") {
            const trip = travelDays(s, "thornvale", quest.locationId, col);
            if (trip.days > 0) {
              const yard = s.soldiers;
              const next = sendArmy(s, quest.locationId, col);
              if (next !== s) {
                takeDrop(rode, yard, next.soldiers);
                s = { ...next, quests: next.quests.filter((q) => q.id !== quest.id) };
                marched += 1;
                continue;
              }
            }
          }
          const held = withholdLevy(s, col);
          const started = startCombat(held.state, quest, held.taken);
          const spent = started.combat.log.some((l) => l.includes("sellswords"));
          s = {
            ...held.state,
            rng: started.state,
            combat: started.combat,
            mercTurn: spent ? 0 : held.state.mercTurn,
          };
          s = autoResolve(s);
          if (s.combat && !s.combat.result) {
            const allies = s.combat.allies.reduce((n, u) => n + Math.max(0, u.hp), 0);
            const foes = s.combat.enemies.reduce((n, u) => n + Math.max(0, u.hp), 0);
            s = { ...s, combat: { ...s.combat, result: allies >= foes ? "victory" : "defeat" } };
          }
          const c = s.combat;
          if (!c?.result) {
            s = { ...s, combat: null };
            continue;
          }
          if (c.result === "victory") wins += 1;
          const yard = s.soldiers;
          s = applyCombatResult(s);
          takeDrop(fallen, yard, s.soldiers);
          if (c.result !== "victory") {
            s = { ...s, quests: s.quests.filter((q) => q.id !== c.questId) };
          }
          if (c.locationId && !c.questId?.startsWith("defense") && !c.questId?.startsWith("witchhaunt") && !c.questId?.startsWith("dragonstrike") && !c.questId?.startsWith("dragon-")) {
            s = applyRaidOutcome(s, c.locationId, c.result);
          }
          done += 1;
        } catch (err) {
          console.error(err);
          s = { ...s, combat: null };
        }
      }
    } catch (err) {
      console.error(err);
    }
    const deadNote = describeRoster(fallen);
    const roadNote = describeRoster(rode);
    if (done > 0 || marched > 0 || stayed > 0) {
      const parts = [`The line ran ${done} fight${done === 1 ? "" : "s"} today. ${wins} won.`];
      if (deadNote) parts.push(`The yard lost ${deadNote}.`);
      if (roadNote) parts.push(`Not dead — on the road with a field army: ${roadNote}. They come home when that army returns.`);
      if (stayed > 0) parts.push(`${stayed} stayed. No one was left in the yard.`);
      parts.push("Bosses were left.");
      const entry: LogEntry = {
        id: `errands-${s.day}-${done}-${wins}-${marched}-${stayed}`,
        day: s.day,
        text: parts.join(" "),
        tone: deadNote ? "warn" : "good",
      };
      s = { ...s, log: [entry, ...s.log].slice(0, 80) };
    } else {
      const entry: LogEntry = {
        id: `errands-none-${s.day}`,
        day: s.day,
        text: "The line could not take an errand. The levy is short, or every raid is already on the road.",
        tone: "warn",
      };
      s = { ...s, log: [entry, ...s.log].slice(0, 80) };
    }
    set(s);
    persist(s);
  },

  raidLocation: (locationId, taken) => {
    const s = get();
    const loc = WORLD_BY_ID[locationId];
    if (!loc) return;
    const gate = canRaid(s, loc);
    if (!gate.ok) return;
    let col = taken;
    let used = Object.values(col).reduce((n, v) => n + (v ?? 0), 0);
    if (s.autoDeploy && used === 0) {
      col = autoColumn(s, raidSoldierCap(s));
      used = Object.values(col).reduce((n, v) => n + (v ?? 0), 0);
    }
    if (used > raidSoldierCap(s)) return;
    for (const [k, v] of Object.entries(col) as [SoldierType, number][]) {
      if (onHand(s, k) < (v ?? 0)) return;
    }
    const held = withholdLevy(s, col);
    col = held.taken;
    const quest = raidQuest(held.state, loc);
    const started = startCombat(held.state, quest, col);
    const spent = started.combat.log.some((l) => l.includes("sellswords"));
    const next: GameState = {
      ...held.state,
      rng: started.state,
      combat: started.combat,
      mercTurn: spent ? 0 : held.state.mercTurn,
      quests: [...held.state.quests, quest],
    };
    set(next);
    persist(next);
  },

  sendArmy: (locationId, taken) => {
    const s = get();
    let col = taken;
    let used = Object.values(col).reduce((n, v) => n + (v ?? 0), 0);
    if (s.autoEvenArmy || used === 0) {
      col = evenArmyColumn(s, armySoldierCap(s));
      used = Object.values(col).reduce((n, v) => n + (v ?? 0), 0);
    }
    if (used <= 0) return;
    const next = sendArmy(s, locationId, col);
    set(next);
    persist(next);
  },

  countryTribute: (id) => {
    const next = countryTribute(ensureCountries(get()), id);
    set(next);
    persist(next);
  },
  countryTradePact: (id) => {
    const next = countryOfferTrade(ensureCountries(get()), id);
    set(next);
    persist(next);
  },
  countryTreaty: (id) => {
    const next = countryOfferTreaty(ensureCountries(get()), id);
    set(next);
    persist(next);
  },
  countryBroker: (a, b) => {
    const next = countryBroker(ensureCountries(get()), a, b);
    set(next);
    persist(next);
  },
  countryBuy: (id, r, amount) => {
    const next = countryTradeBuy(ensureCountries(get()), id, r, amount);
    set(next);
    persist(next);
  },
  countrySell: (id, r, amount) => {
    const next = countryTradeSell(ensureCountries(get()), id, r, amount);
    set(next);
    persist(next);
  },
  stewardGift: (locationId) => {
    const next = stewardGift(get(), locationId);
    set(next);
    persist(next);
  },
  stewardTrade: (locationId) => {
    const next = stewardOfferTrade(get(), locationId);
    set(next);
    persist(next);
  },
  stewardOath: (locationId) => {
    const next = stewardOath(get(), locationId);
    set(next);
    persist(next);
  },
  stewardPeace: (locationId) => {
    const next = stewardAskPeace(get(), locationId);
    set(next);
    persist(next);
  },
  stewardBreak: (locationId) => {
    const next = stewardBreak(get(), locationId);
    set(next);
    persist(next);
  },
  stewardBuy: (locationId, r, amount) => {
    const next = stewardBuy(get(), locationId, r, amount);
    set(next);
    persist(next);
  },
  stewardSell: (locationId, r, amount) => {
    const next = stewardSell(get(), locationId, r, amount);
    set(next);
    persist(next);
  },
  workRoad: (linkId, act) => {
    const next = applyRoadWork(get(), linkId, act);
    if (!next) return;
    set(next);
    persist(next);
  },

  combatAct: (action) => {
    try {
      const next = resolvePlayerAction(get(), action);
      set(next);
      persist(next);
    } catch (err) {
      console.error(err);
      persist(get());
    }
  },
  combatAuto: () => {
    try {
      const next = autoResolve(get());
      set(next);
      persist(next);
    } catch (err) {
      console.error(err);
      persist(get());
    }
  },
  finishCombat: () => {
    try {
      const c = get().combat;
      if (!c) return;
      let next = applyCombatResult(get());
      const loc = c.locationId ? WORLD_BY_ID[c.locationId] : undefined;
      if (c.questId?.startsWith("raze-") && c.result === "victory" && loc) {
        next = clearMyth(next, loc);
      } else if (
        c.locationId &&
        c.result &&
        !c.questId?.startsWith("defense") &&
        !c.questId?.startsWith("witchhaunt") &&
        !c.questId?.startsWith("dragonstrike") &&
        !c.questId?.startsWith("dragon-")
      ) {
        next = applyRaidOutcome(next, c.locationId, c.result);
      }
      next = resumeDefenses(next);
      set(next);
      persist(next);
    } catch (err) {
      console.error(err);
      persist(get());
    }
  },

  restDay: () => {
    const s = get();
    if (s.combat) return;
    let next: GameState;
    try {
      next = endDay(s);
      next = clampPatrol(next);
      const stats = next.hero ? heroStats(next) : null;
      if (next.hero && stats) {
        next.hero = {
          ...next.hero,
          hp: Math.min(stats.hp, next.hero.hp),
          mp: Math.min(stats.mp, next.hero.mp),
        };
      }
      if (next.population > popCap(next)) next.population = popCap(next);
    } catch (err) {
      console.error(err);
      persist(s);
      set({
        event: {
          id: `err-${s.day}`,
          title: "The ledger skipped",
          body: "The day would not close cleanly. The watch still stands. Try ending the day again.",
          tone: "warn",
        },
      });
      return;
    }
    const wrote = persist(next);
    if (!wrote) {
      next = {
        ...next,
        event: next.event ?? {
          id: `save-${next.day}`,
          title: "The ink skipped",
          body: "Dawn came, but the chronicle would not take. Open Chronicle and Save a slot, or download a file.",
          tone: "warn",
        },
      };
    }
    set(next);
  },

  saveTo: (n) => saveSlot(n, snapshot(get())),
  loadFrom: async (n) => {
    const loaded = await loadSlotAsync(n);
    if (!loaded?.hero) return false;
    bumpLive();
    markPlaying(true);
    set(playSlice(loaded, "play"));
    persist(loaded);
    return true;
  },
  loadAuto: async () => {
    const loaded = loadAnySave() ?? (await loadAnySaveAsync()) ?? loadAutosave() ?? (await loadAutosaveAsync());
    if (!loaded?.hero) return false;
    bumpLive();
    markPlaying(true);
    set(playSlice(loaded, "play"));
    persist(loaded);
    return true;
  },
  applyState: (st) => {
    const loaded = snapshot(st);
    if (!loaded.hero) return;
    bumpLive();
    markPlaying(true);
    flag("thornvale.wantTitle", false);
    flag("thornvale.creating", false);
    set(playSlice(loaded, "play"));
    persist(loaded);
  },
}));

if (typeof window !== "undefined") {
  const g = window as Window & {
    __tvPersistTimer?: number;
    __tvPersistBeat?: number;
    __tvUnsub?: () => void;
  };
  g.__tvUnsub?.();
  if (g.__tvPersistTimer) window.clearTimeout(g.__tvPersistTimer);
  if (g.__tvPersistBeat) window.clearInterval(g.__tvPersistBeat);
  g.__tvUnsub = useGame.subscribe((s) => {
    try {
      if (s.hero && s.screen === "play") {
        capturePlay(s);
        window.clearTimeout(g.__tvPersistTimer);
        g.__tvPersistTimer = window.setTimeout(() => {
          const cur = useGame.getState();
          if (cur.hero && cur.screen === "play") persist(cur);
        }, 1400);
      } else if (s.screen === "create") {
        captureLive(s);
      }
    } catch (err) {
      console.error(err);
    }
  });
  g.__tvPersistBeat = window.setInterval(() => {
    const s = useGame.getState();
    if (s.hero && s.screen === "play") persist(s);
  }, 20000);
  const flushClosed = () => {
    try {
      const s = useGame.getState();
      if (s.hero) persist(s);
    } catch (err) {
      console.error(err);
    }
  };
  window.addEventListener("pagehide", flushClosed);
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushClosed();
  });
}

const hot = import.meta.hot;
if (hot) {
  try {
    const prevSnap = hot.data.play as GameState | undefined;
    const prevStore = hot.data.store as typeof useGame | undefined;
    const raw = prevSnap ?? (prevStore ? snapshot(prevStore.getState()) : undefined);
    if (raw && (raw.screen === "play" || raw.screen === "create" || raw.hero || raw.combat)) {
      const screen = raw.screen === "create" || raw.screen === "play" ? raw.screen : "play";
      useGame.setState({ ...playSlice(raw, screen) });
      if (screen === "play" && raw.hero) markPlaying(true);
    }
  } catch (err) {
    console.error(err);
  }
  hot.data.store = useGame;
  hot.dispose((data) => {
    try {
      const s = useGame.getState();
      data.store = useGame;
      data.play = snapshot(s);
      captureLive(s);
      if (s.hero && s.screen === "play") persist(s);
    } catch (err) {
      console.error(err);
    }
    const g = window as Window & { __tvPersistTimer?: number; __tvPersistBeat?: number; __tvUnsub?: () => void };
    g.__tvUnsub?.();
    if (g.__tvPersistTimer) window.clearTimeout(g.__tvPersistTimer);
    if (g.__tvPersistBeat) window.clearInterval(g.__tvPersistBeat);
  });
}
