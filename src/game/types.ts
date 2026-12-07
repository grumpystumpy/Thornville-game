export type HeroClass = "wizard" | "sorcerer" | "warrior" | "monk" | "rogue" | "ranger" | "cleric" | "barbarian";
export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type ItemSlot = "weapon" | "armor" | "pet" | "trinket" | "consumable";
export type Resource = "food" | "wood" | "stone" | "herbs" | "ore" | "iron" | "hide";
export type Weather = "clear" | "overcast" | "rain" | "storm" | "drought" | "fog" | "frost" | "heat";
export type LocationKind = "hamlet" | "town" | "city" | "castle" | "fort" | "cave" | "region";
export type MythKind = "dragon" | "witch";
export type LairTemper = "neutral" | "passive" | "aggressive" | "ancient";
export type RealmId = "vale" | "westmarch" | "crownlands" | "fenreach" | "northwatch";
export type PlayTab = "settlement" | "hero" | "army" | "quests" | "map" | "inventory";
export type Screen = "title" | "create" | "play";
export type CombatSide = "player" | "enemy";
export type CountryId = "vale" | "redbanner" | "highcourt" | "fenprinces" | "palecrown";
export type DipStatus = "war" | "truce" | "treaty" | "trade";
export type PlayerPact = "none" | "trade" | "treaty";
export type StewardMood = "friend" | "neutral" | "foe";
export type StewardPact = "none" | "trade" | "oath";
export type RaceId = "human" | "orc" | "troll" | "goblin" | "dwarf" | "elf";

export type SoldierType =
  | "guard"
  | "wizard"
  | "archer"
  | "knight"
  | "rogue"
  | "assassin"
  | "trader"
  | "merchant"
  | "paladin"
  | "scout"
  | "engineer"
  | "ranger"
  | "bard"
  | "fenWyrm"
  | "barrowHound"
  | "ashDrake"
  | "stoneTroll"
  | "mistSerpent"
  | "glassOwl"
  | "fenWight"
  | "nightMare"
  | "hollowStag"
  | "bogLurker"
  | "frostWarg"
  | "graveKnight"
  | "paleHart"
  | "orcBrute"
  | "wargRider"
  | "siegeTroll"
  | "bridgeTroll"
  | "goblinStabber"
  | "redcap"
  | "ironbreaker"
  | "quarreler"
  | "moonArcher"
  | "wardSinger"
  | "mountainDrake"
  | "terrorWyrm"
  | "ashTyrant"
  | "demonBrute"
  | "demonHulk"
  | "demonMaw";

export type BuildingId =
  | "blacksmith"
  | "stable"
  | "castle"
  | "wall"
  | "herbalist"
  | "trainingGround"
  | "mote"
  | "towers"
  | "drawbridge"
  | "battlements"
  | "weaponSmith"
  | "barracks"
  | "wizardsTower"
  | "arcaneShop"
  | "tradingPost"
  | "farms"
  | "highways"
  | "huntersShop"
  | "recruitmentCenter"
  | "tavern"
  | "inn"
  | "lumberjack"
  | "woodmanHut"
  | "stoneMason"
  | "market"
  | "constructionSupplier"
  | "brewery"
  | "housing"
  | "butcher"
  | "goldMine"
  | "fort"
  | "newcomersYard"
  | "infirmary"
  | "fieldHospital"
  | "commons";

export interface Stats {
  hp: number;
  mp: number;
  atk: number;
  def: number;
  spd: number;
  mag: number;
}

export interface Item {
  id: string;
  name: string;
  slot: ItemSlot;
  rarity: Rarity;
  classReq: HeroClass | "any";
  stats: Partial<Stats>;
  valueCopper: number;
  desc: string;
  legendary?: boolean;
  cursed?: boolean;
  curse?: "drain" | "shame" | "bait";
  identified?: boolean;
}

export interface SkillDef {
  id: string;
  name: string;
  tree: string;
  row: number;
  desc: string;
  maxRank: number;
  reqLevel: number;
  mpCost?: number;
  passive?: boolean;
  effect: string;
}

export interface ClassDef {
  id: HeroClass;
  name: string;
  blurb: string;
  role: string;
  primary: string;
  base: Stats;
  perLevel: Stats;
  trees: [string, string, string];
  treeRoles: ["atk" | "def" | "hp", "atk" | "def" | "hp", "atk" | "def" | "hp"];
  specializations: { id: string; name: string; tree: string; bonus: string }[];
  subclasses: { id: string; name: string; desc: string; spec: string }[];
  skills: SkillDef[];
  startingWeapon: string;
  startingArmor: string;
  startingPet: string;
}

export interface BuildingDef {
  id: BuildingId;
  name: string;
  blurb: string;
  category: "defense" | "military" | "production" | "civic" | "magic" | "trade";
  baseGold: number;
  wood: number;
  stone: number;
  defense?: number;
}

export interface SoldierSkill {
  id: string;
  name: string;
  desc: string;
  kind: "buff" | "damage" | "summon" | "heal";
}

export interface SoldierDef {
  id: SoldierType;
  name: string;
  blurb: string;
  goldCost: number;
  upkeep?: number;
  stats: Stats;
  kit: string;
  tags: string[];
  combat: boolean;
  skills: SoldierSkill[];
  enemyOnly?: boolean;
  race?: RaceId;
}

export interface BoonDef {
  id: string;
  name: string;
  classId: HeroClass | "any";
  reqLevel: number;
  bonus: string;
  stats: Partial<Stats>;
}

export interface WorldLocation {
  id: string;
  name: string;
  kind: LocationKind;
  realm: RealmId;
  x: number;
  y: number;
  blurb: string;
  difficulty: number;
  garrison: number;
  goldSpoils: number;
  spoils: Partial<Record<Resource, number>>;
  home?: boolean;
  /** Dragon nest or witches' coven. Absent on ordinary marks. */
  myth?: MythKind;
  temper?: LairTemper;
}

export interface RoadProgress {
  /** Wilderness hexes laid, counting from the first toward the far settlement. */
  built: number;
  /** 0 none, 1 track, 2 road, 3 highway. */
  grade: number;
}

export interface RealmDef {
  id: RealmId;
  name: string;
  blurb: string;
}

export interface CountryWorks {
  wall: number;
  barracks: number;
  farms: number;
  market: number;
}

export interface CountryState {
  gold: number;
  levy: number;
  souls: number;
  works: CountryWorks;
  stance: number;
  pact: PlayerPact;
  lastActDay: number;
}

export interface CountryRelation {
  a: CountryId;
  b: CountryId;
  status: DipStatus;
  until: number;
  heat: number;
}

export interface CountryDef {
  id: CountryId;
  name: string;
  realm: RealmId;
  capital: string;
  blurb: string;
  adjective: string;
  race: RaceId;
}

export interface SiteSteward {
  name: string;
  mood: StewardMood;
  /** 0–100. High works with you. Low picks a fight. */
  regard: number;
  /** Where regard settles if you leave them alone. */
  anchor: number;
  gold: number;
  levy: number;
  lastGiftDay: number;
  /** A deal with Thornvale, apart from their crown. */
  pact: StewardPact;
}

export interface SiteStatus {
  sackedUntil: number;
  hostility: number;
  lastRaidDay: number;
  growth?: number;
  raidWounds?: number;
  lastGrowthDay?: number;
  promotedKind?: LocationKind;
  lastWorldRaidDay?: number;
  lastWorldRaid?: "bandit" | "beast" | "dragon" | "witch";
  /** Living wyrms in a lair. Grows until the nest is slain. */
  dragons?: number;
  /** Named kit piled in a hoard. */
  hoard?: number;
  /** Day the mark returns. A huge number means it never does. */
  goneUntil?: number;
  /** Breed-ticks a full nest has sat undisturbed. Three, and it splits. */
  crowded?: number;
  /** A demon host holds this yard. */
  demonHeld?: boolean;
  /** Local agent. Runs the yard, then works with you, stays neutral, or fights. */
  steward?: SiteSteward;
}

export interface Quest {
  id: string;
  title: string;
  kind: "gather" | "hunt" | "recruit" | "diplomacy" | "raid" | "boss";
  locationId: string;
  desc: string;
  threat: number;
  rewardGold: number;
  rewardStanding: number;
  rewardXp: number;
  soldiersMax: number;
  extra?: string;
  spoils?: Partial<Record<Resource, number>>;
  foes?: "bandit" | "beast" | "dragon";
  /** Set when a terror is led by an ancient roost rather than a common nest. */
  dragonTemper?: LairTemper;
  trap?: boolean;
}

export interface LogEntry {
  id: string;
  day: number;
  text: string;
  tone: "neutral" | "good" | "bad" | "warn";
}

export interface Combatant {
  id: string;
  name: string;
  side: CombatSide;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  atk: number;
  def: number;
  spd: number;
  mag: number;
  isBoss?: boolean;
  soldierType?: SoldierType;
  count?: number;
  /** Civilians armed only for this settlement defense. Deaths cut population, not the levy. */
  conscript?: boolean;
}

export interface CombatState {
  id: string;
  title: string;
  questId?: string;
  locationId?: string;
  round: number;
  turn: CombatSide;
  allies: Combatant[];
  enemies: Combatant[];
  log: string[];
  defending: boolean;
  unitOffers?: { soldierType: SoldierType; skillId: string }[];
  unitUsed?: SoldierType[];
  result?: "victory" | "defeat" | "fled";
  loot?: Item[];
  goldReward?: number;
  xpReward?: number;
  standingReward?: number;
  extraReward?: string;
}

export interface GameEvent {
  id: string;
  title: string;
  body: string;
  tone: "neutral" | "good" | "bad" | "warn";
  pending?: string;
  choices?: { id: string; label: string }[];
}

export interface Hero {
  name: string;
  classId: HeroClass;
  level: number;
  xp: number;
  hp: number;
  mp: number;
  wounded: number;
  spec?: string;
  subclass?: string;
  subrace?: string;
  skills: Record<string, number>;
  boons: string[];
  weaponId?: string;
  armorId?: string;
  petId?: string;
  trinketId?: string;
}

export type Season = "spring" | "summer" | "autumn" | "winter" | "mud";

export interface Rival {
  name: string;
  classId: HeroClass;
  grudge: number;
  dead: boolean;
  power: number;
}

export interface MercBand {
  days: number;
  knights: number;
  owed: number;
}

export interface UnitDrill {
  hp: number;
  atk: number;
  def: number;
}

export interface FieldArmy {
  id: string;
  locationId: string;
  realm: RealmId;
  soldiers: Partial<Record<SoldierType, number>>;
  sentDay: number;
  returnDay: number;
  hexes?: number;
  /** Days to march one way. */
  oneWay?: number;
  /** The raid was fought on the day the army arrived. */
  fought?: boolean;
}

export interface InboundMarch {
  id: string;
  fromId: string;
  toId: string;
  kind: "raid" | "dragon" | "witch";
  arriveDay: number;
  label: string;
  hexes?: number;
  dragons?: number;
  ancient?: boolean;
}

export interface GameState {
  version: number;
  seed: number;
  rng: number;
  day: number;
  screen: Screen;
  tab: PlayTab;
  tutorial: boolean;
  tutorialStep: number;
  weather: Weather;
  standing: number;
  gold: number;
  silver: number;
  copper: number;
  resources: Record<Resource, number>;
  prices: Record<Resource, number>;
  labor: Record<Resource, number>;
  population: number;
  animals: number;
  buildings: Record<BuildingId, number>;
  soldiers: Record<SoldierType, number>;
  hero: Hero | null;
  inventory: Item[];
  quests: Quest[];
  combat: CombatState | null;
  event: GameEvent | null;
  log: LogEntry[];
  sites: Record<string, SiteStatus>;
  gameOver?: string;
  savedAt?: number;
  autoUnitSkills?: boolean;
  autoDeploy?: boolean;
  autoEvenArmy?: boolean;
  /** Incoming attacks are fought by the line, then the next one starts. */
  autoDefense?: boolean;
  autoLabor?: boolean;
  cityManager?: boolean;
  columnShare?: Partial<Record<SoldierType, number>>;
  patrolGuards?: number;
  race?: RaceId;
  countries?: Record<CountryId, CountryState>;
  relations?: CountryRelation[];
  armies?: FieldArmy[];
  /** Columns already on the road: settlements, covens, and dragons. */
  marches?: InboundMarch[];
  /** Settlements that will stand with Thornvale against Veshaal. */
  demonLeague?: string[];
  coalitionSurvived?: number;
  weatherStreak?: number;
  weatherKind?: Weather;
  plague?: number;
  gatesClosed?: boolean;
  merc?: MercBand | null;
  mercTurn?: number;
  rival?: Rival | null;
  unitRanks?: Partial<Record<SoldierType, UnitDrill>>;
  /** Battles this type has lived through. One level each. */
  unitVeterans?: Partial<Record<SoldierType, number>>;
  /** Dawns a hired wyrm still fights for the palisade. */
  drakeDays?: number;
  /** Roosts born when a full nest split. Slain ones stay in the list, dead. */
  roosts?: WorldLocation[];
  /** Every wyrm on the map is dead. They do not return. */
  dragonsExtinct?: boolean;
  /** Built roads, keyed by the two settlements they join. */
  roads?: Record<string, RoadProgress>;
}

export const RESOURCES: Resource[] = ["food", "wood", "stone", "herbs", "ore", "iron", "hide"];
export const MAX_BUILDING = 75;
export const MAX_LEVEL = 100;
export const COALITION_LEVEL = 50;
export const MAX_UNIT_RANK = 20;
export const MAX_VETERAN = 30;
export const SAVE_VERSION = 7;
export const SETTLEMENT_KINDS: LocationKind[] = ["hamlet", "town", "city", "fort", "castle"];
