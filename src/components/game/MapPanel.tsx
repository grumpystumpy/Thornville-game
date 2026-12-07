import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { COUNTRIES, COUNTRY_BY_ID } from "@/game/data/countries";
import { raceAllows, raceOf, raceOfLoc } from "@/game/data/races";
import { SOLDIER_BY_ID, SOLDIERS } from "@/game/data/soldiers";
import { REALM_BY_ID, REALMS, WORLD, WORLD_BY_ID, locationsInRealm, rememberRoosts } from "@/game/data/world";
import { armySlots, armySoldierCap, canSendArmy, fieldedArmies, travelDays } from "@/game/armies";
import { countryOfLoc, dipLabel, foesOf, relationOf } from "@/game/countries";
import { defenseScore, hamletHexes, onHand, raidSoldierCap } from "@/game/formulas";
import {
  dragonCount,
  dragonStackChance,
  hoardCount,
  livingLairs,
  placeLive,
  quarryShare,
  roostFeudChance,
} from "@/game/myths";
import {
  autoColumn,
  canRaid,
  effectiveKind,
  evenArmyColumn,
  garrisonOf,
  isSettlement,
  kindLabel,
  liveLocation,
  raidOnPlayerChance,
  raidThreat,
  siteOf,
} from "@/game/raid";
import { moodBlurb, moodLabel, stewardOf } from "@/game/stewards";
import { boardFor, expandCost, gradeLabel, improveCost, progressOf, roadToll } from "@/game/hex";
import { useGame } from "@/game/store";
import type { CountryId, LairTemper, RealmId, Resource, SiteStatus, SoldierType } from "@/game/types";
import { cn } from "@/lib/utils";
import { HexMap } from "./art";

function nestTemper(temper: LairTemper | undefined) {
  if (temper === "ancient") return "Ancient";
  if (temper === "aggressive") return "Aggressive";
  if (temper === "passive") return "Passive";
  return "Neutral";
}

export function MapPanel() {
  const s = useGame();
  rememberRoosts(s.roosts);
  const [mode, setMode] = useState<"crowns" | "places" | "routes">("crowns");
  const [realm, setRealm] = useState<RealmId>("vale");
  const [sel, setSel] = useState("thornvale");
  const [roadId, setRoadId] = useState<string | null>(null);
  const [crown, setCrown] = useState<CountryId>("vale");
  const realmLocs = locationsInRealm(realm).filter((l) => placeLive(s, l));
  const mapLocs = realmLocs;
  const locs = mapLocs.map((l) => liveLocation(s, l));
  const raw = mapLocs.find((l) => l.id === sel) ?? mapLocs.find((l) => l.home) ?? mapLocs[0];
  const loc = raw ? liveLocation(s, raw) : undefined;
  const cap = raidSoldierCap(s);
  const armyCap = armySoldierCap(s);
  const [taken, setTaken] = useState<Partial<Record<SoldierType, number>>>({});
  const used = useMemo(() => Object.values(taken).reduce((n, v) => n + (v ?? 0), 0), [taken]);
  const threat = raw ? raidThreat(s, raw) : 0;
  const gate = raw ? canRaid(s, raw) : { ok: false, reason: "Choose a mark." };
  const site = raw
    ? siteOf(s, raw.id)
    : ({ sackedUntil: 0, hostility: 0, lastRaidDay: 0, growth: 0, raidWounds: 0 } as SiteStatus);
  const garrison = raw ? garrisonOf(s, raw) : 0;
  const agent = raw ? stewardOf(s, raw) : null;
  const shownKind = raw ? effectiveKind(s, raw) : "hamlet";
  const living = livingLairs(s).length;
  const spoils = loc
    ? [loc.goldSpoils ? `${loc.goldSpoils}g` : null, ...Object.entries(loc.spoils).map(([r, n]) => (n ? `${n} ${r}` : null))].filter(
        (x): x is string => !!x,
      )
    : [];
  const homePin = WORLD_BY_ID.thornvale;
  const yourRoutes = WORLD.flatMap((l) => {
    if (!homePin || l.home || l.myth || !isSettlement(l.kind)) return [];
    const pact = s.sites?.[l.id]?.steward?.pact;
    if (pact !== "trade" && pact !== "oath") return [];
    return [{ id: l.id, name: l.name, pact, x1: homePin.x, y1: homePin.y, x2: l.x, y2: l.y, realm1: "vale" as const, realm2: l.realm, kind: pact as "trade" | "oath" }];
  });
  const crownRoutes = (s.relations ?? []).flatMap((rel) => {
    if (rel.status !== "trade") return [];
    const a = COUNTRY_BY_ID[rel.a];
    const b = COUNTRY_BY_ID[rel.b];
    const pa = a ? WORLD_BY_ID[a.capital] : undefined;
    const pb = b ? WORLD_BY_ID[b.capital] : undefined;
    if (!a || !b || !pa || !pb) return [];
    return [{ id: `${rel.a}-${rel.b}`, name: `${a.adjective} — ${b.adjective}`, x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, realm1: pa.realm, realm2: pb.realm, kind: "crown" as const }];
  });
  const pickRealm = (id: RealmId) => {
    setRealm(id);
    const next = locationsInRealm(id)[0];
    if (next) setSel(next.id);
    setRoadId(null);
    setTaken({});
  };
  useEffect(() => {
    if (s.autoEvenArmy) setTaken(evenArmyColumn(s, armyCap));
    else if (s.autoDeploy) setTaken(autoColumn(s, cap));
  }, [s.autoEvenArmy, s.autoDeploy, cap, armyCap, s.soldiers, s.columnShare, sel]);
  useEffect(() => {
    if (raw) setCrown(countryOfLoc(raw));
  }, [raw]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      <div className="overflow-hidden rounded-xl bg-surface shadow-border">
        <div className="flex flex-wrap gap-1 p-2">
          <button
            type="button"
            onClick={() => setMode("crowns")}
            className={cn(
              "min-h-11 rounded-sm px-3 text-xs uppercase tracking-wider text-muted hover:text-fg",
              mode === "crowns" && "bg-elevated text-fg shadow-border",
            )}
          >
            Crowns
          </button>
          <button
            type="button"
            onClick={() => setMode("places")}
            className={cn(
              "min-h-11 rounded-sm px-3 text-xs uppercase tracking-wider text-muted hover:text-fg",
              mode === "places" && "bg-elevated text-fg shadow-border",
            )}
          >
            Places
          </button>
          <button
            type="button"
            onClick={() => setMode("routes")}
            className={cn(
              "min-h-11 rounded-sm px-3 text-xs uppercase tracking-wider text-muted hover:text-fg",
              mode === "routes" && "bg-elevated text-fg shadow-border",
            )}
          >
            Routes
          </button>
        </div>
        <div className="flex flex-wrap gap-1 px-2 pb-2">
          {REALMS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => pickRealm(r.id)}
              className={cn(
                "min-h-11 rounded-sm px-3 text-xs uppercase tracking-wider text-muted hover:text-fg",
                realm === r.id && "bg-elevated text-fg shadow-border",
              )}
            >
              {r.name}
            </button>
          ))}
        </div>
        <div className="aspect-[4/3] sm:aspect-[16/10]">
          <HexMap
            locations={locs.map((l) => ({ ...l, mood: stewardOf(s, l)?.mood }))}
            roads={s.roads}
            selected={loc?.id}
            selectedRoad={roadId ?? undefined}
            onSelect={(id) => {
              setSel(id);
              setRoadId(null);
            }}
            onSelectRoad={setRoadId}
            homeSpan={hamletHexes(s.buildings)}
          />
        </div>
        <p className="px-3 pb-1 text-[10px] uppercase tracking-wider text-subtle">Each hex is about 1,500 fr across.</p>
        <div className="flex flex-wrap items-center gap-3 px-3 pb-1 text-[10px] uppercase tracking-wider text-subtle">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-fg" /> Hamlet
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 bg-accent" /> Fort
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 bg-blood" /> Castle
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#3d9a56]" /> Passive
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#8e8e93]" /> Neutral
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#d0453a]" /> Aggressive
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#f2e2a0]" /> Ancient
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#7a5a9a]" /> Coven
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 bg-[#5c4a32]" /> Track
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 bg-[#8a6840]" /> Road
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 bg-[#c4a36a]" /> Highway
          </span>
        </div>
        <div className="space-y-2 px-3 pb-3 pt-1">
          <p className="text-xs text-muted">
            Each settlement sits on its own hex, with wilderness between. Click a brown run of hexes to raise a road, then expand it hex by hex and improve it from track to highway. Every built hex pays each dawn: a track 0.2g, a road 0.45g, a highway 0.8g. Longer roads pay more. You earn {roadToll(s)}g from the map now. Trade pacts pay {yourRoutes.filter((r) => r.pact === "trade").length * 2}g. {crownRoutes.length} crown trade roads are not yours to build.
          </p>
          {boardFor(mapLocs).links
            .filter((link) => mode === "routes" || link.id === roadId || link.a === sel || link.b === sel)
            .map((link) => {
              const prog = progressOf(s, link);
              const expand = expandCost(s, link);
              const better = improveCost(s, prog.grade);
              const canExpand =
                prog.built < link.hexes.length && s.gold >= expand.gold && s.resources.wood >= expand.wood && s.resources.stone >= expand.stone;
              const canImprove =
                prog.built > 0 &&
                prog.grade < 3 &&
                s.gold >= better.gold &&
                s.resources.wood >= better.wood &&
                s.resources.stone >= better.stone &&
                s.resources.iron >= better.iron;
              return (
                <div key={link.id} className={cn("rounded-md bg-elevated p-2", roadId === link.id && "shadow-border")}>
                  <button type="button" className="text-left text-sm text-fg" onClick={() => setRoadId(link.id)}>
                    {link.aName} to {link.bName}
                  </button>
                  <p className="text-xs text-muted">
                    {prog.built <= 0
                      ? `${link.hexes.length} wilderness hexes. Nothing laid.`
                      : `${gradeLabel(prog.grade)} · ${prog.built}/${link.hexes.length} hexes`}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {prog.built <= 0 && (
                      <Button size="sm" variant="secondary" disabled={!canExpand} onClick={() => s.workRoad(link.id, "expand")}>
                        Build · {expand.gold}g, {expand.wood} wood, {expand.stone} stone
                      </Button>
                    )}
                    {prog.built > 0 && prog.built < link.hexes.length && (
                      <Button size="sm" variant="secondary" disabled={!canExpand} onClick={() => s.workRoad(link.id, "expand")}>
                        Expand · {expand.gold}g, {expand.wood} wood, {expand.stone} stone
                      </Button>
                    )}
                    {prog.built > 0 && prog.grade < 3 && (
                      <Button size="sm" variant="outline" disabled={!canImprove} onClick={() => s.workRoad(link.id, "improve")}>
                        Improve · {better.gold}g{better.iron ? `, ${better.iron} iron` : ""}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
        <div className="flex flex-wrap gap-2 p-3 pt-1">
          {mode === "crowns"
            ? COUNTRIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setCrown(item.id);
                    pickRealm(item.realm);
                  }}
                  className={cn("min-h-9 rounded-sm px-2 py-1 text-xs text-muted hover:text-fg", crown === item.id && "bg-elevated text-fg")}
                >
                  {item.name}
                </button>
              ))
            : locs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSel(item.id)}
                  className={cn("min-h-9 rounded-sm px-2 py-1 text-xs text-muted hover:text-fg", sel === item.id && "bg-elevated text-fg")}
                >
                  {item.name}
                </button>
              ))}
        </div>
        {(s.marches ?? []).length > 0 && (
          <ul className="space-y-1 border-t border-border px-3 py-2 text-xs text-muted">
            {(s.marches ?? []).map((m) => {
              const left = m.arriveDay - s.day;
              const when = left <= 0 ? "today" : `${left} ${left === 1 ? "day" : "days"} out`;
              return (
                <li key={m.id}>
                  {m.label} toward {WORLD_BY_ID[m.toId]?.name ?? m.toId}
                  {m.hexes ? ` · ${m.hexes} hexes` : ""} · {when}
                  {s.autoDefense && left > 0 ? " · auto defense waits" : ""}
                </li>
              );
            })}
          </ul>
        )}
        {fieldedArmies(s).length > 0 && (
          <ul className="space-y-1 border-t border-border px-3 py-2 text-xs text-muted">
            {fieldedArmies(s).map((a) => {
              const one = a.oneWay && a.oneWay > 0 ? a.oneWay : 1;
              const toFight = a.sentDay + one - s.day;
              const home = a.returnDay - s.day;
              const roster = (Object.entries(a.soldiers) as [SoldierType, number][])
                .filter(([, n]) => (n ?? 0) > 0)
                .map(([k, n]) => `${n} ${SOLDIER_BY_ID[k]?.name ?? k}`)
                .join(", ");
              const when = !a.fought && toFight > 0
                ? `${toFight} ${toFight === 1 ? "day" : "days"} out`
                : !a.fought
                  ? "the fight is today"
                  : home <= 0
                    ? "due home"
                    : `${home} ${home === 1 ? "day" : "days"} from home`;
              return (
                <li key={a.id}>
                  Army on {WORLD_BY_ID[a.locationId]?.name ?? a.locationId}
                  {roster ? ` · ${roster}` : ""} · {when}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {mode === "crowns" ? (
        <CrownCard id={crown} />
      ) : loc ? (
        <div className="rounded-xl bg-surface p-4 shadow-border">
          <p className="text-xs uppercase tracking-wider text-subtle">
            {REALMS.find((r) => r.id === loc.realm)?.name} ·{" "}
            {loc.myth === "dragon" ? (loc.temper === "ancient" ? "Ancient roost" : "Dragon lair") : loc.myth === "witch" ? "Coven" : kindLabel(shownKind)} ·{" "}
            {COUNTRY_BY_ID[countryOfLoc(loc)].name}
          </p>
          <h2 className="font-display text-3xl">{loc.name}</h2>
          <p className="mt-2 text-sm text-muted">{loc.blurb}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge>difficulty {loc.difficulty}</Badge>
            <Badge variant="blood">field threat {threat}</Badge>
            {!loc.home && <Badge variant="accent">garrison {garrison}</Badge>}
            {!loc.home && <Badge>{raceOf(raceOfLoc(loc)).plural}</Badge>}
            {(site.growth ?? 0) > 0 && <Badge>grown {site.growth}</Badge>}
            {site.hostility > 0 && <Badge variant="blood">hostility {site.hostility}</Badge>}
            {agent && (
              <Badge variant={agent.mood === "foe" ? "blood" : agent.mood === "friend" ? "moss" : "default"}>
                {moodLabel(agent.mood)}
              </Badge>
            )}
            {site.sackedUntil > s.day && <Badge variant="moss">sacked until d{site.sackedUntil}</Badge>}
            {site.demonHeld && <Badge variant="blood">demon held</Badge>}
          </div>
          {loc.home ? (
            <p className="mt-4 text-sm text-muted">
              This is the palisade. Every other settlement has a steward. A green ring works with you, a red ring will fight, and no ring means they are neutral until you give them a reason. After you reach level 10, bandits and mythical beasts begin to raid hamlets, towns, cities, and castles — including yours. Dragon interest {Math.round(quarryShare(s, loc.id) * 1000) / 10}%. From level 15 the realm has a 10% chance a wyrm-stack hunts, rising to 40% at level 100, split toward the largest shining places.
            </p>
          ) : loc.id === "veshaal" ? (
            <p className="mt-4 text-sm text-muted">
              Veshaal has been growing in the dark. Growth {site.growth ?? 0}.
              {(s.hero?.level ?? 1) < 50
                ? " It will not march, and it will not take a city, until you are level 50."
                : ` The horde is loose. ${WORLD.filter((l) => siteOf(s, l.id).demonHeld).length} yards are held. Allies in the league stand with you when demons are fought.`}
            </p>
          ) : (
            <>
              {site.promotedKind && site.promotedKind !== WORLD_BY_ID[loc.id]?.kind && (
                <p className="mt-3 text-sm text-accent">
                  Once a {kindLabel(WORLD_BY_ID[loc.id]?.kind ?? loc.kind).toLowerCase()}, now a {kindLabel(site.promotedKind).toLowerCase()}.
                </p>
              )}
              {(site.lastWorldRaidDay ?? 0) >= s.day - 3 && site.lastWorldRaid && (
                <p className="mt-3 text-sm text-blood">
                  {site.lastWorldRaid === "dragon"
                    ? "Wyrms"
                    : site.lastWorldRaid === "witch"
                      ? "Witches"
                      : site.lastWorldRaid === "beast"
                        ? "A mythical beast"
                        : "Bandits"}{" "}
                  struck here on day {site.lastWorldRaidDay}. The watch is thin.
                </p>
              )}
              {loc.myth === "dragon" && (
                <div className="mt-3 space-y-2 text-sm text-muted">
                  <p>
                    {nestTemper(loc.temper)} nest. {dragonCount(s, loc)} {dragonCount(s, loc) === 1 ? "wyrm" : "wyrms"}. Hoard of {hoardCount(s, loc)}. They breed every eight dawns unless the nest was raided. A raid only slows that growth. Raze the nest if you mean to end it. A full nest left alone splits. The best fighters only show that strength when the nest itself is attacked.
                  </p>
                  {loc.temper === "passive" && (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" disabled={s.gold < 80 || hoardCount(s, loc) < 1} onClick={() => s.bargainLair(loc.id)}>
                        Buy a shine · 80g
                      </Button>
                      <Button size="sm" variant="outline" disabled={s.gold < 160 || (s.drakeDays ?? 0) > 0} onClick={() => s.hireLair(loc.id)}>
                        Hire a wyrm · 160g · 4 dawns
                      </Button>
                    </div>
                  )}
                  {loc.temper === "aggressive" && <p>Aggressive. That harder fight is only here, if you attack the nest. On the hunt they are ordinary wyrms.</p>}
                  {loc.temper === "ancient" && (
                    <p>Pale scales and a deeper hoard. That strength is only at the nest, if you attack it. They make no bargains.</p>
                  )}
                  <Button size="sm" variant="secondary" disabled={!!s.combat || (s.hero?.wounded ?? 0) > 0} onClick={() => s.razeLair(loc.id)}>
                    Raze the nest
                  </Button>
                </div>
              )}
              {loc.myth === "witch" && (
                <p className="mt-3 text-sm text-muted">
                  Weak bodies, a hex that dulls armor. They haunt the woods and the roads of this realm. Burn the coven to clear it. A crowded world breeds another sooner.
                </p>
              )}
              {(shownKind === "hamlet" || shownKind === "town" || shownKind === "city") && !loc.myth && (
                <p className="mt-3 text-sm text-muted">
                  Dragon interest {Math.round(quarryShare(s, loc.id) * 1000) / 10}%. The hunt is {Math.round(dragonStackChance(s.hero?.level ?? 1) * 100)}% of dawns from level 15, up to 40% at level 100, and that chance is split by how large and bright a place is.
                </p>
              )}
              {isSettlement(shownKind) && agent && raw && (
                <>
                  <p className="mt-3 text-sm text-muted">
                    {agent.name} keeps this yard. Purse {agent.gold}g, levy {agent.levy}, regard {agent.regard}. {moodBlurb(agent.mood)}
                    {agent.pact === "oath"
                      ? " An oath holds."
                      : agent.pact === "trade"
                        ? " A trade road is open."
                        : ""}
                    {agent.mood === "foe"
                      ? ` Chance they raid you at dawn: ${Math.round(raidOnPlayerChance(s, loc, defenseScore(s)) * 100)}%.`
                      : agent.mood === "neutral" && site.hostility > 0
                        ? ` Hostility ${site.hostility}. Chance they raid you at dawn: ${Math.round(raidOnPlayerChance(s, loc, defenseScore(s)) * 100)}%.`
                        : ""}
                  </p>
                  <div className="mt-3 space-y-2">
                    <p className="text-xs uppercase tracking-wider text-subtle">Diplomacy</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" disabled={s.gold < 25} onClick={() => s.stewardGift(raw.id)}>
                        Gift 25g
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={s.gold < 40 || agent.pact !== "none" || agent.mood === "foe" || agent.regard < 42}
                        onClick={() => s.stewardTrade(raw.id)}
                      >
                        Open trade 40g
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={s.gold < 80 || agent.pact === "oath" || agent.regard < 58}
                        onClick={() => s.stewardOath(raw.id)}
                      >
                        Swear oath 80g
                      </Button>
                      {(agent.mood === "foe" || site.hostility > 0) && (
                        <Button size="sm" variant="ghost" disabled={s.gold < 35} onClick={() => s.stewardPeace(raw.id)}>
                          Ask peace 35g
                        </Button>
                      )}
                      {agent.pact !== "none" && (
                        <Button size="sm" variant="ghost" onClick={() => s.stewardBreak(raw.id)}>
                          Break off
                        </Button>
                      )}
                    </div>
                    {(agent.pact === "trade" || agent.pact === "oath") && (
                      <div className="space-y-1">
                        <p className="text-xs text-muted">Buy and sell with this yard. Trade is a little cheaper than the open road.</p>
                        {(["food", "wood", "stone"] as const).map((r) => (
                          <div key={r} className="flex items-center justify-between gap-2">
                            <span className="text-sm capitalize">{r}</span>
                            <div className="flex gap-1">
                              <Button size="sm" variant="ghost" disabled={s.gold < Math.max(1, Math.floor((s.prices[r] ?? 4) * 0.9 * 8))} onClick={() => s.stewardBuy(raw.id, r, 8)}>
                                Buy 8
                              </Button>
                              <Button size="sm" variant="ghost" disabled={(s.resources[r] ?? 0) < 8} onClick={() => s.stewardSell(raw.id, r, 8)}>
                                Sell 8
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
              {isSettlement(shownKind) && !agent && (
                <p className="mt-3 text-sm text-muted">
                  {s.countries?.[countryOfLoc(loc)]?.pact === "treaty"
                    ? "A treaty holds. This crown will not raid Thornvale."
                    : site.hostility <= 0
                      ? "Peaceful. They will not raid Thornvale unless you strike first."
                      : `Hostility ${site.hostility}. Chance they raid you at dawn: ${Math.round(raidOnPlayerChance(s, loc, defenseScore(s)) * 100)}%. Raise walls to lower it.`}
                </p>
              )}
              {site.demonHeld && (
                <p className="mt-3 text-sm text-blood">Demons hold this yard. They hit hard and barely wear armor.</p>
              )}
              {(s.hero?.level ?? 1) >= 50 && loc.id !== "veshaal" && !site.demonHeld && agent && agent.mood !== "foe" && (
                <Button
                  className="mt-3"
                  size="sm"
                  variant={(s.demonLeague ?? []).includes(loc.id) ? "secondary" : "outline"}
                  disabled={(s.demonLeague ?? []).includes(loc.id)}
                  onClick={() => s.joinDemonLeague(loc.id)}
                >
                  {(s.demonLeague ?? []).includes(loc.id) ? "Standing against Veshaal" : "Stand against Veshaal"}
                </Button>
              )}
              <p className="mt-4 text-sm text-muted">
                {isSettlement(shownKind)
                  ? `Lead a raid, or send an army, with up to ${cap} soldiers (20 × level). You may field ${armySlots(s)} ${armySlots(s) === 1 ? "army" : "armies"} at once (1 × level).`
                  : `An expedition. Up to ${cap} soldiers (20 × level). ${armySlots(s)} ${armySlots(s) === 1 ? "army" : "armies"} may be in the field.`}
              </p>
              {spoils.length > 0 && <p className="mt-2 text-xs text-accent">Spoils if the field is yours: {spoils.join(" · ")}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" onClick={() => setTaken(autoColumn(s, cap))}>
                  Fill raid
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setTaken(evenArmyColumn(s, armyCap))}>
                  Even army
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setTaken({})}>
                  Clear
                </Button>
              </div>
              <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={!!s.autoEvenArmy}
                  onChange={(e) => s.setAutoEvenArmy(e.target.checked)}
                  className="size-4 accent-accent"
                />
                Auto-send even armies (split the levy evenly up to {armyCap})
              </label>
              <ul className="mt-3 max-h-48 space-y-2 overflow-auto">
                {SOLDIERS.filter((d) => d.combat && !d.enemyOnly && onHand(s, d.id) > 0 && raceAllows(s.race, d.id)).map((d) => (
                  <li key={d.id}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>{d.name}</span>
                      <span className="tabular text-muted">
                        {taken[d.id] ?? 0}/{onHand(s, d.id)}
                      </span>
                    </div>
                    <Slider
                      value={[taken[d.id] ?? 0]}
                      max={onHand(s, d.id)}
                      step={1}
                      onValueChange={(v) => setTaken((t) => ({ ...t, [d.id]: v[0] ?? 0 }))}
                    />
                  </li>
                ))}
              </ul>
              {!gate.ok && <p className="mt-3 text-sm text-blood">{gate.reason}</p>}
              {used > cap && <p className="mt-2 text-sm text-blood">The warden can lead only {cap}.</p>}
              {loc.id !== "thornvale" && (
                <p className="mt-3 text-xs text-muted">
                  {(() => {
                    const trip = travelDays(s, "thornvale", loc.id, used > 0 ? taken : { guard: 1 });
                    return `${trip.hexes} hexes · about ${trip.fr.toLocaleString()} fr · ${trip.days} days each way. The slowest soldier, the weather, the ground, and an empty granary all change the march.`;
                  })()}
                </p>
              )}
              <Button className="mt-4 w-full" disabled={!gate.ok || used > cap} onClick={() => s.raidLocation(loc.id, taken)}>
                {isSettlement(shownKind) ? `Raid ${loc.name}` : `March on ${loc.name}`}
              </Button>
              {(() => {
                const armyGate = canSendArmy(s, loc.id, taken);
                return (
                  <>
                    {!armyGate.ok && used > 0 && <p className="mt-2 text-sm text-blood">{armyGate.reason}</p>}
                    <Button
                      className="mt-2 w-full"
                      variant="outline"
                      disabled={!armyGate.ok}
                      onClick={() => {
                        s.sendArmy(loc.id, taken);
                        setTaken({});
                      }}
                    >
                      Send army to {loc.name} ({fieldedArmies(s).length}/{armySlots(s)})
                    </Button>
                    <Button
                      className="mt-2 w-full"
                      variant="outline"
                      disabled={fieldedArmies(s).length >= armySlots(s) || !gate.ok}
                      onClick={() => {
                        const col = evenArmyColumn(s, armyCap);
                        s.sendArmy(loc.id, col);
                        setTaken({});
                      }}
                    >
                      Send even army to {loc.name}
                    </Button>
                  </>
                );
              })()}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function CrownCard({ id }: { id: CountryId }) {
  const s = useGame();
  const def = COUNTRY_BY_ID[id];
  const st = s.countries?.[id];
  const foes = foesOf(s, id);
  const others = COUNTRIES.filter((c) => c.id !== id);
  const canTrade = !!st && (st.pact !== "none" || st.stance >= 95);
  const goods: Resource[] = ["food", "wood", "iron"];
  if (!st) {
    return (
      <div className="rounded-xl bg-surface p-4 shadow-border">
        <p className="text-sm text-muted">The crowns have not yet been written. End a day to set the board, or begin a new watch.</p>
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-surface p-4 shadow-border">
      <p className="text-xs uppercase tracking-wider text-subtle">
        {REALMS.find((r) => r.id === def.realm)?.name} · capital {WORLD_BY_ID[def.capital]?.name}
      </p>
      <h2 className="font-display text-3xl">{def.name}</h2>
      <p className="mt-2 text-sm text-muted">{def.blurb}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Badge>levy {st.levy}</Badge>
        <Badge variant="accent">{st.gold}g</Badge>
        <Badge>souls {st.souls}</Badge>
        <Badge>stance {st.stance}</Badge>
        <Badge variant="accent">{raceOf(def.race).plural}</Badge>
        {st.pact !== "none" && <Badge variant="moss">{st.pact}</Badge>}
      </div>
      <p className="mt-3 text-xs text-muted">
        Walls {st.works.wall} · Barracks {st.works.barracks} · Farms {st.works.farms} · Market {st.works.market}
      </p>
      {st.pact === "treaty" && (
        <p className="mt-2 text-sm text-accent">A treaty. They will send a host when Thornvale is pressed, and may raid your foes in your name.</p>
      )}
      {st.pact === "trade" && <p className="mt-2 text-sm text-muted">Trade holds. They may send a thin column if the palisade is attacked.</p>}
      <ul className="mt-3 space-y-1 text-sm text-muted">
        {others.map((o) => {
          const rel = relationOf(s, id, o.id);
          return (
            <li key={o.id} className="flex items-center justify-between gap-2">
              <span>{o.name}</span>
              <Badge variant={rel.status === "war" ? "blood" : rel.status === "trade" ? "moss" : "default"}>
                {dipLabel(rel.status)}
                {rel.heat > 0 && rel.status === "war" ? ` · heat ${rel.heat}` : ""}
                {rel.until > s.day ? ` · d${rel.until}` : ""}
              </Badge>
            </li>
          );
        })}
      </ul>
      {foes.length > 0 && (
        <p className="mt-3 text-sm text-blood">
          At war with {foes.map((f) => COUNTRY_BY_ID[f].name).join(", ")}. They raid, storm, and pillage each other at dawn.
        </p>
      )}
      <div className="mt-4 grid gap-2">
        <Button size="sm" variant="secondary" disabled={s.gold < 40} onClick={() => s.countryTribute(id)}>
          Tribute 40g · +stance
        </Button>
        <Button size="sm" variant="outline" disabled={s.gold < 60 || st.stance < 70 || st.pact !== "none"} onClick={() => s.countryTradePact(id)}>
          Open trade 60g (stance 70)
        </Button>
        <Button size="sm" variant="outline" disabled={s.gold < 100 || st.stance < 50 || st.pact === "treaty"} onClick={() => s.countryTreaty(id)}>
          Treaty 100g (stance 50)
        </Button>
      </div>
      {foes.length > 0 && (
        <div className="mt-3 space-y-2">
          <p className="text-xs uppercase tracking-wider text-subtle">Broker a truce (150g, standing 110)</p>
          {foes.map((f) => (
            <Button key={f} size="sm" variant="ghost" disabled={s.gold < 150 || s.standing < 110} onClick={() => s.countryBroker(id, f)}>
              Truce with {COUNTRY_BY_ID[f].name}
            </Button>
          ))}
        </div>
      )}
      {canTrade && (
        <div className="mt-4 space-y-2">
          <p className="text-xs uppercase tracking-wider text-subtle">Trade road</p>
          {goods.map((r) => (
            <div key={r} className="flex items-center justify-between gap-2">
              <span className="text-sm capitalize">{r}</span>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => s.countryBuy(id, r, 10)}>
                  Buy 10
                </Button>
                <Button size="sm" variant="ghost" onClick={() => s.countrySell(id, r, 10)}>
                  Sell 10
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
