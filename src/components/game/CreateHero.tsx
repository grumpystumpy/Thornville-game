import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CLASSES } from "@/game/data/classes";
import { RACES } from "@/game/data/races";
import type { HeroClass, RaceId } from "@/game/types";
import { useGame } from "@/game/store";
import { ClassMark } from "./art";
import { cn } from "@/lib/utils";

export function CreateHero() {
  const createHero = useGame((s) => s.createHero);
  const toTitle = useGame((s) => s.toTitle);
  const [name, setName] = useState("Alden");
  const [cls, setCls] = useState<HeroClass>("warrior");
  const [race, setRace] = useState<RaceId>("human");
  const selected = CLASSES.find((c) => c.id === cls)!;
  const kin = RACES.find((r) => r.id === race)!;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-8 px-4 py-10">
      <div>
        <p className="text-xs uppercase tracking-[0.24em] text-accent">The first oath</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">Name the warden</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Pick a people, then a path. The hamlet, the levy, and the walls take after the blood you swear.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {RACES.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setRace(r.id)}
            className={cn(
              "flex min-h-24 flex-col items-start gap-1 rounded-xl bg-surface p-3 text-left shadow-border",
              race === r.id && "ring-1 ring-accent",
            )}
          >
            <span className="font-display text-lg">{r.plural}</span>
            <span className="text-xs text-muted">{r.blurb}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {CLASSES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCls(c.id)}
            className={cn(
              "flex min-h-24 flex-col items-start gap-2 rounded-xl bg-surface p-4 text-left shadow-border transition-[box-shadow,transform] duration-150",
              cls === c.id && "ring-1 ring-accent",
            )}
          >
            <ClassMark id={c.id} className="size-8 text-accent" />
            <span className="font-display text-lg">{c.name}</span>
            <span className="text-xs text-muted">{c.role}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-6 rounded-xl bg-surface p-5 shadow-border lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <h2 className="font-display text-2xl">
            {kin.name} {selected.name}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{selected.blurb}</p>
          <p className="mt-3 text-sm text-fg">
            Primary {selected.primary}. Trees: {selected.trees.join(", ")}.
          </p>
          <p className="mt-2 text-xs text-muted">{kin.blurb}</p>
          <p className="mt-2 text-xs text-accent">
            Levy {Math.round(kin.levyCap * 100)}% berths
            {kin.swarm > 1 ? ` · swarm ×${kin.swarm} on the march` : ""}
            {kin.unitAtk !== 1 ? ` · unit attack ×${kin.unitAtk}` : ""}
            {kin.unitHp !== 1 ? ` · unit HP ×${kin.unitHp}` : ""}
            {kin.buildingDef !== 1 ? ` · works defense ×${kin.buildingDef}` : ""}
            {kin.siege !== 1 ? ` · siege ×${kin.siege}` : ""}
            {kin.archer !== 1 ? ` · bows ×${kin.archer}` : ""}
            {kin.ward > 0 ? ` · wards +${Math.round(kin.ward * 100)}%` : ""}
            {(kin.allowed?.filter((id) => id !== "trader" && id !== "merchant").length ?? 99) <= 4 ? " · few unit types" : ""}.
          </p>
          <p className="mt-2 text-xs text-muted">
            Each level: +{selected.perLevel.hp} HP, +{selected.perLevel.atk} atk, +{selected.perLevel.def} def, +
            {selected.perLevel.spd} avoid. Every 5 levels your people and your class each add a separate gift. At level 10
            you choose one of six subraces and one of six subclasses for your people. Those gifts return every 10 levels.
            Twenty soldiers may follow per level on a raid. One army per level may be sent into the field.
          </p>
          <ul className="mt-3 space-y-1 text-sm text-muted">
            {selected.specializations.map((sp) => (
              <li key={sp.id}>
                <span className="text-fg">{sp.name}</span> — {sp.bonus}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs uppercase tracking-wider text-subtle">Issued at the gate</p>
          <p className="text-sm text-muted">
            {selected.startingWeapon} · {selected.startingArmor} · {selected.startingPet}
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <label className="text-xs uppercase tracking-wider text-subtle">Name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
          <Button size="lg" onClick={() => createHero(name, cls, race)}>
            Take the palisade
          </Button>
          <Button variant="ghost" onClick={() => toTitle()}>
            Back
          </Button>
        </div>
      </div>
    </div>
  );
}
