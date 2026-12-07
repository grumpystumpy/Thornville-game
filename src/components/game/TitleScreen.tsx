import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { listSlotsAsync, type SlotMeta } from "@/game/save";
import { useGame } from "@/game/store";
import { HamletScene } from "./art";
import { ChronicleImport } from "./ChronicleImport";
import { EMPTY_BUILDINGS } from "@/game/data/buildings";

export function TitleScreen() {
  const newGame = useGame((s) => s.newGame);
  const loadFrom = useGame((s) => s.loadFrom);
  const loadAuto = useGame((s) => s.loadAuto);
  const applyState = useGame((s) => s.applyState);
  const [tutorial, setTutorial] = useState(true);
  const [slots, setSlots] = useState<SlotMeta[]>([]);
  const [loadErr, setLoadErr] = useState("");

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void listSlotsAsync().then((list) => {
        if (alive) setSlots(list.sort((a, b) => a.n - b.n));
      });
    };
    refresh();
    const t = window.setTimeout(refresh, 400);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, []);

  const tryLoadAuto = async () => {
    try {
      const ok = await loadAuto();
      if (!ok) setLoadErr("No saved game in this browser. Load a save file or paste one below.");
    } catch {
      setLoadErr("That saved game would not open. Found a new hamlet, or paste the file below.");
    }
  };

  const tryLoadSlot = async (n: number) => {
    try {
      const ok = await loadFrom(n);
      if (!ok) setLoadErr(`Slot ${n} is empty or would not read.`);
    } catch {
      setLoadErr(`Slot ${n} would not open.`);
    }
  };

  return (
    <div className="grain relative flex min-h-dvh flex-col bg-bg text-fg">
      <div className="pointer-events-none absolute inset-0 opacity-80">
        <HamletScene buildings={{ ...EMPTY_BUILDINGS, fort: 2, housing: 4, wall: 3, farms: 6, towers: 2, inn: 1 }} weather="overcast" />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-bg/80 to-bg/30" />
      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col justify-end gap-8 px-5 pb-12 pt-16 sm:justify-center sm:pb-20">
        <div className="max-w-xl">
          <p className="text-xs font-medium uppercase tracking-[0.28em] text-accent">A chronicle of steel and soil</p>
          <h1 className="mt-3 font-display text-6xl font-semibold tracking-tight text-fg sm:text-7xl">Thornvale</h1>
          <p className="mt-4 max-w-md text-pretty text-base leading-relaxed text-muted">
            A palisade, a fort, and a name. Raise a hero to a hundred, keep the granary honest, and raid the forts, towns,
            cities, and castles of five realms.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:max-w-md">
          <label className="flex min-h-11 items-center gap-3 text-sm text-muted">
            <input
              type="checkbox"
              checked={tutorial}
              onChange={(e) => setTutorial(e.target.checked)}
              className="size-4 accent-accent"
            />
            Optional tutorial on new games
          </label>
          <Button size="lg" onClick={() => newGame(tutorial)}>
            Found a hamlet
          </Button>
          <Button size="lg" variant="outline" onClick={() => void tryLoadAuto()}>
            Saved game
          </Button>
          <p className="text-xs text-muted">Saved games stay on this device after you close the app.</p>
          <div className="grid gap-2">
            {[1, 2, 3].map((n) => {
              const sl = slots.find((s) => s.n === n);
              return (
                <Button key={n} variant="outline" onClick={() => void tryLoadSlot(n)}>
                  {sl ? `Saved game ${n} — ${sl.hero} · Day ${sl.day}` : `Saved game ${n}`}
                </Button>
              );
            })}
          </div>
          {loadErr && <p className="text-xs text-blood">{loadErr}</p>}
          <ChronicleImport onLoaded={(st) => applyState(st)} />
        </div>
      </div>
    </div>
  );
}
