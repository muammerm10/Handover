import { useEffect, useState } from "react";
import { publicClient } from "@/chain";
import { locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Zincirin son blok numarasını canlı gösterir. Bağlantı yoksa sessizce "–" kalır. */
export function useLatestBlock() {
  const [block, setBlock] = useState<bigint | null>(null);
  useEffect(() => {
    try {
      return publicClient.watchBlockNumber({ emitMissed: false, onBlockNumber: setBlock, onError: () => {} });
    } catch {
      return;
    }
  }, []);
  return block;
}

export function BlockTicker({ className }: { className?: string }) {
  const block = useLatestBlock();
  return (
    <span
      className={cn(
        "hard-sm inline-flex items-center gap-2 rounded-md border-2 border-foreground bg-card px-3 py-1 font-mono text-xs text-muted-foreground",
        className,
      )}
    >
      <span className="relative flex size-2">
        <span className={cn("absolute inline-flex size-full rounded-full bg-brand opacity-60", block && "animate-ping")} />
        <span className="relative inline-flex size-2 rounded-full bg-brand" />
      </span>
      Monad testnet
      <span className="tnum text-foreground">{block ? `#${block.toLocaleString(locale)}` : "–"}</span>
    </span>
  );
}
