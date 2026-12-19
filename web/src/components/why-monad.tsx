import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { L, lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const dec = (n: number, d = 1) => (lang === "en" ? n.toFixed(d) : n.toFixed(d).replace(".", ","));

/** Blok süresi (sn). Monad değeri bugün testnette ölçüldü (≈3,1 blok/sn); diğerleri protokol sabiti. */
const presets = [
  { id: "monad", label: "Monad", seconds: 0.32, note: L("bugün ölçüldü: ≈3,1 blok/sn", "measured today: ≈3.1 blocks/s") },
  { id: "l2", label: L("2 sn'lik zincir", "2 s chain"), seconds: 2, note: L("tipik L2 blok süresi", "typical L2 block time") },
  { id: "eth", label: "Ethereum", seconds: 12, note: L("12 sn'lik slot", "12 s slot") },
];

/** Ekrandaki kodun ne kadar süre geçerli kaldığını gösteren kutucuk: süre dolunca kod değişir. */
function CodeTile({ seconds }: { seconds: number }) {
  const [n, setN] = useState(0);
  const started = useRef(performance.now());
  useEffect(() => {
    setN(0);
    started.current = performance.now();
    const t = window.setInterval(() => setN((x) => x + 1), seconds * 1000);
    return () => clearInterval(t);
  }, [seconds]);

  // Sahte ama kararlı bir "kod": her blokta deseni değişen 6×6 ızgara.
  const cells = Array.from({ length: 36 }, (_, i) => ((i * 7 + n * 13 + ((i * n) % 5)) % 3 === 0 ? 1 : 0));

  return (
    <div className="panel-flat w-full max-w-[220px] bg-white p-3 text-neutral-950">
      <div className="grid grid-cols-6 gap-1">
        {cells.map((on, i) => (
          <span key={i} className={cn("aspect-square rounded-[2px]", on ? "bg-neutral-950" : "bg-neutral-200")} />
        ))}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-neutral-200">
        <motion.div
          key={`${seconds}-${n}`}
          className="h-full bg-brand"
          initial={{ width: "0%" }}
          animate={{ width: "100%" }}
          transition={{ duration: seconds, ease: "linear" }}
        />
      </div>
      <p className="tnum mt-2 font-mono text-[11px] text-neutral-600">
        {L("blok", "block")} #{(4120 + n).toLocaleString()}
      </p>
    </div>
  );
}

/**
 * "Neden Monad": kod ekranındaki kod bir blok boyunca aynı kalır. Blok süresi ne kadar
 * uzunsa, aynı kodla kaydı durdurup sahneyi değiştirmek için o kadar vakit olur.
 */
export function WhyMonad() {
  const [seconds, setSeconds] = useState(0.32);
  const active = presets.find((p) => Math.abs(p.seconds - seconds) < 0.01);
  const enough = seconds >= 2;

  return (
    <div className="panel grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
      <div>
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSeconds(p.seconds)}
              aria-pressed={active?.id === p.id}
              className={cn(
                "inline-flex h-9 items-center rounded-md border-2 border-foreground px-3 text-sm font-semibold outline-none transition-transform focus-visible:ring-2 focus-visible:ring-ring active:translate-y-px",
                active?.id === p.id ? "hard-sm bg-tape text-ink" : "bg-card hover:bg-accent",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <label className="mt-6 block">
          <span className="eyebrow">{L("blok süresi", "block time")}</span>
          <input
            type="range"
            min={0.32}
            max={12}
            step={0.04}
            value={seconds}
            onChange={(e) => setSeconds(Number(e.target.value))}
            className="mt-2 w-full accent-[var(--ink)] dark:accent-[var(--tape)]"
          />
        </label>

        <p className="font-display mt-4 text-4xl font-extrabold leading-none sm:text-5xl">
          <span className="tnum">{dec(seconds, seconds < 1 ? 2 : 1)}</span> {L("sn", "s")}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{active?.note ?? L("kaydırarak deneyin", "drag to explore")}</p>

        <p className={cn("mt-5 max-w-xl rounded-lg border-2 border-foreground p-4 text-sm leading-relaxed", enough ? "bg-red-600 text-white" : "bg-emerald-600 text-white")}>
          {enough
            ? L(
                `Aynı kod ${dec(seconds)} saniye ekranda kalıyor. Bu sürede kayıt durdurulur, kutunun içi değiştirilir ve aynı kod hâlâ görüntüdeyken kayda devam edilir.`,
                `The same code stays on screen for ${dec(seconds)} seconds. That is enough to pause, swap what is in the box and resume while the same code is still in frame.`,
              )
            : L(
                `Kod ${dec(seconds, 2)} saniyede bir değişiyor. Bir insanın kaydı durdurup sahneyi değiştirmesine yetecek süre yok; her kare kendi bloğuna bağlı.`,
                `The code changes every ${dec(seconds, 2)} seconds. There is no time for a person to pause and change the scene; every frame is tied to its own block.`,
              )}
        </p>
      </div>

      <div className="flex flex-col items-center gap-2">
        <CodeTile seconds={seconds} />
        <p className="eyebrow">{L("kod ekranı (temsili)", "code screen (illustrative)")}</p>
      </div>
    </div>
  );
}
