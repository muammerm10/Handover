import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
const KEY = "handover.theme";
const EVENT = "handover:theme";

/** Varsayılan açık temadır (projeksiyonda okunur); koyu tema kullanıcının seçimidir. */
export function currentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function setTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* gizli sekmede saklanamayabilir */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme);
}
