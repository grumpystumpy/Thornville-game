import type { BuildingDef, BuildingId } from "../types";

export const BUILDINGS: BuildingDef[] = [
  { id: "fort", name: "Fort", blurb: "The first keep. Each level adds 200 population room and 50 soldier berths.", category: "defense", baseGold: 80, wood: 40, stone: 50, defense: 4 },
  { id: "castle", name: "Castle", blurb: "A true seat of power. Each level adds 200 population room and 50 soldier berths.", category: "defense", baseGold: 220, wood: 80, stone: 140, defense: 6 },
  { id: "wall", name: "Wall", blurb: "Stone curtain walls. Backbone of hamlet defense.", category: "defense", baseGold: 40, wood: 10, stone: 60, defense: 2 },
  { id: "mote", name: "Moat", blurb: "A drowned ditch. Strong against charges and sieges.", category: "defense", baseGold: 35, wood: 8, stone: 20, defense: 3 },
  { id: "towers", name: "Towers", blurb: "Archer nests and watch fires along the perimeter.", category: "defense", baseGold: 55, wood: 20, stone: 40, defense: 4 },
  { id: "drawbridge", name: "Drawbridge", blurb: "Controls the only dry crossing. Slows raids on the gate.", category: "defense", baseGold: 30, wood: 35, stone: 15, defense: 1.5 },
  { id: "battlements", name: "Battlements", blurb: "Crenellations for defenders to fire and fall back.", category: "defense", baseGold: 28, wood: 12, stone: 30, defense: 2 },
  { id: "blacksmith", name: "Blacksmith", blurb: "Forges tools and repairs arms. Cheapens iron upkeep. Each level adds 0.2 defense to every soldier.", category: "military", baseGold: 45, wood: 20, stone: 20 },
  { id: "weaponSmith", name: "Weapon Smith", blurb: "Dedicated blades and heads. Raises soldier attack.", category: "military", baseGold: 60, wood: 18, stone: 22 },
  { id: "stable", name: "Stable", blurb: "Horses for knights and scouts. Speeds raids and improves cavalry.", category: "military", baseGold: 50, wood: 40, stone: 10 },
  { id: "trainingGround", name: "Training Ground", blurb: "Drills the levy. Each level adds 0.2 speed to every soldier, not attack.", category: "military", baseGold: 40, wood: 25, stone: 10 },
  { id: "barracks", name: "Barracks", blurb: "Bunks and kit. Required to recruit most soldiers. Each level adds 250 levy berths.", category: "military", baseGold: 55, wood: 35, stone: 20 },
  { id: "recruitmentCenter", name: "Recruitment Center", blurb: "Posters, pay, and oaths. Each level lowers recruit gold by 0.5%.", category: "military", baseGold: 48, wood: 20, stone: 12 },
  { id: "wizardsTower", name: "Wizard's Tower", blurb: "A spire of study. Empowers wizard soldiers and the hero's mag.", category: "magic", baseGold: 90, wood: 20, stone: 40 },
  { id: "arcaneShop", name: "Arcane Shop", blurb: "Scrolls, reagents, charms. Generates herbs-to-gold trade.", category: "magic", baseGold: 70, wood: 15, stone: 20 },
  { id: "herbalist", name: "Herbalist", blurb: "Drying racks and stills. +5% herb yield per level.", category: "production", baseGold: 25, wood: 12, stone: 8 },
  { id: "farms", name: "Farms", blurb: "Open fields. +15% food yield per level.", category: "production", baseGold: 20, wood: 15, stone: 5 },
  { id: "huntersShop", name: "Hunter's Shop", blurb: "Traps, bows, and hides. +5% hide yield per level.", category: "production", baseGold: 28, wood: 18, stone: 6 },
  { id: "lumberjack", name: "Lumberjack", blurb: "The great yard. +45% wood yield per level.", category: "production", baseGold: 22, wood: 8, stone: 6 },
  { id: "woodmanHut", name: "Woodman Hut", blurb: "Coppicing and charcoal. +5% wood yield per level.", category: "production", baseGold: 16, wood: 10, stone: 4 },
  { id: "stoneMason", name: "Stone Mason", blurb: "Quarries and dressing yards. +5% stone yield per level.", category: "production", baseGold: 32, wood: 10, stone: 12 },
  { id: "butcher", name: "Butcher", blurb: "Provides food: 1.5 per level times hunter shop level.", category: "production", baseGold: 24, wood: 12, stone: 8 },
  { id: "goldMine", name: "Gold Mine", blurb: "A thin seam: 0.5 gold a level through level 7. Each level after that adds 5 gold.", category: "production", baseGold: 48, wood: 18, stone: 30 },
  { id: "newcomersYard", name: "Newcomers' Yard", blurb: "Cots and a pot. Each level brings 2 more souls at dawn, if the hamlet has room.", category: "civic", baseGold: 26, wood: 18, stone: 8 },
  { id: "infirmary", name: "Infirmary", blurb: "Each level gives fallen soldiers a 0.09% chance to live, up to the field hospital's limit, and heals the warden 1% of their health.", category: "military", baseGold: 42, wood: 16, stone: 14 },
  { id: "fieldHospital", name: "Field Hospital", blurb: "Sets how many soldiers can be saved in one battle: 10 per level. The infirmary supplies the chance.", category: "military", baseGold: 55, wood: 22, stone: 12 },
  { id: "housing", name: "Housing", blurb: "Cottages and tenements. Each level adds 20 extra population room.", category: "civic", baseGold: 18, wood: 22, stone: 10 },
  { id: "commons", name: "Commons", blurb: "A shared green. Each level adds room for 50 souls and costs 1 standing a day.", category: "civic", baseGold: 30, wood: 24, stone: 16 },
  { id: "tavern", name: "Tavern", blurb: "0.02 gold per level times population, nightly.", category: "civic", baseGold: 30, wood: 20, stone: 10 },
  { id: "inn", name: "Inn", blurb: "0.1 gold and 5 standing per 50 population. 3 travelers per level, 0.5 gold each.", category: "civic", baseGold: 40, wood: 25, stone: 15 },
  { id: "brewery", name: "Brewery", blurb: "Ale for the realm. +0.05 standing per level times population, and 0.005 gold per level times population.", category: "civic", baseGold: 36, wood: 18, stone: 12 },
  { id: "tradingPost", name: "Trading Post", blurb: "Invites 5 travelers per level into the region.", category: "trade", baseGold: 44, wood: 20, stone: 12 },
  { id: "highways", name: "Highways", blurb: "Traders and merchants earn road gold, plus 5% per highway level. That take is cut in half, then a quarter of a patrol guard's upkeep comes out.", category: "trade", baseGold: 50, wood: 30, stone: 25 },
  { id: "market", name: "Market", blurb: "Allows the sale of stockpiled resources for coin.", category: "trade", baseGold: 38, wood: 16, stone: 14 },
  { id: "constructionSupplier", name: "Construction Supplier", blurb: "Buy stone, wood, herbs, ore, iron, hide, and food with gold.", category: "trade", baseGold: 42, wood: 14, stone: 16 },
];

export const BUILDING_BY_ID: Record<BuildingId, BuildingDef> = Object.fromEntries(
  BUILDINGS.map((b) => [b.id, b]),
) as Record<BuildingId, BuildingDef>;

export const EMPTY_BUILDINGS = Object.fromEntries(BUILDINGS.map((b) => [b.id, 0])) as Record<BuildingId, number>;
