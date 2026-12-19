import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { chain, sealRegistryAddress } from "@/chain";
import { cn } from "@/lib/utils";

const links = [
  { href: "./screen.html", label: "Kod ekranı" },
  { href: "./camera.html", label: "Kamera" },
  { href: "./verify.html", label: "Doğrula" },
];

export const REPO_URL = "https://github.com/muammerm10/Handover";

/** Sözcük işareti: yan yana iki kare, biri dolu biri çerçeve; "mühürlenen parça". */
export function Wordmark({ className }: { className?: string }) {
  return (
    <a href="./index.html" className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span className="flex gap-[3px]" aria-hidden>
        <span className="size-3 rounded-[3px] bg-foreground" />
        <span className="size-3 rounded-[3px] border-2 border-foreground" />
      </span>
      Handover
    </a>
  );
}

export function Shell({ children, current, wide }: { children: ReactNode; current?: string; wide?: boolean }) {
  const width = wide ? "max-w-7xl" : "max-w-5xl";
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className={cn("mx-auto flex h-14 items-center justify-between gap-4 px-5", width)}>
          <Wordmark />
          <nav className="flex items-center gap-1 text-sm">
            {links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                aria-current={current === l.href ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                  current === l.href && "bg-accent text-foreground",
                )}
              >
                {l.label}
              </a>
            ))}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener"
              
              className="ml-1 hidden items-center gap-0.5 rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:inline-flex"
            >
              GitHub <ArrowUpRight className="size-3.5" />
            </a>
          </nav>
        </div>
      </header>
      <main className={cn("mx-auto w-full flex-1 px-5", width)}>{children}</main>
      <footer className="border-t">
        <div className={cn("mx-auto flex flex-wrap items-center justify-between gap-2 px-5 py-5 text-xs text-muted-foreground", width)}>
          <span>Monad Blitz Kayseri v2 · sunucu yok, sayfalar doğrudan zincirle konuşur</span>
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
