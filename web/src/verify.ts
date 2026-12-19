import type { Hex } from "viem";
import { httpClient, publicClient, sealRegistryAbi, sealRegistryAddress } from "./chain";
import { fingerprint, lateSeals, matchChunks, type MatchResult, type Seal } from "./match";
import { scanVideo } from "./qrscan";
import { verdict, type Tone } from "./verdict";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sessionInput = $<HTMLInputElement>("sessionInput");
const fileInput = $<HTMLInputElement>("file");
const panel = $("panel");
const bar = $("bar");
const pill = $("pill");
const title = $("title");
const sub = $("sub");
const grid = $("grid");
const qrline = $("qrline");
const player = $<HTMLVideoElement>("player");

const SESSION_RE = /0x[0-9a-fA-F]{64}/;

let sessionId: Hex | null = null;
let seals: (Seal | null)[] = [];
let fileMode = false;
let liveTimer: number | undefined;
let runId = 0;

function setPill(tone: Tone, text: string) {
  pill.className = `pill ${tone}`;
  pill.textContent = text;
}

const short = (id: string) => `${id.slice(0, 6)}…${id.slice(-4)}`;

async function loadSeals(id: Hex): Promise<(Seal | null)[]> {
  if (!sealRegistryAddress) throw new Error("Kontrat adresi ayarlanmamış (VITE_SEAL_REGISTRY).");
  const raw = await httpClient.readContract({
    address: sealRegistryAddress,
    abi: sealRegistryAbi,
    functionName: "getSeals",
    args: [id],
  });
  return raw.map((s) => (s.sealedBlock === 0 ? null : { ...s }));
}

/** İlk ve son mührün blok zamanından "19 Aralık 14:32:05–14:32:41" üretir. */
async function timeRange(list: (Seal | null)[]): Promise<string> {
  const filled = list.filter((s): s is Seal => s !== null);
  if (filled.length === 0) return "";
  const blocks = filled.map((s) => s.sealedBlock);
  const [first, last] = await Promise.all(
    [Math.min(...blocks), Math.max(...blocks)].map((b) => httpClient.getBlock({ blockNumber: BigInt(b) })),
  );
  const d = (ts: bigint) => new Date(Number(ts) * 1000);
  const clock = (x: Date) => x.toLocaleTimeString("tr-TR");
  const day = d(first.timestamp).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
  return `${day} · ${clock(d(first.timestamp))}–${clock(d(last.timestamp))} · blok ${first.number}–${last.number}`;
}

function drawGrid(list: (Seal | null)[], result: MatchResult | null, late: boolean[]) {
  // Canlı görünümde yalnızca yeni kareler eklenir ki animasyon her turda baştan oynamasın.
  if (result || grid.childElementCount > list.length) grid.replaceChildren();
  list.forEach((seal, i) => {
    let cls = seal ? "ok" : "missing";
    let word = seal ? `#${String(seal.sealedBlock).slice(-4)}` : "eksik";
    if (result) {
      const status = result.chunks[i].status;
      cls = status;
      if (status === "ok" && late[i]) cls = "late";
      if (status === "cut") word = "kesilmiş";
      if (status === "modified") word = "değişmiş";
    } else if (seal && late[i]) cls = "late";

    let sq = grid.children[i] as HTMLElement | undefined;
    if (!sq) {
      sq = document.createElement("div");
      grid.appendChild(sq);
    }
    const html = `<b>${i + 1}. sn</b><span>${word}</span>`;
    if (sq.className !== `sq ${cls}` || sq.innerHTML !== html) {
      sq.className = `sq ${cls}`;
      sq.innerHTML = html;
      if (seal) sq.title = `mühür bloğu ${seal.sealedBlock} · kameranın gördüğü blok ${seal.seenBlock} · ${seal.length} bayt`;
    }
  });
}

// ---------- canlı görünüm: dosya yokken mühürler zincire düştükçe çiz ----------
async function liveTick() {
  if (fileMode || !sessionId) return;
  try {
    const before = seals.filter(Boolean).length;
    seals = await loadSeals(sessionId);
    const n = seals.filter(Boolean).length;
    drawGrid(seals, null, lateSeals(seals));
    title.textContent = `Oturum: ${short(sessionId)}`;
    if (n === 0) {
      setPill("none", "Çekim bekleniyor");
      sub.textContent = "Kamera kayda başlayınca mühürler burada belirir.";
    } else if (n !== before) {
      setPill("late", `Canlı · ${n} mühür zincirde`);
      sub.textContent = await timeRange(seals);
    }
  } catch (e) {
    sub.textContent = (e as Error).message.split("\n")[0];
  }
}

function follow(id: Hex) {
  if (id === sessionId) return;
  sessionId = id;
  sessionInput.value = id;
  seals = [];
  grid.replaceChildren();
  history.replaceState(null, "", `?oturum=${id}`);
  if (!fileMode) void liveTick();
}

function startLive() {
  clearInterval(liveTimer);
  liveTimer = window.setInterval(() => void liveTick(), 1000);
  // Oturum verilmediyse kontrattaki en yeni çekimi kendiliğinden takip et.
  if (!sealRegistryAddress) return;
  try {
    publicClient.watchContractEvent({
      address: sealRegistryAddress,
      abi: sealRegistryAbi,
      eventName: "Sealed",
      onLogs: (logs) => {
        if (fileMode) return;
        for (const log of logs) {
          const id = log.args.sessionId;
          if (id && (!sessionId || log.args.index === 0)) follow(id);
        }
      },
      onError: () => {},
    });
  } catch {
    /* abonelik yoksa oturum elle girilir */
  }
}

// ---------- dosya doğrulama ----------
async function verifyFile(file: File) {
  const run = ++runId;
  fileMode = true;
  qrline.hidden = true;
  bar.textContent = "verify · dosya doğrulama";
  title.textContent = file.name;
  setPill("none", "Doğrulanıyor…");
  sub.textContent = "";
  grid.replaceChildren();

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());

    // Oturum önce dosyanın içeriğinden bulunur (zincirdeki parmak izi); dosya adı değişmiş
    // olabilir. Bulunamazsa dosya adına, o da yoksa elle girilen numaraya bakılır.
    let found: string | undefined;
    if (sealRegistryAddress) {
      const byContent = await httpClient.readContract({
        address: sealRegistryAddress,
        abi: sealRegistryAbi,
        functionName: "sessionOf",
        args: [(await fingerprint(bytes)) as Hex],
      });
      if (!/^0x0+$/.test(byContent)) found = byContent;
    }
    found ??= SESSION_RE.exec(file.name)?.[0] ?? SESSION_RE.exec(sessionInput.value)?.[0];
    if (run !== runId) return;
    if (!found) {
      setPill("bad", "Bu dosya için zincirde kayıt yok");
      sub.textContent =
        "Dosyanın başı hiçbir oturumla eşleşmiyor: bu sayfayla çekilmemiş, yeniden kodlanmış (örn. WhatsApp) ya da başı kesilmiş olabilir.";
      return;
    }
    sessionId = found.toLowerCase() as Hex;
    sessionInput.value = sessionId;
    history.replaceState(null, "", `?oturum=${sessionId}`);

    const list = await loadSeals(sessionId);
    if (run !== runId) return;
    seals = list;
    const result = await matchChunks(bytes, seals);
    const late = lateSeals(seals);
    const v = verdict(result, late);
    drawGrid(seals, result, late);
    setPill(v.tone, v.text);
    sub.textContent = await timeRange(seals);

    const url = URL.createObjectURL(file);
    player.src = url;
    player.hidden = false;
    if (seals.some(Boolean)) void checkQr(url, result, run, v);
  } catch (e) {
    setPill("bad", "Doğrulanamadı");
    sub.textContent = (e as Error).message.split("\n")[0];
  }
}

/** Karelerdeki QR'ı okur, blok hash'ini zincirle karşılaştırır, çekim–mühür farkını ölçer. */
async function checkQr(url: string, result: MatchResult, run: number, v: { tone: Tone; text: string }) {
  // Yeşil kareler yalnızca "kesilmedi" der. "O anda çekildi" demek için karede kod ekranı gerekir;
  // yoksa hüküm yeşil kalmaz.
  const noLowerBound = (why: string) => {
    if (v.tone === "ok" || v.tone === "late") setPill("late", `${v.text} · ${why}`);
  };
  qrline.hidden = false;
  qrline.className = "qrline";
  qrline.textContent = "Kod ekranı aranıyor…";
  const samples = await scanVideo(url, 1, (t, found) => {
    if (run === runId) qrline.textContent = `Kod ekranı aranıyor… ${t.toFixed(0)}. sn · ${found} kare okundu`;
  });
  if (run !== runId) return;
  if (samples.length === 0) {
    qrline.className = "qrline bad";
    qrline.textContent =
      "Karelerde kod ekranı yok. Video kesilmemiş, ama ne zaman çekildiği kanıtlanamıyor: önceden çekilmiş bir görüntü de böyle mühürlenebilir.";
    noLowerBound("ne zaman çekildiği kanıtsız (kod ekranı yok)");
    return;
  }

  // Dosyadaki parçaların sırası: kesilen parçalar dosyada yer kaplamaz.
  const present = result.chunks.filter((c) => c.status === "ok" || c.status === "modified");
  const picked = samples.length > 24 ? samples.filter((_, i) => i % Math.ceil(samples.length / 24) === 0) : samples;
  let good = 0;
  let fake = 0;
  const gaps: number[] = [];
  for (const s of picked) {
    try {
      const block = await httpClient.getBlock({ blockNumber: s.block });
      if (block.hash.slice(2, 18) !== s.prefix) {
        fake++;
        continue;
      }
      good++;
      const chunk = present[Math.min(present.length - 1, Math.floor(s.time))];
      const seal = chunk ? seals[chunk.index] : null;
      if (seal) gaps.push(seal.sealedBlock - Number(s.block));
    } catch {
      fake++; // böyle bir blok yok
    }
  }
  if (run !== runId) return;

  if (fake > 0) {
    qrline.className = "qrline bad";
    qrline.textContent = `Kod ekranı: ${picked.length} karenin ${fake} tanesindeki kod zincirdeki blokla tutmuyor.`;
    setPill("bad", `${v.text} · kod ekranı sahte`);
    return;
  }

  // Kod ekranının göründüğü saniyeleri karelerde işaretle.
  const seen = new Set<number>();
  for (const s of samples) {
    const chunk = present[Math.min(present.length - 1, Math.floor(s.time))];
    if (chunk) seen.add(chunk.index);
  }
  seen.forEach((i) => grid.children[i]?.classList.add("qr"));
  const coverage = `${seen.size}/${present.length} saniyede kod ekranı görünüyor`;
  if (seen.size < present.length / 2) noLowerBound(`yalnızca ${coverage}`);
  else if (v.tone === "ok") setPill("ok", `${v.text} · o anda çekildi`);
  gaps.sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
  const worst = gaps.length ? gaps[gaps.length - 1] : null;
  qrline.className = "qrline ok";
  qrline.textContent =
    `Kod ekranı: ${coverage}; denetlenen ${good} karenin hepsi zincirdeki blok hash'iyle tutuyor.` +
    (median !== null
      ? ` Çekim ile mühür arası ortanca ${median} blok (≈${(median * 0.4).toFixed(1).replace(".", ",")} sn), en fazla ${worst} blok.`
      : "");
}

// ---------- girdiler ----------
fileInput.onchange = () => fileInput.files?.[0] && void verifyFile(fileInput.files[0]);
panel.ondragover = (e) => (e.preventDefault(), panel.classList.add("drag"));
panel.ondragleave = () => panel.classList.remove("drag");
panel.ondrop = (e) => {
  e.preventDefault();
  panel.classList.remove("drag");
  const f = e.dataTransfer?.files?.[0];
  if (f) void verifyFile(f);
};
sessionInput.onchange = () => {
  const id = SESSION_RE.exec(sessionInput.value)?.[0];
  if (!id) return;
  fileMode = false;
  runId++;
  player.hidden = true;
  qrline.hidden = true;
  bar.textContent = "verify · canlı görünüm";
  follow(id.toLowerCase() as Hex);
};

const fromUrl = SESSION_RE.exec(new URLSearchParams(location.search).get("oturum") ?? "")?.[0];
if (fromUrl) follow(fromUrl.toLowerCase() as Hex);
if (!sealRegistryAddress) {
  setPill("bad", "Kontrat henüz deploy edilmedi");
  sub.textContent = "Kontrat adresi ayarlanınca (VITE_SEAL_REGISTRY) doğrulama çalışır.";
} else startLive();
