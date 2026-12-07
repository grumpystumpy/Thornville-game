import { useEffect, useMemo, useState } from "react";
import { Backpack, Castle, Map as MapIcon, ScrollText, Shield, Swords, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatCoin, outlook, popCap, seasonOf, settlementLevel, settlementTitle, threatOf } from "@/game/formulas";
import { autosave, downloadSave, exportSave, lastAutosaveInfo, listSlots, onSavesChanged, snapshot } from "@/game/save";
import { useGame } from "@/game/store";
import type { PlayTab } from "@/game/types";
import { cn } from "@/lib/utils";
import { ArmyPanel } from "./ArmyPanel";
import { ChronicleImport } from "./ChronicleImport";
import { CombatScreen } from "./CombatScreen";
import { HeroPanel } from "./HeroPanel";
import { InventoryPanel } from "./InventoryPanel";
import { MapPanel } from "./MapPanel";
import { QuestPanel } from "./QuestPanel";
import { SettlementPanel } from "./SettlementPanel";

const TABS: { id: PlayTab; label: string; icon: typeof Castle }[] = [
  { id: "settlement", label: "Hamlet", icon: Castle },
  { id: "hero", label: "Warden", icon: User },
  { id: "army", label: "Levy", icon: Shield },
  { id: "quests", label: "Errands", icon: Swords },
  { id: "map", label: "Realm", icon: MapIcon },
  { id: "inventory", label: "Kit", icon: Backpack },
];

const TUTORIAL = [
  "This is Thornvale. A fort, a palisade, and a ledger. Survive first. Thrive if the weather allows.",
  "Raise works with gold, wood, and stone. Every level adds room for five souls and two soldiers.",
  "Assign labor. Each soul pays 0.1 gold, 0.5 food, and 0.5 of their craft. Watch the granary.",
  "The warden can march. Level × 20 soldiers may follow. Open Realm and raid forts, towns, cities, and castles across five realms. One army per level may be sent.",
  "Enlist a levy. Guards keep the roads; traders and merchants keep the coin moving.",
  "End the day to tax, eat, and face weather. Every ten days the threat rises by one.",
  "Save game keeps in this browser. Download a save if you mean to keep it.",
];

export function GameShell() {
  const tab = useGame((s) => s.tab);
  const setTab = useGame((s) => s.setTab);
  const restDay = useGame((s) => s.restDay);
  const autoDefense = useGame((s) => !!s.autoDefense);
  const setAutoDefense = useGame((s) => s.setAutoDefense);
  const combat = useGame((s) => s.combat);
  const event = useGame((s) => s.event);
  const dismissEvent = useGame((s) => s.dismissEvent);
  const chooseEvent = useGame((s) => s.chooseEvent);
  const tutorial = useGame((s) => s.tutorial);
  const tutorialStep = useGame((s) => s.tutorialStep);
  const nextTutorial = useGame((s) => s.nextTutorial);
  const setTutorial = useGame((s) => s.setTutorial);
  const gameOver = useGame((s) => s.gameOver);
  const day = useGame((s) => s.day);
  const weather = useGame((s) => s.weather);
  const gold = useGame((s) => s.gold);
  const silver = useGame((s) => s.silver);
  const copper = useGame((s) => s.copper);
  const population = useGame((s) => s.population);
  const standing = useGame((s) => s.standing);
  const buildings = useGame((s) => s.buildings);
  const food = useGame((s) => s.resources.food);
  const log = useGame((s) => s.log);
  const saveTo = useGame((s) => s.saveTo);
  const loadFrom = useGame((s) => s.loadFrom);
  const applyState = useGame((s) => s.applyState);
  const toTitle = useGame((s) => s.toTitle);
  const [saveOpen, setSaveOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [slotTick, setSlotTick] = useState(0);
  const threat = threatOf(day);
  const title = settlementTitle(settlementLevel(buildings));
  const cap = popCap(useGame.getState());
  const view = outlook(useGame.getState());
  const slots = useMemo(() => listSlots(), [slotTick, saveOpen]);
  const autoInfo = lastAutosaveInfo();

  useEffect(() => {
    const flush = () => {
      const st = snapshot(useGame.getState());
      if (st.hero) autosave(st);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, []);

  useEffect(() => {
    return onSavesChanged(() => setSlotTick((t) => t + 1));
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      <header className="sticky top-0 z-20 border-b border-border bg-bg/95 px-3 py-2 backdrop-blur-sm sm:px-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0">
            <p className="font-display text-xl leading-none">Thornvale</p>
            <p className="text-[11px] uppercase tracking-[0.18em] text-subtle">
              {title} · Day {day} · {seasonOf(day)} · {weather}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Chip label="Coin" value={formatCoin(gold, silver, copper)} />
            <Chip label="Souls" value={`${population}/${cap}`} />
            <Chip label="Grain" value={`${food.toFixed(0)}`} warn={food + view.food < 8} />
            <Chip label="Standing" value={`${Math.round(standing)}`} warn={standing < 100} />
            <Chip label="Threat" value={`${threat}`} warn={threat >= 3} />
          </div>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="ghost" className="xl:hidden" onClick={() => setLogOpen(true)}>
              Ledger
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSaveOpen(true)}>
              Save game
            </Button>
            <Button
              size="sm"
              variant={autoDefense ? "secondary" : "ghost"}
              onClick={() => setAutoDefense(!autoDefense)}
            >
              {autoDefense ? "Auto defense on" : "Auto defense"}
            </Button>
            <Button size="sm" onClick={() => restDay()} disabled={!!combat}>
              End day
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-4 px-3 py-4 sm:px-5">
        <nav className="hidden w-44 shrink-0 flex-col gap-1 md:flex">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-md px-3 text-sm text-muted hover:text-fg",
                tab === t.id && "bg-elevated text-fg shadow-border",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          ))}
        </nav>
        <main className="min-w-0 flex-1 pb-20 md:pb-4">
          {tab === "settlement" && <SettlementPanel />}
          {tab === "hero" && <HeroPanel />}
          {tab === "army" && <ArmyPanel />}
          {tab === "quests" && <QuestPanel />}
          {tab === "map" && <MapPanel />}
          {tab === "inventory" && <InventoryPanel />}
        </main>
        <aside className="hidden w-64 shrink-0 xl:block">
          <div className="rounded-xl bg-surface p-3 shadow-border">
            <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-wider text-subtle">
              <ScrollText className="size-3.5" /> Ledger
            </div>
            <ScrollArea className="h-[70vh]">
              <ul className="space-y-2 pr-2">
                {log.map((e) => (
                  <li key={e.id} className="text-xs leading-relaxed text-muted">
                    <span className="tabular text-subtle">d{e.day} </span>
                    {e.text}
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </div>
        </aside>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-border bg-bg/95 md:hidden">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "flex min-h-14 flex-col items-center justify-center gap-1 text-[10px] text-muted",
              tab === t.id && "text-fg",
            )}
          >
            <t.icon className="size-4" />
            {t.label}
          </button>
        ))}
      </nav>

      {combat && <CombatScreen />}

      <Dialog open={!!event && !combat} onOpenChange={(o) => !o && dismissEvent()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{event?.title}</DialogTitle>
            <DialogDescription>{event?.body}</DialogDescription>
          </DialogHeader>
          {event?.choices?.length ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted">Leave the matter and the last road is the one taken.</p>
              {event.choices.map((c) => (
                <Button key={c.id} onClick={() => chooseEvent(c.id)}>
                  {c.label}
                </Button>
              ))}
            </div>
          ) : (
            <Button onClick={() => dismissEvent()}>Continue</Button>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={tutorial && tutorialStep < TUTORIAL.length} onOpenChange={() => setTutorial(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>A short briefing</DialogTitle>
            <DialogDescription>{TUTORIAL[tutorialStep]}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button onClick={() => nextTutorial()}>
              {tutorialStep >= TUTORIAL.length - 1 ? "To the palisade" : "Next"}
            </Button>
            <Button variant="ghost" onClick={() => setTutorial(false)}>
              Skip
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!gameOver} onOpenChange={() => undefined}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>The name fades</DialogTitle>
            <DialogDescription>{gameOver}</DialogDescription>
          </DialogHeader>
          <Button onClick={() => useGame.getState().newGame(false)}>Begin again</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ledger</DialogTitle>
            <DialogDescription>What the day has already decided.</DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-72">
            <ul className="space-y-2 pr-2">
              {log.map((e) => (
                <li key={e.id} className="text-sm leading-relaxed text-muted">
                  <span className="tabular text-subtle">d{e.day} </span>
                  {e.text}
                </li>
              ))}
            </ul>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader className="pr-10">
            <DialogTitle>Save game</DialogTitle>
            <DialogDescription>
              Saved on this device. Closing the app keeps the chronicle. Last save:{" "}
              {autoInfo.at
                ? `day ${autoInfo.day || day}${autoInfo.ok ? "" : " (ink failed)"}`
                : "not yet written"}
              .
            </DialogDescription>
          </DialogHeader>
          <Button variant="secondary" onClick={() => setSaveOpen(false)}>
            Back to the hamlet
          </Button>
          <div className="grid gap-2">
            {[1, 2, 3].map((n) => {
              const meta = slots.find((m) => m.n === n);
              return (
                <div key={n} className="flex items-center justify-between gap-2 rounded-md bg-elevated p-2">
                  <div className="text-sm">
                    <p>Slot {n}</p>
                    <p className="text-xs text-muted">{meta ? `${meta.hero} · day ${meta.day}` : "Empty"}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        const ok = await saveTo(n);
                        setSlotTick((t) => t + 1);
                        setSaveMsg(ok ? `Slot ${n} is kept on this device. Day ${useGame.getState().day}.` : "The slot would not take on this device. Download a save game.");
                      }}
                    >
                      Save
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={!meta}
                      onClick={async () => {
                        const ok = await loadFrom(n);
                        setSaveMsg(ok ? `Slot ${n} restored.` : `Slot ${n} would not read.`);
                        if (ok) setSaveOpen(false);
                      }}
                    >
                      Saved game
                    </Button>
                  </div>
                </div>
              );
            })}
            {saveMsg && <p className="text-xs text-accent">{saveMsg}</p>}
            <Button
              variant="outline"
              onClick={() => {
                downloadSave(useGame.getState());
                setSaveMsg("Save file downloaded. It is plain JSON named thornvale-day….json. If the game will not take it, press Copy save and paste below.");
              }}
            >
              Download save game
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const text = exportSave(useGame.getState());
                const done = (ok: boolean) =>
                  setSaveMsg(ok ? "Save copied. Paste it under Load a saved game." : "Copy was blocked. Use the downloaded JSON file.");
                if (navigator.clipboard?.writeText) {
                  void navigator.clipboard.writeText(text).then(() => done(true)).catch(() => done(false));
                } else done(false);
              }}
            >
              Copy save
            </Button>
            <ChronicleImport
              onLoaded={(st) => {
                applyState(st);
                setSaveOpen(false);
                setSaveMsg("Saved game restored.");
              }}
            />
            <Button variant="secondary" onClick={() => setSaveOpen(false)}>
              Back to the hamlet
            </Button>
            <Button variant="ghost" onClick={() => toTitle()}>
              Return to title
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Chip({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-sm bg-elevated px-2 py-1 shadow-border">
      <span className="text-subtle">{label}</span>
      <span className={cn("tabular text-fg", warn && "text-blood")}>{value}</span>
    </span>
  );
}
