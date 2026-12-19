import QRCode from "qrcode";
import { httpClient, publicClient } from "./chain";

const canvas = document.getElementById("qr") as HTMLCanvasElement;
const blockEl = document.getElementById("block")!;
const statusEl = document.getElementById("status")!;

let lastShown = 0n;
let shownCount = 0;
let firstShownAt = 0;
let lastBlockAt = 0;
let source = "";

/** QR içeriği: "<blok numarası>:<blok hash'inin ilk 8 baytı>". Kısa, videodan okunabilsin. */
export function qrPayload(number: bigint, hash: string): string {
  return `${number}:${hash.slice(2, 18)}`;
}

function show(number: bigint | null, hash: string | null, from: string) {
  if (number === null || hash === null || number <= lastShown) return;
  lastShown = number;
  lastBlockAt = performance.now();
  source = from;
  if (shownCount === 0) firstShownAt = lastBlockAt;
  shownCount++;

  void QRCode.toCanvas(canvas, qrPayload(number, hash), {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 640,
  });
  blockEl.textContent = number.toLocaleString("tr-TR");
}

// 1) WebSocket aboneliği: her yeni blokta sunucu haber verir.
function subscribe() {
  try {
    publicClient.watchBlocks({
      emitMissed: false,
      onBlock: (b) => show(b.number, b.hash, "abonelik"),
      onError: () => {},
    });
  } catch {
    /* sorgu döngüsü zaten çalışıyor */
  }
}

// 2) Sorgu döngüsü: abonelik sessiz kalırsa devreye girer. İstek sınırına takılmamak için
//    hata aldıkça aralığı uzatır.
let pollEvery = 200;
async function pollLoop() {
  for (;;) {
    const quiet = performance.now() - lastBlockAt > 1500;
    if (quiet || source === "sorgu") {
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
}

function tick() {
  const now = performance.now();
  if (shownCount === 0) {
    statusEl.textContent = "bağlanıyor…";
  } else if (now - lastBlockAt > 3000) {
    statusEl.textContent = `bağlantı koptu · son blok ${((now - lastBlockAt) / 1000).toFixed(0)} sn önce`;
  } else {
    const rate = shownCount > 1 ? ((shownCount - 1) / ((lastBlockAt - firstShownAt) / 1000)).toFixed(1) : "–";
    statusEl.textContent = `Monad testnet · ${rate} kod/sn · ${source}`;
  }
}

// Ekran kararmasın.
async function keepAwake() {
  try {
    await (navigator as any).wakeLock?.request("screen");
  } catch {
    /* desteklenmiyorsa telefon ayarından kapatılır */
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void keepAwake();
});

subscribe();
void pollLoop();
void keepAwake();
setInterval(tick, 500);
