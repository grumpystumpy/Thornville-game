import { boardFor, footprint, hexKey, hexPixel, hexPoints, type RoadLink } from "@/game/hex";
import type { BuildingId, HeroClass, RoadProgress, Weather } from "@/game/types";

const SKY: Record<Weather, [string, string]> = {
  clear: ["#1c242c", "#3a4450"],
  overcast: ["#16181c", "#2a2e34"],
  rain: ["#12161c", "#243040"],
  storm: ["#0e1014", "#1c2430"],
  drought: ["#241c14", "#3c3428"],
  fog: ["#1a1c1c", "#3a3c3c"],
  frost: ["#141820", "#2c3440"],
  heat: ["#2a1c14", "#4a3424"],
};

export function ClassMark({ id, className }: { id: HeroClass; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      {id === "wizard" && (
        <>
          <path d="M24 6 L28 28 L24 42 L20 28 Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="24" cy="14" r="3" fill="currentColor" />
        </>
      )}
      {id === "sorcerer" && (
        <>
          <path d="M24 8 C18 16 16 22 24 40 C32 22 30 16 24 8 Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="24" cy="20" r="2.4" fill="currentColor" />
        </>
      )}
      {id === "warrior" && (
        <>
          <path d="M16 10 H32 V18 C32 28 24 38 24 38 C24 38 16 28 16 18 Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M24 10 V38" stroke="currentColor" strokeWidth="1.4" />
        </>
      )}
      {id === "monk" && (
        <>
          <circle cx="24" cy="24" r="12" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M24 12 V36 M12 24 H36" stroke="currentColor" strokeWidth="1.2" />
        </>
      )}
      {id === "rogue" && (
        <>
          <path d="M14 34 L24 8 L34 34" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M18 24 H30" stroke="currentColor" strokeWidth="1.4" />
        </>
      )}
      {id === "ranger" && (
        <>
          <path d="M10 30 Q24 8 38 30" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M24 12 V34" stroke="currentColor" strokeWidth="1.4" />
        </>
      )}
      {id === "cleric" && (
        <>
          <path d="M24 8 V40 M14 18 H34" stroke="currentColor" strokeWidth="1.8" />
        </>
      )}
      {id === "barbarian" && (
        <>
          <path d="M12 36 L24 10 L36 36" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M18 28 H30" stroke="currentColor" strokeWidth="1.6" />
        </>
      )}
    </svg>
  );
}

export function HamletScene({
  buildings,
  weather,
}: {
  buildings: Record<BuildingId, number>;
  weather: Weather;
}) {
  const [a, b] = SKY[weather] ?? SKY.clear;
  const wall = buildings.wall;
  const fort = buildings.fort;
  const castle = buildings.castle;
  const houses = buildings.housing;
  const farms = buildings.farms;
  const tower = buildings.towers + buildings.wizardsTower;
  const inn = buildings.inn + buildings.tavern;
  const smith = buildings.blacksmith + buildings.weaponSmith;
  const mote = buildings.mote;
  return (
    <svg viewBox="0 0 640 280" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Thornvale">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a4434" />
          <stop offset="1" stopColor="#22281e" />
        </linearGradient>
      </defs>
      <rect width="640" height="280" fill="url(#sky)" />
      {weather === "rain" || weather === "storm"
        ? Array.from({ length: 28 }).map((_, i) => (
            <line
              key={i}
              x1={20 + i * 22}
              y1="8"
              x2={8 + i * 22}
              y2="90"
              stroke="#8b96a3"
              strokeOpacity="0.25"
              strokeWidth="1"
            />
          ))
        : null}
      {weather === "fog" ? <rect width="640" height="280" fill="#c8ccc4" opacity="0.12" /> : null}
      <ellipse cx="520" cy="70" rx="28" ry="28" fill="#e8e2d6" opacity={weather === "clear" ? 0.18 : 0.06} />
      <path d="M0 170 C80 140 160 155 240 148 C340 138 420 160 520 150 C580 144 640 158 640 158 L640 280 L0 280 Z" fill="url(#hill)" />
      {farms > 0 &&
        [260, 300, 340, 380].slice(0, Math.min(4, 1 + Math.floor(farms / 8))).map((x) => (
          <g key={x} opacity="0.7">
            {Array.from({ length: 5 }).map((_, i) => (
              <line key={i} x1={x} y1={200 + i * 5} x2={x + 28} y2={200 + i * 5} stroke="#6a7d68" strokeWidth="1.2" />
            ))}
          </g>
        ))}
      {mote > 0 && (
        <path
          d="M70 210 C160 198 240 214 330 206 C400 200 500 214 580 208"
          fill="none"
          stroke="#3a4a58"
          strokeWidth={3 + Math.min(6, mote / 8)}
          opacity="0.7"
        />
      )}
      {wall > 0 && (
        <path
          d="M90 188 L160 176 L250 182 L340 170 L430 178 L540 168 L560 200 L90 210 Z"
          fill="#2a2622"
          stroke="#8b96a3"
          strokeOpacity="0.35"
          strokeWidth={1 + Math.min(4, wall / 12)}
        />
      )}
      {Array.from({ length: Math.min(6, 1 + houses) }).map((_, i) => {
        const x = 140 + i * 42;
        const h = 18 + (i % 3) * 4;
        return (
          <g key={i} transform={`translate(${x} 186)`}>
            <rect width="28" height={h} y={-h} fill="#2a2420" stroke="#c4b8a8" strokeWidth="0.9" />
            <path d={`M-2 ${-h} L14 ${-h - 10} L30 ${-h}`} fill="#1c1916" stroke="#9a9286" strokeWidth="0.8" />
          </g>
        );
      })}
      {inn > 0 && (
        <g transform="translate(390 168)">
          <rect width="36" height="32" fill="#1c1916" stroke="#9a9286" strokeWidth="0.9" />
          <path d="M-3 0 L18 -14 L39 0" fill="#141210" stroke="#6e675c" />
          <rect x="14" y="14" width="8" height="18" fill="#0c0b0a" />
        </g>
      )}
      {smith > 0 && (
        <g transform="translate(470 178)">
          <rect width="30" height="24" fill="#1a1614" stroke="#9a9286" strokeWidth="0.8" />
          <rect x="20" y="-10" width="6" height="14" fill="#3a322c" />
          <circle cx="23" cy="-14" r="6" fill="#a8483c" opacity="0.45" />
        </g>
      )}
      {tower > 0 && (
        <g transform="translate(220 120)">
          <rect width="16" height="70" fill="#1c1916" stroke="#8b96a3" strokeWidth="0.9" />
          <path d="M-4 0 L8 -16 L20 0" fill="#141210" stroke="#8b96a3" />
        </g>
      )}
      <g transform="translate(300 96)">
        <rect width={36 + Math.min(24, fort * 2)} height={90} fill="#241e1a" stroke="#e8e2d6" strokeWidth="1.2" />
        <rect x="12" y="50" width="12" height="40" fill="#0c0b0a" />
        <rect x="6" y="18" width="8" height="8" fill="#3a4450" />
        <rect x="22" y="18" width="8" height="8" fill="#3a4450" />
        {castle > 0 && (
          <>
            <rect x="36" y="-20" width="18" height="110" fill="#141210" stroke="#8b96a3" />
            <path d="M34 -20 L45 -36 L56 -20" fill="#1c1916" stroke="#8b96a3" />
          </>
        )}
      </g>
      {buildings.drawbridge > 0 && <rect x="268" y="200" width="48" height="6" fill="#3a322c" />}
      <path d="M0 248 H640" stroke="#6e675c" strokeOpacity="0.25" />
    </svg>
  );
}

const CHART_CELL = 100;
const CHART_GAP = 14;
const CHART_LABEL = 11;
const CHART_SLOTS: Record<string, { c: number; r: number; name: string }> = {
  vale: { c: 0, r: 0, name: "The Vale" },
  westmarch: { c: 1, r: 0, name: "Westmarch" },
  crownlands: { c: 2, r: 0, name: "Crownlands" },
  fenreach: { c: 0, r: 1, name: "Fenreach" },
  northwatch: { c: 1, r: 1, name: "Northwatch" },
};
const CHART_W = 3 * CHART_CELL + 2 * CHART_GAP;
const CHART_H = 2 * (CHART_CELL + CHART_LABEL) + CHART_GAP;

function chartAt(realm: string | undefined, x: number, y: number, chart?: boolean) {
  if (!chart) return { x, y };
  const slot = CHART_SLOTS[realm ?? ""] ?? CHART_SLOTS.vale!;
  return {
    x: slot.c * (CHART_CELL + CHART_GAP) + x,
    y: slot.r * (CHART_CELL + CHART_GAP + CHART_LABEL) + CHART_LABEL + y,
  };
}

export function WorldMap({
  selected,
  onSelect,
  locations,
  realm,
  routes,
  chart,
}: {
  selected?: string;
  onSelect: (id: string) => void;
  locations: { id: string; name: string; kind: string; x: number; y: number; realm?: string; home?: boolean; myth?: string; temper?: string; mood?: "friend" | "neutral" | "foe" }[];
  realm?: string;
  chart?: boolean;
  routes?: { id: string; x1: number; y1: number; x2: number; y2: number; realm1?: string; realm2?: string; kind: "trade" | "oath" | "crown" }[];
}) {
  const pins = locations;
  return (
    <svg viewBox={chart ? `0 0 ${CHART_W} ${CHART_H}` : "0 0 100 100"} className="h-full w-full" role="img" aria-label={chart ? "Trade routes" : "The realm"}>
      <rect width={chart ? CHART_W : 100} height={chart ? CHART_H : 100} fill="#12110f" />
      {chart ? (
        <>
          {Object.entries(CHART_SLOTS).map(([id, slot]) => {
            const x = slot.c * (CHART_CELL + CHART_GAP);
            const y = slot.r * (CHART_CELL + CHART_GAP + CHART_LABEL) + CHART_LABEL;
            return (
              <g key={id}>
                <text x={x + 2} y={y - 3} fontSize="5" fill="#8a8274">
                  {slot.name}
                </text>
                <rect x={x} y={y} width={CHART_CELL} height={CHART_CELL} fill="#161410" stroke="#2c2822" strokeWidth="0.6" />
              </g>
            );
          })}
          <text x={2 * (CHART_CELL + CHART_GAP) + 4} y={CHART_LABEL + CHART_CELL + CHART_GAP + 28} fontSize="4.2" fill="#e0b15a">
            Gold — your trade
          </text>
          <text x={2 * (CHART_CELL + CHART_GAP) + 4} y={CHART_LABEL + CHART_CELL + CHART_GAP + 40} fontSize="4.2" fill="#6fbf7a">
            Green — an oath
          </text>
          <text x={2 * (CHART_CELL + CHART_GAP) + 4} y={CHART_LABEL + CHART_CELL + CHART_GAP + 52} fontSize="4.2" fill="#a89068">
            Dashed — crown trade
          </text>
        </>
      ) : realm === "fenreach" ? (
        <>
          <path d="M0 40 C20 50 30 70 10 90 L0 100 Z" fill="#1a2420" />
          <path d="M20 80 C40 70 70 86 100 74 L100 100 L0 100 Z" fill="#161c18" />
          <ellipse cx="48" cy="52" rx="28" ry="14" fill="#1c2824" opacity="0.7" />
        </>
      ) : realm === "northwatch" ? (
        <>
          <path d="M0 0 L100 0 L100 28 C70 22 50 38 20 24 Z" fill="#1c242c" />
          <path d="M0 70 C30 58 60 78 100 62 L100 100 L0 100 Z" fill="#181c20" />
          <path d="M40 8 L48 28 L56 8" fill="none" stroke="#2a3440" strokeWidth="2" />
        </>
      ) : realm === "crownlands" ? (
        <>
          <path d="M8 70 C20 60 18 40 30 32 C44 22 40 18 55 20 C70 22 78 30 88 24" fill="none" stroke="#2a3228" strokeWidth="8" opacity="0.8" />
          <rect x="42" y="42" width="16" height="12" fill="#1c1814" opacity="0.5" />
          <path d="M0 80 C30 74 50 86 100 78 L100 100 L0 100 Z" fill="#1a1e18" />
        </>
      ) : realm === "westmarch" ? (
        <>
          <path d="M0 30 C20 18 40 28 60 16 C80 8 90 20 100 14 L100 0 L0 0 Z" fill="#1c2018" />
          <path d="M0 80 C24 68 50 84 100 70 L100 100 L0 100 Z" fill="#181c16" />
          <path d="M18 58 L56 28 L72 64" fill="none" stroke="#3a3a34" strokeWidth="0.4" />
        </>
      ) : (
        <>
          <path d="M8 70 C20 60 18 40 30 32 C44 22 40 18 55 20 C70 22 78 30 88 24" fill="none" stroke="#2a3228" strokeWidth="8" opacity="0.8" />
          <path d="M0 80 C30 74 50 86 100 78 L100 100 L0 100 Z" fill="#1a1e18" />
          <path d="M70 0 C80 20 90 30 100 28 L100 0 Z" fill="#1c242c" opacity="0.7" />
        </>
      )}
      {(routes ?? []).map((r) => {
        const a = chartAt(r.realm1, r.x1, r.y1, chart);
        const b = chartAt(r.realm2, r.x2, r.y2, chart);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const bend = Math.min(chart ? 16 : 7, len * 0.12);
        const cx = mx + (-dy / len) * bend;
        const cy = my + (dx / len) * bend;
        const stroke = r.kind === "oath" ? "#6fbf7a" : r.kind === "trade" ? "#e0b15a" : "#a89068";
        return (
          <path
            key={r.id}
            d={`M${a.x} ${a.y} Q${cx} ${cy} ${b.x} ${b.y}`}
            fill="none"
            stroke={stroke}
            strokeWidth={chart ? (r.kind === "crown" ? 0.9 : 1.35) : r.kind === "crown" ? 0.4 : 0.62}
            strokeDasharray={r.kind === "crown" ? (chart ? "3 2" : "1.5 1") : undefined}
            strokeLinecap="round"
            opacity={r.kind === "crown" ? 0.8 : 0.95}
          />
        );
      })}
      {pins.map((n) => {
        const at = chartAt(n.realm, n.x, n.y, chart);
        const on = selected === n.id;
        const home = !!n.home;
        const fill = home
          ? "#e8e2d6"
          : n.myth === "dragon"
            ? n.temper === "ancient"
              ? "#f2e2a0"
              : n.temper === "aggressive"
                ? "#d0453a"
                : n.temper === "passive"
                  ? "#3d9a56"
                  : "#8e8e93"
            : on
              ? "#c8ccd4"
              : n.myth === "witch"
                ? "#7a5a9a"
                : n.kind === "castle"
                  ? "#a8483c"
                  : n.kind === "fort"
                    ? "#8b96a3"
                    : n.kind === "city"
                      ? "#d4c4a0"
                      : "#9a9286";
        const r = on ? 3.2 : home ? 2.8 : n.kind === "castle" || n.kind === "city" ? 2.4 : 2.0;
        return (
          <g key={n.id} className="cursor-pointer" onClick={() => onSelect(n.id)}>
            {n.myth === "dragon" && n.temper === "ancient" && (
              <circle cx={at.x} cy={at.y} r={r + 1.6} fill="none" stroke="#f2e2a0" strokeWidth="0.35" />
            )}
            {n.mood === "friend" && !home && !n.myth && (
              <circle cx={at.x} cy={at.y} r={r + 1.35} fill="none" stroke="#3d9a56" strokeWidth="0.45" />
            )}
            {n.mood === "foe" && !home && !n.myth && (
              <circle cx={at.x} cy={at.y} r={r + 1.35} fill="none" stroke="#d0453a" strokeWidth="0.45" />
            )}
            {n.kind === "fort" ? (
              <rect x={at.x - r} y={at.y - r} width={r * 2} height={r * 2} fill={fill} />
            ) : n.kind === "castle" ? (
              <path d={`M${at.x} ${at.y - r * 1.4} L${at.x + r} ${at.y + r * 0.8} L${at.x - r} ${at.y + r * 0.8} Z`} fill={fill} />
            ) : (
              <circle cx={at.x} cy={at.y} r={r} fill={fill} />
            )}
            {on && <circle cx={at.x} cy={at.y} r="5.4" fill="none" stroke="#8b96a3" strokeWidth="0.4" />}
            <title>{n.name}</title>
            {(on || home || (chart && (n.kind === "city" || n.kind === "castle"))) && (
              <text x={at.x} y={Math.max(at.y - 5, 8)} fontSize={chart ? 3.6 : 3.4} fill="#e8e2d6" textAnchor="middle">
                {n.name}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function HexMap({
  locations,
  roads,
  selected,
  selectedRoad,
  onSelect,
  onSelectRoad,
  homeSpan,
}: {
  locations: {
    id: string;
    name: string;
    kind: string;
    x: number;
    y: number;
    realm: string;
    home?: boolean;
    myth?: string;
    temper?: string;
    mood?: "friend" | "neutral" | "foe";
  }[];
  roads?: Record<string, RoadProgress>;
  selected?: string;
  selectedRoad?: string;
  onSelect: (id: string) => void;
  onSelectRoad: (id: string) => void;
  homeSpan?: number;
}) {
  const board = boardFor(locations);
  const byId = new Map(locations.map((l) => [l.id, l]));
  const roadAt = new Map<string, { link: RoadLink; index: number }>();
  for (const link of board.links) {
    link.hexes.forEach((h, index) => {
      const k = hexKey(h);
      if (!roadAt.has(k) || link.id === selectedRoad) roadAt.set(k, { link, index });
    });
  }
  const placeKey = new Map<string, string>();
  for (const [id, h] of Object.entries(board.places)) placeKey.set(hexKey(h), id);
  const home = locations.find((l) => l.home);
  const homeHex = home ? board.places[home.id] : undefined;
  const sprawl = new Set<string>();
  if (homeHex && (homeSpan ?? 1) > 1) {
    for (const h of footprint(homeHex, homeSpan ?? 1)) sprawl.add(hexKey(h));
  }
  return (
    <svg viewBox={`${board.minX} ${board.minY} ${board.width} ${board.height}`} className="h-full w-full" role="img" aria-label="Hex map">
      <rect x={board.minX} y={board.minY} width={board.width} height={board.height} fill="#10120f" />
      {board.tiles.map((h) => {
        const k = hexKey(h);
        const place = byId.get(placeKey.get(k) ?? "");
        const road = roadAt.get(k);
        const prog = road ? roads?.[road.link.id] : undefined;
        const built = Math.max(0, Math.min(road?.link.hexes.length ?? 0, prog?.built ?? 0));
        const grade = built <= 0 ? 0 : Math.max(1, Math.min(3, prog?.grade ?? 1));
        const laid = !!road && road.index < built;
        const next = !!road && road.index === built && built < road.link.hexes.length;
        const n = Math.abs(h.q * 13 + h.r * 7);
        let fill = n % 7 === 0 ? "#1c2820" : n % 5 === 0 ? "#1a2218" : "#141a14";
        if (road && !place) fill = laid ? (grade >= 3 ? "#c4a36a" : grade >= 2 ? "#8a6840" : "#5c4a32") : next ? "#3a3224" : "#241e16";
        if (!place && sprawl.has(k) && !(road && laid)) fill = "#314034";
        const on = !!place && selected === place.id;
        const roadOn = !!road && selectedRoad === road.link.id;
        return (
          <polygon
            key={k}
            points={hexPoints(h.q, h.r)}
            fill={fill}
            stroke={roadOn ? "#e0b15a" : on ? "#c8ccd4" : "#2a332c"}
            strokeWidth={roadOn || on ? 1.4 : 0.6}
            className={place || road ? "cursor-pointer" : undefined}
            onClick={() => {
              if (place) onSelect(place.id);
              else if (road) onSelectRoad(road.link.id);
            }}
          >
            <title>{place ? place.name : sprawl.has(k) ? "Thornvale, grown past one hex" : road ? `${road.link.aName} to ${road.link.bName}` : "Wilderness"}</title>
          </polygon>
        );
      })}
      {locations.map((loc) => {
        const h = board.places[loc.id];
        if (!h) return null;
        const c = hexPixel(h.q, h.r);
        const on = selected === loc.id;
        const home = !!loc.home;
        const fill = home
          ? "#e8e2d6"
          : loc.myth === "dragon"
            ? loc.temper === "ancient"
              ? "#f2e2a0"
              : loc.temper === "aggressive"
                ? "#d0453a"
                : loc.temper === "passive"
                  ? "#3d9a56"
                  : "#8e8e93"
            : loc.myth === "witch"
              ? "#7a5a9a"
              : loc.kind === "castle"
                ? "#a8483c"
                : loc.kind === "fort"
                  ? "#8b96a3"
                  : loc.kind === "city"
                    ? "#d4c4a0"
                    : "#9a9286";
        const mood = loc.mood === "friend" ? "#3d9a56" : loc.mood === "foe" ? "#d0453a" : "";
        return (
          <g key={loc.id} className="cursor-pointer" onClick={() => onSelect(loc.id)}>
            {mood && <circle cx={c.x} cy={c.y} r={7.2} fill="none" stroke={mood} strokeWidth={1.1} />}
            {loc.kind === "fort" ? (
              <rect x={c.x - 3.2} y={c.y - 3.2} width={6.4} height={6.4} fill={fill} />
            ) : loc.kind === "castle" ? (
              <path d={`M${c.x} ${c.y - 4.6} L${c.x + 3.6} ${c.y + 3} L${c.x - 3.6} ${c.y + 3} Z`} fill={fill} />
            ) : (
              <circle cx={c.x} cy={c.y} r={home ? 3.6 : 3} fill={fill} />
            )}
            {(on || home || loc.kind === "city" || loc.kind === "castle") && (
              <text x={c.x} y={c.y - 8} fontSize="4.2" fill="#e8e2d6" textAnchor="middle">
                {loc.name}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
