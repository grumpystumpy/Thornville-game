import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CLASS_FIVE, findLineage, RACE_FIVE, subclassesOf, subracesOf, type LineagePick } from "@/game/data/lineage";
import { availableBoons, BOON_BY_ID, boonSlots } from "@/game/data/boons";
import { CLASS_BY_ID } from "@/game/data/classes";
import { raceAllows, raceOf } from "@/game/data/races";
import { SOLDIERS } from "@/game/data/soldiers";
import { avoidancePct, heroStats, skillPointsFree, treeRanks, TREE_GROWTH, xpToNext } from "@/game/formulas";
import { useGame } from "@/game/store";
import { ClassMark } from "./art";
import { cn } from "@/lib/utils";

export function HeroPanel() {
  const s = useGame();
  const hero = s.hero;
  if (!hero) return null;
  const cls = CLASS_BY_ID[hero.classId];
  if (!cls) return null;
  const kin = raceOf(s.race);
  const subrace = findLineage(subracesOf(s.race), hero.subrace);
  const subclass = findLineage(subclassesOf(s.race), hero.subclass);
  const stats = heroStats(s);
  const free = skillPointsFree(s);
  const xpNeed = xpToNext(hero.level);
  return (
    <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="rounded-xl bg-surface p-5 shadow-border">
        <div className="flex items-start gap-4">
          <ClassMark id={hero.classId} className="size-14 text-accent" />
          <div>
            <h2 className="font-display text-3xl">{hero.name}</h2>
            <p className="text-sm text-muted">
              {kin.name} {cls.name} · Level {hero.level}
              {subrace ? ` · ${subrace.name}` : ""}
              {subclass ? ` · ${subclass.name}` : ""}
              {hero.spec ? ` · ${cls.specializations.find((x) => x.id === hero.spec)?.name}` : ""}
            </p>
            {hero.wounded > 0 && <Badge variant="blood">Wounded {hero.wounded}d</Badge>}
          </div>
        </div>
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Experience</span>
            <span className="tabular">
              {hero.xp}/{xpNeed}
            </span>
          </div>
          <Progress value={(hero.xp / xpNeed) * 100} />
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-sm sm:grid-cols-4">
          {(["hp", "mp", "atk", "def", "spd", "mag"] as const).map((k) => (
            <div key={k} className="rounded-md bg-elevated p-2">
              <dt className="text-xs uppercase tracking-wider text-subtle">{k}</dt>
              <dd className="tabular font-display text-xl">
                {k === "hp" ? `${Math.round(hero.hp)}/${stats.hp}` : k === "mp" ? `${Math.round(hero.mp)}/${stats.mp}` : stats[k]}
              </dd>
            </div>
          ))}
          <div className="rounded-md bg-elevated p-2">
            <dt className="text-xs uppercase tracking-wider text-subtle">avoid</dt>
            <dd className="tabular font-display text-xl">{avoidancePct(stats.spd)}%</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-muted">
          Each level raises attack, defense, health, and hit avoidance. Every 5 levels your people and your class each add a gift. At level 10 you choose a subrace and a subclass; those return every 10 levels.
        </p>
        <p className="mt-4 text-sm text-muted">{cls.blurb}</p>
        <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 rounded-md bg-elevated p-3 text-sm shadow-border">
          <input
            type="checkbox"
            checked={!!s.autoUnitSkills}
            onChange={(e) => s.setAutoUnitSkills(e.target.checked)}
            className="mt-0.5 size-4 accent-accent"
          />
          <span>
            <span className="block text-fg">Auto-use levy crafts in battle</span>
            <span className="text-xs text-muted">
              Each round, one random skill from each unit type fires before you strike. Turn this off to pick them yourself.
            </span>
          </span>
        </label>
        <label className="mt-2 flex min-h-11 cursor-pointer items-start gap-3 rounded-md bg-elevated p-3 text-sm shadow-border">
          <input
            type="checkbox"
            checked={!!s.autoDeploy}
            onChange={(e) => s.setAutoDeploy(e.target.checked)}
            className="mt-0.5 size-4 accent-accent"
          />
          <span>
            <span className="block text-fg">Auto-deploy the column</span>
            <span className="text-xs text-muted">
              Fill raids and errands from the mix below until the column is full. Zero on a bar means that unit stays home unless leftover space remains.
            </span>
          </span>
        </label>
        <label className="mt-2 flex min-h-11 cursor-pointer items-start gap-3 rounded-md bg-elevated p-3 text-sm shadow-border">
          <input
            type="checkbox"
            checked={!!s.autoEvenArmy}
            onChange={(e) => s.setAutoEvenArmy(e.target.checked)}
            className="mt-0.5 size-4 accent-accent"
          />
          <span>
            <span className="block text-fg">Auto-send even armies</span>
            <span className="text-xs text-muted">
              Dispatched hosts split every levy type evenly, up to 20 × level. You may field 1 army per level.
            </span>
          </span>
        </label>
        <div className="mt-2 rounded-md bg-elevated p-3 shadow-border">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-wider text-subtle">Column mix</p>
            <Button size="sm" variant="ghost" onClick={() => s.evenColumnShares()}>
              Even shares
            </Button>
          </div>
          <p className="mb-3 text-xs text-muted">Weights, not a strict 100. Even shares splits the column across every unit you actually have.</p>
          <ScrollArea className="h-56">
            <ul className="space-y-3 pr-2">
              {SOLDIERS.filter((d) => d.combat && !d.enemyOnly && (raceAllows(s.race, d.id) || (s.soldiers[d.id] ?? 0) > 0)).map((d) => {
                const pct = s.columnShare?.[d.id] ?? 0;
                const have = s.soldiers[d.id] ?? 0;
                return (
                  <li key={d.id}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className={have < 1 ? "text-muted" : ""}>
                        {d.name}
                        <span className="ml-1 tabular text-xs text-muted">×{have}</span>
                      </span>
                      <span className="tabular text-muted">{pct}%</span>
                    </div>
                    <Slider
                      value={[pct]}
                      max={100}
                      step={5}
                      onValueChange={(v) => s.setColumnShare(d.id, v[0] ?? 0)}
                    />
                  </li>
                );
              })}
            </ul>
          </ScrollArea>
        </div>
        <LineageGifts />
        {hero.level >= 5 && (
          <BoonPicker />
        )}
        {hero.level >= 10 && !hero.spec && (
          <div className="mt-4">
            <p className="text-xs uppercase tracking-wider text-subtle">Specialization</p>
            <div className="mt-2 flex flex-col gap-2">
              {cls.specializations.map((sp) => (
                <Button key={sp.id} variant="secondary" onClick={() => s.chooseSpec(sp.id)}>
                  {sp.name} — {sp.bonus}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="rounded-xl bg-surface p-5 shadow-border">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-display text-2xl">Skill trees</h3>
          <span className="text-sm text-muted">{free} unspent</span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {cls.trees.map((tree, i) => {
            const role = cls.treeRoles[i];
            const ranks = treeRanks(s)[tree] ?? 0;
            const extra = ranks * TREE_GROWTH[role] * Math.max(1, hero.level);
            const label = role === "hp" ? "HP" : role === "atk" ? "attack" : "defense";
            return (
            <div key={tree}>
              <p className="mb-1 text-xs uppercase tracking-wider text-subtle">{tree}</p>
              <p className="mb-2 text-xs text-muted">
                {ranks} rank{ranks === 1 ? "" : "s"} · +{extra.toFixed(1)} {label} from levels
              </p>
              <ul className="space-y-2">
                {cls.skills
                  .filter((sk) => sk.tree === tree)
                  .map((sk) => {
                    const rank = hero.skills[sk.id] ?? 0;
                    const locked = hero.level < sk.reqLevel;
                    return (
                      <li key={sk.id}>
                        <button
                          type="button"
                          disabled={locked || free < 1 || rank >= sk.maxRank}
                          onClick={() => s.unlockSkill(sk.id)}
                          className={cn(
                            "w-full rounded-md bg-elevated p-2 text-left text-sm shadow-border disabled:opacity-40",
                            rank > 0 && "ring-1 ring-accent/40",
                          )}
                        >
                          <div className="flex justify-between">
                            <span>{sk.name}</span>
                            <span className="tabular text-muted">
                              {rank}/{sk.maxRank}
                            </span>
                          </div>
                          <p className="text-xs text-muted">{sk.desc}</p>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function LineageGifts() {
  const s = useGame();
  const hero = s.hero;
  if (!hero) return null;
  const fives = Math.floor(hero.level / 5);
  const tens = Math.floor(hero.level / 10);
  const raceGift = RACE_FIVE[s.race ?? "human"];
  const classGift = CLASS_FIVE[hero.classId];
  const subrace = findLineage(subracesOf(s.race), hero.subrace);
  const subclass = findLineage(subclassesOf(s.race), hero.subclass);
  return (
    <div className="mt-4 space-y-3">
      <GiftLine title="People, every 5 levels" gift={raceGift} stacks={fives} />
      <GiftLine title="Class, every 5 levels" gift={classGift} stacks={fives} />
      {hero.level < 10 && (
        <p className="text-xs text-muted">At level 10, choose a subrace and a subclass. Those gifts return every 10 levels.</p>
      )}
      {subrace ? (
        <GiftLine title="Subrace, every 10 levels" gift={subrace} stacks={tens} />
      ) : (
        hero.level >= 10 && <LineageChoices kind="subrace" options={subracesOf(s.race)} />
      )}
      {subclass ? (
        <GiftLine title="Subclass, every 10 levels" gift={subclass} stacks={tens} />
      ) : (
        hero.level >= 10 && <LineageChoices kind="subclass" options={subclassesOf(s.race)} />
      )}
    </div>
  );
}

function GiftLine({ title, gift, stacks }: { title: string; gift: LineagePick; stacks: number }) {
  return (
    <p className="text-xs text-muted">
      <span className="uppercase tracking-wider text-subtle">{title}</span>
      <span className="mt-0.5 block text-fg">
        {gift.name} — {gift.bonus}
        {stacks > 0 ? ` · taken ${stacks} time${stacks === 1 ? "" : "s"}` : ""}
      </span>
      <span className="block">{gift.desc}</span>
    </p>
  );
}

function LineageChoices({ kind, options }: { kind: "subrace" | "subclass"; options: LineagePick[] }) {
  const chooseSubrace = useGame((s) => s.chooseSubrace);
  const chooseSubclass = useGame((s) => s.chooseSubclass);
  const choose = kind === "subrace" ? chooseSubrace : chooseSubclass;
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-subtle">{kind === "subrace" ? "Choose a subrace" : "Choose a subclass"}</p>
      <div className="mt-2 flex flex-col gap-2">
        {options.map((opt) => (
          <Button key={opt.id} variant="secondary" onClick={() => choose(opt.id)}>
            {opt.name} — {opt.bonus}
          </Button>
        ))}
      </div>
    </div>
  );
}

function BoonPicker() {
  const s = useGame();
  const hero = s.hero;
  if (!hero) return null;
  const slots = boonSlots(hero.level);
  const taken = hero.boons ?? [];
  const open = Math.max(0, slots - taken.length);
  const pool = availableBoons(hero.classId, hero.level, taken);
  return (
    <div className="mt-4">
      <p className="text-xs uppercase tracking-wider text-subtle">
        Path gifts · {taken.length}/{slots} (every 5 levels)
      </p>
      {taken.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-muted">
          {taken.map((id) => {
            const b = BOON_BY_ID[id];
            return (
              <li key={id}>
                <span className="text-fg">{b?.name ?? id}</span>
                {b ? ` — ${b.bonus}` : ""}
              </li>
            );
          })}
        </ul>
      )}
      {open > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          <p className="text-xs text-muted">{open} gift{open === 1 ? "" : "s"} waiting.</p>
          {pool.slice(0, 8).map((b) => (
            <Button key={b.id} variant="secondary" onClick={() => s.chooseBoon(b.id)}>
              {b.name} — {b.bonus}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
