import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { chain, sealRegistryAddress } from "@/chain";
import { ConnectButton } from "@/components/connect-button";
import { LangToggle, ThemeToggle, Wordmark } from "@/components/brand";
import { L } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export { LangToggle, ThemeToggle, Wordmark };

export const REPO_URL = "https://github.com/muammerm10/Handover";

const links: { href: string; label: string; wide?: boolean; short?: string }[] = [
  { href: "./index.html#nasil", label: L("Nasıl çalışır", "How it works"), wide: true },
  { href: "./index.html#neden", label: L("Neden Monad", "Why Monad"), wide: true },
  { href: "./screen.html", label: L("Kod ekranı", "Code screen"), short: "QR" },
  { href: "./camera.html", label: L("Kamera", "Camera") },
  { href: "./verify.html", label: L("Doğrula", "Verify") },
];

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
            <ConnectButton className="ml-1 max-xl:hidden" />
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
