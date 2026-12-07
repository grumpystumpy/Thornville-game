import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { importSave } from "@/game/save";
import type { GameState } from "@/game/types";

async function readFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes);
  }
  if (bytes.length > 8 && bytes[1] === 0 && bytes[3] === 0 && bytes[5] === 0) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  return new TextDecoder("utf-8").decode(bytes);
}

export function ChronicleImport({ onLoaded }: { onLoaded: (s: GameState) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [paste, setPaste] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const chosen = () => file ?? inputRef.current?.files?.[0] ?? null;

  const applyText = (text: string) => {
    const parsed = importSave(text);
    if (!parsed?.hero) {
      setErr("That file is not a Thornvale save. Download again from Save game — the file should be named thornvale-day….json and start with {. Or paste the copied save below.");
      return false;
    }
    setErr("");
    onLoaded(parsed);
    return true;
  };

  const loadNow = async () => {
    setBusy(true);
    setErr("");
    try {
      const f = chosen();
      const pasted = paste.trim() || pasteRef.current?.value.trim() || "";
      if (f) {
        const text = await readFile(f);
        if (!applyText(text)) return;
        return;
      }
      if (pasted) {
        applyText(pasted);
        return;
      }
      setErr("Choose a file or paste the save, then press Load saved game.");
    } catch {
      setErr("This window blocked reading the file. Open it, copy all, and paste below.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="space-y-2 rounded-lg bg-surface/80 p-3 shadow-border"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const dropped = e.dataTransfer.files[0];
        if (!dropped) return;
        setFile(dropped);
        setErr("");
        void readFile(dropped)
          .then((text) => applyText(text))
          .catch(() => setErr("Drop read failed. Use Load saved game, or paste."));
      }}
    >
      <p className="text-sm text-fg">Load a saved game</p>
      <p className="text-xs text-muted">
        Choose the JSON, then press Load saved game. You can also paste the text.
      </p>
      <input
        ref={inputRef}
        type="file"
        accept=".json,.txt,text/plain,application/json,application/octet-stream"
        className="block w-full cursor-pointer text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-fg"
        onChange={(e) => {
          const next = e.target.files?.[0] ?? null;
          setFile(next);
          setErr("");
        }}
      />
      {chosen() && <p className="text-xs text-accent">Ready: {chosen()?.name}</p>}
      <textarea
        ref={pasteRef}
        value={paste}
        onChange={(e) => setPaste(e.target.value)}
        rows={4}
        placeholder="Or paste saved game JSON here"
        className="w-full resize-y rounded-md bg-elevated p-2 font-mono text-xs text-fg shadow-border outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
      />
      <Button variant="default" disabled={busy} onClick={() => void loadNow()}>
        {busy ? "Reading…" : "Load saved game"}
      </Button>
      {err && <p className="text-xs text-blood">{err}</p>}
    </div>
  );
}
