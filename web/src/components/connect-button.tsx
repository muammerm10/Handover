import { useEffect, useState } from "react";
import { Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { camera, mon, refreshBalance } from "@/camera-controller";
import { WalletPanel } from "@/components/wallet-panel";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { connectWallet, funding } from "@/funding";
import { L } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/**
 * Her sayfanın sağ üstündeki cüzdan düğmesi.
 *  - bağlı değil: tek tıkla cüzdanı bağlar (araya başka ekran girmez)
 *  - bağlı: adresi ve mühür bakiyesini gösterir; tıklayınca cüzdan paneli açılır
 *  - tarayıcıda cüzdan yok: panel açılır, adres ve QR gösterilir
 */
export function ConnectButton({ onDark, className }: { onDark?: boolean; className?: string }) {
  const f = useStore(funding);
  const s = useStore(camera);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (f.error) toast.error(f.error);
  }, [f.error]);

  const click = () => {
    if (f.available && !f.connected) void connectWallet();
    else {
      void refreshBalance();
      setOpen(true);
    }
  };

  const base = "inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
  const connecting = f.busy === "connect";

  return (
    <>
      {f.connected ? (
        <button onClick={click} className={cn(base, onDark ? "bg-black/70 text-white" : "border bg-card hover:bg-accent", className)}>
          <span className="size-2 rounded-full bg-emerald-500" />
          <span className="font-mono text-xs">{short(f.connected)}</span>
          <span className="tnum border-l pl-2 font-mono text-xs opacity-80">
            {L("mühür", "seal")} {s.balance === null ? "…" : mon(s.balance, 2)} MON
          </span>
        </button>
      ) : f.available ? (
        <button
          onClick={click}
          disabled={connecting}
          className={cn(base, onDark ? "bg-white text-black hover:bg-white/90" : "bg-primary text-primary-foreground hover:bg-primary/90", className)}
        >
          {connecting ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}
          {L("Cüzdan bağla", "Connect wallet")}
        </button>
      ) : (
        <button onClick={click} className={cn(base, onDark ? "bg-black/70 text-white" : "border bg-card hover:bg-accent", className)}>
          <Wallet className="size-4" />
          <span className="tnum font-mono text-xs">{s.balance === null ? L("Cüzdan", "Wallet") : `${mon(s.balance, 2)} MON`}</span>
        </button>
      )}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className={cn("text-foreground", onDark && "dark")}>
          <div className="mx-auto w-full max-w-md px-4 pb-8">
            <DrawerHeader className="px-0 text-left">
              <DrawerTitle>{L("Cüzdan", "Wallet")}</DrawerTitle>
              <DrawerDescription>
                {L(
                  "Mühürleri bu tarayıcıdaki geçici bir anahtar imzalar; böylece her saniye onay penceresi açılmaz. Kendi cüzdanınız yalnızca bu anahtara MON yüklemek için kullanılır.",
                  "Seals are signed by a temporary key in this browser, so no prompt opens every second. Your own wallet is only used to load MON into this key.",
                )}
              </DrawerDescription>
            </DrawerHeader>
            <div className="max-h-[62dvh] overflow-y-auto pb-1">
              <WalletPanel />
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
