// Eşleştirme sonucundan tek cümlelik hüküm üretir. Saf fonksiyon.
import type { MatchResult } from "./match";

export type Tone = "ok" | "bad" | "late" | "none";

export interface Verdict {
  tone: Tone;
  text: string;
}

export function verdict(result: MatchResult, late: boolean[]): Verdict {
  const { chunks } = result;
  const n = chunks.length;
  if (n === 0) return { tone: "none", text: "Bu oturumda mühür yok" };

  const count = (s: string) => chunks.filter((c) => c.status === s).length;
  const ok = count("ok");
  const cut = count("cut");
  const modified = count("modified");
  const missing = count("missing");
  const lateCount = late.filter(Boolean).length;
  const extra = result.unsealedBytes > 0 && missing === 0 ? " · sonunda mühürsüz ek var" : "";

  if (modified > 0) {
    const first = chunks.findIndex((c) => c.status === "modified");
    if (ok === 0) return { tone: "bad", text: "Bu dosya mühürlenen video değil (yeniden kodlanmış ya da başka dosya)" };
    const tail = chunks.slice(first).every((c) => c.status !== "ok");
    return {
      tone: "bad",
      text: tail ? `${first + 1}. saniyeden sonrası değiştirilmiş ya da eksik` : `${first + 1}. saniye değiştirilmiş${modified > 1 ? ` (+${modified - 1} parça)` : ""}`,
    };
  }
  if (cut > 0) {
    const first = chunks.findIndex((c) => c.status === "cut");
    return { tone: "bad", text: `${first + 1}. saniyede ${cut} sn kesilmiş${extra}` };
  }
  if (extra) return { tone: "bad", text: `${ok}/${n} parça tuttu${extra}` };
  if (missing > 0) {
    // Mührü olmayan saniyenin boyu bilinmez: o saniye dosyada duruyor mu, kesilmiş mi ayırt
    // edilemez. Bu yüzden "kesilmemiş" denmez; yalnızca tutan parçalar için konuşulur.
    const first = chunks.findIndex((c) => c.status === "missing");
    const which = missing === 1 ? `${first + 1}. saniyenin mührü yok, o saniye doğrulanamıyor` : `${missing} saniyenin mührü yok, o saniyeler doğrulanamıyor`;
    return { tone: "none", text: `${ok}/${n} parça tuttu · ${which}` };
  }
  if (lateCount > 0) return { tone: "late", text: `Kesintisiz · ${ok}/${n} parça tuttu · ${lateCount} geç mühür` };
  return { tone: "ok", text: `Kesintisiz · ${ok}/${n} parça tuttu` };
}
