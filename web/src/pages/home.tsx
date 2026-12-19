import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ArrowUpRight, CircleCheck, CircleX, QrCode, ShieldCheck, Video } from "lucide-react";
import { BlockTicker } from "@/components/block-ticker";
import { Shell } from "@/components/shell";
import { Timeline, type Cell } from "@/components/timeline";
import { Button } from "@/components/ui/button";
import { mount } from "@/lib/mount";
import { cn } from "@/lib/utils";

const DEMO_SECONDS = 16;

/**
 * Temsili gösterim: önce kesintisiz bir çekim doğrulanır, sonra aynı çekimin bir saniyesi
 * kesilmiş hali. Zincire bağlanmaz; doğrulayıcının ne gösterdiğini beş saniyede anlatır.
 */
function Demo() {
  const [step, setStep] = useState(0); // 0..N: kareler düşüyor · N+1: hüküm · sonra kesik tur
  const [cut, setCut] = useState(false);

  useEffect(() => {
    const done = step > DEMO_SECONDS;
    const t = window.setTimeout(
      () => {
        if (done) {
          setCut((c) => !c);
          setStep(0);
        } else setStep((s) => s + 1);
      },
      done ? 3200 : step === DEMO_SECONDS ? 500 : 130,
    );
    return () => clearTimeout(t);
  }, [step]);

  const done = step > DEMO_SECONDS;
  const cells: Cell[] = Array.from({ length: Math.min(step, DEMO_SECONDS) }, (_, index) => {
    const bad = cut && index === 9;
    return { index, color: !done ? "pending" : bad ? "bad" : "ok", word: bad ? "kesilmiş" : `#${4120 + index * 3}` };
  });

  return (
    <div className="rounded-2xl border bg-card p-5 shadow-[0_1px_0_0_rgb(0_0_0/0.04),0_24px_48px_-24px_rgb(0_0_0/0.18)]">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-mono">{cut ? "teslimat-kesik.webm" : "teslimat.webm"}</span>
        <span className="rounded-full border px-2 py-0.5">örnek</span>
      </div>
      <div className="mt-4 flex h-12 items-center gap-3">
        <AnimatePresence mode="wait">
          {done ? (
            <motion.div
              key={cut ? "bad" : "ok"}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className={cn("flex items-center gap-2.5 text-xl font-semibold tracking-tight", cut ? "text-red-700 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400")}
            >
              {cut ? <CircleX className="size-7" /> : <CircleCheck className="size-7" />}
              {cut ? "10. saniyede 1 sn kesilmiş" : "Kesintisiz · o anda çekildi"}
            </motion.div>
          ) : (
            <motion.p key="scan" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="font-mono text-sm text-muted-foreground">
              mühürler zincirle karşılaştırılıyor… {Math.min(step, DEMO_SECONDS)}/{DEMO_SECONDS}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-3 min-h-[92px]">
        <Timeline cells={cells} size="sm" stagger={done ? 0.045 : 0} />
      </div>
    </div>
  );
}

const steps = [
  {
    href: "./screen.html",
    icon: QrCode,
    title: "Kod ekranı",
    text: "Sahnede duran bir telefon. Monad'ın her bloğunda yeni bir QR gösterir: blok numarası ve o bloğun hash'i.",
  },
  {
    href: "./camera.html",
    icon: Video,
    title: "Kamera",
    text: "Videoyu birer saniyelik parçalarla kaydeder. Her parçanın özetini, çekim sürerken zincire mühürler.",
  },
  {
    href: "./verify.html",
    icon: ShieldCheck,
    title: "Doğrula",
    text: "Video dosyasını bırakın. Kesilen saniye kırmızı, kanıtsız saniye sarı, o anda çekilen saniye yeşil görünür.",
  },
];

const numbers = [
  { value: "≈ 3", unit: "blok / sn", text: "Kod ekranı saniyede üç kez değişir. 12 saniyelik bir zincirde aynı kod 12 saniye ekranda kalırdı." },
  { value: "1", unit: "mühür / sn", text: "Her saniye ayrı bir işlem. Çekim bittiğinde kanıt zaten zincirde; sonradan eklenemez." },
  { value: "0", unit: "sunucu", text: "Arka uç yok. Üç sayfa da doğrudan RPC ile konuşur; güvenilecek bir işletmeci yok." },
];

function Home() {
  return (
    <Shell>
      {/* ---- giriş ---- */}
      <section className="grid items-center gap-10 py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
        <div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <BlockTicker />
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className="mt-5 text-balance text-5xl font-semibold leading-[1.02] tracking-[-0.035em] sm:text-6xl"
          >
            Bu video kesilmedi.
            <br />
            <span className="text-muted-foreground">Ve o anda çekildi.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12 }}
            className="mt-5 max-w-lg text-pretty text-lg leading-relaxed text-muted-foreground"
          >
            Kargodan tuğla çıktı, satıcı “video kurgu” diyor. Handover, teslim anı videosunun her saniyesini çekim sürerken
            Monad'a mühürler: kimse sonradan kesemez, önceden çekip getiremez.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mt-8 flex flex-wrap gap-3"
          >
            <Button asChild size="lg" className="h-12 px-6 text-base">
              <a href="./camera.html">
                Çekime başla <ArrowRight />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
              <a href="./verify.html">Bir videoyu doğrula</a>
            </Button>
          </motion.div>
        </div>
        <motion.div initial={{ opacity: 0, scale: 0.97, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}>
          <Demo />
        </motion.div>
      </section>

      {/* ---- üç parça ---- */}
      <section className="grid gap-4 pb-14 md:grid-cols-3">
        {steps.map((s, i) => (
          <motion.a
            key={s.href}
            href={s.href}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.4, delay: i * 0.07 }}
            whileHover={{ y: -4 }}
            className="group flex flex-col rounded-2xl border bg-card p-6 outline-none transition-colors hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-center justify-between">
              <span className="flex size-10 items-center justify-center rounded-xl bg-foreground text-background">
                <s.icon className="size-5" />
              </span>
              <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
            </div>
            <h2 className="mt-5 flex items-center gap-1 text-lg font-semibold tracking-tight">
              {s.title}
              <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
          </motion.a>
        ))}
      </section>

      {/* ---- iki sınır ---- */}
      <section className="dot-grid rounded-3xl border bg-card px-6 py-10 sm:px-10">
        <h2 className="max-w-xl text-balance text-3xl font-semibold tracking-tight">Her saniye iki sınırın arasına sıkışır.</h2>
        <p className="mt-3 max-w-xl text-muted-foreground">
          Karedeki kod önceden tahmin edilemez, mühür ise sonradan yazılamaz. İkisinin arası birkaç blok: kurgu için vakit
          yok.
        </p>
        <div className="mt-10 grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
          <div className="rounded-2xl border bg-background p-5">
            <p className="font-mono text-xs text-muted-foreground">alt sınır · kod ekranı</p>
            <p className="mt-2 text-lg font-semibold tracking-tight">Bu kare, o bloktan önce çekilmiş olamaz.</p>
            <p className="mt-1 text-sm text-muted-foreground">Karede görünen blok hash'i, o blok üretilmeden bilinemez.</p>
          </div>
          <div className="flex items-center justify-center gap-2 py-2 sm:flex-col">
            {[0, 1, 2, 3].map((i) => (
              <motion.span
                key={i}
                className="size-3 rounded-[3px] bg-brand"
                animate={{ opacity: [0.2, 1, 0.2] }}
                transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.2 }}
              />
            ))}
            <span className="font-mono text-xs text-muted-foreground sm:mt-1">≈ 4 blok</span>
          </div>
          <div className="rounded-2xl border bg-background p-5">
            <p className="font-mono text-xs text-muted-foreground">üst sınır · mühür</p>
            <p className="mt-2 text-lg font-semibold tracking-tight">Bu baytlar, en geç o blokta vardı.</p>
            <p className="mt-1 text-sm text-muted-foreground">Mührün girdiği blok numarasını istemci değil kontrat yazar.</p>
          </div>
        </div>
      </section>

      {/* ---- sayılar ---- */}
      <section className="grid gap-8 py-14 md:grid-cols-3">
        {numbers.map((n) => (
          <div key={n.unit} className="border-t pt-5">
            <p className="tnum text-5xl font-semibold tracking-[-0.04em]">
              {n.value} <span className="text-base font-normal tracking-normal text-muted-foreground">{n.unit}</span>
            </p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{n.text}</p>
          </div>
        ))}
      </section>

      <section className="mb-14 rounded-2xl border bg-muted/60 p-6 text-sm leading-relaxed text-muted-foreground">
        <span className="font-medium text-foreground">Neyi kanıtlamaz:</span> görüntünün gerçek olduğunu. Handover, videonun
        kesilmediğini ve ne zaman çekildiğini kanıtlar; gerçek zamanlı üretilen sahte görüntüye karşı korumaz. Video dosya
        olarak gönderilmelidir: WhatsApp gibi uygulamalar yeniden kodlar ve doğrulama başarısız olur.
      </section>
    </Shell>
  );
}

mount(<Home />);
