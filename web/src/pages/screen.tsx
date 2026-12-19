import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import QRCode from "qrcode";
import { ArrowLeft } from "lucide-react";
import { httpClient, publicClient } from "@/chain";
import { ThemeToggle, Wordmark } from "@/components/shell";
import { L, lang, locale } from "@/lib/i18n";
import { mount } from "@/lib/mount";
import { cn } from "@/lib/utils";
import { formatPayload } from "@/qrscan";

/**
 * Kod ekranı. Kamera bu ekranı okuyacağı için QR alanı sade tutulur: beyaz zemin, koyu
 * modüller, geniş boşluk; canvas üzerinde geçiş, saydamlık ya da animasyon yok.
 */
function Screen() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [block, setBlock] = useState<{ number: bigint; hash: string } | null>(null);
  const [status, setStatus] = useState(L("bağlanıyor…", "connecting…"));
  // Bağlantı durumu metinden değil, kendi durumundan okunur (metin çevrilir).
  const [live, setLive] = useState(false);

  useEffect(() => {
    let lastShown = 0n;
    let shown = 0;
    let firstAt = 0;
    let lastAt = 0;
    let source = "";
    let alive = true;

    const show = (number: bigint | null, hash: string | null, from: string) => {
      if (!alive || number === null || hash === null || number <= lastShown) return;
      lastShown = number;
      lastAt = performance.now();
      source = from;
      if (shown === 0) firstAt = lastAt;
      shown++;
      if (canvas.current) {
        void QRCode.toCanvas(canvas.current, formatPayload(number, hash), {
          errorCorrectionLevel: "M",
          margin: 3,
          width: 720,
          color: { dark: "#111111", light: "#ffffff" },
        });
      }
      setBlock({ number, hash });
    };

    // 1) WebSocket aboneliği: her yeni blokta sunucu haber verir.
    let unwatch: (() => void) | undefined;
    try {
      unwatch = publicClient.watchBlocks({
        emitMissed: false,
        onBlock: (b) => show(b.number, b.hash, "abonelik"),
        onError: () => {},
      });
    } catch {
      /* sorgu döngüsü devralır */
    }

    // 2) Sorgu döngüsü: abonelik sessiz kalırsa devreye girer; hata aldıkça aralığı uzatır.
    let pollEvery = 200;
    void (async () => {
      while (alive) {
        if (performance.now() - lastAt > 1500 || source === "sorgu") {
          try {
            const b = await httpClient.getBlock({ blockTag: "latest" });
            show(b.number, b.hash, "sorgu");
            pollEvery = Math.max(200, pollEvery - 20);
          } catch {
            pollEvery = Math.min(2000, pollEvery * 2);
          }
        }
        await new Promise((r) => setTimeout(r, pollEvery));
      }
    })();

    const tick = window.setInterval(() => {
      const now = performance.now();
      const dec = (s: string) => (lang === "en" ? s : s.replace(".", ","));
      if (shown === 0) {
        setLive(false);
        setStatus(L("bağlanıyor…", "connecting…"));
      } else if (now - lastAt > 3000) {
        setLive(false);
        setStatus(L(`bağlantı koptu · ${((now - lastAt) / 1000).toFixed(0)} sn`, `connection lost · ${((now - lastAt) / 1000).toFixed(0)} s`));
      } else {
        setLive(true);
        const rate = shown > 1 ? dec(((shown - 1) / ((lastAt - firstAt) / 1000)).toFixed(1)) : "–";
        setStatus(L(`${rate} kod/sn`, `${rate} codes/s`));
      }
    }, 500);

    // Ekran kararmasın.
    const wake = () => void (navigator as any).wakeLock?.request("screen").catch(() => {});
    const onVisible = () => document.visibilityState === "visible" && wake();
    wake();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      alive = false;
      unwatch?.();
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const digits = (block ? block.number.toLocaleString(locale) : "–").split("");
  const beat = block ? Number(block.number % 12n) : -1;

  return (
    <div className="dot-grid flex h-dvh flex-col items-center justify-between overflow-hidden bg-background px-4 py-4 text-foreground">
      {/* üst şerit */}
      <div className="flex w-full max-w-xl items-center justify-between gap-2">
        <a
          href="./index.html"
          aria-label={L("Ana sayfaya dön", "Back to home")}
          className="flex items-center gap-2 rounded-full border bg-card py-1.5 pl-2.5 pr-3.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" />
          <Wordmark asText className="text-sm" />
        </a>
        <div className="flex items-center gap-1">
          <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border bg-card px-3 py-1.5 font-mono text-xs text-muted-foreground">
            <span className="relative flex size-2">
              <span className={cn("absolute inline-flex size-full rounded-full opacity-60", live ? "animate-ping bg-brand" : "bg-red-500")} />
              <span className={cn("relative inline-flex size-2 rounded-full", live ? "bg-brand" : "bg-red-500")} />
            </span>
            {status}
          </span>
          <ThemeToggle className="ml-0 rounded-full border bg-card" />
        </div>
      </div>

      <div className="flex flex-col items-center gap-[1.6vmin]">
        <p className="flex items-center gap-2 font-mono text-[2.4vmin] uppercase tracking-[0.25em] text-muted-foreground">
          <span className="h-px w-8 bg-border" /> {L("canlı kod", "live code")} <span className="h-px w-8 bg-border" />
        </p>

        {/*
          QR kartı her temada aynıdır: beyaz zemin, koyu modüller, geniş boşluk. Kartın içinde
          geçiş, saydamlık ya da animasyon yok; koyu temada yalnızca kartın çevresi kararır.
        */}
        <div className="relative rounded-[28px] bg-white p-[2.2vmin] shadow-[0_1px_0_0_rgb(0_0_0/0.04),0_30px_60px_-30px_rgb(0_0_0/0.35)] ring-1 ring-black/10 dark:ring-white/25">
          {["left-3 top-3 border-l-[3px] border-t-[3px] rounded-tl-xl", "right-3 top-3 border-r-[3px] border-t-[3px] rounded-tr-xl", "bottom-3 left-3 border-b-[3px] border-l-[3px] rounded-bl-xl", "bottom-3 right-3 border-b-[3px] border-r-[3px] rounded-br-xl"].map((c) => (
            <span key={c} aria-hidden className={cn("absolute size-7 border-neutral-950", c)} />
          ))}
          <canvas
            ref={canvas}
            className="aspect-square !h-auto !w-[min(82vw,52dvh)] [image-rendering:pixelated]"
            aria-label={L("Blok numarası ve hash'ini taşıyan QR kod", "QR code carrying the block number and hash")}
          />
        </div>

        {/* blok nabzı: her yeni blokta bir sonraki çubuk yanar, izi arkasından söner */}
        <div className="flex gap-1.5" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => {
            const age = beat === -1 ? 99 : (beat - i + 12) % 12;
            return (
              <span
                key={i}
                className={cn(
                  "h-1.5 w-[5vmin] max-w-7 rounded-full transition-colors duration-150",
                  age === 0 ? "bg-brand" : age === 1 ? "bg-brand/45" : age === 2 ? "bg-brand/20" : "bg-border",
                )}
              />
            );
          })}
        </div>
      </div>

      {/* blok bilgisi */}
      <div className="w-full max-w-xl rounded-3xl border bg-card px-5 py-4">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[2.2vmin] uppercase tracking-widest text-muted-foreground">{L("blok", "block")}</p>
            <p className="tnum flex font-mono text-[8.5vmin] font-semibold leading-none tracking-tight">
              {digits.map((ch, i) => (
                <span key={i} className="relative inline-flex h-[1em] overflow-hidden">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={ch}
                      initial={{ y: "60%", opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: "-60%", opacity: 0 }}
                      transition={{ duration: 0.12, ease: "easeOut" }}
                    >
                      {ch}
                    </motion.span>
                  </AnimatePresence>
                </span>
              ))}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-[2.2vmin] uppercase tracking-widest text-muted-foreground">hash</p>
            <p className="font-mono text-[2.9vmin] leading-tight">
              {block ? block.hash.slice(2, 10) : "········"}
              <br />
              {block ? block.hash.slice(10, 18) : "········"}
            </p>
          </div>
        </div>
        <p className="mt-3 border-t pt-3 text-[2.5vmin] leading-snug text-muted-foreground">
          {L(
            "Bu kod her blokta değişir ve önceden tahmin edilemez. Çekim boyunca kadrajda tutun.",
            "This code changes every block and cannot be predicted. Keep it in frame for the whole recording.",
          )}
        </p>
      </div>
    </div>
  );
}

mount(<Screen />);