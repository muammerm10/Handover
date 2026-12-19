// Eşleştirme sonucundan tek cümlelik hüküm üretir. Saf fonksiyon.
import { L } from "./lib/i18n";
import type { MatchResult } from "./match";

export type Tone = "ok" | "bad" | "late" | "none";

export interface Verdict {
  tone: Tone;
  text: string;
}

export function verdict(result: MatchResult, late: boolean[]): Verdict {
  const { chunks } = result;
  const n = chunks.length;
  if (n === 0) return { tone: "none", text: L("Bu oturumda mühür yok", "No seals in this session") };

  const count = (s: string) => chunks.filter((c) => c.status === s).length;
  const ok = count("ok");
  const cut = count("cut");
  const modified = count("modified");
  const missing = count("missing");
  const lateCount = late.filter(Boolean).length;
  const extra = result.unsealedBytes > 0 && missing === 0 ? L(" · sonunda mühürsüz ek var", " · unsealed bytes appended at the end") : "";

  if (modified > 0) {
    const first = chunks.findIndex((c) => c.status === "modified");
    if (ok === 0) {
      return {
        tone: "bad",
        text: L("Bu dosya mühürlenen video değil (yeniden kodlanmış ya da başka dosya)", "This file is not the sealed video (re-encoded or a different file)"),
      };
    }
    const tail = chunks.slice(first).every((c) => c.status !== "ok");
    return {
      tone: "bad",
      text: tail
        ? L(`${first + 1}. saniyeden sonrası değiştirilmiş ya da eksik`, `Changed or missing from second ${first + 1} onward`)
        : L(
            `${first + 1}. saniye değiştirilmiş${modified > 1 ? ` (+${modified - 1} parça)` : ""}`,
            `Second ${first + 1} was changed${modified > 1 ? ` (+${modified - 1} more)` : ""}`,
          ),
    };
  }
  if (cut > 0) {
    const first = chunks.findIndex((c) => c.status === "cut");
    return { tone: "bad", text: L(`${first + 1}. saniyede ${cut} sn kesilmiş${extra}`, `${cut} s cut at second ${first + 1}${extra}`) };
  }
  if (extra) return { tone: "bad", text: L(`${ok}/${n} parça tuttu${extra}`, `${ok}/${n} chunks match${extra}`) };
  if (missing > 0) {
    // Mührü olmayan saniyenin boyu bilinmez: o saniye dosyada duruyor mu, kesilmiş mi ayırt
    // edilemez. Bu yüzden "kesilmemiş" denmez; yalnızca tutan parçalar için konuşulur.
    const first = chunks.findIndex((c) => c.status === "missing");
    const which =
      missing === 1
        ? L(`${first + 1}. saniyenin mührü yok, o saniye doğrulanamıyor`, `second ${first + 1} has no seal and cannot be verified`)
        : L(`${missing} saniyenin mührü yok, o saniyeler doğrulanamıyor`, `${missing} seconds have no seal and cannot be verified`);
    return { tone: "none", text: L(`${ok}/${n} parça tuttu · ${which}`, `${ok}/${n} chunks match · ${which}`) };
  }
  if (lateCount > 0) {
    return {
      tone: "late",
      text: L(`Kesintisiz · ${ok}/${n} parça tuttu · ${lateCount} geç mühür`, `Uninterrupted · ${ok}/${n} chunks match · ${lateCount} late seals`),
    };
  }
  return { tone: "ok", text: L(`Kesintisiz · ${ok}/${n} parça tuttu`, `Uninterrupted · ${ok}/${n} chunks match`) };
}
