import type { ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useGame } from "@/game/store";

export function AppErrorComponent({ error }: ErrorComponentProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 text-center text-fg">
      <h1 className="font-display text-3xl">The watch stumbled</h1>
      <p className="max-w-md text-sm text-muted">
        {error instanceof Error ? error.message : "The ledger hit a snag. Your hamlet is still in this browser."}
      </p>
      <Button
        onClick={() => {
          const s = useGame.getState();
          if (s.hero) {
            useGame.setState({ combat: null, event: null, screen: "play" });
            window.location.assign("/");
            return;
          }
          void useGame.getState().loadAuto().then((ok) => {
            if (ok) window.location.assign("/");
            else window.location.reload();
          });
        }}
      >
        Resume the watch
      </Button>
    </main>
  );
}