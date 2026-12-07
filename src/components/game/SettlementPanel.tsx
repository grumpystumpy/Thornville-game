import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { BUILDINGS } from "@/game/data/buildings";
import { raceOf } from "@/game/data/races";
import {
  WEATHER_BLURB,
  buildingDefense,
  canUpgradeN,
  highwayAmbushChance,
  homeDefenseWorks,
  idleLabor,
  laborMax,
  outlook,
  patrolOf,
  roadIncome,
  popCap,
  resourceYield,
  seasonBlurb,
  soldierCap,
  upgradeCostN,
  goldMineIncome,
  hamletHexes,
  WALL_BOW_ATK,
  WALL_BOW_DEF,
  WORKS_SHELTER,
} from "@/game/formulas";
import { useGame } from "@/game/store";
import type { BuildingId, Resource } from "@/game/types";
import { RESOURCES } from "@/game/types";
import { HamletScene } from "./art";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

const CATS = ["defense", "military", "production", "civic", "magic", "trade"] as const;

export function SettlementPanel() {
  const buildings = useGame((s) => s.buildings);
  const weather = useGame((s) => s.weather);
  const population = useGame((s) => s.population);
  const soldiers = useGame((s) => s.soldiers);
  const animals = useGame((s) => s.animals);
  const standing = useGame((s) => s.standing);
  const resources = useGame((s) => s.resources);
  const labor = useGame((s) => s.labor);
  const autoLabor = useGame((s) => s.autoLabor);
  const cityManager = useGame((s) => s.cityManager);
  const s = useGame.getState();
  const view = outlook({ ...s, buildings, weather, population, soldiers, animals, standing, resources, labor });
  const idle = idleLabor({ ...s, buildings, weather, population, soldiers, animals, standing, resources, labor });

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-xl bg-surface p-4 shadow-border lg:col-span-2">
        <p className="font-display text-lg">{seasonBlurb(s.day)}</p>
        <p className="mt-1 text-xs text-muted">
          {(s.weatherStreak ?? 0) > 1 ? `${s.weather} has held for ${s.weatherStreak} days. ` : ""}
          {(s.plague ?? 0) > 0 ? `Fever has ${s.plague} dawns left. ` : ""}
          {s.gatesClosed ? "The gates are shut. " : ""}
          {s.merc ? `Sellswords: ${s.merc.days} dawns left, then ${s.merc.owed}g. ` : ""}
          {s.rival && !s.rival.dead ? `${s.rival.name} holds a grudge of ${s.rival.grudge}.` : s.rival?.dead ? `${s.rival.name} is dead.` : ""}
        </p>
        {s.gatesClosed && (
          <Button size="sm" className="mt-2" variant="outline" onClick={() => useGame.getState().openGates()}>
            Open the gates
          </Button>
        )}
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-surface p-4 shadow-border lg:col-span-2">
        <input
          type="checkbox"
          checked={!!cityManager}
          onChange={(e) => useGame.getState().setCityManager(e.target.checked)}
          className="mt-0.5 size-4 accent-accent"
        />
        <span>
          <span className="block font-display text-lg text-fg">City manager</span>
          <span className="text-xs text-muted">
            A steward spends dawn coin on whatever the hamlet lacks most — grain, timber, walls, berths, housing. Leaves a pay-chest reserve. Turns on, it works at once.
          </span>
        </span>
      </label>
      <div className="self-start overflow-hidden rounded-xl bg-surface shadow-border">
        <div className="relative h-48 overflow-hidden sm:h-56">
          <HamletScene buildings={buildings} weather={weather} />
        </div>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          <Stat label="Souls" value={`${population}/${popCap(s)}`} />
          <Stat label="Berths" value={`${Object.values(soldiers).reduce((a, b) => a + b, 0)}/${soldierCap(s)}`} />
          <Stat label="Beasts" value={`${animals}`} />
          <Stat label="Defense" value={`${Math.round(view.defense)}`} />
        </div>
        <p className="px-4 pb-2 text-xs leading-relaxed text-muted">{homeDefenseWorks(s).line}</p>
        <p className="px-4 pb-4 text-xs leading-relaxed text-muted">
          {raceOf(s.race).plural}. {raceOf(s.race).blurb} {WEATHER_BLURB[weather]} Thornvale covers {hamletHexes(s.buildings)}{" "}
          {hamletHexes(s.buildings) === 1 ? "hex" : "hexes"}, about {hamletHexes(s.buildings) * 1500} fr across. Each extra hex adds grain, defense, souls, and standing.
        </p>
      </div>
      <div className="self-start rounded-xl bg-surface p-4 shadow-border">
        <h3 className="font-display text-xl">Tomorrow</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <Forecast label="Tax" value={`${view.income >= 0 ? "+" : ""}${view.income.toFixed(1)}g`} />
          <Forecast label="Levy" value={`-${view.upkeep.toFixed(1)}g`} warn={view.upkeep > view.income} />
          <Forecast
            label="Grain"
            value={`${view.food >= 0 ? "+" : ""}${view.food.toFixed(1)}`}
            warn={resources.food + view.food < 0}
          />
          <Forecast label="Souls" value={`${view.pop >= 0 ? "+" : ""}${view.pop}`} warn={standing < 100} />
          <Forecast label="Travelers" value={`${view.travelers}`} />
        </dl>
        <p className="mt-3 text-xs text-muted">
          Standing {Math.round(standing)}. Idle hands {idle}. Raise farms before the granary lies.
        </p>
      </div>
      <div className="rounded-xl bg-surface p-4 shadow-border lg:col-span-2">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-xl">Labor</h3>
            <p className="mt-1 text-xs text-muted">
              Each soul yields 0.1g, 0.5 food, and 0.5 of their assigned good. Sliders take from idle hands first.
            </p>
          </div>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md bg-elevated p-3 text-sm shadow-border">
            <input
              type="checkbox"
              checked={!!autoLabor}
              onChange={(e) => useGame.getState().setAutoLabor(e.target.checked)}
              className="mt-0.5 size-4 accent-accent"
            />
            <span>
              <span className="block text-fg">Auto-deploy labor</span>
              <span className="text-xs text-muted">Split every soul evenly across the seven crafts. Dawn rebalances when souls join or leave.</span>
            </span>
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {RESOURCES.map((r) => (
            <LaborRow key={r} r={r} locked={!!autoLabor} />
          ))}
        </div>
      </div>
      <PatrolRow />
      <div className="lg:col-span-2">
        <h3 className="mb-3 font-display text-2xl">Works</h3>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {CATS.map((cat) => (
            <div key={cat} className="rounded-xl bg-surface p-3 shadow-border">
              <p className="mb-2 text-xs uppercase tracking-wider text-subtle">{cat}</p>
              <ScrollArea className="h-64">
                <ul className="space-y-2 pr-2">
                  {BUILDINGS.filter((b) => b.category === cat).map((b) => (
                    <BuildingRow key={b.id} id={b.id} defense={cat === "defense"} />
                  ))}
                </ul>
              </ScrollArea>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-subtle">{label}</p>
      <p className="tabular font-display text-2xl">{value}</p>
    </div>
  );
}

function Forecast({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-md bg-elevated p-2 shadow-border">
      <dt className="text-xs uppercase tracking-wider text-subtle">{label}</dt>
      <dd className={cn("tabular font-display text-xl", warn && "text-blood")}>{value}</dd>
    </div>
  );
}

function LaborRow({ r, locked }: { r: Resource; locked?: boolean }) {
  const labor = useGame((s) => s.labor[r]);
  const setLabor = useGame((s) => s.setLabor);
  const yieldN = useGame((s) => resourceYield(s, r));
  const stock = useGame((s) => s.resources[r]);
  const max = useGame((s) => laborMax(s, r));
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="capitalize">{r}</span>
        <span className="tabular text-muted">
          {labor} · {yieldN.toFixed(1)}/d · {stock.toFixed(0)} stored
        </span>
      </div>
      <Slider
        value={[labor]}
        max={Math.max(max, 1)}
        step={1}
        disabled={locked}
        onValueChange={(v) => setLabor(r, v[0] ?? 0)}
      />
    </div>
  );
}

function PatrolRow() {
  const guards = useGame((s) => s.soldiers.guard ?? 0);
  const patrol = useGame((s) => patrolOf(s));
  const setPatrol = useGame((s) => s.setPatrol);
  const chance = useGame((s) => highwayAmbushChance(s));
  const road = useGame((s) => roadIncome(s));
  return (
    <div className="rounded-xl bg-surface p-4 shadow-border lg:col-span-2">
      <h3 className="font-display text-xl">Highway patrol</h3>
      <p className="mt-1 text-xs text-muted">
        Each trader or merchant on the road adds 0.5% to an ambush. Each city guard on patrol takes 1% off. Those guards only watch the highway — they do not hold the wall and they cannot march. Road gold is cut in half, then a quarter of a guard's usual upkeep comes out for each one posted. What remains is the road's income.
      </p>
      <div className="mt-3 mb-1 flex justify-between text-sm">
        <span>
          {patrol} of {guards} guards on the highway
        </span>
        <span className="tabular text-muted">
          {road >= 0 ? "+" : ""}
          {road.toFixed(1)}g/d from the road · ambush {(chance * 100).toFixed(1)}%
        </span>
      </div>
      <Slider value={[patrol]} max={Math.max(guards, 1)} step={1} disabled={guards < 1} onValueChange={(v) => setPatrol(v[0] ?? 0)} />
    </div>
  );
}

function BuildingRow({ id, defense }: { id: BuildingId; defense?: boolean }) {
  const level = useGame((s) => s.buildings[id]);
  const def = BUILDINGS.find((b) => b.id === id)!;
  const ok1 = useGame((s) => canUpgradeN(s, id, 1));
  const ok5 = useGame((s) => canUpgradeN(s, id, 5));
  const ok10 = useGame((s) => canUpgradeN(s, id, 10));
  const race = useGame((s) => s.race);
  const cost = upgradeCostN(id, level, 1, race);
  const upgrade = useGame((s) => s.upgradeBuilding);
  const per = def.defense ?? 0;
  const raceMul = raceOf(useGame.getState().race).buildingDef;
  const total = buildingDefense(id, level, raceMul);
  return (
    <li className="flex items-start justify-between gap-2 rounded-md bg-elevated p-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm text-fg">{def.name}</span>
          <Badge>{level}/75</Badge>
        </div>
        <p className="text-xs text-muted">{def.blurb}</p>
        {defense && per > 0 && (
          <p className="text-xs text-accent">
            +{per} defense / level · {total.toFixed(1)} now
          </p>
        )}
        {defense && (WORKS_SHELTER[id] ?? 0) > 0 && (
          <p className="text-xs text-fg">
            Gate fight, each level: +{WORKS_SHELTER[id]} defense to every defender
            {id === "wall" ? `, plus +${WALL_BOW_ATK} attack and +${WALL_BOW_DEF} armor for bows` : ""}
          </p>
        )}
        {id === "goldMine" && (
          <p className="text-xs text-accent">
            {goldMineIncome(level).toFixed(1)}g each dawn
            {level <= 7 ? " · the vein opens after level 7" : ""}
          </p>
        )}
        <p className="tabular text-[11px] text-subtle">
          Next {cost.gold}g · {cost.wood} wood · {cost.stone} stone
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-1">
        <Button size="sm" variant={ok1 ? "default" : "ghost"} disabled={!ok1} onClick={() => upgrade(id, 1)}>
          +1
        </Button>
        <Button size="sm" variant="secondary" disabled={!ok5} onClick={() => upgrade(id, 5)}>
          +5
        </Button>
        <Button size="sm" variant="ghost" disabled={!ok10} onClick={() => upgrade(id, 10)}>
          +10
        </Button>
      </div>
    </li>
  );
}
