import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { SOLDIERS } from "@/game/data/soldiers";
import { WORLD_BY_ID, REALM_BY_ID } from "@/game/data/world";
import { raceAllows, raceOf, raceOfLoc } from "@/game/data/races";
import { onHand, raidSoldierCap } from "@/game/formulas";
import { travelDays } from "@/game/armies";
import { autoColumn } from "@/game/raid";
import { useGame } from "@/game/store";
import type { SoldierType } from "@/game/types";

export function QuestPanel() {
  const s = useGame();
  const cap = raidSoldierCap(s);
  const [taken, setTaken] = useState<Partial<Record<SoldierType, number>>>({});
  const used = useMemo(() => Object.values(taken).reduce((n, v) => n + (v ?? 0), 0), [taken]);
  const wounded = (s.hero?.wounded ?? 0) > 0;

  useEffect(() => {
    if (s.autoDeploy) setTaken(autoColumn(s, cap));
  }, [s.autoDeploy, cap, s.soldiers, s.columnShare]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl">Errands and raids</h2>
            <p className="text-sm text-muted">
              Each dawn posts 20 errands, 2–3 named bosses, and 8–10 field armies. The warden may lead {cap} soldiers.
            </p>
          </div>
          <Button
            disabled={wounded || !!s.combat || !s.quests.some((q) => q.kind !== "boss")}
            onClick={() => s.runErrands()}
          >
            Do errands
          </Button>
        </div>
        <p className="text-xs text-muted">Do errands fights what is already here today. A raid that is days out marches, and the fight waits for the day it arrives. Bosses stay for you.</p>
        {[...s.quests]
          .sort((a, b) => (a.kind === "boss" ? 0 : a.kind === "raid" ? 1 : 2) - (b.kind === "boss" ? 0 : b.kind === "raid" ? 1 : 2))
          .map((q) => {
          const loc = WORLD_BY_ID[q.locationId];
          const army = q.kind === "raid";
          return (
            <div key={q.id} className="rounded-xl bg-surface p-4 shadow-border">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-xl">{q.title}</h3>
                  <p className="text-xs uppercase tracking-wider text-subtle">
                    {q.kind === "boss" ? "boss" : army ? "army" : q.kind} · {loc?.name} · {loc?.kind}
                    {loc ? ` · ${REALM_BY_ID[loc.realm].name}` : ""}
                    {loc ? ` · ${raceOf(raceOfLoc(loc)).plural}` : ""}
                  </p>
                </div>
                <Badge variant={q.kind === "boss" ? "blood" : army ? "accent" : "default"}>threat {q.threat}</Badge>
              </div>
              <p className="mt-2 text-sm text-muted">{q.desc}</p>
              {q.extra && <p className="mt-1 text-xs text-accent">{q.extra}</p>}
              <p className="mt-2 tabular text-xs text-subtle">
                {q.rewardGold}g · {q.rewardXp} xp · standing {q.rewardStanding >= 0 ? "+" : ""}
                {q.rewardStanding}
                {(q.kind === "raid" || q.kind === "boss") &&
                  ` · ${(() => {
                    const d = travelDays(s, "thornvale", q.locationId).days;
                    return d <= 0 ? "today" : `${d} ${d === 1 ? "day" : "days"} out`;
                  })()}`}
              </p>
              <Button
                className="mt-3"
                disabled={wounded || !!s.combat || used > cap}
                onClick={() => s.beginQuest(q.id, taken)}
              >
                March
              </Button>
            </div>
          );
        })}
      </div>
      <aside className="h-fit rounded-xl bg-surface p-4 shadow-border">
        <h3 className="font-display text-xl">Column</h3>
        <p className="mb-3 tabular text-sm text-muted">
          {used}/{cap} taken
        </p>
        <div className="mb-3 flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setTaken(autoColumn(s, cap))}>
            Fill column
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setTaken({})}>
            Clear
          </Button>
        </div>
        {wounded && <p className="mb-2 text-sm text-blood">The warden is wounded and cannot march.</p>}
        <ul className="space-y-3">
          {SOLDIERS.filter((d) => d.combat && !d.enemyOnly && (raceAllows(s.race, d.id) || (s.soldiers[d.id] ?? 0) > 0)).map((d) => {
            const have = onHand(s, d.id);
            const val = taken[d.id] ?? 0;
            return (
              <li key={d.id}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{d.name}</span>
                  <span className="tabular text-muted">
                    {val}/{have}
                  </span>
                </div>
                <Slider
                  value={[val]}
                  max={Math.max(have, 1)}
                  step={1}
                  disabled={have < 1}
                  onValueChange={(v) => setTaken((t) => ({ ...t, [d.id]: v[0] ?? 0 }))}
                />
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
