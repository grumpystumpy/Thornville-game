import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CLASS_BY_ID } from "@/game/data/classes";
import { SOLDIER_BY_ID } from "@/game/data/soldiers";
import { useGame } from "@/game/store";
import { Badge } from "@/components/ui/badge";

function whole(n: number) {
  const x = Math.round(Number(n));
  return Number.isFinite(x) ? Math.max(0, x) : 0;
}

function wholeLine(line: string) {
  return line.replace(/-?\d+\.\d+/g, (m) => String(Math.round(Number(m))));
}

export function CombatScreen() {
  const combat = useGame((s) => s.combat);
  const hero = useGame((s) => s.hero);
  const autoUnitSkills = useGame((s) => !!s.autoUnitSkills);
  const combatAct = useGame((s) => s.combatAct);
  const combatAuto = useGame((s) => s.combatAuto);
  const finishCombat = useGame((s) => s.finishCombat);
  if (!combat || !hero || !Array.isArray(combat.allies) || !Array.isArray(combat.enemies)) return null;
  const cls = CLASS_BY_ID[hero.classId];
  const skills = cls ? cls.skills.filter((sk) => (hero.skills[sk.id] ?? 0) > 0 && !sk.passive) : [];
  const heroUnit = combat.allies.find((a) => a.id === "hero");
  const offers = (combat.unitOffers ?? []).filter((o) => !(combat.unitUsed ?? []).includes(o.soldierType));

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-bg p-3">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-4xl items-stretch py-1 sm:min-h-0 sm:items-center sm:py-6">
        <div className="flex w-full min-h-0 max-h-[94dvh] flex-col overflow-hidden rounded-xl bg-surface shadow-lift">
          <div className="flex shrink-0 items-start justify-between gap-3 p-4 pb-2 sm:p-6 sm:pb-3">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-accent">Field</p>
              <h2 className="font-display text-3xl">{combat.title}</h2>
              <p className="text-sm text-muted">Round {combat.round}</p>
            </div>
            {combat.result && (
              <Badge variant={combat.result === "victory" ? "moss" : combat.result === "defeat" ? "blood" : "default"}>
                {combat.result}
              </Badge>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-elevated p-3 shadow-border">
                <p className="mb-2 text-xs uppercase tracking-wider text-subtle">Your line</p>
                <ul className="space-y-2">
                  {combat.allies.map((u) => (
                    <li key={u.id}>
                      <div className="flex justify-between text-sm">
                        <span>
                          {u.name}
                          {u.conscript ? " · this fight" : ""}
                        </span>
                        <span className="tabular text-muted">
                          {whole(u.hp)}/{Math.max(1, whole(u.maxHp))}
                        </span>
                      </div>
                      <Progress value={u.maxHp > 0 ? (u.hp / u.maxHp) * 100 : 0} indicatorClassName={u.id === "hero" ? "bg-fg" : "bg-accent"} />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg bg-elevated p-3 shadow-border">
                <p className="mb-2 text-xs uppercase tracking-wider text-subtle">Opposed</p>
                <ul className="space-y-2">
                  {combat.enemies.map((u) => (
                    <li key={u.id} className={u.hp <= 0 ? "opacity-40" : ""}>
                      <div className="flex justify-between text-sm">
                        <span>
                          {u.name}
                          {u.isBoss ? " · named" : ""}
                        </span>
                        <span className="tabular text-muted">
                          {whole(u.hp)}/{Math.max(1, whole(u.maxHp))}
                        </span>
                      </div>
                      <Progress value={u.maxHp > 0 ? (u.hp / u.maxHp) * 100 : 0} indicatorClassName="bg-blood" />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-3 max-h-28 overflow-y-auto rounded-md bg-inset p-3 text-sm text-muted">
              {combat.log.slice(-12).map((line, i) => (
                <p key={i}>{wholeLine(line)}</p>
              ))}
            </div>
          </div>

          <div className="shrink-0 border-t border-border bg-surface p-4 sm:p-6">
            {combat.result ? (
              <div className="flex flex-col gap-3">
                {combat.result === "victory" && combat.loot && (
                  <p className="text-sm text-fg">
                    Taken: {combat.loot.map((i) => i.name).join(", ")} · {whole(combat.goldReward ?? 0)}g · {whole(combat.xpReward ?? 0)} xp
                    {combat.extraReward ? ` · ${combat.extraReward}` : ""}
                  </p>
                )}
                <Button size="lg" className="w-full" onClick={finishCombat}>
                  Leave the field
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => combatAct({ type: "attack" })} disabled={combat.turn !== "player"}>
                  Strike
                </Button>
                <Button variant="secondary" onClick={() => combatAct({ type: "defend" })}>
                  Guard (+25% def)
                </Button>
                {skills.map((sk) => (
                  <Button
                    key={sk.id}
                    variant="outline"
                    onClick={() => combatAct({ type: "skill", skillId: sk.id })}
                    disabled={(heroUnit?.mp ?? 0) < (sk.mpCost ?? 4)}
                  >
                    {sk.name}
                  </Button>
                ))}
                {!autoUnitSkills &&
                  offers.map((o) => {
                    const def = SOLDIER_BY_ID[o.soldierType];
                    const sk = def?.skills.find((x) => x.id === o.skillId);
                    if (!def || !sk) return null;
                    return (
                      <Button
                        key={`${o.soldierType}-${o.skillId}`}
                        variant="outline"
                        title={sk.desc}
                        onClick={() => combatAct({ type: "unitSkill", soldierType: o.soldierType, skillId: o.skillId })}
                        disabled={combat.turn !== "player"}
                      >
                        {def.name}: {sk.name}
                      </Button>
                    );
                  })}
                <Button variant="ghost" onClick={() => combatAct({ type: "flee" })}>
                  Flee
                </Button>
                <Button variant="ghost" onClick={combatAuto}>
                  Let the line decide
                </Button>
                <p className="basis-full text-xs text-muted">
                  {autoUnitSkills
                    ? "Levy crafts fire on their own each round (toggle on the Warden tab)."
                    : "Levy skills (one random craft per type) can be used without ending the warden's turn. They change each round."}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
