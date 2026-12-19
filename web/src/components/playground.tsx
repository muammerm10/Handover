import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Eraser, EyeOff, RotateCcw, Scissors } from "lucide-react";
import { Timeline, type Cell } from "@/components/timeline";
import { L } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { hash20, matchChunks, type MatchResult, type Seal } from "@/match";
import { verdict } from "@/verdict";

const SECONDS = 16;
type Op = "keep" | "cut" | "edit" | "noqr";
type Tool = Exclude<Op, "keep">;

/** Tekrarlanabilir örnek "kayıt": her saniye için birkaç yüz baytlık sahte parça. */
function makeChunks(): Uint8Array[] {
  let seed = 20261219;
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  return Array.from({ length: SECONDS }, (_, i) => {
    const bytes = new Uint8Array(420 + ((i * 97) % 180));
    for (let k = 0; k < bytes.length; k++) bytes[k] = next() & 0xff;
    return bytes;
  });
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, c) => a + c.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const tools: { id: Tool; icon: typeof Scissors; label: string; hint: string }[] = [
  { id: "cut", icon: Scissors, label: L("Kes", "Cut"), hint: L("Saniyeyi dosyadan çıkar", "Remove the second from the file") },
  { id: "edit", icon: Eraser, label: L("Değiştir", "Alter"), hint: L("Saniyenin bir baytını değiştir", "Flip one byte of the second") },
  { id: "noqr", icon: EyeOff, label: L("Kamerayı çevir", "Look away"), hint: L("O saniyede kod ekranı görünmesin", "Hide the code screen for that second") },
];

const stamps = {
  ok: { text: L("KESİNTİSİZ", "INTACT"), cls: "border-emerald-700 text-emerald-700 dark:border-emerald-400 dark:text-emerald-400" },
  late: { text: L("KANITSIZ", "UNPROVEN"), cls: "border-amber-600 text-amber-700 dark:border-amber-400 dark:text-amber-400" },
  bad: { text: L("KURCALANMIŞ", "TAMPERED"), cls: "border-red-700 text-red-700 dark:border-red-400 dark:text-red-400" },
  none: { text: "…", cls: "border-muted-foreground text-muted-foreground" },
};

/**
 * Etkileşimli örnek. Sahte bir kaydın saniyelerine dokunup kesebilir, değiştirebilir ya da
 * kod ekranını gizleyebilirsiniz. Hüküm, gerçek doğrulayıcının kullandığı aynı fonksiyonlarla
 * (matchChunks + verdict) tarayıcıda hesaplanır; zincire bağlanmaz.
 */
export function Playground({ compact }: { compact?: boolean }) {
  const chunks = useMemo(makeChunks, []);
  const [seals, setSeals] = useState<Seal[] | null>(null);
  const [ops, setOps] = useState<Op[]>(() => new Array<Op>(SECONDS).fill("keep"));
  const [tool, setTool] = useState<Tool>("cut");
  const [result, setResult] = useState<MatchResult | null>(null);

  useEffect(() => {
    void Promise.all(
      chunks.map(async (c, i) => ({ chunkHash: await hash20(c), length: c.length, sealedBlock: 4120 + i * 3, seenBlock: 4118 + i * 3 })),
    ).then(setSeals);
  }, [chunks]);

  useEffect(() => {
    if (!seals) return;
    let live = true;
    const file = join(
      chunks.flatMap((c, i) => {
        if (ops[i] === "cut") return [];
        if (ops[i] === "edit") {
          const forged = c.slice();
          forged[7] ^= 0xff;
          return [forged];
        }
        return [c];
      }),
    );
    void matchChunks(file, seals).then((r) => live && setResult(r));
    return () => void (live = false);
  }, [chunks, seals, ops]);

  const noQr = ops.filter((o) => o === "noqr").length;
  const base = result ? verdict(result, []) : { tone: "none" as const, text: "…" };
  const v =
    base.tone === "ok"
      ? noQr > 0
        ? { tone: "late" as const, text: L(`Kesilmemiş · ${noQr} saniye kanıtsız`, `Not cut · ${noQr} seconds unproven`) }
        : { tone: "ok" as const, text: L("Kesintisiz · o anda çekildi", "Uninterrupted · recorded live") }
      : base;

  const cells: Cell[] = (result?.chunks ?? []).map((c) => {
    const seal = seals![c.index];
    if (c.status === "cut") return { index: c.index, color: "bad", word: L("kesilmiş", "cut") };
    if (c.status === "modified") return { index: c.index, color: "bad", word: L("değişmiş", "changed") };
    if (ops[c.index] === "noqr") return { index: c.index, color: "late", word: L("QR yok", "no QR") };
    return { index: c.index, color: "ok", word: `#${seal.sealedBlock}` };
  });

  const touched = ops.some((o) => o !== "keep");
  const stamp = stamps[v.tone];

  // Küçük (ana sayfa) sürüm kendi kendine oynar: kareler tek tek düşer, sırayla yeşile döner,
  // damga basılır; sonraki turda bir saniyesi kesilmiş hali gösterilir. Kullanıcı bir kareye
  // dokununca otomatik oynatma durur ve kontrol ona geçer.
  const [auto, setAuto] = useState(!!compact);
  const [step, setStep] = useState(compact ? 0 : SECONDS + 1);
  useEffect(() => {
    if (!auto) return;
    const done = step > SECONDS;
    const timer = window.setTimeout(
      () => {
        if (!done) return setStep((s) => s + 1);
        setOps((prev) => {
          const next = new Array<Op>(SECONDS).fill("keep");
          if (prev[9] !== "cut") next[9] = "cut";
          return next;
        });
        setStep(0);
      },
      done ? 3600 : step === SECONDS ? 550 : 130,
    );
    return () => clearTimeout(timer);
  }, [auto, step]);

  const playing = auto && step <= SECONDS;
  const shown: Cell[] = playing
    ? cells.slice(0, step).map((c) => ({ index: c.index, color: "pending", word: seals ? `#${seals[c.index].sealedBlock}` : "" }))
    : cells;
  const toggle = (i: number) => {
    setAuto(false);
    setStep(SECONDS + 1);
    setOps((prev) => prev.map((o, k) => (k === i ? (o === tool ? "keep" : tool) : o)));
  };

  return (
    <div className="panel relative overflow-hidden">
      <div className="tape h-3 border-b-2 border-foreground" aria-hidden />
      <div className={cn("p-5", !compact && "sm:p-7")}>
        {/* etiket başlığı */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">{L("teslim kanıtı · örnek", "proof of handover · sample")}</p>
            <p className="font-display mt-1 text-xl font-bold">teslimat.webm</p>
          </div>
          <div className="text-right font-mono text-[11px] leading-relaxed text-muted-foreground">
            <p>{L("oturum", "session")} 0x3fa9…c21e</p>
            <p>Monad testnet · {SECONDS} {L("mühür", "seals")}</p>
          </div>
        </div>

        {/* araçlar */}
        {!compact && (
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {tools.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                title={t.hint}
                aria-pressed={tool === t.id}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-md border-2 border-foreground px-3 text-sm font-semibold outline-none transition-transform focus-visible:ring-2 focus-visible:ring-ring active:translate-y-px",
                  tool === t.id ? "hard-sm bg-tape text-ink" : "bg-card hover:bg-accent",
                )}
              >
                <t.icon className="size-4" /> {t.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOps(new Array<Op>(SECONDS).fill("keep"))}
              disabled={!touched}
              className="ml-auto inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
            >
              <RotateCcw className="size-4" /> {L("Sıfırla", "Reset")}
            </button>
          </div>
        )}

        <p className="mt-4 text-sm text-muted-foreground">
          {compact
            ? auto ? L("Kendi kendine oynuyor. Bir saniyeye tıklayın: kontrol sizde, o saniyeyi kesin.", "Playing by itself. Click a second to take over and cut it.") : L("Bir saniyeye tıklayın: o saniyeyi videodan kesin.", "Click a second to cut it out of the video.")
            : tools.find((t) => t.id === tool)!.hint + L(": bir kareye tıklayın.", ": click a square.")}
        </p>

        <div className="mt-3 min-h-[92px]">
          <Timeline cells={shown} size="sm" onSelect={toggle} stagger={auto && !playing ? 0.045 : 0} />
        </div>

        {/* hüküm + damga */}
        <div className="mt-4 flex min-h-[64px] items-center justify-between gap-4 border-t-2 border-dashed border-foreground/30 pt-4">
          {playing ? (
            <p className="tnum font-mono text-sm text-muted-foreground">
              {L("mühürler zincirle karşılaştırılıyor…", "matching seals against the chain…")} {Math.min(step, SECONDS)}/{SECONDS}
            </p>
          ) : (
            <>
              <AnimatePresence mode="wait">
                <motion.p
                  key={v.text}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, delay: auto ? 0.75 : 0 }}
                  className="font-display text-xl font-bold leading-tight sm:text-2xl"
                >
                  {v.text}
                </motion.p>
              </AnimatePresence>
              {/* Damga: hüküm değişince yeniden "basılır". Otomatik turda kareler döndükten sonra iner. */}
              <motion.span
                key={stamp.text + (auto ? ops[9] : "")}
                initial={{ scale: 2.4, rotate: -22, opacity: 0 }}
                animate={{ scale: 1, rotate: -7, opacity: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 18, delay: auto ? 0.85 : 0 }}
                className={cn("stamp shrink-0 text-sm sm:text-base", stamp.cls)}
              >
                {stamp.text}
              </motion.span>
            </>
          )}
        </div>

        {!compact && (
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            {L(
              "Bu örnek zincire bağlanmaz: 16 sahte parça tarayıcıda üretilir. Hüküm ise gerçek doğrulayıcıdaki aynı eşleştirme koduyla hesaplanır.",
              "This sample does not touch the chain: 16 synthetic chunks are generated in your browser. The verdict is computed by the same matching code the real verifier runs.",
            )}
          </p>
        )}
      </div>
    </div>
  );
}
