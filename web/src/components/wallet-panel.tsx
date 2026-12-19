import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Loader2, PlugZap, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { camera, mon, refreshBalance } from "@/camera-controller";
import { Button } from "@/components/ui/button";
import { connectWallet, funding, fundSealWallet, refundToWallet } from "@/funding";
import { L, lang } from "@/lib/i18n";
import { useStore } from "@/lib/store";

const AMOUNTS = ["0.5", "1", "2"];
/** Ondalık ayırıcı: Türkçede virgül. */
const dec = (s: string) => (lang === "en" ? s : s.replace(".", ","));

/** Mühür cüzdanı: adres, bakiye ve test edenin kendi cüzdanıyla fonlama. */
export function WalletPanel() {
  const s = useStore(camera);
  const f = useStore(funding);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    void QRCode.toDataURL(s.address, { margin: 2, width: 320, color: { dark: "#111111", light: "#ffffff" } }).then(setQr);
  }, [s.address]);

  const copy = () => {
    void navigator.clipboard?.writeText(s.address);
    toast.success(L("Adres kopyalandı", "Address copied"));
  };
  // Kayıt sürerken ya da son mühürler henüz zincire düşmemişken iade kapalıdır: bakiye
  // çekilirse bekleyen mühürler ücretsiz kalır.
  const recording = s.phase === "recording" || s.phase === "starting" || s.phase === "finishing" || s.dots.some((d) => d !== "onchain");

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="panel-flat p-4">
          <p className="text-xs text-muted-foreground">{L("Mühür cüzdanı bakiyesi", "Seal wallet balance")}</p>
          <p className="tnum mt-1 text-xl font-semibold">{s.balance === null ? "…" : mon(s.balance)} MON</p>
          {s.capacity !== null && <p className="mt-0.5 text-xs text-muted-foreground">{L(`≈ ${s.capacity} saniyelik çekim`, `≈ ${s.capacity} seconds of recording`)}</p>}
        </div>
        <div className="panel-flat p-4">
          <p className="text-xs text-muted-foreground">{L("Bu çekimde harcanan", "Spent on this recording")}</p>
          <p className="tnum mt-1 text-xl font-semibold">{mon(s.spent)} MON</p>
        </div>
      </div>

      {/* 1) kendi cüzdanını bağla */}
      <div className="panel-flat p-4">
        <p className="text-sm font-medium">{L("Kendi cüzdanınla fonla", "Fund with your own wallet")}</p>
        {!f.available ? (
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {L(
              "Bu tarayıcıda cüzdan eklentisi bulunamadı. Aşağıdaki adrese herhangi bir cüzdandan Monad testnet MON gönderebilir ya da sayfayı cüzdan uygulamanızın tarayıcısında açabilirsiniz.",
              "No wallet extension found in this browser. Send Monad testnet MON to the address below from any wallet, or open this page in your wallet app's browser.",
            )}
          </p>
        ) : !f.connected ? (
          <>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {L(
                "Cüzdanınız yalnızca bir kez, mühür cüzdanına MON aktarmak için onay verir. Mühürleri bu tarayıcıdaki geçici anahtar imzalar; böylece her saniye onay penceresi açılmaz.",
                "Your wallet approves once, to move MON into the seal wallet. Seals are signed by a temporary key in this browser, so no prompt opens every second.",
              )}
            </p>
            <Button className="mt-3 w-full" onClick={() => void connectWallet()} disabled={f.busy !== null}>
              {f.busy === "connect" ? <Loader2 className="animate-spin" /> : <PlugZap />} {L("Cüzdanı bağla", "Connect wallet")}
            </Button>
          </>
        ) : (
          <>
            <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
              {f.connected} · {f.connectedBalance === null ? "…" : mon(f.connectedBalance, 2)} MON
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {AMOUNTS.map((a) => (
                <Button
                  key={a}
                  variant="secondary"
                  disabled={f.busy !== null}
                  onClick={() => void fundSealWallet(a, () => (void refreshBalance(), toast.success(L(`${dec(a)} MON aktarıldı`, `${dec(a)} MON transferred`))))}
                >
                  {f.busy === "fund" ? <Loader2 className="animate-spin" /> : `+${dec(a)} MON`}
                </Button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="mt-2 w-full text-muted-foreground"
              disabled={f.busy !== null || recording}
              onClick={() => void refundToWallet(() => (void refreshBalance(), toast.success(L("Kalan MON cüzdanınıza gönderildi", "Remaining MON sent back to your wallet"))))}
            >
              {f.busy === "refund" ? <Loader2 className="animate-spin" /> : <Undo2 />} {L("Kalanı cüzdanıma geri gönder", "Send the rest back to my wallet")}
            </Button>
          </>
        )}
      </div>

      {/* 2) ya da adrese doğrudan gönder */}
      <button
        onClick={copy}
        className="flex w-full items-center gap-4 panel-flat p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {qr && <img src={qr} alt={L("Mühür cüzdanı adresi", "Seal wallet address")} className="size-24 shrink-0 rounded-lg bg-white" />}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {L("Mühür cüzdanı adresi", "Seal wallet address")} <Copy className="size-3" />
          </span>
          <span className="mt-1 block break-all font-mono text-xs">{s.address}</span>
        </span>
      </button>

      {s.sessionId && <p className="break-all font-mono text-[11px] text-muted-foreground">{L("oturum", "session")} {s.sessionId}</p>}
    </div>
  );
}
