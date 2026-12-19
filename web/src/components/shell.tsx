import { lazy, Suspense, type ReactNode } from "react";
import { ArrowUpRight, Moon, Sun } from "lucide-react";
import { chain, sealRegistryAddress } from "@/chain";

// Tembel yükleme: cüzdan düğmesi kamera denetleyicisini getirir (mühür anahtarı + WebSocket).
// Kod ekranı bu dosyadan yalnızca Wordmark/ThemeToggle aldığı için onu hiç yüklememeli.
const ConnectButton = lazy(() => import("@/components/connect-button").then((m) => ({ default: m.ConnectButton })));
import { L, lang, setLang } from "@/lib/i18n";
import { setTheme, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const REPO_URL = "https://github.com/muammerm10/Handover";

const links: { href: string; label: string; wide?: boolean; short?: string }[] = [
  { href: "./index.html#nasil", label: L("Nasıl çalışır", "How it works"), wide: true },
  { href: "./index.html#neden", label: L("Neden Monad", "Why Monad"), wide: true },
  { href: "./screen.html", label: L("Kod ekranı", "Code screen"), short: "QR" },
  { href: "./camera.html", label: L("Kamera", "Camera") },
  { href: "./verify.html", label: L("Doğrula", "Verify") },
];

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

export function Shell({ children, current, wide }: { children: ReactNode; current?: string; wide?: boolean }) {
  const width = wide ? "max-w-7xl" : "max-w-6xl";
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b-2 border-foreground bg-background">
        <div className={cn("mx-auto flex h-16 items-center justify-between gap-3 px-5", width)}>
          <Wordmark />
          <nav className="flex items-center gap-0.5 text-sm font-medium">
            {links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                aria-current={current === l.href ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:px-2.5",
                  l.wide && "max-lg:hidden",
                  current === l.href && "bg-accent text-foreground",
                )}
              >
                {l.short ? (
                  <>
                    <span className="sm:hidden">{l.short}</span>
                    <span className="max-sm:hidden">{l.label}</span>
                  </>
                ) : (
                  l.label
                )}
              </a>
            ))}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener"
              className="hidden items-center gap-0.5 rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:inline-flex"
            >
              GitHub <ArrowUpRight className="size-3.5" />
            </a>
            <LangToggle className="ml-1" />
            <ThemeToggle />
            <Suspense fallback={null}>
              <ConnectButton className="ml-1 max-xl:hidden" />
            </Suspense>
            <a
              href="./camera.html"
              className="hard-sm ml-2 inline-flex h-9 items-center rounded-md border-2 border-ink bg-tape px-3.5 text-sm font-bold text-ink outline-none transition-transform focus-visible:ring-2 focus-visible:ring-ring active:translate-x-[2px] active:translate-y-[2px] active:shadow-none max-sm:hidden"
            >
              {L("Çekime başla", "Start recording")}
            </a>
          </nav>
        </div>
      </header>
      <main className={cn("mx-auto w-full flex-1 px-5", width)}>{children}</main>
      <footer className="border-t-2 border-foreground">
        <div className={cn("mx-auto flex flex-wrap items-center justify-between gap-2 px-5 py-5 text-xs text-muted-foreground", width)}>
          <span>
            Monad Blitz Kayseri v2 ·{" "}
            {L("sunucu yok, sayfalar doğrudan zincirle konuşur", "no server; the pages talk straight to the chain")}
          </span>
          {sealRegistryAddress && (
            <a
              className="font-mono underline-offset-4 hover:text-foreground hover:underline"
              href={`${chain.blockExplorers.default.url}/address/${sealRegistryAddress}`}
              target="_blank"
              rel="noopener"
            >
              SealRegistry {sealRegistryAddress.slice(0, 8)}…{sealRegistryAddress.slice(-6)}
            </a>
          )}
        </div>
      </footer>
    </div>
  );
}
