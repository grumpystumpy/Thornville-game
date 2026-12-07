import { Component, type ErrorInfo, type ReactNode, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CreateHero } from "@/components/game/CreateHero";
import { GameShell } from "@/components/game/GameShell";
import { TitleScreen } from "@/components/game/TitleScreen";
import { Button } from "@/components/ui/button";
import { autosave, captureLive, snapshot } from "@/game/save";
import { useGame } from "@/game/store";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const screen = useGame((s) => s.screen);

  useEffect(() => {
    // Do not auto-open a chronicle. That boot used to replace the gate with a
    // splash and then cancel the timer that was supposed to leave it.
    const w = window as Window & { __tvBoot?: number };
    if (w.__tvBoot) return;
    w.__tvBoot = 1;
    try {
      const s = useGame.getState();
      if (s.screen !== "title" && s.screen !== "create" && s.screen !== "play") {
        useGame.setState({ screen: "title", combat: null, event: null });
      }
    } catch (err) {
      console.error(err);
      useGame.setState({ screen: "title", combat: null, event: null });
    }
  }, []);

  if (screen === "create") return <CreateHero />;
  if (screen === "play") {
    return (
      <GameErrorBoundary>
        <GameShell />
      </GameErrorBoundary>
    );
  }
  return (
    <GameErrorBoundary>
      <TitleScreen />
    </GameErrorBoundary>
  );
}

class GameErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };

  static getDerivedStateFromError(err: Error) {
    return { err };
  }

  componentDidCatch(err: Error, info: ErrorInfo) {
    console.error(err, info);
    try {
      const s = useGame.getState();
      if (s.hero) {
        captureLive(s);
        autosave(snapshot(s));
      }
    } catch {
      /* ignore */
    }
  }

  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 text-center text-fg">
        <h1 className="font-display text-3xl">The watch stumbled</h1>
        <p className="max-w-md text-sm text-muted">
          Something in the ledger broke. The hamlet is still written. Resume to return to the palisade.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              this.setState({ err: null });
              useGame.setState({ screen: "title", combat: null, event: null });
            }}
          >
            Back to the gate
          </Button>
        </div>
      </div>
    );
  }
}