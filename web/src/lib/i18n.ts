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
  let saved = true;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    saved = false;
  }
  // Depolama kapalıysa dil adreste taşınır; açıksa adres temiz kalır.
  const url = new URL(location.href);
  if (saved) url.searchParams.delete("lang");
  else url.searchParams.set("lang", next);
  // location.replace(url) yalnızca #'den sonrası farklıysa ya da adres aynı ve #'liyse
  // (ör. index.html#nasil) sayfayı yenilemez; dil değişmezdi. Adresi yerinde güncelleyip
  // her durumda yeniden yüklüyoruz.
  history.replaceState(history.state, "", url);
  location.reload();
}

/** Sayı ve tarih biçimi için yerel ayar. */
export const locale = lang === "en" ? "en-GB" : "tr-TR";

if (typeof document !== "undefined") document.documentElement.lang = lang;
