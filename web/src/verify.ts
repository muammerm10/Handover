import type { Hex } from "viem";
import { httpClient, publicClient, sealRegistryAbi, sealRegistryAddress } from "./chain";
import { fingerprint, lateSeals, matchChunks, type MatchResult, type Seal } from "./match";
import { scanVideo, type QrSample } from "./qrscan";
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
    if (seals.some(Boolean)) void checkQr(url, result, late, run, v);
  } catch (e) {
    setPill("bad", "Doğrulanamadı");
    sub.textContent = (e as Error).message.split("\n")[0];
  }
}

/** Çekim ile mühür arasında en fazla bu kadar blok olabilir (≈15 sn); fazlası "kod eski". */
const MAX_GAP_BLOCKS = 40;

type QrState = "fresh" | "stale" | "fake";

/**
 * Her saniye için karedeki kod ekranını denetler ve kareleri son rengine boyar:
 *   yeşil   = parça tutuyor VE o saniyede kod ekranı görünüyor, zincirle tutuyor, mühre yakın
 *   sarı    = parça tutuyor ama o saniyenin "o anda çekildiği" kanıtsız (QR yok, kod eski, geç mühür)
 *   kırmızı = kesilmiş, değiştirilmiş ya da koddaki hash zincirle tutmuyor
 */
async function checkQr(url: string, result: MatchResult, late: boolean[], run: number, v: { tone: Tone; text: string }) {
  const present = result.chunks.filter((c) => c.status === "ok" || c.status === "modified");
  const matched = result.chunks.filter((c) => c.status === "ok");
  const square = (i: number) => grid.children[i] as HTMLElement | undefined;

  matched.forEach((c) => square(c.index)?.classList.add("pending"));
  if (v.tone !== "bad") setPill("none", `${v.text} · kod ekranı denetleniyor…`);
  qrline.hidden = false;
  qrline.className = "qrline";
  qrline.textContent = "Kod ekranı aranıyor…";

  const samples = await scanVideo(url, 0.3, (t, found) => {
    if (run === runId) qrline.textContent = `Kod ekranı aranıyor… ${t.toFixed(0)}. sn · ${found} karede okundu`;
  });
  if (run !== runId) return;

  // Her saniye için okunan ilk kod yeter.
  const firstBySecond = new Map<number, QrSample>();
  for (const s of samples) {
    const chunk = present[Math.min(present.length - 1, Math.floor(s.time))];
    if (chunk && chunk.status === "ok" && !firstBySecond.has(chunk.index)) firstBySecond.set(chunk.index, s);
  }

  const states = new Map<number, QrState>();
  const gaps: number[] = [];
  const hashes = new Map<bigint, string | null | undefined>();
  for (const [index, s] of firstBySecond) {
    if (!hashes.has(s.block)) {
      try {
        hashes.set(s.block, (await httpClient.getBlock({ blockNumber: s.block })).hash);
      } catch (e) {
        // Böyle bir blok yoksa kod uydurma; ağ hatasıysa o saniye "okunamadı" sayılır.
        hashes.set(s.block, (e as Error).name === "BlockNotFoundError" ? null : undefined);
      }
    }
    const hash = hashes.get(s.block);
    if (hash === undefined) continue;
    const gap = seals[index]!.sealedBlock - Number(s.block);
    if (hash === null || hash.slice(2, 18) !== s.prefix || gap < -6) states.set(index, "fake");
    else if (gap > MAX_GAP_BLOCKS) states.set(index, "stale");
    else {
      states.set(index, "fresh");
      gaps.push(gap);
    }
  }
  if (run !== runId) return;

  let green = 0;
  let yellow = 0;
  let fake = 0;
  for (const c of matched) {
    const sq = square(c.index);
    const state = states.get(c.index);
    let cls = "ok";
    let word = `#${String(seals[c.index]!.sealedBlock).slice(-4)}`;
    if (state === "fake") (cls = "modified"), (word = "sahte kod"), fake++;
    else if (state === "stale") (cls = "late"), (word = "kod eski"), yellow++;
    else if (!state) (cls = "late"), (word = "QR yok"), yellow++;
    else if (late[c.index]) (cls = "late"), (word = "geç mühür"), yellow++;
    else green++;
    if (sq) {
      sq.className = `sq ${cls}`;
      sq.innerHTML = `<b>${c.index + 1}. sn</b><span>${word}</span>`;
    }
  }

  // Eşleştirme hükmü kırmızıysa o kalır; eksik mühür varsa (gri) o bilgi de korunur.
  const say = (tone: Tone, text: string, short: string) => {
    if (v.tone === "bad") return;
    if (v.tone === "none") setPill(tone === "ok" ? "none" : tone, `${v.text} · ${short}`);
    else setPill(tone, text);
  };

  const n = matched.length;
  gaps.sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
  const gapText =
    median !== null
      ? ` Çekim ile mühür arası ortanca ${median} blok (≈${(median * 0.4).toFixed(1).replace(".", ",")} sn), en fazla ${gaps[gaps.length - 1]} blok.`
      : "";

  if (fake > 0) {
    qrline.className = "qrline bad";
    qrline.textContent = `Kod ekranı: ${fake} saniyede karedeki kod zincirdeki blokla tutmuyor. Görüntü sahte bir kod ekranı içeriyor.`;
    setPill("bad", v.tone === "bad" ? `${v.text} · ${fake} saniyede sahte kod` : `${fake} saniyede sahte kod ekranı`);
  } else if (green === 0) {
    qrline.className = "qrline bad";
    qrline.textContent =
      "Karelerde geçerli kod ekranı yok. Parçalar tutuyor, ama ne zaman çekildiği kanıtlanamıyor: önceden çekilmiş bir görüntü de böyle mühürlenebilir.";
    say("late", "Kesilmemiş · ama ne zaman çekildiği kanıtsız (kod ekranı yok)", "kod ekranı yok");
  } else if (yellow > 0) {
    qrline.className = "qrline";
    qrline.textContent = `Kod ekranı: ${n} saniyenin ${green} tanesinde doğrulandı, ${yellow} saniye kanıtsız (sarı).${gapText}`;
    say("late", `Kesilmemiş · ${yellow} saniye kanıtsız (kod ekranı yok ya da geç mühür)`, `${yellow} saniye kanıtsız`);
  } else {
    qrline.className = "qrline ok";
    qrline.textContent = `Kod ekranı: ${n} saniyenin hepsinde doğrulandı.${gapText}`;
    say("ok", `Kesintisiz · o anda çekildi · ${n}/${n} saniye`, "kod ekranı her saniyede doğrulandı");
  }
  if (v.tone === "bad" && fake === 0) setPill("bad", v.text);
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
