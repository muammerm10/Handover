import type { ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { BlockTicker } from "@/components/block-ticker";
import { Playground } from "@/components/playground";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { WhyMonad } from "@/components/why-monad";
import { L } from "@/lib/i18n";
import { mount } from "@/lib/mount";
import { cn } from "@/lib/utils";

/** Bölüm başlığı: "01 / Nasıl çalışır" biçiminde, etiket numarası gibi. */
function SectionTitle({ n, title, lead }: { n: string; title: ReactNode; lead?: string }) {
  return (
    <div className="mb-8 max-w-3xl">
      <p className="eyebrow">{n}</p>
      <h2 className="font-display mt-2 text-balance text-4xl font-extrabold leading-[1.02] sm:text-5xl">{title}</h2>
      {lead && <p className="mt-4 text-pretty text-lg leading-relaxed text-muted-foreground">{lead}</p>}
    </div>
  );
}

const reveal = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.45 },
} as const;

/** Adım kartlarındaki küçük çizimler: simge yerine ürünün kendi nesneleri. */
function MiniCode() {
  const on = [0, 1, 2, 4, 6, 8, 9, 11, 12, 15, 17, 18, 20, 22, 23, 24];
  return (
    <div className="grid w-16 grid-cols-5 gap-[3px] rounded-md border-2 border-ink bg-white p-1.5" aria-hidden>
      {Array.from({ length: 25 }, (_, i) => (
        <motion.span
          key={i}
          className="aspect-square rounded-[1px] bg-neutral-950"
          animate={{ opacity: on.includes(i) ? [1, 0.15, 1] : [0.12, 1, 0.12] }}
          transition={{ repeat: Infinity, duration: 1.4, delay: (i % 5) * 0.12 }}
        />
      ))}
    </div>
  );
}
function MiniRec() {
  return (
    <div className="flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-ink bg-white" aria-hidden>
      <motion.span
        className="bg-red-600"
        animate={{ width: [34, 18, 34], height: [34, 18, 34], borderRadius: [17, 4, 17] }}
        transition={{ repeat: Infinity, duration: 2.6, ease: "easeInOut" }}
      />
    </div>
  );
}
function MiniStrip() {
  const colors = ["bg-emerald-600", "bg-emerald-600", "bg-red-600", "bg-emerald-600", "bg-amber-400", "bg-emerald-600"];
  return (
    <div className="flex h-16 items-center gap-1" aria-hidden>
      {colors.map((c, i) => (
        <motion.span
          key={i}
          className={cn("h-9 w-4 rounded-[3px] border-2 border-ink", c)}
          animate={{ y: [0, -5, 0] }}
          transition={{ repeat: Infinity, duration: 1.8, delay: i * 0.12 }}
        />
      ))}
    </div>
  );
}

const steps = [
  {
    href: "./screen.html",
    art: <MiniCode />,
    title: L("Kod ekranı", "Code screen"),
    who: L("sahnedeki telefon", "the phone on the scene"),
    text: L(
      "Monad'ın her bloğunda yeni bir QR gösterir: blok numarası ve o bloğun hash'i. Hash, blok üretilmeden bilinemez.",
      "Shows a new QR on every Monad block: the block number and that block's hash. The hash cannot be known before the block exists.",
    ),
  },
  {
    href: "./camera.html",
    art: <MiniRec />,
    title: L("Kamera", "Camera"),
    who: L("çeken telefon", "the recording phone"),
    text: L(
      "Videoyu birer saniyelik parçalarla kaydeder. Her parçanın özetini, çekim sürerken zincire mühürler.",
      "Records the video in one-second chunks and seals each chunk's hash on chain while the recording is still running.",
    ),
  },
  {
    href: "./verify.html",
    art: <MiniStrip />,
    title: L("Doğrula", "Verify"),
    who: L("herhangi bir tarayıcı", "any browser"),
    text: L(
      "Video dosyasını bırakın. Kesilen saniye kırmızı, kanıtsız saniye sarı, o anda çekilen saniye yeşil görünür.",
      "Drop the video file. Cut seconds turn red, unproven seconds yellow, seconds recorded live green.",
    ),
  },
];

const numbers = [
  {
    value: "≈ 3",
    unit: L("blok / sn", "blocks / s"),
    text: L("Bugün testnette ölçüldü. Kod ekranı saniyede üç kez değişiyor.", "Measured on testnet today. The code screen changes three times a second."),
  },
  {
    value: "1",
    unit: L("mühür / sn", "seal / s"),
    text: L("Her saniye ayrı bir işlem. Çekim bittiğinde kanıt zaten zincirde.", "One transaction per second. When the recording ends, the proof is already on chain."),
  },
  {
    value: "0",
    unit: L("sunucu", "servers"),
    text: L("Arka uç yok. Sayfalar doğrudan RPC ile konuşur; güvenilecek işletmeci yok.", "No backend. The pages talk to the RPC directly; there is no operator to trust."),
  },
];

function Home() {
  return (
    <Shell>
      {/* ---- giriş ---- */}
      <section className="grid items-center gap-10 py-12 lg:grid-cols-[1.05fr_1fr] lg:py-20">
        <div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <BlockTicker />
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className="font-display mt-5 text-balance text-6xl font-extrabold leading-[0.95] sm:text-7xl"
          >
            {L("Bu video ", "This video ")}
            <span className="mark">{L("kesilmedi.", "was not cut.")}</span>
            <br />
            {L("Ve o anda çekildi.", "And it was shot live.")}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12 }}
            className="mt-6 max-w-lg text-pretty text-lg leading-relaxed text-muted-foreground"
          >
            {L(
              "Kargodan tuğla çıktı, satıcı “video kurgu” diyor. Handover, teslim anı videosunun her saniyesini çekim sürerken Monad'a mühürler: kimse sonradan kesemez, önceden çekip getiremez.",
              "The parcel held a brick and the seller says the video is staged. Handover seals every second of the handover video on Monad while it is being recorded: nobody can cut it afterwards or bring footage shot earlier.",
            )}
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mt-8 flex flex-wrap gap-3"
          >
            <Button asChild size="lg" variant="secondary" className="h-12 px-6 text-base">
              <a href="#demo">
                {L("Demoyu aç", "Open demo")} <ArrowRight />
              </a>
            </Button>
            <Button asChild size="lg" className="h-12 px-6 text-base">
              <a href="./camera.html">{L("Çekime başla", "Start recording")}</a>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
              <a href="./verify.html">{L("Bir videoyu doğrula", "Verify a video")}</a>
            </Button>
          </motion.div>
        </div>
        <motion.div
          initial={{ opacity: 0, y: 24, rotate: 2.5 }}
          animate={{ opacity: 1, y: 0, rotate: 1.2 }}
          whileHover={{ rotate: 0 }}
          transition={{ duration: 0.6, delay: 0.15, type: "spring", stiffness: 120, damping: 16 }}
        >
          <Playground compact />
        </motion.div>
      </section>

      {/* ---- sorun: bant şeridi ---- */}
      <section className="-mx-5 border-y-2 border-foreground bg-ink text-[oklch(0.95_0.02_85)]">
        <div className="tape h-2.5" aria-hidden />
        <div className="grid gap-8 px-5 py-12 md:grid-cols-2 md:gap-12 lg:px-10">
          <motion.div {...reveal}>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-tape">{L("sıradan video", "an ordinary video")}</p>
            <p className="font-display mt-3 text-3xl font-extrabold leading-tight sm:text-4xl">
              {L("“Bu ne zaman çekildi? Arası kesildi mi?”", "“When was this shot? Was anything cut out?”")}
            </p>
            <p className="mt-3 max-w-md leading-relaxed opacity-75">
              {L(
                "Dosyanın kendisi cevap veremez. Tarih değiştirilebilir, aradan üç saniye çıkarılabilir; izleyen fark etmez.",
                "The file itself cannot answer. Dates can be edited and three seconds can be removed without the viewer noticing.",
              )}
            </p>
          </motion.div>
          <motion.div {...reveal} transition={{ duration: 0.45, delay: 0.1 }}>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-tape">{L("handover videosu", "a handover video")}</p>
            <p className="font-display mt-3 text-3xl font-extrabold leading-tight sm:text-4xl">
              {L("“14:32:05'te çekildi. 24 saniye, kesintisiz.”", "“Shot at 14:32:05. 24 seconds, uninterrupted.”")}
            </p>
            <p className="mt-3 max-w-md leading-relaxed opacity-75">
              {L(
                "Cevabı karşı taraf kendi tarayıcısında, zincirdeki mühürlerden okur. Çekene güvenmesi gerekmez.",
                "The other party reads the answer in their own browser, from the seals on chain. They do not have to trust the person who filmed it.",
              )}
            </p>
          </motion.div>
        </div>
        <div className="tape h-2.5" aria-hidden />
      </section>

      {/* ---- nasıl çalışır ---- */}
      <section id="nasil" className="py-16 sm:py-20">
        <SectionTitle
          n={L("01 / nasıl çalışır", "01 / how it works")}
          title={L("Üç ekran, bir kontrat.", "Three screens, one contract.")}
          lead={L(
            "Arka uç sunucusu yok. Üç sayfa da doğrudan zincirle konuşur; mühürleri SealRegistry kontratı saklar.",
            "There is no backend server. All three pages talk straight to the chain; the SealRegistry contract stores the seals.",
          )}
        />
        <div className="grid gap-5 md:grid-cols-3">
          {steps.map((s, i) => (
            <motion.a
              key={s.href}
              href={s.href}
              {...reveal}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              whileHover={{ x: -2, y: -2 }}
              className="panel group flex flex-col p-6 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-start justify-between">
                {s.art}
                <span className="font-display text-5xl font-extrabold leading-none text-foreground/15">0{i + 1}</span>
              </div>
              <p className="eyebrow mt-6">{s.who}</p>
              <h3 className="font-display mt-1 flex items-center gap-1 text-2xl font-extrabold">
                {s.title}
                <ArrowUpRight className="size-5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
            </motion.a>
          ))}
        </div>

        {/* iki sınır */}
        <motion.div {...reveal} className="panel dot-grid mt-5 p-6 sm:p-8">
          <h3 className="font-display max-w-2xl text-balance text-3xl font-extrabold leading-tight">
            {L("Her saniye iki sınırın arasına sıkışır.", "Every second is squeezed between two bounds.")}
          </h3>
          <div className="mt-6 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
            <div className="panel-flat p-5">
              <p className="eyebrow">{L("alt sınır · kod ekranı", "lower bound · code screen")}</p>
              <p className="font-display mt-2 text-xl font-bold leading-snug">
                {L("Bu kare, o bloktan önce çekilmiş olamaz.", "This frame cannot have been shot before that block.")}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {L("Karede görünen blok hash'i, o blok üretilmeden bilinemez.", "The block hash visible in the frame cannot be known before the block is produced.")}
              </p>
            </div>
            <div className="flex items-center justify-center gap-1.5 py-1 md:flex-col">
              {[0, 1, 2, 3].map((i) => (
                <motion.span
                  key={i}
                  className="size-3 rounded-[3px] border-2 border-ink bg-brand"
                  animate={{ opacity: [0.25, 1, 0.25] }}
                  transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.2 }}
                />
              ))}
              <span className="eyebrow md:mt-1">{L("birkaç blok", "a few blocks")}</span>
            </div>
            <div className="panel-flat p-5">
              <p className="eyebrow">{L("üst sınır · mühür", "upper bound · seal")}</p>
              <p className="font-display mt-2 text-xl font-bold leading-snug">
                {L("Bu baytlar, en geç o blokta vardı.", "These bytes existed by that block at the latest.")}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {L("Mührün girdiği blok numarasını istemci değil kontrat yazar.", "The block number of the seal is written by the contract, not the client.")}
              </p>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ---- neden monad ---- */}
      <section id="neden" className="pb-16 sm:pb-20">
        <SectionTitle
          n={L("02 / neden monad", "02 / why monad")}
          title={
            <>
              {L("Kurgu için gereken tek şey ", "All a fake needs is ")}
              <span className="mark">{L("vakit.", "time.")}</span>
            </>
          }
          lead={L(
            "Kod ekranındaki kod bir blok boyunca aynı kalır. Blok ne kadar uzun sürerse, aynı kodla kaydı durdurup sahneyi değiştirmek için o kadar vakit olur. Blok süresini değiştirip görün.",
            "The code on the code screen stays the same for one block. The longer a block lasts, the more time there is to pause and change the scene under the same code. Change the block time and see.",
          )}
        />
        <motion.div {...reveal}>
          <WhyMonad />
        </motion.div>
        <div className="mt-10 grid gap-8 md:grid-cols-3">
          {numbers.map((n) => (
            <div key={n.unit} className="border-t-2 border-foreground pt-5">
              <p className="font-display tnum text-6xl font-extrabold leading-none">
                {n.value} <span className="font-sans text-base font-normal text-muted-foreground">{n.unit}</span>
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{n.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---- demo ---- */}
      <section id="demo" className="pb-16 sm:pb-20">
        <SectionTitle
          n={L("03 / demo", "03 / demo")}
          title={L("Videoyu kurcalayın, yakalanın.", "Tamper with the video. Get caught.")}
          lead={L(
            "Telefon ve MON gerekmeden deneyin: bir saniyeyi kesin, bir baytı değiştirin ya da kamerayı kod ekranından çevirin. Hüküm anında değişir.",
            "Try it with no phone and no MON: cut a second, flip a byte or look away from the code screen. The verdict changes instantly.",
          )}
        />
        <motion.div {...reveal}>
          <Playground />
        </motion.div>
        <div className="panel mt-5 flex flex-wrap items-center justify-between gap-4 bg-tape p-6 text-ink">
          <div>
            <p className="font-display text-2xl font-extrabold">{L("Sıra gerçeğinde.", "Now the real thing.")}</p>
            <p className="mt-1 max-w-xl text-sm leading-relaxed">
              {L(
                "İki telefon yeter: birinde kod ekranı, diğerinde kamera. 20 saniye çekin, dosyayı doğrulayıcıya bırakın.",
                "Two phones are enough: the code screen on one, the camera on the other. Record 20 seconds and drop the file into the verifier.",
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="!border-ink bg-ink text-[oklch(0.975_0.015_85)] hover:bg-ink/90">
              <a href="./camera.html">{L("Kamerayı aç", "Open camera")}</a>
            </Button>
            <Button asChild size="lg" variant="outline" className="!border-ink bg-white text-ink hover:bg-white/90">
              <a href="./screen.html">{L("Kod ekranını aç", "Open code screen")}</a>
            </Button>
          </div>
        </div>
      </section>

      {/* ---- sınırlar ---- */}
      <section className="mb-16 rounded-xl border-2 border-dashed border-foreground/40 p-6 text-sm leading-relaxed text-muted-foreground">
        <span className="font-semibold text-foreground">{L("Neyi kanıtlamaz:", "What it does not prove:")}</span>{" "}
        {L(
          "görüntünün gerçek olduğunu. Handover, videonun kesilmediğini ve ne zaman çekildiğini kanıtlar; gerçek zamanlı üretilen sahte görüntüye karşı korumaz. Video dosya olarak gönderilmelidir: WhatsApp gibi uygulamalar yeniden kodlar ve doğrulama başarısız olur.",
          "that the picture is real. Handover proves that a video was not cut and when it was shot; it does not protect against fake footage generated in real time. The video must be sent as a file: apps like WhatsApp re-encode it and verification fails.",
        )}
      </section>
    </Shell>
  );
}

mount(<Home />);
