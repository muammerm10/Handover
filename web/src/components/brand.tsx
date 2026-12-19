import { Moon, Sun } from "lucide-react";
import { L, lang, setLang } from "@/lib/i18n";
import { setTheme, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

// Marka parçaları ayrı durur: kod ekranı bunları kullanır ama cüzdan düğmesini (ve onun
// çektiği kamera denetleyicisini) yüklemez.

/** Sözcük işareti: yan yana iki kare, biri dolu biri çerçeve; "mühürlenen parça". */
export function Wordmark({ className, asText }: { className?: string; asText?: boolean }) {
  const inner = (
    <>
      <span className="flex gap-[3px]" aria-hidden>
        <span className="size-3 rounded-[3px] bg-foreground" />
        <span className="size-3 rounded-[3px] border-2 border-foreground" />
      </span>
      Handover
    </>
  );
  const cls = cn("font-display inline-flex items-center gap-2 text-lg font-extrabold", className);
  // asText: zaten bir bağlantının içindeyken (iç içe <a> olmasın).
  return asText ? <span className={cls}>{inner}</span> : <a href="./index.html" className={cls}>{inner}</a>;
}

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={next === "dark" ? L("Koyu temaya geç", "Switch to dark theme") : L("Açık temaya geç", "Switch to light theme")}
      className={cn(
        "rounded-md p-2 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

export function LangToggle({ className }: { className?: string }) {
  const next = lang === "tr" ? "en" : "tr";
  return (
    <button
      type="button"
      onClick={() => setLang(next)}
      aria-label={next === "en" ? "Switch to English" : "Türkçeye geç"}
      className={cn(
        "rounded-md px-2 py-1.5 font-mono text-xs font-semibold uppercase text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {next}
    </button>
  );
}
