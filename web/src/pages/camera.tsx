import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Copy, Download, ExternalLink, Loader2, Scissors, Share2, ShieldCheck, TriangleAlert, Wallet } from "lucide-react";
import { toast } from "sonner";
import { camera, mon, openCamera, refreshBalance, shareRecording, startRecording, stopRecording } from "@/camera-controller";
import { explorerTx, sealRegistryAddress } from "@/chain";
import { Wordmark } from "@/components/shell";
import { ConnectButton } from "@/components/connect-button";
import { Button } from "@/components/ui/button";
import { connectAndFund, funding } from "@/funding";
import { L } from "@/lib/i18n";
import { mount } from "@/lib/mount";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Mühür sayacı: her yeni mühürde rakam aşağıdan kayarak gelir. */
function Counter({ value }: { value: number }) {
  return (
    <span className="tnum relative inline-flex h-[1em] overflow-hidden leading-none">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: "70%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-70%", opacity: 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 34 }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Camera() {
  const s = useStore(camera);
  const preview = useRef<HTMLVideoElement>(null);

  useEffect(() => void openCamera(), []);
  useEffect(() => {
    if (preview.current && s.stream) preview.current.srcObject = s.stream;
  }, [s.stream]);
  useEffect(() => {
    if (s.error) toast.error(s.error, { duration: 8000 });
  }, [s.error]);

  const recording = s.phase === "recording";
  const working = s.phase === "starting" || s.phase === "finishing";
  const onChain = s.dots.filter((d) => d === "onchain").length;
  const recent = s.dots.slice(-36);
  const offset = s.dots.length - recent.length;

  const f = useStore(funding);
  const share = async () => {
    const result = await shareRecording();
    if (result === "copied") {
      toast.success(L("Doğrulama bağlantısı kopyalandı", "Verification link copied"), {
        description: L("Videoyu dosya olarak, bağlantıyla birlikte gönderin.", "Send the video as a file, together with the link."),
      });
    }
    if (result === "shared") {
      toast.message(L("Video dosya olarak gitmeli", "The video must be sent as a file"), {
        description: L(
          "WhatsApp'ta 'belge' olarak gönderin; normal video gönderimi yeniden kodlar.",
          "In WhatsApp send it as a 'document'; sending it as a normal video re-encodes it.",
        ),
      });
    }
  };
  // Ücret ölçülmeden önce kaba eşik: 0,3 MON yaklaşık 20 saniyelik çekim.
  const needsFunds = !recording && !working && s.balance !== null && (s.capacity !== null ? s.capacity < 20 : s.balance < 300000000000000000n);

  return (
    <div className="dark fixed inset-0 flex flex-col bg-black text-foreground">
      {/* canlı görüntü: üstünde bulanıklık ya da efekt yok */}
      <video ref={preview} playsInline muted autoPlay className="absolute inset-0 size-full object-cover" />
      {!s.stream && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
          <p className="text-sm text-muted-foreground">{L("Kamera izni bekleniyor…", "Waiting for camera permission…")}</p>
          <Button variant="secondary" onClick={() => void openCamera()}>
            {L("Kamerayı aç", "Open camera")}
          </Button>
        </div>
      )}

      {/* üst şerit */}
      <div className="relative z-10 flex items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5">
          {recording ? (
            <>
              <motion.span
                className="size-2.5 rounded-full bg-red-500"
                animate={{ opacity: [1, 0.25, 1] }}
                transition={{ repeat: Infinity, duration: 1.1 }}
              />
              <span className="tnum font-mono text-sm font-medium">REC {clock(s.seconds)}</span>
            </>
          ) : (
            <a href="./index.html" aria-label={L("Ana sayfaya dön", "Back to home")} className="-my-1.5 -ml-3 flex items-center gap-2 rounded-full py-1.5 pl-3 pr-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <ArrowLeft className="size-4" />
              <Wordmark asText className="text-sm" />
            </a>
          )}
        </div>

        <ConnectButton onDark />
      </div>

      <div className="flex-1" />

      {/* bakiye yoksa: tek tıkla bağla ve yükle */}
      <AnimatePresence>
        {needsFunds && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="relative z-10 mx-4 mb-3 flex items-center gap-3 rounded-2xl bg-white p-3 pl-4 text-black"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{L("Çekim için MON gerekli", "Recording needs MON")}</p>
              <p className="text-xs text-neutral-600">
                {f.available
                  ? L("Cüzdanınız bir kez onaylar; mühürler onaysız atılır.", "Your wallet approves once; seals are sent without prompts.")
                  : L("Mühür adresine testnet MON gönderin.", "Send testnet MON to the seal address.")}
              </p>
            </div>
            {f.available ? (
              <Button
                className="shrink-0 bg-black text-white hover:bg-black/85"
                disabled={f.busy !== null}
                onClick={() => void connectAndFund("1", () => (void refreshBalance(), toast.success(L("1 MON yüklendi, çekime hazır", "1 MON loaded, ready to record"))))}
              >
                {f.busy ? <Loader2 className="animate-spin" /> : <Wallet />}
                {f.connected ? L("1 MON yükle", "Load 1 MON") : L("Bağla ve 1 MON yükle", "Connect and load 1 MON")}
              </Button>
            ) : (
              <Button
                className="shrink-0 bg-black text-white hover:bg-black/85"
                onClick={() => (void navigator.clipboard?.writeText(s.address), toast.success(L("Mühür adresi kopyalandı", "Seal address copied")))}
              >
                <Copy /> {L("Adresi kopyala", "Copy address")}
              </Button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {/* gözden kaçmaması gereken durum: bakiye bitiyor, mühür gönderilemedi */}
      <AnimatePresence>
        {s.warning && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="relative z-10 mx-4 mb-3 flex items-start gap-2 rounded-2xl bg-red-600 px-4 py-3 text-sm font-medium text-white"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            {s.warning}
          </motion.p>
        )}
      </AnimatePresence>

      {/* alt panel */}
      <div className="relative z-10 rounded-t-3xl bg-zinc-950/92 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="flex items-baseline gap-2 text-5xl font-semibold tracking-tight">
              <Counter value={s.dots.length} />
              <span className="text-lg font-normal text-muted-foreground">{L("mühür", s.dots.length === 1 ? "seal" : "seals")}</span>
            </p>
            <p className="tnum mt-1.5 font-mono text-xs text-muted-foreground">
              {s.dots.length === 0
                ? s.capacity !== null
                  ? L(`bakiye ≈ ${s.capacity} saniyelik çekime yeter`, `balance covers ≈ ${s.capacity} seconds of recording`)
                  : L("her saniye zincire mühürlenir", "every second is sealed on chain")
                : L(
                    `zincirde ${onChain}/${s.dots.length} · ${mon(s.spent)} MON${s.failed ? ` · ${s.failed} gönderilemedi` : ""}`,
                    `on chain ${onChain}/${s.dots.length} · ${mon(s.spent)} MON${s.failed ? ` · ${s.failed} not sent` : ""}`,
                  )}
            </p>
          </div>
          {s.lastTx && (
            <a
              href={explorerTx(s.lastTx)}
              target="_blank"
              rel="noopener"
              className="flex items-center gap-1 font-mono text-xs text-muted-foreground underline-offset-4 hover:underline"
            >
              {s.lastTx.slice(0, 8)}… <ExternalLink className="size-3" />
            </a>
          )}
        </div>

        {/* mühür şeridi: gri = gönderildi, yeşil = zincirde */}
        <div className="mt-4 flex h-3 items-center gap-1 overflow-hidden">
          {recent.map((d, i) => (
            <motion.span
              key={offset + i}
              layout
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 28 }}
              className={cn("size-2.5 shrink-0 rounded-[3px] transition-colors duration-300", d === "onchain" ? "bg-emerald-500" : "bg-zinc-600")}
            />
          ))}
          {recent.length === 0 && <span className="h-px w-full bg-white/10" />}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          {/* deklanşör: kayıtta kırmızı daire kareye döner */}
          <button
            onClick={() => (recording ? stopRecording() : void startRecording())}
            disabled={working || !sealRegistryAddress}
            aria-label={recording ? L("Kaydı bitir", "Stop recording") : L("Çekimi başlat", "Start recording")}
            className="group relative flex size-[72px] shrink-0 items-center justify-center rounded-full border-4 border-white outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40"
          >
            <motion.span
              className="bg-red-500"
              animate={recording ? { width: 26, height: 26, borderRadius: 6 } : { width: 54, height: 54, borderRadius: 27 }}
              transition={{ type: "spring", stiffness: 400, damping: 26 }}
              whileTap={{ scale: 0.9 }}
            />
          </button>

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <AnimatePresence mode="wait">
              {s.phase === "done" && s.video ? (
                <motion.div
                  key="done"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-wrap justify-end gap-2"
                >
                  <Button size="lg" onClick={share}>
                    <Share2 /> {L("Paylaş", "Share")}
                  </Button>
                  <Button asChild size="lg" variant="outline">
                    <a href={s.video.url} download={s.video.name}>
                      <Download /> {L("İndir", "Download")}
                    </a>
                  </Button>
                  {s.cutVideo && (
                    <Button asChild size="lg" variant="outline">
                      <a href={s.cutVideo.url} download={s.cutVideo.name}>
                        <Scissors /> {L("Kesik hali", "Cut copy")}
                      </a>
                    </Button>
                  )}
                  <Button asChild size="lg" variant="outline">
                    <a href={`./verify.html?oturum=${s.sessionId}`}>
                      <ShieldCheck /> {L("Zincirde gör", "View on chain")}
                    </a>
                  </Button>
                </motion.div>
              ) : (
                <motion.p key={s.phase} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-right text-sm text-muted-foreground">
                  {s.phase === "starting" && L("Zincire bağlanıyor…", "Connecting to the chain…")}
                  {s.phase === "finishing" && L("Son parçalar mühürleniyor…", "Sealing the last chunks…")}
                  {s.phase === "recording" && L("Kod ekranı kadrajda kalsın", "Keep the code screen in frame")}
                  {s.phase === "idle" && L("Kod ekranını kadraja alın ve kayda başlayın", "Frame the code screen and start recording")}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}

mount(<Camera />);
