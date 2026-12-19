// Videodaki kod ekranını okur: "bu kare şu bloktan önce çekilmiş olamaz" alt sınırı.
import jsQR from "jsqr";

export interface QrSample {
  /** Karenin videodaki zamanı (saniye). */
  time: number;
  block: bigint;
  /** Blok hash'inin ilk 8 baytı, hex (0x'siz). */
  prefix: string;
}

const PAYLOAD = /^(\d{1,12}):([0-9a-f]{16})$/;

/** QR içeriği: "<blok numarası>:<blok hash'inin ilk 8 baytı>". Kısa, videodan okunabilsin. */
export function formatPayload(number: bigint, hash: string): string {
  return `${number}:${hash.slice(2, 18).toLowerCase()}`;
}

export function parsePayload(text: string): { block: bigint; prefix: string } | null {
  const m = PAYLOAD.exec(text.trim());
  return m ? { block: BigInt(m[1]), prefix: m[2] } : null;
}

/**
 * Videoyu oynatarak yaklaşık `everySec` saniyede bir kare yakalar ve QR arar.
 * MediaRecorder çıktısında ileri sarma güvenilmez olduğu için sarma yerine oynatma kullanılır.
 */
export function scanVideo(
  url: string,
  everySec = 1,
  onProgress?: (time: number, found: number) => void,
): Promise<QrSample[]> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const samples: QrSample[] = [];
    let nextAt = 0;
    let done = false;
    let idle: number | undefined;

    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(idle);
      video.pause();
      video.removeAttribute("src");
      video.load();
      resolve(samples);
    };
    // Oynatma takılırsa (bozuk ya da kesik dosya) sonsuza kadar bekleme.
    const bump = () => {
      clearTimeout(idle);
      idle = window.setTimeout(finish, 4000);
    };

    const grab = (time: number) => {
      if (done || !video.videoWidth) return;
      if (time < nextAt) return;
      nextAt = time + everySec;
      const scale = Math.min(1, 1280 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
      const parsed = code ? parsePayload(code.data) : null;
      if (parsed) samples.push({ time, ...parsed });
      onProgress?.(time, samples.length);
    };

    const hasRvfc = typeof (video as any).requestVideoFrameCallback === "function";
    const onFrame = (_now: number, meta: { mediaTime: number }) => {
      bump();
      grab(meta.mediaTime);
      if (!done) (video as any).requestVideoFrameCallback(onFrame);
    };
    if (hasRvfc) (video as any).requestVideoFrameCallback(onFrame);
    else video.ontimeupdate = () => (bump(), grab(video.currentTime));

    video.onended = finish;
    video.onerror = finish;
    video.onloadeddata = () => {
      video.playbackRate = 3;
      bump();
      void video.play().catch(finish);
    };
  });
}
