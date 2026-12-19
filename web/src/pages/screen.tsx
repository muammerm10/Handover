import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import QRCode from "qrcode";
import { ArrowLeft } from "lucide-react";
import { httpClient, publicClient } from "@/chain";
import { Wordmark } from "@/components/shell";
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
  const [status, setStatus] = useState("bağlanıyor…");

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
      if (shown === 0) setStatus("bağlanıyor…");
      else if (now - lastAt > 3000) setStatus(`bağlantı koptu · son blok ${((now - lastAt) / 1000).toFixed(0)} sn önce`);
      else setStatus(`${shown > 1 ? ((shown - 1) / ((lastAt - firstAt) / 1000)).toFixed(1).replace(".", ",") : "–"} kod/sn`);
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

  const digits = (block ? block.number.toLocaleString("tr-TR") : "–").split("");
  const live = !status.startsWith("bağlan");

  return (
    <div className="dot-grid flex h-dvh flex-col items-center justify-between overflow-hidden bg-neutral-100 px-4 py-4 text-neutral-950">
      <div className="flex w-full max-w-xl items-center justify-between">
        <a href="./index.html" aria-label="Ana sayfaya dön" className="flex items-center gap-2 rounded-full border bg-white py-1 pl-2 pr-3 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ArrowLeft className="size-4" />
          <Wordmark asText className="text-sm" />
        </a>
        <span className="inline-flex items-center gap-2 rounded-full border bg-white px-3 py-1 font-mono text-xs text-neutral-600">
          <span className="relative flex size-2">
            <span className={cn("absolute inline-flex size-full rounded-full opacity-60", live ? "animate-ping bg-brand" : "bg-red-500")} />
            <span className={cn("relative inline-flex size-2 rounded-full", live ? "bg-brand" : "bg-red-500")} />
          </span>
          {status}
        </span>
      </div>

      {/* QR kartı: kartın içi tamamen sabit. Hareket yalnızca kartın dışında. */}
      <div className="relative rounded-[28px] border border-neutral-200 bg-white p-[2.2vmin] shadow-[0_1px_0_0_rgb(0_0_0/0.04),0_30px_60px_-30px_rgb(0_0_0/0.25)]">
        {["left-3 top-3 border-l-[3px] border-t-[3px] rounded-tl-xl", "right-3 top-3 border-r-[3px] border-t-[3px] rounded-tr-xl", "bottom-3 left-3 border-b-[3px] border-l-[3px] rounded-bl-xl", "bottom-3 right-3 border-b-[3px] border-r-[3px] rounded-br-xl"].map((c) => (
          <span key={c} aria-hidden className={cn("absolute size-7 border-neutral-950", c)} />
        ))}
        <canvas
          ref={canvas}
          className="aspect-square !h-auto !w-[min(84vw,58dvh)] [image-rendering:pixelated]"
          aria-label="Blok numarası ve hash'ini taşıyan QR kod"
        />
      </div>

      <div className="flex w-full max-w-xl flex-col items-center gap-3 pb-1">
        {/* blok nabzı: her yeni blokta bir sonraki çubuk yanar */}
        <div className="flex gap-1.5" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <span
              key={i}
              className={cn(
                "h-1.5 w-6 rounded-full transition-colors duration-150",
                block && Number(block.number % 12n) === i ? "bg-brand" : "bg-neutral-300",
              )}
            />
          ))}
        </div>

        <p className="tnum flex font-mono text-[9.5vmin] font-semibold leading-none tracking-tight" aria-live="off">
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

        <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[2.6vmin] text-neutral-600">
          <span className="rounded-md border bg-white px-2 py-1">{block ? block.hash.slice(0, 18) : "0x…"}</span>
          <span>blok hash'inin başı</span>
        </div>
        <p className="text-center text-[2.6vmin] text-neutral-500">Bu kod her blokta değişir. Çekim boyunca kadrajda tutun.</p>
      </div>
    </div>
  );
}

mount(<Screen />);