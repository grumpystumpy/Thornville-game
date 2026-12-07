import { Button } from "@/components/ui/button";
import { useGame } from "@/game/store";
import type { Item, Resource } from "@/game/types";
import { RESOURCES } from "@/game/types";
import { curseNote } from "@/game/hardship";
import { cn } from "@/lib/utils";

const RARITY: Record<Item["rarity"], string> = {
  common: "text-muted",
  uncommon: "text-moss",
  rare: "text-accent",
  epic: "text-fg",
  legendary: "text-blood",
};

export function InventoryPanel() {
  const s = useGame();
  const equipped = new Set([s.hero?.weaponId, s.hero?.armorId, s.hero?.petId, s.hero?.trinketId]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <div>
        <h2 className="font-display text-3xl">Kit</h2>
        <p className="mb-3 text-sm text-muted">
          Sell what you will not wear. Legendary names come off bosses and hard ground.
        </p>
        <div className="mb-3 flex flex-wrap gap-2">
          <Button size="sm" disabled={!s.hero || s.inventory.length === 0} onClick={() => s.autoEquip()}>
            Auto equip
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={s.inventory.every((it) => equipped.has(it.id))}
            onClick={() => s.sellUnworn()}
          >
            Sell
          </Button>
        </div>
        <ul className="space-y-2">
          {s.inventory.map((it) => (
            <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface p-3 shadow-border">
              <div>
                <p className={cn("font-display text-lg", RARITY[it.rarity])}>{it.name}</p>
                <p className="text-xs text-muted">
                  {it.slot} · {it.rarity}
                  {it.legendary ? " · named" : ""}
                  {curseNote(it)} · {it.desc}
                </p>
                <p className="tabular text-[11px] text-subtle">
                  {Object.entries(it.stats)
                    .filter(([, v]) => v)
                    .map(([k, v]) => `${k} +${v}`)
                    .join(" · ")}{" "}
                  · {Math.max(1, Math.round(it.valueCopper / 1000))}g
                </p>
              </div>
              <div className="flex gap-2">
                {it.slot !== "consumable" && (
                  <Button size="sm" variant={equipped.has(it.id) ? "secondary" : "outline"} onClick={() => s.equipItem(it.id)}>
                    {equipped.has(it.id) ? "Worn" : "Wear"}
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={equipped.has(it.id)} onClick={() => s.sellItem(it.id)}>
                  Sell
                </Button>
                {it.cursed && !it.identified && (
                  <Button size="sm" variant="outline" disabled={(s.buildings.arcaneShop ?? 0) < 1 || s.gold < 12} onClick={() => s.identifyItem(it.id)}>
                    Identify 12g
                  </Button>
                )}
                {it.cursed && it.identified && (
                  <Button size="sm" variant="outline" disabled={(s.buildings.arcaneShop ?? 0) < 2 || s.gold < 28} onClick={() => s.cleanseItem(it.id)}>
                    Cleanse 28g
                  </Button>
                )}
              </div>
            </li>
          ))}
          {s.inventory.length === 0 && <p className="text-sm text-muted">The chest is empty.</p>}
        </ul>
      </div>
      <div className="space-y-4">
        <div className="rounded-xl bg-surface p-4 shadow-border">
          <h3 className="font-display text-xl">Stores</h3>
          <p className="mt-1 text-xs text-muted">{s.animals} beasts in the fold.</p>
          <ul className="mt-3 space-y-2">
            {RESOURCES.map((r) => (
              <li key={r} className="flex items-center justify-between text-sm">
                <span className="capitalize">{r}</span>
                <span className="tabular">
                  {s.resources[r].toFixed(1)} · {s.prices[r]}g
                </span>
              </li>
            ))}
          </ul>
        </div>
        <Market />
        <Supplier />
        <Button variant="outline" className="w-full" onClick={() => s.convertUp()}>
          Make change (100c = 1s, 100s = 1g)
        </Button>
      </div>
    </div>
  );
}

function Market() {
  const s = useGame();
  if (s.buildings.market < 1) {
    return (
      <div className="rounded-xl bg-surface p-4 shadow-border">
        <h3 className="font-display text-xl">Market</h3>
        <p className="text-sm text-muted">Raise a market to sell stores.</p>
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-surface p-4 shadow-border">
      <h3 className="font-display text-xl">Market</h3>
      <p className="mb-2 text-xs text-muted">Sells at 70% of the day's price.</p>
      <div className="space-y-2">
        {RESOURCES.map((r) => (
          <div key={r} className="flex flex-nowrap items-center gap-1">
            <span className="w-12 shrink-0 capitalize text-xs">{r}</span>
            {([5, 25, 50, 500] as const).map((n) => (
              <Button key={n} size="sm" variant="secondary" className="h-8 min-w-0 flex-1 origin-center scale-95 px-0.5 text-[10px]" disabled={s.resources[r] < n} onClick={() => s.sellResource(r, n)}>
                Sell {n}
              </Button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Supplier() {
  const s = useGame();
  if (s.buildings.constructionSupplier < 1) {
    return (
      <div className="rounded-xl bg-surface p-4 shadow-border">
        <h3 className="font-display text-xl">Supplier</h3>
        <p className="text-sm text-muted">Raise a construction supplier to buy stores with gold.</p>
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-surface p-4 shadow-border">
      <h3 className="font-display text-xl">Supplier</h3>
      <div className="mt-2 space-y-2">
        {(["wood", "stone", "food", "herbs", "ore", "iron", "hide"] as Resource[]).map((r) => (
          <div key={r} className="flex flex-nowrap items-center gap-1">
            <span className="w-12 shrink-0 capitalize text-xs">{r}</span>
            {([5, 25, 50, 500] as const).map((n) => (
              <Button key={n} size="sm" variant="outline" className="h-8 min-w-0 flex-1 origin-center scale-95 px-0.5 text-[10px]" disabled={s.gold < s.prices[r] * n} onClick={() => s.buyResource(r, n)}>
                Buy {n}
              </Button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
