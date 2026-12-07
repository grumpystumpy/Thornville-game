import { EMPTY_BUILDINGS } from "./data/buildings";
import { seedCountryStates, seedRelations } from "./data/countries";
import { EMPTY_SOLDIERS, SOLDIER_BY_ID } from "./data/soldiers";
import { rememberRoosts } from "./data/world";
import type { GameState, LairTemper, RealmId, Resource, SoldierType, UnitDrill, WorldLocation } from "./types";
import { MAX_UNIT_RANK, MAX_VETERAN, RESOURCES, SAVE_VERSION } from "./types";

const AUTO = "thornvale.save.auto";
const SLOT = (n: number) => `thornvale.save.slot.${n}`;
const META = "thornvale.save.meta";
const IDB_NAME = "thornvale-chronicles";
const IDB_STORE = "saves";
const SAVE_EVENT = "thornvale-saves";

const ZERO_RES: Record<Resource, number> = {
  food: 0,
  wood: 0,
  stone: 0,
  herbs: 0,
  ore: 0,
  iron: 0,
  hide: 0,
};

const BASE_PRICES: Record<Resource, number> = {
  food: 2,
  wood: 3,
  stone: 4,
  herbs: 5,
  ore: 6,
  iron: 8,
  hide: 4,
};

export interface SlotMeta {
  n: number;
  name: string;
  day: number;
  hero: string;
  updated: number;
}

function canStore(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function notifySaves() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SAVE_EVENT));
}

export function onSavesChanged(fn: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(SAVE_EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(SAVE_EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

function cleanUnitRanks(raw: GameState["unitRanks"]): Partial<Record<SoldierType, UnitDrill>> {
  if (!raw || typeof raw !== "object") return {};
  const out: Partial<Record<SoldierType, UnitDrill>> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!SOLDIER_BY_ID[key as SoldierType]?.combat || !val || typeof val !== "object") continue;
    const cap = (n: unknown) => Math.max(0, Math.min(MAX_UNIT_RANK, Math.floor(Number(n) || 0)));
    out[key as SoldierType] = { hp: cap(val.hp), atk: cap(val.atk), def: cap(val.def) };
  }
  return out;
}

function cleanVeterans(raw: GameState["unitVeterans"]): Partial<Record<SoldierType, number>> {
  if (!raw || typeof raw !== "object") return {};
  const out: Partial<Record<SoldierType, number>> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!SOLDIER_BY_ID[key as SoldierType]?.combat) continue;
    out[key as SoldierType] = Math.max(0, Math.min(MAX_VETERAN, Math.floor(Number(val) || 0)));
  }
  return out;
}

function cleanRoosts(raw: unknown): WorldLocation[] {
  if (!Array.isArray(raw)) return [];
  const realms = new Set(["vale", "westmarch", "crownlands", "fenreach", "northwatch"]);
  const tempers = new Set(["neutral", "passive", "aggressive", "ancient"]);
  const out: WorldLocation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const l = item as WorldLocation;
    if (typeof l.id !== "string" || !l.id.startsWith("roost-")) continue;
    if (typeof l.name !== "string" || !l.name) continue;
    if (!realms.has(l.realm)) continue;
    const x = Number(l.x);
    const y = Number(l.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const temper = tempers.has(l.temper ?? "") ? (l.temper as LairTemper) : "neutral";
    out.push({
      id: l.id,
      name: l.name,
      kind: "cave",
      realm: l.realm as RealmId,
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
      blurb: typeof l.blurb === "string" ? l.blurb : "A roost split from an older nest.",
      difficulty: Math.max(1, Math.min(12, Math.floor(Number(l.difficulty) || 6))),
      garrison: Math.max(1, Math.floor(Number(l.garrison) || 2)),
      goldSpoils: Math.max(0, Math.floor(Number(l.goldSpoils) || 28)),
      spoils: l.spoils && typeof l.spoils === "object" ? l.spoils : { ore: 6, hide: 6 },
      myth: "dragon",
      temper,
    });
  }
  return out;
}

function cleanRoads(raw: GameState["roads"]): Record<string, { built: number; grade: number }> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, { built: number; grade: number }> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!val || typeof val !== "object") continue;
    const built = Math.max(0, Math.floor(Number(val.built) || 0));
    const grade = Math.max(0, Math.min(3, Math.floor(Number(val.grade) || 0)));
    if (built <= 0 && grade <= 0) continue;
    out[key] = { built, grade };
  }
  return out;
}

export function snapshot(state: GameState): GameState {
  const roosts = cleanRoosts(state.roosts);
  rememberRoosts(roosts);
  return {
    version: SAVE_VERSION,
    seed: state.seed ?? 1,
    rng: state.rng ?? 1,
    day: state.day ?? 1,
    screen: state.screen ?? "play",
    tab: state.tab ?? "settlement",
    tutorial: !!state.tutorial,
    tutorialStep: state.tutorialStep ?? 0,
    weather: state.weather ?? "clear",
    standing: state.standing ?? 100,
    gold: state.gold ?? 0,
    silver: state.silver ?? 0,
    copper: state.copper ?? 0,
    resources: { ...ZERO_RES, ...state.resources },
    prices: { ...BASE_PRICES, ...state.prices },
    labor: { ...ZERO_RES, ...state.labor },
    population: state.population ?? 30,
    animals: state.animals ?? 0,
    buildings: { ...EMPTY_BUILDINGS, ...state.buildings },
    soldiers: { ...EMPTY_SOLDIERS, ...state.soldiers },
    hero: state.hero ?? null,
    inventory: Array.isArray(state.inventory) ? state.inventory.slice(-200) : [],
    quests: Array.isArray(state.quests) ? state.quests : [],
    combat: state.combat
      ? { ...state.combat, log: Array.isArray(state.combat.log) ? state.combat.log.slice(-40) : [] }
      : null,
    event: state.event ?? null,
    log: Array.isArray(state.log) ? state.log.slice(0, 80) : [],
    sites: state.sites && typeof state.sites === "object" ? state.sites : {},
    gameOver: state.gameOver,
    savedAt: typeof state.savedAt === "number" ? state.savedAt : 0,
    autoUnitSkills: !!state.autoUnitSkills,
    autoDeploy: !!state.autoDeploy,
    autoEvenArmy: !!state.autoEvenArmy,
    autoDefense: !!state.autoDefense,
    autoLabor: !!state.autoLabor,
    cityManager: !!state.cityManager,
    columnShare: state.columnShare && typeof state.columnShare === "object" ? { ...state.columnShare } : {},
    countries: state.countries && typeof state.countries === "object" ? state.countries : seedCountryStates(),
    relations: Array.isArray(state.relations) && state.relations.length ? state.relations : seedRelations(),
    armies: Array.isArray(state.armies) ? state.armies : [],
    marches: Array.isArray(state.marches) ? state.marches : [],
    demonLeague: Array.isArray(state.demonLeague) ? state.demonLeague.filter((id) => typeof id === "string") : [],
    patrolGuards: Math.max(0, Math.min(Number(state.patrolGuards) || 0, (state.soldiers?.guard ?? 0))),
    race: state.race === "orc" || state.race === "troll" || state.race === "goblin" || state.race === "dwarf" || state.race === "elf" ? state.race : "human",
    coalitionSurvived: Math.max(0, Number(state.coalitionSurvived) || 0),
    weatherStreak: Math.max(0, Number(state.weatherStreak) || 0),
    weatherKind: state.weatherKind,
    plague: Math.max(0, Number(state.plague) || 0),
    gatesClosed: !!state.gatesClosed,
    merc: state.merc && typeof state.merc === "object" ? state.merc : null,
    mercTurn: Math.max(0, Number(state.mercTurn) || 0),
    rival: state.rival && typeof state.rival === "object" ? state.rival : null,
    unitRanks: cleanUnitRanks(state.unitRanks),
    unitVeterans: cleanVeterans(state.unitVeterans),
    drakeDays: Math.max(0, Number(state.drakeDays) || 0),
    roosts,
    dragonsExtinct: !!state.dragonsExtinct,
    roads: cleanRoads(state.roads),
  };
}

export function migrate(raw: unknown): GameState | null {
  if (!raw || typeof raw !== "object") return null;
  const src = raw as Partial<GameState> & { xpGift50k?: boolean; xpGift50m?: boolean };
  if (src.xpGift50k || src.xpGift50m) return null;
  const logText = Array.isArray(src.log) ? JSON.stringify(src.log) : "";
  if (logText.includes("50,000,000") && (src.xpGift50k || src.xpGift50m)) return null;
  try {
    const s = snapshot({
      version: SAVE_VERSION,
      seed: Number(src.seed) || 1,
      rng: Number(src.rng) || 1,
      day: Number(src.day) || 1,
      screen: src.screen === "create" || src.screen === "title" || src.screen === "play" ? src.screen : "play",
      tab: src.tab ?? "settlement",
      tutorial: !!src.tutorial,
      tutorialStep: Number(src.tutorialStep) || 0,
      weather: src.weather ?? "clear",
      standing: Number(src.standing) || 0,
      gold: Number(src.gold) || 0,
      silver: Number(src.silver) || 0,
      copper: Number(src.copper) || 0,
      resources: { ...ZERO_RES, ...(src.resources ?? {}) },
      prices: { ...BASE_PRICES, ...(src.prices ?? {}) },
      labor: { ...ZERO_RES, ...(src.labor ?? {}) },
      population: Number(src.population) || 5,
      animals: Number(src.animals) || 0,
      buildings: { ...EMPTY_BUILDINGS, ...(src.buildings ?? {}) },
      soldiers: { ...EMPTY_SOLDIERS, ...(src.soldiers ?? {}) },
      hero: src.hero ?? null,
      inventory: Array.isArray(src.inventory) ? src.inventory : [],
      quests: Array.isArray(src.quests) ? src.quests : [],
      combat: src.combat ?? null,
      event: src.event ?? null,
      log: Array.isArray(src.log) ? src.log : [],
      sites: src.sites && typeof src.sites === "object" ? src.sites : {},
      gameOver: src.gameOver,
      savedAt: Number(src.savedAt) || 0,
      autoUnitSkills: !!src.autoUnitSkills,
      autoDeploy: !!src.autoDeploy,
      autoEvenArmy: !!src.autoEvenArmy,
      autoDefense: !!src.autoDefense,
      autoLabor: !!src.autoLabor,
      cityManager: !!src.cityManager,
      columnShare: src.columnShare && typeof src.columnShare === "object" ? { ...src.columnShare } : {},
      countries: src.countries && typeof src.countries === "object" ? src.countries : seedCountryStates(),
      relations: Array.isArray(src.relations) && src.relations.length ? src.relations : seedRelations(),
      armies: Array.isArray(src.armies) ? src.armies : [],
      marches: Array.isArray(src.marches) ? src.marches : [],
      demonLeague: Array.isArray(src.demonLeague) ? src.demonLeague.filter((id) => typeof id === "string") : [],
      patrolGuards: Number(src.patrolGuards) || 0,
      race: src.race,
      coalitionSurvived: Number(src.coalitionSurvived) || 0,
      weatherStreak: Math.max(0, Number(src.weatherStreak) || 0),
      weatherKind: src.weatherKind,
      plague: Math.max(0, Number(src.plague) || 0),
      gatesClosed: !!src.gatesClosed,
      merc: src.merc && typeof src.merc === "object" ? src.merc : null,
      mercTurn: Math.max(0, Number(src.mercTurn) || 0),
      rival: src.rival && typeof src.rival === "object" ? src.rival : null,
      unitRanks: src.unitRanks,
      unitVeterans: src.unitVeterans,
      drakeDays: Math.max(0, Number(src.drakeDays) || 0),
      roosts: cleanRoosts(src.roosts),
      dragonsExtinct: !!src.dragonsExtinct,
      roads: src.roads,
    });
    if (s.hero) {
      const name = typeof s.hero.name === "string" && s.hero.name.trim() ? s.hero.name.trim() : "Warden";
      const classId = s.hero.classId || "warrior";
      s.hero = {
        ...s.hero,
        name,
        classId,
        skills: s.hero.skills && typeof s.hero.skills === "object" ? s.hero.skills : {},
        boons: Array.isArray(s.hero.boons) ? s.hero.boons : [],
      };
    }
    for (const r of RESOURCES) {
      s.labor[r] = s.labor[r] ?? 0;
      s.resources[r] = s.resources[r] ?? 0;
      s.prices[r] = s.prices[r] ?? BASE_PRICES[r];
    }
    return s;
  } catch {
    return null;
  }
}

function parsePayload(raw: string | null): GameState | null {
  if (!raw) return null;
  try {
    return migrate(JSON.parse(raw));
  } catch {
    return null;
  }
}

const memory = new Map<string, string>();
let lastAutoAt = 0;
let lastAutoDay = 0;
let lastAutoOk = false;

function sessKey(key: string) {
  return `tv.sess.${key}`;
}

function writeSession(key: string, payload: string): boolean {
  try {
    if (typeof sessionStorage === "undefined") return false;
    sessionStorage.setItem(sessKey(key), payload);
    return true;
  } catch {
    return false;
  }
}

function readSession(key: string): string | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    return sessionStorage.getItem(sessKey(key));
  } catch {
    return null;
  }
}

function newest(...saves: (GameState | null)[]): GameState | null {
  let best: GameState | null = null;
  for (const s of saves) {
    if (!s) continue;
    if (!best || (s.savedAt ?? 0) >= (best.savedAt ?? 0)) best = s;
  }
  return best;
}

function compactState(state: GameState): GameState {
  return snapshot({
    ...state,
    combat: state.combat
      ? { ...state.combat, log: (state.combat.log ?? []).slice(-8), unitOffers: [], unitUsed: [] }
      : null,
    event: null,
    log: Array.isArray(state.log) ? state.log.slice(0, 24) : [],
    inventory: Array.isArray(state.inventory) ? state.inventory.slice(-80) : [],
  });
}

/** Last resort if the full chronicle will not fit on this device. */
function tightState(state: GameState): GameState {
  const compact = compactState(state);
  return snapshot({
    ...compact,
    combat: compact.combat ? { ...compact.combat, log: [] } : null,
    log: Array.isArray(compact.log) ? compact.log.slice(0, 8) : [],
    inventory: Array.isArray(compact.inventory) ? compact.inventory.slice(-40) : [],
    quests: Array.isArray(compact.quests) ? compact.quests.slice(0, 6) : [],
  });
}

function encode(state: GameState): string {
  return JSON.stringify(snapshot({ ...state, savedAt: Date.now() }));
}

function durablePayloads(state: GameState): string[] {
  const stamped = { ...state, savedAt: Date.now() };
  return [encode(stamped), encode(compactState(stamped)), encode(tightState(stamped))];
}

function remember(key: string, payload: string) {
  memory.set(key, payload);
  if (key === AUTO) {
    try {
      const parsed = parsePayload(payload);
      lastAutoAt = parsed?.savedAt ?? Date.now();
      lastAutoDay = parsed?.day ?? lastAutoDay;
      lastAutoOk = true;
    } catch {
      lastAutoOk = true;
      lastAutoAt = Date.now();
    }
  }
}

let askedPersist = false;

function askPersist() {
  if (askedPersist || typeof navigator === "undefined") return;
  askedPersist = true;
  try {
    void navigator.storage?.persist?.();
  } catch {
    /* ignore */
  }
}

/** Write a copy that survives closing the app. Session memory does not count. */
function writeDurable(key: string, state: GameState): boolean {
  for (const payload of durablePayloads(state)) {
    if (!writeLocal(key, payload)) continue;
    const back = parsePayload(readLocal(key));
    if (!back) continue;
    remember(key, payload);
    writeSession(key, payload);
    idbPending.set(key, payload);
    void flushIdb();
    askPersist();
    notifySaves();
    return true;
  }
  lastAutoOk = key === AUTO ? false : lastAutoOk;
  return false;
}

function putEverywhereSync(key: string, state: GameState): boolean {
  return writeDurable(key, state);
}

function idbOpen(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      resolve(db);
    };
    const timer = setTimeout(() => finish(null), 1500);
    try {
      if (typeof indexedDB === "undefined") {
        clearTimeout(timer);
        finish(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onerror = () => {
        clearTimeout(timer);
        finish(null);
      };
      req.onblocked = () => {
        clearTimeout(timer);
        finish(null);
      };
      req.onupgradeneeded = () => {
        try {
          if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE);
        } catch {
          clearTimeout(timer);
          finish(null);
        }
      };
      req.onsuccess = () => {
        clearTimeout(timer);
        finish(req.result);
      };
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });
}

async function idbSet(key: string, payload: string): Promise<boolean> {
  try {
    const db = await idbOpen();
    if (!db) return false;
    return await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 1500);
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.oncomplete = () => {
          clearTimeout(timer);
          resolve(true);
        };
        tx.onerror = () => {
          clearTimeout(timer);
          resolve(false);
        };
        tx.onabort = () => {
          clearTimeout(timer);
          resolve(false);
        };
        tx.objectStore(IDB_STORE).put(payload, key);
      } catch {
        clearTimeout(timer);
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}

async function idbGet(key: string): Promise<string | null> {
  try {
    const db = await idbOpen();
    if (!db) return null;
    return await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), 1500);
      try {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => {
          clearTimeout(timer);
          const v = req.result;
          resolve(typeof v === "string" ? v : v == null ? null : JSON.stringify(v));
        };
        req.onerror = () => {
          clearTimeout(timer);
          resolve(null);
        };
      } catch {
        clearTimeout(timer);
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

function writeLocal(key: string, payload: string): boolean {
  if (!canStore()) return false;
  try {
    const backup = localStorage.getItem(key);
    if (backup && key === AUTO) {
      try {
        localStorage.setItem(key + ".bak", backup);
      } catch {
        /* ignore backup failure */
      }
    }
    localStorage.setItem(key, payload);
    return true;
  } catch {
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.endsWith(".bak") && k !== AUTO + ".bak") keys.push(k);
      }
      for (const k of keys) localStorage.removeItem(k);
      localStorage.setItem(key, payload);
      return true;
    } catch {
      return false;
    }
  }
}

function readLocal(key: string): string | null {
  if (!canStore()) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const idbPending = new Map<string, string>();
let idbFlushing = false;

async function flushIdb() {
  if (idbFlushing) return;
  idbFlushing = true;
  try {
    while (idbPending.size) {
      const entries = [...idbPending.entries()];
      idbPending.clear();
      for (const [key, payload] of entries) {
        await idbSet(key, payload);
      }
    }
  } finally {
    idbFlushing = false;
    if (idbPending.size) void flushIdb();
  }
}

export async function writeSave(key: string, state: GameState): Promise<boolean> {
  const localOk = writeDurable(key, state);
  const payload = readLocal(key);
  if (payload) {
    const idbOk = await idbSet(key, payload);
    if (localOk || idbOk) return true;
  }
  if (key === AUTO) lastAutoOk = false;
  return localOk;
}

export function writeSaveSync(key: string, state: GameState): boolean {
  return putEverywhereSync(key, state);
}

export function readSave(key: string): GameState | null {
  return newest(
    parsePayload(memory.get(key) ?? null),
    parsePayload(readLocal(key)),
    parsePayload(readLocal(key + ".bak")),
    parsePayload(readSession(key)),
  );
}

export async function readSaveAsync(key: string): Promise<GameState | null> {
  const local = readSave(key);
  const remote = parsePayload(await idbGet(key));
  return newest(local, remote);
}

export function autosave(state: GameState): boolean {
  if (!state.hero) return false;
  const play = snapshot({ ...state, screen: "play" });
  capturePlay(play);
  const ok = writeSaveSync(AUTO, play);
  if (ok) writeLocal(AUTO + ".mirror", encode(play));
  return ok;
}

const LIVE_KEY = "__THORNVALE_LIVE__";
const LIVE_SESS = "thornvale.live";
const LAST_PLAY_KEY = "__THORNVALE_LAST_PLAY__";
const LAST_PLAY_SESS = "thornvale.lastPlay";

function winSet(key: string, snap: GameState) {
  if (typeof window === "undefined") return;
  try {
    (window as unknown as Record<string, GameState>)[key] = snap;
  } catch {
    /* ignore */
  }
}

function winGet(key: string): GameState | null {
  if (typeof window === "undefined") return null;
  try {
    const mem = (window as unknown as Record<string, unknown>)[key];
    return mem && typeof mem === "object" ? migrate(mem) : null;
  } catch {
    return null;
  }
}

export function captureLive(state: GameState): void {
  if (typeof window === "undefined") return;
  const snap = snapshot({ ...state, savedAt: Date.now() });
  winSet(LIVE_KEY, snap);
  try {
    sessionStorage.setItem(LIVE_SESS, JSON.stringify(snap));
  } catch {
    /* ignore */
  }
}

export function capturePlay(state: GameState): void {
  if (!state.hero) return;
  const snap = snapshot({ ...state, screen: "play", savedAt: Date.now() });
  winSet(LAST_PLAY_KEY, snap);
  winSet(LIVE_KEY, snap);
  try {
    sessionStorage.setItem(LAST_PLAY_SESS, JSON.stringify(snap));
    sessionStorage.setItem(LIVE_SESS, JSON.stringify(snap));
  } catch {
    /* ignore */
  }
}

export function readLive(): GameState | null {
  const last = winGet(LAST_PLAY_KEY);
  if (last?.hero) return last;
  try {
    const fromSess = parsePayload(sessionStorage.getItem(LAST_PLAY_SESS));
    if (fromSess?.hero) return fromSess;
  } catch {
    /* ignore */
  }
  const live = winGet(LIVE_KEY);
  if (live?.hero || live?.screen === "create") return live;
  try {
    return parsePayload(sessionStorage.getItem(LIVE_SESS));
  } catch {
    return null;
  }
}

export function loadAnySave(): GameState | null {
  return newest(
    readLive(),
    parsePayload(memory.get(AUTO) ?? null),
    parsePayload(readLocal(AUTO)),
    parsePayload(readLocal(AUTO + ".bak")),
    parsePayload(readLocal(AUTO + ".mirror")),
    parsePayload(readSession(AUTO)),
  );
}

export async function loadAnySaveAsync(): Promise<GameState | null> {
  return newest(loadAnySave(), parsePayload(await idbGet(AUTO)));
}

export function lastAutosaveInfo(): { ok: boolean; at: number; day: number } {
  if (!lastAutoAt) {
    const auto = readSave(AUTO);
    if (auto?.hero) {
      return { ok: true, at: auto.savedAt ?? 0, day: auto.day };
    }
  }
  return { ok: lastAutoOk, at: lastAutoAt, day: lastAutoDay };
}

export function loadAutosave(): GameState | null {
  const s = loadAnySave();
  return s?.hero ? s : null;
}

export async function loadAutosaveAsync(): Promise<GameState | null> {
  const s = await loadAnySaveAsync();
  return s?.hero ? s : null;
}

function writeMeta(meta: SlotMeta[]) {
  if (!canStore()) return;
  try {
    localStorage.setItem(META, JSON.stringify(meta));
  } catch {
    /* ignore */
  }
  void idbSet(META, JSON.stringify(meta));
}

function readMeta(): SlotMeta[] {
  const raw = readLocal(META);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as SlotMeta[];
    return Array.isArray(parsed) ? parsed.filter((m) => m && typeof m.n === "number") : [];
  } catch {
    return [];
  }
}

export async function saveSlot(n: number, state: GameState): Promise<boolean> {
  const snap = snapshot({ ...state, savedAt: Date.now() });
  const ok = await writeSave(SLOT(n), snap);
  writeSaveSync(AUTO, snap);
  const onDevice = parsePayload(readLocal(SLOT(n))) ?? parsePayload(await idbGet(SLOT(n)));
  if (!ok || !onDevice?.hero) return false;
  const meta = listSlotsSync().filter((m) => m.n !== n);
  meta.push({
    n,
    name: snap.hero?.name ?? "Warden",
    day: snap.day,
    hero: snap.hero ? `${snap.hero.name} · ${snap.hero.classId} ${snap.hero.level}` : "—",
    updated: Date.now(),
  });
  writeMeta(meta);
  notifySaves();
  return true;
}

export function loadSlot(n: number): GameState | null {
  return readSave(SLOT(n));
}

export async function loadSlotAsync(n: number): Promise<GameState | null> {
  return readSaveAsync(SLOT(n));
}

function metaFromState(n: number, s: GameState, updated = 0): SlotMeta {
  return {
    n,
    name: s.hero?.name ?? "Warden",
    day: s.day,
    hero: s.hero ? `${s.hero.name} · ${s.hero.classId} ${s.hero.level}` : "—",
    updated,
  };
}

export function listSlotsSync(): SlotMeta[] {
  const byN = new Map<number, SlotMeta>();
  for (const m of readMeta()) byN.set(m.n, m);
  for (let n = 1; n <= 3; n++) {
    const s = readSave(SLOT(n));
    if (s?.hero) {
      const existing = byN.get(n);
      if (!existing) byN.set(n, metaFromState(n, s));
      else if (s.day !== existing.day) byN.set(n, { ...existing, day: s.day, hero: metaFromState(n, s).hero });
    }
  }
  return [...byN.values()].filter((m) => m.n >= 1 && m.n <= 3).sort((a, b) => a.n - b.n);
}

export function listSlots(): SlotMeta[] {
  return listSlotsSync();
}

export async function listSlotsAsync(): Promise<SlotMeta[]> {
  const byN = new Map<number, SlotMeta>();
  for (const m of listSlotsSync()) byN.set(m.n, m);
  for (let n = 1; n <= 3; n++) {
    const s = await readSaveAsync(SLOT(n));
    if (s?.hero && !byN.has(n)) byN.set(n, metaFromState(n, s));
  }
  return [...byN.values()].sort((a, b) => a.n - b.n);
}

export function exportSave(state: GameState): string {
  const body = snapshot({ ...state, savedAt: Date.now(), screen: state.hero ? "play" : state.screen });
  return JSON.stringify({ format: "thornvale-save", version: SAVE_VERSION, save: body }, null, 2);
}

export function importSave(text: string): GameState | null {
  const chunks = saveChunks(text);
  for (const chunk of chunks) {
    try {
      let parsed: unknown = JSON.parse(chunk);
      if (typeof parsed === "string") parsed = JSON.parse(parsed);
      const inner = unwrapSave(parsed);
      const migrated = inner ? migrate(inner) : null;
      if (migrated?.hero) return migrated;
    } catch {
      /* try next chunk */
    }
  }
  return null;
}

function saveChunks(text: string): string[] {
  let t = text.replace(/^\uFEFF/, "").replace(/\u0000/g, "").trim();
  if (!t) return [];
  const dataUrl = t.match(/^data:[^,]*,([\s\S]+)$/i);
  if (dataUrl?.[1]) {
    try {
      t = decodeURIComponent(dataUrl[1]).trim();
    } catch {
      t = dataUrl[1].trim();
    }
  }
  const out: string[] = [t];
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) out.push(fence[1].trim());
  if (/<[a-z!/]/i.test(t)) {
    const stripped = t
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ");
    out.push(stripped);
    t = stripped;
  }
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start >= 0 && end > start) out.push(t.slice(start, end + 1));
  const marker = t.indexOf('"thornvale-save"');
  if (marker >= 0) {
    const brace = t.lastIndexOf("{", marker);
    const close = t.lastIndexOf("}");
    if (brace >= 0 && close > brace) out.push(t.slice(brace, close + 1));
  }
  return out;
}

function unwrapSave(parsed: unknown): unknown {
  if (!parsed || typeof parsed !== "object") return parsed;
  const obj = parsed as Record<string, unknown>;
  if (obj.hero && typeof obj.hero === "object") return parsed;
  for (const key of ["save", "state", "game", "chronicle", "data"]) {
    const inner = obj[key];
    if (typeof inner === "string") {
      try {
        const again = JSON.parse(inner);
        if (again && typeof again === "object") return unwrapSave(again);
      } catch {
        /* keep looking */
      }
    }
    if (inner && typeof inner === "object") {
      const found = unwrapSave(inner);
      if (found && typeof found === "object" && (found as { hero?: unknown }).hero) return found;
    }
  }
  return parsed;
}

function saveFileName(state: GameState): string {
  const day = Math.max(1, Math.floor(Number(state.day) || 1));
  const who = (state.hero?.name || "warden").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "warden";
  return `thornvale-day${day}-${who}.json`;
}

export function downloadSave(state: GameState): void {
  const text = exportSave(state);
  const name = saveFileName(state);
  const blob = new Blob([text], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
