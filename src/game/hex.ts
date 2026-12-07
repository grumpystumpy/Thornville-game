import { WORLD } from "./data/world";
import type { GameState, RoadProgress, WorldLocation } from "./types";
import { SETTLEMENT_KINDS } from "./types";

export interface Hex {
  q: number;
  r: number;
}

export interface RoadLink {
  id: string;
  a: string;
  b: string;
  aName: string;
  bName: string;
  realm: string;
  hexes: Hex[];
}

export interface RealmBoard {
  tiles: Hex[];
  places: Record<string, Hex>;
  links: RoadLink[];
  minX: number;
  minY: number;
  width: number;
  height: number;
}

const HEX = 11;
const MIN_GAP = 5;
/** One map hex is about this many fr across. */
export const HEX_FR = 1500;

function farEnough(want: Hex, taken: Hex[]): Hex {
  for (let ring = 0; ring < 36; ring++) {
    for (let dq = -ring; dq <= ring; dq++) {
      for (let dr = -ring; dr <= ring; dr++) {
        if (ring !== 0 && Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) !== ring) continue;
        const h = { q: want.q + dq, r: want.r + dr };
        if (taken.every((p) => hexDist(p, h) >= MIN_GAP)) return h;
      }
    }
  }
  return { q: want.q + taken.length * MIN_GAP, r: want.r };
}

export function hexKey(h: Hex): string {
  return `${h.q},${h.r}`;
}

export function hexDist(a: Hex, b: Hex): number {
  return Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
}

/** The nearest `count` hexes around a center, the center first. */
export function footprint(center: Hex, count: number): Hex[] {
  const out: Hex[] = [center];
  const want = Math.max(1, Math.floor(count));
  for (let ring = 1; out.length < want && ring < 8; ring++) {
    for (let q = -ring; q <= ring && out.length < want; q++) {
      for (let r = -ring; r <= ring && out.length < want; r++) {
        const h = { q: center.q + q, r: center.r + r };
        if (hexDist(center, h) !== ring) continue;
        out.push(h);
      }
    }
  }
  return out;
}

/** Hexes between two places. Same realm uses the board. Other realms use the chart gap. */
export function hexesApart(aId: string, bId: string): number {
  const a = WORLD.find((l) => l.id === aId);
  const b = WORLD.find((l) => l.id === bId);
  if (!a || !b) return 4;
  if (a.id === b.id) return 1;
  if (a.realm === b.realm) {
    const board = boardFor(WORLD.filter((l) => l.realm === a.realm));
    const ha = board.places[a.id];
    const hb = board.places[b.id];
    if (ha && hb) return Math.max(1, hexDist(ha, hb));
  }
  const dx = (a.x - b.x) / 12;
  const dy = (a.y - b.y) / 14;
  return Math.max(8, Math.round(Math.hypot(dx, dy)));
}

function cubeRound(q: number, r: number): Hex {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  let rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
}

function hexLine(a: Hex, b: Hex): Hex[] {
  const n = hexDist(a, b);
  const out: Hex[] = [];
  let prev = "";
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const h = cubeRound(a.q + (b.q - a.q) * t, a.r + (b.r - a.r) * t);
    const key = hexKey(h);
    if (key === prev) continue;
    prev = key;
    out.push(h);
  }
  return out;
}

function isTown(loc: WorldLocation): boolean {
  return SETTLEMENT_KINDS.includes(loc.kind);
}

function linksFor(locs: WorldLocation[], places: Record<string, Hex>): RoadLink[] {
  const towns = locs.filter(isTown);
  const seen = new Set<string>();
  const links: RoadLink[] = [];
  for (const loc of towns) {
    const here = places[loc.id];
    if (!here) continue;
    const near = towns
      .filter((o) => o.id !== loc.id && places[o.id])
      .map((o) => ({ o, d: hexDist(here, places[o.id]!) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);
    for (const n of near) {
      const pair = [loc.id, n.o.id].sort();
      const id = `${pair[0]}|${pair[1]}`;
      if (seen.has(id)) continue;
      const hexes = hexLine(places[loc.id]!, places[n.o.id]!);
      if (hexes.length < 2) continue;
      seen.add(id);
      const a = pair[0] === loc.id ? loc : n.o;
      const b = a.id === loc.id ? n.o : loc;
      links.push({ id, a: a.id, b: b.id, aName: a.name, bName: b.name, realm: loc.realm, hexes });
    }
  }
  return links;
}

function nearestFree(want: Hex, taken: Set<string>): Hex {
  for (let ring = 0; ring < 10; ring++) {
    for (let dq = -ring; dq <= ring; dq++) {
      for (let dr = -ring; dr <= ring; dr++) {
        if (Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) !== ring) continue;
        const h = { q: want.q + dq, r: want.r + dr };
        if (!taken.has(hexKey(h))) return h;
      }
    }
  }
  return want;
}

function boundsOf(coords: Hex[]): Pick<RealmBoard, "tiles" | "minX" | "minY" | "width" | "height"> {
  let minQ = 0;
  let maxQ = 0;
  let minR = 0;
  let maxR = 0;
  coords.forEach((h, i) => {
    if (i === 0) {
      minQ = maxQ = h.q;
      minR = maxR = h.r;
    }
    minQ = Math.min(minQ, h.q);
    maxQ = Math.max(maxQ, h.q);
    minR = Math.min(minR, h.r);
    maxR = Math.max(maxR, h.r);
  });
  minQ -= 1;
  maxQ += 1;
  minR -= 1;
  maxR += 1;
  const tiles: Hex[] = [];
  for (let r = minR; r <= maxR; r++) {
    for (let q = minQ; q <= maxQ; q++) tiles.push({ q, r });
  }
  const pixels = tiles.map((h) => hexPixel(h.q, h.r));
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  pixels.forEach((p, i) => {
    if (i === 0) {
      minX = maxX = p.x;
      minY = maxY = p.y;
    } else {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  });
  const pad = HEX + 4;
  minX -= pad;
  minY -= pad;
  return { tiles, minX, minY, width: maxX - minX + pad, height: maxY - minY + pad };
}

export function realmBoard(locs: WorldLocation[]): RealmBoard {
  const sorted = [...locs].sort((a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id));
  const taken: Hex[] = [];
  const places: Record<string, Hex> = {};
  for (const loc of sorted) {
    const want = { q: Math.round(loc.x / 12), r: Math.round(loc.y / 14) };
    const h = farEnough(want, taken);
    taken.push(h);
    places[loc.id] = h;
  }
  const links = linksFor(sorted, places);
  const coords = [...taken];
  for (const link of links) coords.push(...link.hexes);
  return { places, links, ...boundsOf(coords.length ? coords : [{ q: 0, r: 0 }]) };
}

export function hexPixel(q: number, r: number): { x: number; y: number } {
  return {
    x: HEX * Math.sqrt(3) * (q + r / 2),
    y: HEX * 1.5 * r,
  };
}

export function hexPoints(q: number, r: number): string {
  const c = hexPixel(q, r);
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${c.x + HEX * Math.cos(angle)},${c.y + HEX * Math.sin(angle)}`);
  }
  return pts.join(" ");
}

const boards = new Map<string, { key: string; board: RealmBoard }>();

export function boardFor(
  locs: { id: string; name: string; kind: string; x: number; y: number; realm: string }[],
): RealmBoard {
  const realm = locs.find((l) => l.realm)?.realm ?? "vale";
  const scoped = locs.filter((l) => !l.realm || l.realm === realm);
  const key = scoped
    .map((l) => l.id)
    .sort()
    .join(",");
  const hit = boards.get(realm);
  if (hit?.key === key) return hit.board;
  const fixed = (scoped as WorldLocation[]).filter((l) => !l.id.startsWith("roost-"));
  const extras = (scoped as WorldLocation[]).filter((l) => l.id.startsWith("roost-"));
  const base = realmBoard((fixed.length ? fixed : scoped) as WorldLocation[]);
  if (!extras.length) {
    boards.set(realm, { key, board: base });
    return base;
  }
  const taken = new Set<string>();
  for (const h of Object.values(base.places)) taken.add(hexKey(h));
  for (const link of base.links) for (const h of link.hexes) taken.add(hexKey(h));
  const places = { ...base.places };
  for (const loc of extras) {
    const h = nearestFree({ q: Math.round(loc.x / 12), r: Math.round(loc.y / 14) }, taken);
    places[loc.id] = h;
    taken.add(hexKey(h));
  }
  const coords = [...Object.values(places)];
  for (const link of base.links) coords.push(...link.hexes);
  const board = { places, links: base.links, ...boundsOf(coords) };
  boards.set(realm, { key, board });
  return board;
}

let cachedLinks: RoadLink[] | null = null;

export function allLinks(): RoadLink[] {
  if (cachedLinks) return cachedLinks;
  const byRealm = new Map<string, WorldLocation[]>();
  for (const loc of WORLD) {
    const list = byRealm.get(loc.realm) ?? [];
    list.push(loc);
    byRealm.set(loc.realm, list);
  }
  cachedLinks = [...byRealm.values()].flatMap((locs) => realmBoard(locs).links);
  return cachedLinks;
}

export function linkById(id: string): RoadLink | undefined {
  return allLinks().find((l) => l.id === id);
}

export function progressOf(s: GameState, link: RoadLink): RoadProgress {
  const raw = s.roads?.[link.id];
  const built = Math.max(0, Math.min(link.hexes.length, Math.floor(Number(raw?.built) || 0)));
  let grade = Math.max(0, Math.min(3, Math.floor(Number(raw?.grade) || 0)));
  if (built <= 0) grade = 0;
  else if (grade < 1) grade = 1;
  return { built, grade };
}

export function gradeLabel(grade: number): string {
  if (grade >= 3) return "Highway";
  if (grade >= 2) return "Road";
  if (grade >= 1) return "Track";
  return "Wilderness";
}

export function expandCost(s: GameState, link: RoadLink): { gold: number; wood: number; stone: number } {
  const cut = (s.buildings.highways ?? 0) * 4;
  return {
    gold: Math.max(18, 36 + link.hexes.length * 3 - cut),
    wood: 6,
    stone: 4,
  };
}

export function improveCost(s: GameState, grade: number): { gold: number; wood: number; stone: number; iron: number } {
  const cut = (s.buildings.highways ?? 0) * 6;
  if (grade < 2) return { gold: Math.max(40, 90 - cut), wood: 10, stone: 8, iron: 0 };
  return { gold: Math.max(70, 150 - cut), wood: 8, stone: 12, iron: 4 };
}

function spend(
  s: GameState,
  cost: { gold: number; wood: number; stone: number; iron?: number },
): GameState | null {
  if (s.gold < cost.gold) return null;
  if ((s.resources.wood ?? 0) < cost.wood) return null;
  if ((s.resources.stone ?? 0) < cost.stone) return null;
  if ((cost.iron ?? 0) > (s.resources.iron ?? 0)) return null;
  return {
    ...s,
    gold: s.gold - cost.gold,
    resources: {
      ...s.resources,
      wood: s.resources.wood - cost.wood,
      stone: s.resources.stone - cost.stone,
      iron: s.resources.iron - (cost.iron ?? 0),
    },
  };
}

export function workRoad(s: GameState, linkId: string, act: "expand" | "improve"): GameState | null {
  const link = linkById(linkId);
  if (!link) return null;
  const prev = progressOf(s, link);
  let nextProg: RoadProgress;
  let cost: { gold: number; wood: number; stone: number; iron?: number };
  let text: string;
  if (act === "expand") {
    if (prev.built >= link.hexes.length) return null;
    cost = expandCost(s, link);
    nextProg = { built: prev.built + 1, grade: Math.max(1, prev.grade) };
    text =
      nextProg.built >= link.hexes.length
        ? `${link.aName} and ${link.bName} are joined. ${nextProg.built} hexes of ${gradeLabel(nextProg.grade).toLowerCase()}.`
        : prev.built === 0
          ? `A track is begun between ${link.aName} and ${link.bName}. ${nextProg.built} of ${link.hexes.length} hexes.`
          : `The road toward ${link.bName} reaches ${nextProg.built} of ${link.hexes.length} hexes.`;
  } else {
    if (prev.built <= 0 || prev.grade >= 3) return null;
    cost = improveCost(s, prev.grade);
    nextProg = { built: prev.built, grade: prev.grade + 1 };
    text = `${link.aName} to ${link.bName} is now a ${gradeLabel(nextProg.grade).toLowerCase()}.`;
  }
  const paid = spend(s, cost);
  if (!paid) return null;
  return {
    ...paid,
    roads: { ...(s.roads ?? {}), [link.id]: nextProg },
    log: [
      { id: `road-${link.id}-${paid.day}-${nextProg.built}-${nextProg.grade}`, day: paid.day, text, tone: "good" as const },
      ...(paid.log ?? []),
    ].slice(0, 80),
  };
}

/** Gold each dawn from roads on the map. Every built hex pays: track 0.2, road 0.45, highway 0.8. */
export function roadToll(s: GameState): number {
  let gold = 0;
  for (const link of allLinks()) {
    const p = progressOf(s, link);
    if (p.built <= 0 || p.grade <= 0) continue;
    const per = p.grade >= 3 ? 0.8 : p.grade >= 2 ? 0.45 : 0.2;
    gold += per * p.built;
  }
  return Math.round(gold * 10) / 10;
}
