import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { httpClient, publicClient } from "@/chain";
import { Wordmark } from "@/components/shell";
import { mount } from "@/lib/mount";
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

  return (
    <div className="flex h-dvh flex-col items-center justify-between overflow-hidden bg-white px-4 py-4 text-neutral-950">
      <div className="flex w-full items-center justify-between text-sm">
        <Wordmark />
        <span className="font-mono text-xs text-neutral-500">{status}</span>
      </div>

      <canvas
        ref={canvas}
        className="aspect-square !h-auto !w-[min(94vw,70dvh)] [image-rendering:pixelated]"
        aria-label="Blok numarası ve hash'ini taşıyan QR kod"
      />

      <div className="flex flex-col items-center gap-1 pb-2">
        <p className="tnum font-mono text-[9vmin] font-semibold leading-none tracking-tight">
          {block ? block.number.toLocaleString("tr-TR") : "–"}
        </p>
        <p className="font-mono text-[3vmin] text-neutral-500">{block ? block.hash.slice(0, 18) : "Monad testnet"}</p>
      </div>
    </div>
  );
}

mount(<Screen />);
