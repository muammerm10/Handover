// İki dil, kütüphanesiz. Metinler yerinde çift yazılır: L("Türkçe", "English").
// Dil değişince sayfa yeniden yüklenir; böylece denetleyicilerin ürettiği metinler de değişir.
export type Lang = "tr" | "en";
const KEY = "handover.lang";

function detect(): Lang {
  try {
    const fromUrl = new URLSearchParams(location.search).get("lang");
    if (fromUrl === "en" || fromUrl === "tr") {
      localStorage.setItem(KEY, fromUrl);
      return fromUrl;
    }
    const saved = localStorage.getItem(KEY);
    if (saved === "en" || saved === "tr") return saved;
  } catch {
    /* tarayıcı dışı ortam (testler) ya da kapalı depolama: Türkçe */
  }
  return "tr";
}

/** Varsayılan Türkçedir (testler de Türkçe metinleri sınar). */
export const lang: Lang = typeof location === "undefined" ? "tr" : detect();

export function L(tr: string, en: string): string {
  return lang === "en" ? en : tr;
}

export function setLang(next: Lang) {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* saklanamazsa bu oturumluk */
  }
  const url = new URL(location.href);
  url.searchParams.delete("lang");
  location.replace(url);
}

/** Sayı ve tarih biçimi için yerel ayar. */
export const locale = lang === "en" ? "en-GB" : "tr-TR";

if (typeof document !== "undefined") document.documentElement.lang = lang;
