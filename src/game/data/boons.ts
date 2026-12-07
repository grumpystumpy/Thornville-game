import type { BoonDef, HeroClass, Stats } from "../types";

function b(
  id: string,
  name: string,
  classId: HeroClass | "any",
  reqLevel: number,
  bonus: string,
  stats: Partial<Stats> = {},
): BoonDef {
  return { id, name, classId, reqLevel, bonus, stats };
}

export const BOONS: BoonDef[] = [
  b("w-circle", "Circled Mind", "wizard", 5, "+6 MP, +2 mag", { mp: 6, mag: 2 }),
  b("w-ember", "Ember Scholar", "wizard", 10, "+4 mag", { mag: 4 }),
  b("w-ward", "Warded Flesh", "wizard", 15, "+6 HP, +3 def", { hp: 6, def: 3 }),
  b("w-high", "High Formula", "wizard", 20, "+5 mag, +4 MP", { mag: 5, mp: 4 }),
  b("w-grim", "Iron Grimoire", "wizard", 25, "+10 HP, +8 MP", { hp: 10, mp: 8 }),
  b("w-gate", "Gate-Touched", "wizard", 30, "+3 atk, +4 mag", { atk: 3, mag: 4 }),
  b("w-sanct", "Sanctum", "wizard", 35, "+6 def", { def: 6 }),
  b("w-meteor", "Meteorist", "wizard", 40, "+8 mag", { mag: 8 }),
  b("w-pall", "Palladium", "wizard", 45, "+16 HP, +5 def", { hp: 16, def: 5 }),
  b("w-arch", "Archsage", "wizard", 50, "+6 mag, +10 MP", { mag: 6, mp: 10 }),
  b("w-name", "Namebinder", "wizard", 55, "+4 atk, +6 mag", { atk: 4, mag: 6 }),
  b("w-live", "Living Theorem", "wizard", 60, "+8 HP, +4 mag, +3 def", { hp: 8, mag: 4, def: 3 }),

  b("s-blood", "Blood Spark", "sorcerer", 5, "+8 HP, +2 mag", { hp: 8, mag: 2 }),
  b("s-surge", "Surge Vein", "sorcerer", 10, "+4 mag, +2 spd", { mag: 4, spd: 2 }),
  b("s-scale", "Scale Gift", "sorcerer", 15, "+5 def, +8 HP", { def: 5, hp: 8 }),
  b("s-wild", "Wild Current", "sorcerer", 20, "+5 mag, +3 atk", { mag: 5, atk: 3 }),
  b("s-storm", "Storm Crown", "sorcerer", 25, "+4 spd, +3 mag", { spd: 4, mag: 3 }),
  b("s-heart", "Furnace Heart", "sorcerer", 30, "+14 HP, +2 def", { hp: 14, def: 2 }),
  b("s-chaos", "Chaos Mark", "sorcerer", 35, "+6 atk, +3 mag", { atk: 6, mag: 3 }),
  b("s-tempest", "Private Tempest", "sorcerer", 40, "+7 mag, +3 spd", { mag: 7, spd: 3 }),
  b("s-wyrm", "Wyrm Aspect", "sorcerer", 45, "+12 HP, +5 def", { hp: 12, def: 5 }),
  b("s-unbound", "Unbound", "sorcerer", 50, "+8 mag", { mag: 8 }),
  b("s-lineage", "Old Lineage", "sorcerer", 55, "+6 mag, +8 HP", { mag: 6, hp: 8 }),
  b("s-apex", "Apex Spark", "sorcerer", 60, "+5 atk, +5 mag, +5 HP", { atk: 5, mag: 5, hp: 5 }),

  b("v-oath", "Iron Oath", "warrior", 5, "+10 HP, +2 def", { hp: 10, def: 2 }),
  b("v-edge", "Weaponmaster", "warrior", 10, "+5 atk", { atk: 5 }),
  b("v-wall", "Shield Saint", "warrior", 15, "+6 def", { def: 6 }),
  b("v-blood", "Blooded", "warrior", 20, "+6 atk, +8 HP", { atk: 6, hp: 8 }),
  b("v-fort", "Fortitude", "warrior", 25, "+16 HP, +3 def", { hp: 16, def: 3 }),
  b("v-charge", "Heavy Charge", "warrior", 30, "+4 atk, +3 spd", { atk: 4, spd: 3 }),
  b("v-bastion", "Bastion", "warrior", 35, "+8 def, +10 HP", { def: 8, hp: 10 }),
  b("v-exec", "Executioner", "warrior", 40, "+8 atk", { atk: 8 }),
  b("v-unstop", "Unstoppable", "warrior", 45, "+20 HP, +4 atk", { hp: 20, atk: 4 }),
  b("v-lord", "Warlord", "warrior", 50, "+6 atk, +6 def", { atk: 6, def: 6 }),
  b("v-iron", "Iron Veins", "warrior", 55, "+24 HP, +5 def", { hp: 24, def: 5 }),
  b("v-legend", "Living Banner", "warrior", 60, "+8 atk, +8 def, +12 HP", { atk: 8, def: 8, hp: 12 }),

  b("m-root", "Rooted Stance", "monk", 5, "+3 def, +2 spd", { def: 3, spd: 2 }),
  b("m-palm", "Iron Palm", "monk", 10, "+4 atk, +2 mag", { atk: 4, mag: 2 }),
  b("m-flow", "River Flow", "monk", 15, "+5 spd", { spd: 5 }),
  b("m-body", "Tempered Body", "monk", 20, "+12 HP, +3 def", { hp: 12, def: 3 }),
  b("m-ki", "Deep Ki", "monk", 25, "+8 MP, +3 mag", { mp: 8, mag: 3 }),
  b("m-step", "Night Step", "monk", 30, "+6 spd, +3 atk", { spd: 6, atk: 3 }),
  b("m-stone", "Stone Root", "monk", 35, "+7 def", { def: 7 }),
  b("m-gale", "Gale Fist", "monk", 40, "+6 atk, +4 mag", { atk: 6, mag: 4 }),
  b("m-void", "Empty Sky", "monk", 45, "+8 spd, +8 HP", { spd: 8, hp: 8 }),
  b("m-lotus", "Lotus Break", "monk", 50, "+7 atk, +4 def", { atk: 7, def: 4 }),
  b("m-storm", "Inner Storm", "monk", 55, "+6 mag, +6 atk", { mag: 6, atk: 6 }),
  b("m-four", "Four Winds", "monk", 60, "+5 atk, +5 def, +5 spd", { atk: 5, def: 5, spd: 5 }),

  b("r-sleight", "Sleight", "rogue", 5, "+4 spd, +2 atk", { spd: 4, atk: 2 }),
  b("r-nick", "Quiet Blade", "rogue", 10, "+5 atk", { atk: 5 }),
  b("r-ghost", "Ghost Step", "rogue", 15, "+6 spd", { spd: 6 }),
  b("r-venom", "Venom Hand", "rogue", 20, "+6 atk, +2 mag", { atk: 6, mag: 2 }),
  b("r-luck", "Charmed Life", "rogue", 25, "+12 HP, +3 spd", { hp: 12, spd: 3 }),
  b("r-mark", "Marked Prey", "rogue", 30, "+7 atk", { atk: 7 }),
  b("r-shadow", "Second Shadow", "rogue", 35, "+5 def, +4 spd", { def: 5, spd: 4 }),
  b("r-kill", "Kill Silence", "rogue", 40, "+9 atk", { atk: 9 }),
  b("r-camp", "Campcraft", "rogue", 45, "+16 HP, +3 def", { hp: 16, def: 3 }),
  b("r-apex", "Apex Hunter", "rogue", 50, "+6 atk, +6 spd", { atk: 6, spd: 6 }),
  b("r-door", "Death's Door", "rogue", 55, "+8 atk, +8 HP", { atk: 8, hp: 8 }),
  b("r-night", "Night Market", "rogue", 60, "+5 atk, +5 spd, +5 def", { atk: 5, spd: 5, def: 5 }),

  b("rn-eye", "Fletcher's Eye", "ranger", 5, "+4 atk, +2 spd", { atk: 4, spd: 2 }),
  b("rn-hound", "Hound Oath", "ranger", 15, "+8 HP, +3 atk", { hp: 8, atk: 3 }),
  b("rn-trail", "Unmarked Trail", "ranger", 25, "+5 spd, +2 def", { spd: 5, def: 2 }),
  b("rn-heart", "Heartwood", "ranger", 40, "+7 atk, +6 HP", { atk: 7, hp: 6 }),
  b("rn-green", "Green Crown", "ranger", 55, "+6 atk, +5 spd", { atk: 6, spd: 5 }),

  b("cl-office", "First Office", "cleric", 5, "+8 HP, +2 def", { hp: 8, def: 2 }),
  b("cl-bell", "Bell-Ringer", "cleric", 15, "+4 mag, +4 MP", { mag: 4, mp: 4 }),
  b("cl-mercy", "Open Hands", "cleric", 25, "+12 HP, +3 def", { hp: 12, def: 3 }),
  b("cl-wrath", "Iron Psalm", "cleric", 40, "+5 mag, +4 atk", { mag: 5, atk: 4 }),
  b("cl-see", "See", "cleric", 55, "+6 def, +6 mag", { def: 6, mag: 6 }),

  b("bb-scar", "First Scar", "barbarian", 5, "+12 HP, +2 atk", { hp: 12, atk: 2 }),
  b("bb-hide", "Winter Hide", "barbarian", 15, "+6 def, +8 HP", { def: 6, hp: 8 }),
  b("bb-axe", "Axe Oath", "barbarian", 25, "+6 atk", { atk: 6 }),
  b("bb-unfall", "Still Standing", "barbarian", 40, "+18 HP, +4 atk", { hp: 18, atk: 4 }),
  b("bb-hill", "Hill-King", "barbarian", 55, "+8 atk, +8 def", { atk: 8, def: 8 }),

  b("g-scar", "Scarred Veteran", "any", 20, "+12 HP, +2 def", { hp: 12, def: 2 }),
  b("g-college", "War College", "any", 30, "+3 atk, +3 def", { atk: 3, def: 3 }),
  b("g-iron", "Iron Constitution", "any", 40, "+20 HP", { hp: 20 }),
  b("g-eye", "Killer's Eye", "any", 50, "+6 atk", { atk: 6 }),
  b("g-stone", "Stone Stance", "any", 60, "+8 def", { def: 8 }),
  b("g-relent", "Relentless", "any", 70, "+4 atk, +12 HP", { atk: 4, hp: 12 }),
  b("g-apex", "Apex Form", "any", 80, "+5 atk, +5 def, +5 mag", { atk: 5, def: 5, mag: 5 }),
  b("g-legend", "Living Legend", "any", 90, "+10 atk, +10 def, +30 HP", { atk: 10, def: 10, hp: 30 }),
];

export const BOON_BY_ID: Record<string, BoonDef> = Object.fromEntries(BOONS.map((x) => [x.id, x]));

export function boonSlots(level: number): number {
  return Math.floor(Math.max(0, level) / 5);
}

export function availableBoons(classId: HeroClass, level: number, taken: string[]): BoonDef[] {
  const have = new Set(taken);
  return BOONS.filter(
    (b) => (b.classId === classId || b.classId === "any") && b.reqLevel <= level && !have.has(b.id),
  );
}
