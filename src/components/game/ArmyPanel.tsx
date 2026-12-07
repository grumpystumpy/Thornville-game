import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fieldedArmies } from "@/game/armies";
import { ENEMY_BEASTS, SOLDIERS } from "@/game/data/soldiers";
import { raceAllows, raceOf } from "@/game/data/races";
import { recruitCost, soldierCap, soldierCount, dailyUpkeep, unitUpkeep, trainedBase, unitRank, unitUpgradeCost, veteranOf } from "@/game/formulas";
import { useGame } from "@/game/store";
import { MAX_UNIT_RANK } from "@/game/types";
import type { SoldierType } from "@/game/types";

export function ArmyPanel() {
  const s = useGame();
  const cap = soldierCap(s);
  const used = soldierCount(s);
  const away = fieldedArmies(s).reduce((n, a) => n + Object.values(a.soldiers).reduce((x, v) => x + (v ?? 0), 0), 0);
  const canRecruit = s.buildings.barracks > 0 || s.buildings.recruitmentCenter > 0;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl">The levy</h2>
          <p className="text-sm text-muted">
            {used} of {cap} berths. Upkeep {dailyUpkeep(s).toFixed(1)}g each dawn. {raceOf(s.race).plural}. {raceOf(s.race).blurb} A drill raises every soldier of that kind — health +8, attack +1, or defense +1 — up to twenty times. Each battle a type survives raises its veteran level, up to thirty. Guards on the highway stay there: they do not hold the wall and they cannot march. Traders walk; merchants stay. Myth-beasts answer only opposing hosts — you cannot levy them.
            {away > 0 ? ` ${away} of the levy are on the road with a field army. They are not dead. They come back to the yard when that army returns.` : ""}
          </p>
        </div>
        {!canRecruit && <Badge variant="blood">Raise a barracks or recruitment center</Badge>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {SOLDIERS.filter((d) => !d.enemyOnly && (raceAllows(s.race, d.id) || (s.soldiers[d.id] ?? 0) > 0)).map((d) => {
          const n = s.soldiers[d.id];
          const cost = recruitCost(s, d.id);
          const locked = !canRecruit && d.id !== "guard";
          const forbidden = !raceAllows(s.race, d.id);
          const base = trainedBase(s, d.id);
          const ranks = unitRank(s, d.id);
          const drill = (stat: "hp" | "atk" | "def", label: string, gain: string) => {
            const price = unitUpgradeCost(s, d.id, stat);
            const maxed = ranks[stat] >= MAX_UNIT_RANK;
            return (
              <Button
                key={stat}
                size="sm"
                variant="outline"
                disabled={forbidden || maxed || s.gold < price}
                onClick={() => s.upgradeUnit(d.id as SoldierType, stat)}
              >
                {maxed ? `${label} ${MAX_UNIT_RANK}` : `${label} ${gain} · ${price}g`}
              </Button>
            );
          };
          return (
            <div key={d.id} className="flex flex-col gap-3 rounded-xl bg-surface p-4 shadow-border">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-xl">{d.name}</h3>
                  <p className="text-xs text-muted">{d.tags.join(" · ")}</p>
                </div>
                <Badge>{n}</Badge>
              </div>
              <p className="text-sm text-muted">{d.blurb}</p>
              <p className="text-xs text-subtle">{d.kit}</p>
              <p className="tabular text-xs text-subtle">
                HP {base.hp} · ATK {Math.round(base.atk * 10) / 10} · DEF {Math.round(base.def * 10) / 10} · SPD {d.stats.spd}
                {d.stats.mag ? ` · MAG ${d.stats.mag}` : ""} · {cost}g each · {unitUpkeep(d.id)}g/d
                {d.combat ? ` · Veteran ${veteranOf(s, d.id)}` : ""}
              </p>
              {d.combat && (
                <div className="flex flex-wrap gap-2">
                  {drill("hp", "HP", "+8")}
                  {drill("atk", "ATK", "+1")}
                  {drill("def", "DEF", "+1")}
                </div>
              )}
              {d.skills.length > 0 && (
                <ul className="space-y-1 text-xs text-muted">
                  {d.skills.map((sk) => (
                    <li key={sk.id}>
                      <span className="text-fg">{sk.name}</span> — {sk.desc}
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                {([1, 5, 10] as const).map((n) => (
                  <Button
                    key={n}
                    size="sm"
                    variant={n === 1 ? "default" : "secondary"}
                    disabled={locked || forbidden || used + n > cap || s.gold < cost * n}
                    onClick={() => s.recruit(d.id, n)}
                  >
                    {n}
                  </Button>
                ))}
              </div>
              {forbidden && (
                <p className="text-xs text-blood">
                  {raceOf(s.race).plural} will not levy {d.name.toLowerCase()}s.
                </p>
              )}
            </div>
          );
        })}
      </div>
      <div className="rounded-xl bg-surface p-4 shadow-border">
        <h3 className="font-display text-xl">Myth-beasts</h3>
        <p className="mt-1 text-sm text-muted">
          Opposing armies bind these. They never take a berth in Thornvale.
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {ENEMY_BEASTS.map((d) => (
            <li key={d.id} className="text-sm">
              <span className="text-fg">{d.name}</span>
              <span className="tabular text-muted">
                {" "}
                · HP {d.stats.hp} · ATK {d.stats.atk} · DEF {d.stats.def}
              </span>
              <p className="text-xs text-subtle">{d.blurb}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
