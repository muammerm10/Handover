import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, CircleDashed, CircleX, ExternalLink, FileVideo, Radio, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";
import { chain, sealRegistryAddress } from "@/chain";
import { Shell } from "@/components/shell";
import { Legend, Timeline } from "@/components/timeline";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { mount } from "@/lib/mount";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { Tone } from "@/verdict";
import { follow, reset, SECONDS_PER_BLOCK, startLive, verifier, verifyFile } from "@/verify-controller";

const tones: Record<Tone, { box: string; icon: ReactNode; bar: string }> = {
  ok: { box: "border-emerald-600/30 bg-emerald-50 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-50", bar: "bg-emerald-600", icon: <CircleCheck className="size-full" /> },
  late: { box: "border-amber-500/40 bg-amber-50 text-amber-950 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-50", bar: "bg-amber-400", icon: <CircleAlert className="size-full" /> },
  bad: { box: "border-red-600/30 bg-red-50 text-red-950 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-50", bar: "bg-red-600", icon: <CircleX className="size-full" /> },
  none: { box: "border-border bg-card text-foreground", bar: "bg-zinc-300 dark:bg-zinc-600", icon: <CircleDashed className="size-full" /> },
};

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tnum mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Verify() {
  const s = useStore(verifier);
  const fileInput = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [dragging, setDragging] = useState(false);
  const [second, setSecond] = useState<number | null>(null);
  const [sessionText, setSessionText] = useState("");

  useEffect(() => startLive(), []);
  useEffect(() => {
    if (s.error && s.phase === "error") toast.error(s.verdict.text, { description: s.error });
  }, [s.error, s.phase, s.verdict.text]);

  // Sayfanın tamamı bırakma alanı.
  useEffect(() => {
    let depth = 0;
    const over = (e: DragEvent) => e.preventDefault();
    const enter = (e: DragEvent) => (e.preventDefault(), depth++, setDragging(true));
    const leave = () => --depth <= 0 && ((depth = 0), setDragging(false));
    const drop = (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) void verifyFile(f);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);

  // Oynatıcıdaki saniye ↔ kare: parçalar 1'er saniyedir; kesik dosyada da zaman damgaları
  // özgün kaldığı için oynatıcının saniyesi doğrudan kare numarasıdır.
  const playable = useMemo(() => new Set(s.squares.filter((q) => q.inFile).map((q) => q.index)), [s.squares]);
  const active = second !== null && playable.has(second) ? second : null;
  const seek = (index: number) => {
    if (!playable.has(index) || !video.current) return;
    video.current.currentTime = index + 0.05;
    setSecond(index);
  };

  const pick = () => fileInput.current?.click();
  const tone = tones[s.verdict.tone];
  const empty = s.squares.length === 0;
  const busy = s.phase === "loading";
  const explorer = `${chain.blockExplorers.default.url}/address/${sealRegistryAddress}`;

  return (
    <Shell current="./verify.html" wide>
      <input
        ref={fileInput}
        type="file"
        accept="video/*,.webm,.mp4"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void verifyFile(f);
          e.target.value = "";
        }}
      />

      <div className="flex flex-col gap-5 py-6">
        {/* ---- hüküm ---- */}
        <motion.section
          layout
          className={cn("relative overflow-hidden rounded-2xl border p-6 transition-colors duration-500 sm:p-7", tone.box)}
        >
          <span className={cn("absolute inset-y-0 left-0 w-1.5 transition-colors duration-500", tone.bar)} />
          <div className="flex flex-wrap items-center gap-5">
            <AnimatePresence mode="wait">
              <motion.span
                key={s.verdict.tone + s.phase}
                initial={{ scale: 0.4, opacity: 0, rotate: -20 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 20 }}
                className={cn("size-12 shrink-0 sm:size-14", s.phase === "scanning" && "animate-spin [animation-duration:2.4s]")}
              >
                {tone.icon}
              </motion.span>
            </AnimatePresence>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider opacity-70">
                {s.mode === "live" ? (
                  <>
                    <Radio className="size-3.5" /> {s.settled ? "Paylaşılan çekim" : "Canlı görünüm"}
                  </>
                ) : (
                  <>
                    <FileVideo className="size-3.5" /> <span className="truncate normal-case tracking-normal">{s.fileName}</span>
                  </>
                )}
              </p>
              <AnimatePresence mode="wait">
                <motion.h1
                  key={s.verdict.text}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="mt-1 text-balance text-2xl font-semibold tracking-tight sm:text-4xl"
                >
                  {s.verdict.text}
                </motion.h1>
              </AnimatePresence>
              {(s.range || s.error) && (
                <p className="mt-2 font-mono text-xs opacity-75 sm:text-sm">{s.phase === "error" ? s.error : s.range}</p>
              )}
            </div>
            <div className="flex gap-2">
              <Button onClick={pick} size="lg" disabled={busy}>
                <Upload /> Video seç
              </Button>
              {s.mode === "file" && (
                <Button onClick={reset} size="lg" variant="outline" aria-label="Canlı görünüme dön">
                  <RotateCcw />
                </Button>
              )}
            </div>
          </div>

          {/* tarama ilerlemesi */}
          <AnimatePresence>
            {s.phase === "scanning" && s.scan && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                  <motion.div
                    className="h-full rounded-full bg-foreground/70"
                    animate={{ width: `${Math.min(100, ((s.scan.second + 1) / Math.max(1, s.squares.length)) * 100)}%` }}
                    transition={{ ease: "linear", duration: 0.3 }}
                  />
                </div>
                <p className="mt-2 font-mono text-xs opacity-70">
                  video taranıyor · {s.scan.second + 1}. saniye · {s.scan.found} karede kod ekranı okundu
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        {/* ---- boş durum: bırakma alanı ---- */}
        {empty && !busy && (
          <motion.div
            role="button"
            tabIndex={0}
            onClick={pick}
            onKeyDown={(e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && pick()}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ scale: 1.005 }}
            className="dot-grid group flex min-h-[340px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed bg-card px-6 text-center outline-none transition-colors hover:border-foreground/40 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <motion.span
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 2.4, ease: "easeInOut" }}
              className="flex size-14 items-center justify-center rounded-2xl border bg-background shadow-sm"
            >
              <Upload className="size-6" />
            </motion.span>
            <p className="text-xl font-semibold tracking-tight">Videoyu buraya bırakın</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Dosya adı önemli değil: oturum, dosyanın içeriğinden bulunur. Dosya yokken bu ekran canlı görünümdür; kamera
              kayda başlayınca mühürler zincire düştükçe burada belirir.
            </p>
            <form
              className="mt-2 flex w-full max-w-md gap-2"
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                if (!follow(sessionText, true)) toast.error("Geçerli bir oturum numarası değil", { description: "0x ile başlayan 64 haneli numara bekleniyor." });
              }}
            >
              <input
                value={sessionText}
                onChange={(e) => setSessionText(e.target.value)}
                placeholder="ya da oturum numarası: 0x…"
                spellCheck={false}
                className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <Button type="submit" variant="outline" size="sm" className="h-9">
                İzle
              </Button>
            </form>
          </motion.div>
        )}

        {busy && (
          <div className="grid gap-1.5 rounded-2xl border bg-card p-6 [grid-template-columns:repeat(auto-fill,minmax(76px,1fr))]">
            {Array.from({ length: 16 }, (_, i) => (
              <Skeleton key={i} className="h-14 rounded-lg" />
            ))}
          </div>
        )}

        {/* ---- bağlantıyla gelen: özet zincirden, kanıt dosyadan ---- */}
        <AnimatePresence>
          {s.mode === "live" && s.settled && (
            <motion.div
              role="button"
              tabIndex={0}
              onClick={pick}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && pick()}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="dot-grid flex cursor-pointer flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed bg-card p-5 outline-none transition-colors hover:border-foreground/40 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border bg-background">
                <Upload className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-semibold tracking-tight">Şimdi size gönderilen videoyu buraya bırakın</p>
                <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
                  Bu sayfa yalnızca böyle bir çekimin zincirde mühürlü olduğunu gösterir. Elinizdeki videonun bu çekime ait
                  olduğunu ve kesilmediğini görmek için dosyayı bırakın; karşılaştırma sizin tarayıcınızda yapılır.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ---- sonuç ---- */}
        {!empty && (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
            <section className="rounded-2xl border bg-card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight">Saniye saniye</h2>
                <p className="text-xs text-muted-foreground">
                  {s.videoUrl ? "Bir kareye tıklayın: video o saniyeye gider" : "Her kare, zincire düşen bir mühür"}
                </p>
              </div>
              <Timeline cells={s.squares} active={active} onSelect={s.videoUrl ? seek : undefined} stagger={s.mode === "file" ? Math.min(0.09, 2.6 / Math.max(1, s.squares.length)) : 0} />
              <div className="mt-5 border-t pt-4">
                <Legend />
              </div>
            </section>

            <aside className="flex flex-col gap-3">
              {s.videoUrl && (
                <video
                  ref={video}
                  src={s.videoUrl}
                  controls
                  playsInline
                  onTimeUpdate={(e) => setSecond(Math.floor(e.currentTarget.currentTime))}
                  className="aspect-video w-full rounded-2xl border bg-black object-contain"
                />
              )}
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Tutan parça" value={`${s.stats.matched}/${s.stats.total}`} hint="baytlar mühürle aynı" />
                <Stat
                  label="Kod ekranı"
                  value={s.stats.proven === null ? "–" : `${s.stats.proven}/${s.stats.matched}`}
                  hint="o anda çekildiği kanıtlı"
                />
                <Stat
                  label="Çekim → mühür"
                  value={s.stats.medianGap === null ? "–" : `${s.stats.medianGap} blok`}
                  hint={s.stats.medianGap === null ? "kod ekranı gerekli" : `≈ ${(s.stats.medianGap * SECONDS_PER_BLOCK).toFixed(1).replace(".", ",")} saniye`}
                />
                <Stat label="Oturum" value={<span className="font-mono text-base">{s.sessionId ? `${s.sessionId.slice(0, 6)}…${s.sessionId.slice(-4)}` : "–"}</span>} />
              </div>
              <AnimatePresence>
                {s.qr && (
                  <motion.p
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn("rounded-xl border p-4 text-sm leading-relaxed", tones[s.qr.tone].box)}
                  >
                    {s.qr.text}
                  </motion.p>
                )}
              </AnimatePresence>
              <a
                href={explorer}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-1.5 self-start text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Mühürleri explorer'da gör <ExternalLink className="size-3" />
              </a>
            </aside>
          </div>
        )}
      </div>

      {/* ---- sürükleme katmanı ---- */}
      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-8"
          >
            <motion.div
              initial={{ scale: 0.96 }}
              animate={{ scale: 1 }}
              className="flex size-full max-h-[560px] max-w-3xl flex-col items-center justify-center gap-3 rounded-3xl border-4 border-dashed border-foreground"
            >
              <Upload className="size-10" />
              <p className="text-3xl font-semibold tracking-tight">Bırakın, doğrulayalım</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Shell>
  );
}

mount(<Verify />);
