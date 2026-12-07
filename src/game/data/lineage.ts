import type { HeroClass, RaceId, Stats } from "../types";

export interface LineagePick {
  id: string;
  name: string;
  desc: string;
  bonus: string;
  stats: Partial<Stats>;
}

function bonusLine(stats: Partial<Stats>): string {
  const bits: string[] = [];
  if (stats.hp) bits.push(`+${stats.hp} HP`);
  if (stats.mp) bits.push(`+${stats.mp} MP`);
  if (stats.atk) bits.push(`+${stats.atk} atk`);
  if (stats.def) bits.push(`+${stats.def} def`);
  if (stats.spd) bits.push(`+${stats.spd} avoid`);
  if (stats.mag) bits.push(`+${stats.mag} mag`);
  return bits.join(", ");
}

function pick(id: string, name: string, desc: string, stats: Partial<Stats>): LineagePick {
  return { id, name, desc, bonus: bonusLine(stats), stats };
}

/** Automatic gift from the people, once every 5 levels. */
export const RACE_FIVE: Record<RaceId, LineagePick> = {
  human: pick("human-stock", "Common Stock", "A little of every trade, and none of it wasted.", { hp: 2, atk: 1, def: 1 }),
  orc: pick("orc-tusk", "Tusk", "The arm gets heavier. The line gets shorter.", { hp: 4, atk: 2 }),
  troll: pick("troll-hide", "Hide", "Stone under the skin. Walls notice.", { hp: 8, def: 2 }),
  goblin: pick("goblin-skitter", "Skitter", "Small, quick, and already behind you.", { atk: 1, spd: 1 }),
  dwarf: pick("dwarf-lung", "Stone Lung", "A chest like a forge-bellows.", { hp: 4, def: 2 }),
  elf: pick("elf-sight", "Long Sight", "The arrow and the spell leave together.", { mag: 2, spd: 1 }),
};

/** Automatic gift from the class, once every 5 levels. Separate from the every-level growth. */
export const CLASS_FIVE: Record<HeroClass, LineagePick> = {
  wizard: pick("wiz-formula", "Formula", "The working gets cleaner.", { mag: 2, mp: 3 }),
  sorcerer: pick("sor-surge", "Surge", "The blood answers before the mouth does.", { mag: 2, hp: 2 }),
  warrior: pick("war-drill", "Drill", "Another morning on the yard.", { atk: 2, def: 1 }),
  monk: pick("monk-kata", "Kata", "The form, again, until it is bone.", { atk: 1, spd: 1, hp: 2 }),
  rogue: pick("rog-instinct", "Instinct", "You flinch the right way.", { atk: 1, spd: 1 }),
  ranger: pick("rn-trail", "Trailcraft", "The wood keeps teaching.", { atk: 1, spd: 1 }),
  cleric: pick("cl-office", "Office", "The prayer gets heavier.", { def: 1, mp: 2 }),
  barbarian: pick("bb-rage", "Rage", "The hurt keeps working.", { atk: 2, hp: 2 }),
};

/** Six bloodlines per people. Chosen once. The gift returns every 10 levels. */
export const SUBRACES: Record<RaceId, LineagePick[]> = {
  human: [
    pick("human-vale", "Vale-born", "Ditch, palisade, and a stubborn acre.", { def: 2 }),
    pick("human-crown", "Crownlander", "Levy drill from the king's road.", { atk: 2 }),
    pick("human-fen", "Fen-kin", "Reed-walkers. Hard to corner.", { hp: 2, spd: 1 }),
    pick("human-north", "Northman", "Winter in the blood.", { hp: 3 }),
    pick("human-river", "Riverman", "Barges, ropes, and a quick knife.", { atk: 1, spd: 1 }),
    pick("human-free", "Freeholder", "Yeoman stock. Own steel, own ground.", { atk: 1, def: 1 }),
  ],
  orc: [
    pick("orc-blood", "Bloodtusk", "The first cut is the argument.", { atk: 3 }),
    pick("orc-iron", "Ironjaw", "A face made for shields.", { def: 2, hp: 2 }),
    pick("orc-ash", "Ash-hide", "Burned once. Did not mind.", { hp: 4 }),
    pick("orc-warg", "Warg-kin", "Raised in the saddle.", { spd: 2 }),
    pick("orc-bone", "Bone-singer", "The old chants still bite.", { mag: 2 }),
    pick("orc-banner", "Black-banner", "A war-name and the bodies to match.", { atk: 2, hp: 2 }),
  ],
  troll: [
    pick("troll-bridge", "Bridge-kin", "They hold the span and the toll.", { def: 3 }),
    pick("troll-stone", "Stone-eater", "Meals of rubble. A bigger chest.", { hp: 5 }),
    pick("troll-rime", "Rime-back", "Ice in the joints, and still they move.", { hp: 3, def: 1 }),
    pick("troll-cave", "Cave-lord", "The deep hall answers to one voice.", { atk: 2, def: 2 }),
    pick("troll-moss", "Moss-giant", "Old growth. A little green magic.", { hp: 2, mag: 1 }),
    pick("troll-siege", "Siege-blood", "Born under a ram.", { atk: 3 }),
  ],
  goblin: [
    pick("goblin-red", "Redcap", "A bright hat and a brighter knife.", { atk: 2 }),
    pick("goblin-bog", "Bog-cut", "They do not sink. You do.", { spd: 2 }),
    pick("goblin-market", "Night-market", "Coins, curses, and no receipt.", { spd: 1, mag: 1 }),
    pick("goblin-scrap", "Scrap-king", "Armor made of other people's mistakes.", { def: 2 }),
    pick("goblin-tunnel", "Tunnel-run", "Already in the cellar.", { atk: 1, spd: 2 }),
    pick("goblin-hex", "Hex-finger", "A dirty little working.", { mag: 2 }),
  ],
  dwarf: [
    pick("dwarf-vein", "Ironvein", "Ore in the family and in the mail.", { def: 2, hp: 2 }),
    pick("dwarf-delve", "Deep-delver", "The dark is a workshop.", { def: 3 }),
    pick("dwarf-forge", "Forge-born", "Raised at the anvil's lip.", { atk: 2 }),
    pick("dwarf-hold", "Hold-guard", "The door is a relative.", { hp: 4 }),
    pick("dwarf-rune", "Rune-cutter", "Letters that hold heat.", { mag: 2 }),
    pick("dwarf-quarrel", "Quarrel-kin", "A short bow and a long memory.", { atk: 1, spd: 1 }),
  ],
  elf: [
    pick("elf-moon", "Moon-court", "Silver speech, silver working.", { mag: 2 }),
    pick("elf-thorn", "Thorn-archer", "The wood aims with them.", { atk: 2 }),
    pick("elf-ward", "Ward-blood", "A gate of song.", { def: 2 }),
    pick("elf-star", "Star-vale", "Light on their feet, even in mail.", { spd: 2 }),
    pick("elf-ash", "Winter-ash", "Pale, hard, and still growing.", { hp: 2, mag: 1 }),
    pick("elf-green", "Green-oath", "The grove keeps its promises.", { mag: 1, spd: 1 }),
  ],
};

/** Six callings per people. Chosen once. The gift returns every 10 levels. */
export const SUBCLASSES: Record<RaceId, LineagePick[]> = {
  human: [
    pick("human-arms", "Man-at-arms", "Paid steel. It shows up.", { atk: 2 }),
    pick("human-yeoman", "Yeoman", "Bow, bill, and a field to defend.", { atk: 1, def: 1 }),
    pick("human-hedge", "Hedge-wizard", "Ditch-magic. Unlicensed and effective.", { mag: 2 }),
    pick("human-sergeant", "Sergeant", "The line does what you say.", { def: 2 }),
    pick("human-outrider", "Outrider", "First on the road, last to be caught.", { spd: 2 }),
    pick("human-gate", "Gate Champion", "The palisade has a name, and it is yours.", { hp: 2, atk: 1 }),
  ],
  orc: [
    pick("orc-skull", "Skull-taker", "Trophies, and the strength to carry them.", { atk: 3 }),
    pick("orc-chief", "Banner-chief", "They rally because you are still standing.", { hp: 2, def: 1 }),
    pick("orc-lancer", "Warg-lancer", "The beast hits first.", { spd: 2, atk: 1 }),
    pick("orc-witch", "Pain-witch", "Hurt is a spell component.", { mag: 2 }),
    pick("orc-shield", "Shield-tusker", "A wall with opinions.", { def: 2 }),
    pick("orc-raid", "Raid-captain", "In, out, and the granary is lighter.", { atk: 2, hp: 2 }),
  ],
  troll: [
    pick("troll-break", "Wall-breaker", "Doors are a suggestion.", { atk: 3 }),
    pick("troll-ward", "Bridge-ward", "Nothing crosses without leave.", { def: 3 }),
    pick("troll-boulder", "Boulder-hurler", "A rock is a tactic.", { atk: 2, hp: 2 }),
    pick("troll-old", "Old-hide", "Years of bad weather, worn as armor.", { hp: 5 }),
    pick("troll-grudge", "Grudge-keeper", "They remember the slight. So do you.", { def: 2, atk: 1 }),
    pick("troll-oracle", "Cave-oracle", "The deep speaks through a large mouth.", { mag: 2 }),
  ],
  goblin: [
    pick("goblin-stab", "Stab-captain", "Five knives, one order.", { atk: 2 }),
    pick("goblin-swarm", "Swarm-boss", "The count is the weapon.", { spd: 2 }),
    pick("goblin-poison", "Poison-cook", "Supper with a thesis.", { atk: 1, mag: 1 }),
    pick("goblin-smith", "Scrap-smith", "If it fits, it is armor.", { def: 2 }),
    pick("goblin-thief", "Night-thief", "The lock was decorative.", { spd: 2, atk: 1 }),
    pick("goblin-shaman", "Shaman-rat", "A squeak that curses.", { mag: 2 }),
  ],
  dwarf: [
    pick("dwarf-breaker", "Ironbreaker", "The shield opens. Then you do.", { atk: 2, def: 1 }),
    pick("dwarf-thane", "Shield-thane", "The hold's door, wearing boots.", { def: 3 }),
    pick("dwarf-quarrelmaster", "Quarrelmaster", "Bolts by the crate.", { atk: 2 }),
    pick("dwarf-runesmith", "Runesmith", "Heat, letter, and edge.", { mag: 2 }),
    pick("dwarf-warden", "Deep-warden", "Nothing from below gets past.", { hp: 3, def: 1 }),
    pick("dwarf-oath", "Oath-forge", "A promise hammered in.", { atk: 2, hp: 2 }),
  ],
  elf: [
    pick("elf-archer", "Moon-archer", "One shaft. The right one.", { atk: 2 }),
    pick("elf-singer", "Ward-singer", "The spell is a chord.", { mag: 2 }),
    pick("elf-blade", "Thorn-blade", "Close, quiet, and leaf-sharp.", { atk: 1, spd: 1 }),
    pick("elf-duelist", "Star-duelist", "They miss. You do not.", { spd: 2 }),
    pick("elf-grove", "Grove-guard", "The trees lean your way.", { def: 2 }),
    pick("elf-knight", "Spell-knight", "Mail and a working, worn together.", { mag: 1, atk: 1 }),
  ],
};

export function subracesOf(race: RaceId | undefined): LineagePick[] {
  return SUBRACES[race ?? "human"] ?? SUBRACES.human;
}

export function subclassesOf(race: RaceId | undefined): LineagePick[] {
  return SUBCLASSES[race ?? "human"] ?? SUBCLASSES.human;
}

export function findLineage(list: LineagePick[], id: string | undefined): LineagePick | undefined {
  if (!id) return undefined;
  return list.find((x) => x.id === id);
}
