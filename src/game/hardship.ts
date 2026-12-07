import { BUILDINGS } from "./data/buildings";
import { seasonBlurb, seasonOf } from "./formulas";
import { chance, id, pick } from "./rng";
import type { BuildingId, CombatState, Combatant, GameEvent, GameState, HeroClass, Item, Quest, Rival, SoldierType } from "./types";

const RIVAL_NAMES = ["Mara Half-Eye", "Sable Voss", "Harn of the Cut", "Ys the Unsworn", "Pell the Toll", "Bran Ashhand"];
const RIVAL_CLASSES: HeroClass[] = ["warrior", "rogue", "sorcerer", "wizard", "monk", "ranger", "cleric", "barbarian"];

export function ensureRival(s: GameState): GameState {
  if (s.rival) return s;
  const n = pick(s.rng, RIVAL_NAMES);
  const c = pick(n.state, RIVAL_CLASSES);
  const rival: Rival = { name: n.item, classId: c.item, grudge: 1, dead: false, power: 1 };
  return { ...s, rng: c.state, rival };
}

export function stampTraps(s: GameState, quests: Quest[], rng: number): { state: number; quests: Quest[] } {
  const eyes = (s.soldiers.scout ?? 0) + (s.soldiers.rogue ?? 0);
  let state = rng;
  const next = quests.map((q) => {
    if (q.kind !== "raid" && q.kind !== "boss") return q;
    const roll = chance(state, Math.max(0.06, 0.3 - eyes * 0.045));
    state = roll.state;
    if (!roll.hit) return q;
    const revealed = eyes >= 2;
    return {
      ...q,
      trap: true,
      threat: q.threat + (revealed ? 1 : 3),
      extra: revealed
        ? `${q.extra ?? ""} Scouts smell a lie — the column is larger than the tale.`.trim()
        : q.extra,
      desc: revealed ? q.desc : q.desc,
    };
  });
  return { state, quests: next };
}

export function maybeCurse(state: number, item: Item): { state: number; item: Item } {
  if (item.rarity !== "legendary") return { state, item: { ...item, identified: true } };
  const roll = chance(state, 0.42);
  if (!roll.hit) {
    return { state: roll.state, item: { ...item, identified: true, desc: item.desc } };
  }
  const kind = pick(roll.state, ["drain", "shame", "bait"] as const);
  return {
    state: kind.state,
    item: {
      ...item,
      cursed: true,
      identified: false,
      curse: kind.item,
      desc: "A named thing. It does not sit quietly. The arcane shop would know.",
    },
  };
}

export function withholdLevy(
  s: GameState,
  taken: Partial<Record<SoldierType, number>>,
): { state: GameState; taken: Partial<Record<SoldierType, number>> } {
  if (s.standing >= 80) return { state: s, taken };
  const guards = taken.guard ?? 0;
  if (guards < 1) return { state: s, taken };
  const bard = s.soldiers.bard ?? 0;
  const hold = Math.max(1, Math.ceil(guards * ((100 - s.standing) / 180) * (bard > 0 ? 0.45 : 1)));
  const kept = Math.max(0, guards - hold);
  if (kept === guards) return { state: s, taken };
  const ident = id("oath", s.rng);
  const log = {
    id: ident.id,
    day: s.day,
    text: `${hold} city guard refuse the march. Standing is ${Math.round(s.standing)}.${bard ? " The bard talks a few back onto the road." : ""}`,
    tone: "warn" as const,
  };
  return {
    state: { ...s, rng: ident.state, log: [log, ...s.log].slice(0, 80) },
    taken: { ...taken, guard: kept },
  };
}

function nickWork(s: GameState, ids: BuildingId[]): GameState {
  const hit = ids.find((id) => (s.buildings[id] ?? 0) > 0);
  if (!hit) return s;
  const name = BUILDINGS.find((b) => b.id === hit)?.name ?? hit;
  return {
    ...s,
    buildings: { ...s.buildings, [hit]: Math.max(0, s.buildings[hit] - 1) },
    log: [
      {
        id: `storm-work-${s.day}`,
        day: s.day,
        text: `The storm takes a level from the ${name}.`,
        tone: "bad" as const,
      },
      ...s.log,
    ].slice(0, 80),
  };
}

export function dawnHardship(s0: GameState): { state: GameState; event?: GameEvent } {
  let s = ensureRival(s0);
  const notes: string[] = [];
  const streak = s.weather === s.weatherKind ? (s.weatherStreak ?? 0) + 1 : 1;
  s = { ...s, weatherStreak: streak, weatherKind: s.weather };

  if ((s.weather === "drought" || s.weather === "frost" || s.weather === "heat") && streak >= 2) {
    const bite = 6 + streak * 3;
    s = {
      ...s,
      resources: { ...s.resources, food: Math.max(0, s.resources.food - bite) },
    };
    notes.push(`Famine, day ${streak}. The granary gives up ${bite} grain.`);
  }
  if (s.weather === "storm" && streak >= 2) {
    s = {
      ...s,
      resources: { ...s.resources, wood: Math.max(0, s.resources.wood - 4 * streak) },
    };
    notes.push(`The yard is shut. Storm-day ${streak} takes the timber.`);
    if (streak >= 3) {
      const nick = chance(s.rng, 0.55);
      s = { ...s, rng: nick.state };
      if (nick.hit) s = nickWork(s, ["towers", "wall", "battlements"]);
    }
  }
  if (s.resources.food > s.population * 6) {
    s = { ...s, prices: { ...s.prices, food: Math.max(0.4, Math.round(s.prices.food * 0.4 * 10) / 10) } };
    const spoil = (s.buildings.tradingPost ?? 0) * 3 + (s.buildings.market ?? 0);
    if (spoil > 0) s = { ...s, gold: Math.max(0, s.gold - spoil) };
    notes.push("Glut. Grain is worth a shrug, and the trading post takes the loss.");
  }

  const coming = s.day + 1;
  if ((coming - 1) % 20 === 0) notes.push(seasonBlurb(coming));

  if ((s.plague ?? 0) > 0) {
    const herb = s.buildings.herbalist ?? 0;
    const ward = (s.buildings.infirmary ?? 0) + (s.buildings.fieldHospital ?? 0);
    const loss = Math.max(1, Math.floor((s.population * (s.gatesClosed ? 0.015 : 0.04)) / (1 + herb * 0.2 + ward * 0.25)));
    s = {
      ...s,
      population: Math.max(5, s.population - loss),
      plague: Math.max(0, (s.plague ?? 0) - (s.gatesClosed ? 2 : 1) - Math.floor(ward / 2)),
    };
    notes.push(
      s.gatesClosed
        ? `The gates are shut. Fever takes ${loss}. Traders do not come.`
        : `Fever walks the cottages. ${loss} souls. The herbalist is the only argument.`,
    );
    if ((s.plague ?? 0) <= 0) {
      s = { ...s, plague: 0 };
      notes.push("The cough breaks.");
    }
  }

  let event: GameEvent | undefined;
  if (s.merc && s.merc.days > 0) {
    const band = s.merc;
    const days = band.days - 1;
    s = { ...s, merc: { ...band, days } };
    if (days <= 0) {
      event = {
        id: `merc-due-${s.day}`,
        title: "The sellswords name a price",
        body: `${band.knights} knights have eaten your bread for three dawns. They want ${band.owed} gold, a work pulled down, or they will stand in the next host that comes for the palisade.`,
        tone: "warn",
        pending: "merc-due",
        choices: [
          { id: "merc-pay", label: `Pay ${band.owed}g and send them off` },
          { id: "merc-work", label: "Give them a building level" },
          { id: "merc-turn", label: "Refuse. Let them turn." },
        ],
      };
    }
  }

  for (const text of notes) {
    const tone: "neutral" | "warn" =
      text.startsWith("Glut") || text.startsWith("Spring") || text.startsWith("Autumn") || text.startsWith("High") || text.startsWith("Winter") || text.startsWith("Mud")
        ? "neutral"
        : "warn";
    const ident = id("hard", s.rng);
    s = {
      ...s,
      rng: ident.state,
      log: [{ id: ident.id, day: s.day, text, tone }, ...s.log].slice(0, 80),
    };
  }
  return { state: s, event };
}

export function rollPressure(s: GameState): { state: GameState; event?: GameEvent } {
  if (s.event?.pending) return { state: s };
  const options = ["fever", "tax", "refugees", "spy", "merc", "plague"] as const;
  const p = pick(s.rng, [...options]);
  const state = p.state;
  let id = p.item;
  if (id === "merc" && s.merc) id = "fever";
  if (id === "plague" && s.day < 3) id = "tax";
  return { state: { ...s, rng: state }, event: pressureEvent(id, s) };
}

function pressureEvent(kind: string, s: GameState): GameEvent {
  if (kind === "fever") {
    return {
      id: `ch-fever-${s.day}`,
      title: "Fever",
      body: "A cough in the cottages. Herbs, coin, or let it walk.",
      tone: "bad",
      pending: "fever",
      choices: [
        { id: "fever-herbs", label: "Spend 6 herbs" },
        { id: "fever-coin", label: "Spend 18 gold" },
        { id: "fever-ignore", label: "Let it fester" },
      ],
    };
  }
  if (kind === "tax") {
    return {
      id: `ch-tax-${s.day}`,
      title: "Bandit tax",
      body: "Men on the road who are not yours. They name a price.",
      tone: "bad",
      pending: "tax",
      choices: [
        { id: "tax-pay", label: "Pay 14 gold" },
        { id: "tax-levy", label: "Send a guard. Keep the coin." },
        { id: "tax-refuse", label: "Refuse them" },
      ],
    };
  }
  if (kind === "refugees") {
    return {
      id: `ch-ref-${s.day}`,
      title: "Refugees",
      body: "A cart, a child, and a story about fire. They will eat.",
      tone: "neutral",
      pending: "refugees",
      choices: [
        { id: "ref-take", label: "Take them in" },
        { id: "ref-turn", label: "Turn them away" },
        { id: "ref-quarantine", label: "Hold them outside the gates" },
      ],
    };
  }
  if (kind === "spy") {
    return {
      id: `ch-spy-${s.day}`,
      title: "A curious traveler",
      body: "Too many questions about the drawbridge.",
      tone: "warn",
      pending: "spy",
      choices: [
        { id: "spy-bribe", label: "Pay 10g to have them watched" },
        { id: "spy-ignore", label: "Let them walk" },
        { id: "spy-gates", label: "Close the gates a while" },
      ],
    };
  }
  if (kind === "plague") {
    return {
      id: `ch-plague-${s.day}`,
      title: "The cough walks",
      body: "Fever is in the lane. Shut the gates and lose the traders, or leave them open and bury more.",
      tone: "bad",
      pending: "plague",
      choices: [
        { id: "plague-close", label: "Close the gates" },
        { id: "plague-open", label: "Leave them open" },
      ],
    };
  }
  return {
    id: `ch-merc-${s.day}`,
    title: "Sellswords at the ford",
    body: "Four knights will fight for you for three dawns. Then they will want gold, a work, or blood.",
    tone: "warn",
    pending: "merc-offer",
    choices: [
      { id: "merc-take", label: "Take the four" },
      { id: "merc-send", label: "Send them on" },
    ],
  };
}

function logLine(s: GameState, text: string, tone: "neutral" | "good" | "bad" | "warn"): GameState {
  const ident = id("ch", s.rng);
  return {
    ...s,
    rng: ident.state,
    log: [{ id: ident.id, day: s.day, text, tone }, ...s.log].slice(0, 80),
  };
}

export function resolveChoice(s0: GameState, choice: string): GameState {
  let s = { ...s0, event: null };
  if (choice === "fever-herbs") {
    if (s.resources.herbs < 6) return logLine({ ...s0, event: s0.event }, "Not enough herbs. The cough stays.", "bad");
    s = { ...s, resources: { ...s.resources, herbs: s.resources.herbs - 6 } };
    return logLine(s, "The herbalist spends the stores. The cough does not walk.", "good");
  }
  if (choice === "fever-coin") {
    if (s.gold < 18) return logLine({ ...s0, event: s0.event }, "The purse is short. The cough stays.", "bad");
    s = { ...s, gold: s.gold - 18 };
    return logLine(s, "Coin hires a second still. The lane stays quiet.", "good");
  }
  if (choice === "fever-ignore") {
    s = { ...s, plague: Math.max(s.plague ?? 0, 4) };
    return logLine(s, "You let it fester. Fever will walk for days.", "bad");
  }
  if (choice === "tax-pay") {
    if (s.gold < 14) return logLine({ ...s0, event: s0.event }, "The purse is short. They will not take a promise.", "bad");
    s = { ...s, gold: s.gold - 14, standing: Math.max(0, s.standing - 1) };
    return logLine(s, "You pay the road. They leave laughing.", "warn");
  }
  if (choice === "tax-levy") {
    const g = Math.max(0, (s.soldiers.guard ?? 0) - 1);
    s = { ...s, soldiers: { ...s.soldiers, guard: g }, standing: s.standing + 1 };
    return logLine(s, "A guard goes out. The coin stays. One does not come back.", "warn");
  }
  if (choice === "tax-refuse") {
    s = { ...s, gold: Math.max(0, s.gold - 22), standing: Math.max(0, s.standing - 6) };
    return logLine(s, "You refuse. They take more than they asked, and the tale is ugly.", "bad");
  }
  if (choice === "ref-take") {
    s = {
      ...s,
      population: s.population + 5,
      standing: s.standing + 3,
      resources: { ...s.resources, food: Math.max(0, s.resources.food - 8) },
    };
    return logLine(s, "Five souls come inside. The granary notices.", "neutral");
  }
  if (choice === "ref-turn") {
    s = { ...s, standing: Math.max(0, s.standing - 6) };
    return logLine(s, "You turn the cart. Standing follows them down the road.", "bad");
  }
  if (choice === "ref-quarantine") {
    s = { ...s, gatesClosed: true, population: s.population + 2, standing: s.standing + 1 };
    return logLine(s, "They camp outside. The gates stay shut. Traders will thin.", "warn");
  }
  if (choice === "spy-bribe") {
    if (s.gold < 10) return logLine({ ...s0, event: s0.event }, "Ten gold is the price. You do not have it.", "bad");
    s = { ...s, gold: s.gold - 10, standing: s.standing + 1 };
    return logLine(s, "A watch is bought. The questions stop.", "neutral");
  }
  if (choice === "spy-ignore") {
    s = { ...s, standing: Math.max(0, s.standing - 3), rival: s.rival ? { ...s.rival, grudge: s.rival.grudge + 1 } : s.rival };
    return logLine(s, "They walk. Somewhere a rival learns the drawbridge.", "warn");
  }
  if (choice === "spy-gates") {
    s = { ...s, gatesClosed: true };
    return logLine(s, "The gates close. No traveler, no tale, no inn-coin until you open them.", "warn");
  }
  if (choice === "plague-close") {
    s = { ...s, gatesClosed: true, plague: Math.max(s.plague ?? 0, 5) };
    return logLine(s, "Gates shut. The cough is caged with you, but it starves faster.", "warn");
  }
  if (choice === "plague-open") {
    s = { ...s, gatesClosed: false, plague: Math.max(s.plague ?? 0, 6), standing: Math.max(0, s.standing - 2) };
    return logLine(s, "The gates stay open. Fever will take the long way through the cottages.", "bad");
  }
  if (choice === "merc-take") {
    s = {
      ...s,
      soldiers: { ...s.soldiers, knight: (s.soldiers.knight ?? 0) + 4 },
      merc: { days: 3, knights: 4, owed: 40 },
    };
    return logLine(s, "Four knights take the yard. Three dawns, then a bill.", "warn");
  }
  if (choice === "merc-send") {
    return logLine(s, "You send the sellswords on. They remember the ford.", "neutral");
  }
  if (choice === "merc-pay") {
    const owed = s.merc?.owed ?? 40;
    const knights = s.merc?.knights ?? 4;
    if (s.gold < owed) return logLine({ ...s0, event: s0.event }, "The purse cannot pay them.", "bad");
    s = {
      ...s,
      gold: s.gold - owed,
      merc: null,
      soldiers: { ...s.soldiers, knight: Math.max(0, (s.soldiers.knight ?? 0) - knights) },
    };
    return logLine(s, "The knights are paid and gone.", "neutral");
  }
  if (choice === "merc-work") {
    const knights = s.merc?.knights ?? 4;
    const victim = BUILDINGS.find((b) => b.id !== "fort" && b.id !== "castle" && (s.buildings[b.id] ?? 0) > 0);
    if (!victim) return logLine({ ...s0, event: s0.event }, "Nothing stands to give them.", "bad");
    s = {
      ...s,
      buildings: { ...s.buildings, [victim.id]: Math.max(0, s.buildings[victim.id] - 1) },
      merc: null,
      soldiers: { ...s.soldiers, knight: Math.max(0, (s.soldiers.knight ?? 0) - knights) },
    };
    return logLine(s, `They pull a level off the ${victim.name} and ride.`, "bad");
  }
  if (choice === "merc-turn") {
    const knights = s.merc?.knights ?? 4;
    s = {
      ...s,
      merc: null,
      mercTurn: (s.mercTurn ?? 0) + knights,
      soldiers: { ...s.soldiers, knight: Math.max(0, (s.soldiers.knight ?? 0) - knights) },
      standing: Math.max(0, s.standing - 4),
    };
    return logLine(s, "The knights turn. They will stand in the next host that comes for you.", "bad");
  }
  return s;
}

export function dressHost(
  s: GameState,
  quest: Quest,
  enemies: Combatant[],
  rng: number,
): { state: number; enemies: Combatant[]; notes: string[]; mercSpent: boolean } {
  const notes: string[] = [];
  let state = rng;
  const next = [...enemies];
  let mercSpent = false;
  if ((s.mercTurn ?? 0) > 0 && (quest.kind === "raid" || quest.id.startsWith("defense") || quest.id.startsWith("coalition"))) {
    const n = s.mercTurn ?? 0;
    const ident = id("merc", state);
    state = ident.state;
    next.push({
      id: ident.id,
      name: `Turned knights ×${n}`,
      side: "enemy",
      hp: 46 * n,
      maxHp: 46 * n,
      mp: 0,
      maxMp: 0,
      atk: 8 * Math.sqrt(n),
      def: 7 * Math.sqrt(n),
      spd: 6,
      mag: 1,
      isBoss: false,
      count: n,
    });
    notes.push("The sellswords you refused are in the opposing line.");
    mercSpent = true;
  }
  const rival = s.rival;
  if (rival && !rival.dead && quest.kind !== "diplomacy" && quest.kind !== "gather") {
    const appear = chance(state, Math.min(0.62, 0.12 + rival.grudge * 0.07));
    state = appear.state;
    if (appear.hit) {
      const scale = 1.4 + rival.power * 0.35 + (quest.threat ?? 1) * 0.05;
      next.push({
        id: "rival",
        name: rival.name,
        side: "enemy",
        hp: Math.round(70 * scale),
        maxHp: Math.round(70 * scale),
        mp: 16,
        maxMp: 16,
        atk: Math.round(12 * scale),
        def: Math.round(8 * scale),
        spd: 9,
        mag: rival.classId === "wizard" || rival.classId === "sorcerer" || rival.classId === "cleric" ? 10 : 3,
        isBoss: true,
      });
      notes.push(`${rival.name} is on the field. Grudge ${rival.grudge}.`);
    }
  }
  if (quest.trap) {
    notes.push("The tale was a mouth. More steel than was promised.");
  }
  return { state, enemies: next, notes, mercSpent };
}

export function settleFight(s: GameState, result: "victory" | "defeat" | "fled" | undefined, facedRival: boolean): GameState {
  let next = s;
  if (!result) return next;
  if (facedRival && next.rival) {
    const name = next.rival.name;
    if (result === "victory") {
      next = { ...next, rival: { ...next.rival, dead: true } };
      next = logLine(next, `${name} falls and stays fallen.`, "good");
    } else {
      const rival = next.rival;
      next = {
        ...next,
        rival: { ...rival, grudge: rival.grudge + 2, power: rival.power + 1 },
      };
      next = logLine(next, `${name} lives. The grudge deepens.`, "bad");
    }
  } else if (result === "victory" && next.rival && !next.rival.dead) {
    next = { ...next, rival: { ...next.rival, grudge: next.rival.grudge + 1 } };
  }
  if (result === "defeat") {
    const bard = next.soldiers.bard ?? 0;
    const p = (next.standing < 60 ? 0.6 : next.standing < 100 ? 0.32 : 0.12) * (bard > 0 ? 0.4 : 1);
    const roll = chance(next.rng, p);
    next = { ...next, rng: roll.state };
    if (roll.hit) {
      const types = (Object.keys(next.soldiers) as SoldierType[]).filter((id) => (next.soldiers[id] ?? 0) > 0 && id !== "trader" && id !== "merchant");
      if (types.length) {
        const picked = pick(next.rng, types);
        next = { ...next, rng: picked.state };
        const lose = Math.min(next.soldiers[picked.item], 1 + (next.standing < 70 ? 1 : 0));
        next = { ...next, soldiers: { ...next.soldiers, [picked.item]: next.soldiers[picked.item] - lose } };
        next = logLine(next, `${lose} ${picked.item} break their oath and leave.`, "bad");
      }
    } else if (bard > 0) {
      next = logLine(next, "The bard holds the line. The oaths stick.", "good");
    }
  }
  return next;
}

export function curseDawn(s: GameState): GameState {
  if (!s.hero) return s;
  const worn = new Set([s.hero.weaponId, s.hero.armorId, s.hero.petId, s.hero.trinketId]);
  let next = s;
  for (const it of s.inventory) {
    if (!worn.has(it.id) || !it.cursed) continue;
    if (it.curse === "drain") {
      next = { ...next, hero: { ...next.hero!, hp: Math.max(1, next.hero!.hp - 5), wounded: Math.max(next.hero!.wounded, 1) } };
    } else if (it.curse === "shame") {
      next = { ...next, standing: Math.max(0, next.standing - 2) };
    } else if (it.curse === "bait") {
      next = { ...next, gold: Math.max(0, next.gold - 4), rival: next.rival && !next.rival.dead ? { ...next.rival, grudge: next.rival.grudge + 1 } : next.rival };
    }
  }
  return next;
}

export function identifyItem(s: GameState, itemId: string): GameState {
  if ((s.buildings.arcaneShop ?? 0) < 1) return s;
  if (s.gold < 12) return s;
  const item = s.inventory.find((i) => i.id === itemId);
  if (!item || item.identified) return s;
  const desc = item.cursed
    ? item.curse === "drain"
      ? "Cursed. It drinks the wearer's blood each dawn."
      : item.curse === "shame"
        ? "Cursed. The realm likes you less while it is worn."
        : "Cursed bait. Coin leaks, and a rival hears of it."
    : "Clean. The name is only a name.";
  return {
    ...s,
    gold: s.gold - 12,
    inventory: s.inventory.map((i) => (i.id === itemId ? { ...i, identified: true, desc } : i)),
  };
}

export function cleanseItem(s: GameState, itemId: string): GameState {
  if ((s.buildings.arcaneShop ?? 0) < 2 || s.gold < 28) return s;
  const item = s.inventory.find((i) => i.id === itemId);
  if (!item?.cursed || !item.identified) return s;
  return {
    ...s,
    gold: s.gold - 28,
    inventory: s.inventory.map((i) =>
      i.id === itemId ? { ...i, cursed: false, curse: undefined, desc: "The bite is gone. What remains is only steel." } : i,
    ),
  };
}

export function openGates(s: GameState): GameState {
  if (!s.gatesClosed) return s;
  return logLine({ ...s, gatesClosed: false }, "The gates open. Traders may return.", "neutral");
}

export function mudDelay(s: GameState, returnDay: number): { state: GameState; returnDay: number } {
  if (seasonOf(s.day) !== "mud") return { state: s, returnDay };
  const roll = chance(s.rng, 0.45);
  if (!roll.hit) return { state: { ...s, rng: roll.state }, returnDay };
  return { state: { ...s, rng: roll.state }, returnDay: returnDay + 1 };
}

export function absorbCombat(s: GameState, started: { state: number; combat: CombatState }): GameState {
  const spent = started.combat.log.some((l) => l.includes("sellswords"));
  return { ...s, rng: started.state, combat: started.combat, mercTurn: spent ? 0 : s.mercTurn };
}

export function curseNote(item: Item): string {
  if (!item.cursed) return "";
  if (!item.identified) return " · unnamed bite";
  return ` · curse: ${item.curse}`;
}
