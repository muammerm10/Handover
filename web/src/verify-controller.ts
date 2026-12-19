// Doğrulayıcı denetleyicisi: oturumu bulur, parçaları eşleştirir, kod ekranını denetler.
// DOM'a dokunmaz; durum yayınlar.
import type { Hex } from "viem";
import { httpClient, publicClient, sealRegistryAbi, sealRegistryAddress } from "./chain";
import { createStore } from "./lib/store";
import { fingerprint, lateSeals, matchChunks, type MatchResult, type Seal } from "./match";
import { scanVideo, type QrSample } from "./qrscan";
import { verdict, type Tone } from "./verdict";

/** Çekim ile mühür arasında en fazla bu kadar blok olabilir (≈15 sn); fazlası "kod eski". */
const MAX_GAP_BLOCKS = 40;
/** Bundan eski kod artık "geç mühür" ile açıklanamaz (≈3 dk): görüntü önceden çekilmiş. */
const OLD_GAP_BLOCKS = 600;
/** Ölçülen blok süresi (≈3,1 blok/sn). */
export const SECONDS_PER_BLOCK = 0.32;

function ago(blocks: number): string {
  const s = blocks * SECONDS_PER_BLOCK;
  if (s < 90) return `${Math.round(s)} saniye`;
  if (s < 5400) return `${Math.round(s / 60)} dakika`;
  if (s < 172800) return `${Math.round(s / 3600)} saat`;
  return `${Math.round(s / 86400)} gün`;
}
const SESSION_RE = /0x[0-9a-fA-F]{64}/;

export type SquareColor = "ok" | "late" | "bad" | "none" | "pending";

export interface Square {
  index: number;
  color: SquareColor;
  /** Karenin altındaki kısa söz: blok numarasının sonu ya da "kesilmiş", "QR yok"… */
  word: string;
  /** İpucu balonu için tek cümle. */
  detail: string;
  seal: Seal | null;
  /** Bu saniyenin baytları yüklenen dosyada var mı (oynatıcıda yeri var mı). */
  inFile: boolean;
  /** Kod ekranından okunan blok (varsa). */
  qrBlock?: number;
}

export interface VerifyState {
  mode: "live" | "file";
  phase: "idle" | "loading" | "scanning" | "done" | "error";
  sessionId: Hex | null;
  fileName: string | null;
  videoUrl: string | null;
  squares: Square[];
  verdict: { tone: Tone; text: string };
  range: string;
  qr: { tone: Tone; text: string } | null;
  scan: { second: number; found: number } | null;
  stats: { matched: number; total: number; proven: number | null; medianGap: number | null };
  error: string | null;
  /** Oturum bir bağlantıyla ya da elle verildiyse: yüklenen dosyanın O çekime ait olması beklenir. */
  pinned: boolean;
  /** Canlı görünümde mühür akışı durdu mu (çekim bitmiş, paylaşılan bağlantı). */
  settled: boolean;
}

const idleVerdict = { tone: "none" as Tone, text: "Çekim bekleniyor" };

export const verifier = createStore<VerifyState>({
  mode: "live",
  phase: "idle",
  sessionId: null,
  fileName: null,
  videoUrl: null,
  squares: [],
  verdict: sealRegistryAddress ? idleVerdict : { tone: "bad", text: "Kontrat adresi ayarlanmamış" },
  range: "",
  qr: null,
  scan: null,
  stats: { matched: 0, total: 0, proven: null, medianGap: null },
  error: null,
  pinned: false,
  settled: false,
});

let seals: (Seal | null)[] = [];
let runId = 0;
/** Bağlantıyla ya da elle verilen oturum; dosya doğrulanırken de hatırlanır. */
let pinned: Hex | null = null;
let lastChangeAt = 0;

async function loadSeals(id: Hex): Promise<(Seal | null)[]> {
  if (!sealRegistryAddress) throw new Error("Kontrat adresi ayarlanmamış.");
  const raw = await httpClient.readContract({
    address: sealRegistryAddress,
    abi: sealRegistryAbi,
    functionName: "getSeals",
    args: [id],
  });
  return raw.map((s) => (s.sealedBlock === 0 ? null : { ...s }));
}

/** İlk ve son mührün blok zamanından "19 Aralık · 14:32:05–14:32:41" üretir. */
async function timeRange(list: (Seal | null)[]): Promise<string> {
  const blocks = list.filter((s): s is Seal => s !== null).map((s) => s.sealedBlock);
  if (blocks.length === 0) return "";
  const [first, last] = await Promise.all(
    [Math.min(...blocks), Math.max(...blocks)].map((b) => httpClient.getBlock({ blockNumber: BigInt(b) })),
  );
  const d = (ts: bigint) => new Date(Number(ts) * 1000);
  const day = d(first.timestamp).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
  return `${day} · ${d(first.timestamp).toLocaleTimeString("tr-TR")}–${d(last.timestamp).toLocaleTimeString("tr-TR")} · blok ${first.number}–${last.number}`;
}

const blockWord = (seal: Seal) => `#${String(seal.sealedBlock).slice(-4)}`;
const sealDetail = (seal: Seal) => `Mühür bloğu ${seal.sealedBlock} · kamera ${seal.seenBlock}. bloğu görüyordu · ${seal.length.toLocaleString("tr-TR")} bayt`;

// ---------- canlı görünüm ----------
function liveSquares(list: (Seal | null)[]): Square[] {
  const late = lateSeals(list);
  return list.map((seal, index) =>
    seal
      ? { index, seal, inFile: false, color: late[index] ? "late" : "ok", word: blockWord(seal), detail: sealDetail(seal) }
      : { index, seal, inFile: false, color: "none", word: "eksik", detail: "Bu saniyenin mührü henüz zincirde yok." },
  );
}

async function liveTick() {
  const { mode, sessionId } = verifier.get();
  if (mode !== "live" || !sessionId) return;
  try {
    const before = seals.filter(Boolean).length;
    const list = await loadSeals(sessionId);
    if (verifier.get().mode !== "live" || verifier.get().sessionId !== sessionId) return;
    seals = list;
    const n = seals.filter(Boolean).length;
    const changed = n !== before || verifier.get().squares.length !== seals.length;
    if (changed) lastChangeAt = performance.now();
    // Birkaç saniyedir yeni mühür gelmiyorsa çekim bitmiştir: sayfa "canlı" değil "özet" gösterir.
    const settled = n > 0 && performance.now() - lastChangeAt > 4000;
    if (!changed && settled === verifier.get().settled) return;
    const missing = seals.length - n;
    verifier.set({
      squares: liveSquares(seals),
      settled,
      verdict:
        n === 0
          ? idleVerdict
          : settled
            ? { tone: "none", text: `${seals.length} saniyelik çekim zincirde mühürlü${missing ? ` · ${missing} mühür eksik` : ""}` }
            : { tone: "late", text: `Canlı · ${n} mühür zincirde` },
      stats: { matched: n, total: seals.length, proven: null, medianGap: null },
      range: n ? await timeRange(seals) : "",
      error: null,
    });
  } catch (e) {
    verifier.set({ error: (e as Error).message.split("\n")[0] });
  }
}

/** Bir oturumu canlı izlemeye başlar. */
export function follow(input: string, pin = false) {
  const id = SESSION_RE.exec(input)?.[0]?.toLowerCase() as Hex | undefined;
  if (!id) return false;
  const s = verifier.get();
  if (pin) pinned = id;
  else if (pinned && pinned !== id) return false; // bağlantıyla gelen oturum, yeni çekimler yüzünden değişmez
  if (s.mode === "live" && s.sessionId === id) return true;
  runId++;
  lastChangeAt = performance.now();
  if (s.videoUrl) URL.revokeObjectURL(s.videoUrl);
  seals = [];
  verifier.set({
    mode: "live", phase: "idle", sessionId: id, fileName: null, videoUrl: null, squares: [],
    verdict: idleVerdict, range: "", qr: null, scan: null, error: null, pinned: pinned === id, settled: false,
    stats: { matched: 0, total: 0, proven: null, medianGap: null },
  });
  history.replaceState(null, "", `?oturum=${id}`);
  void liveTick();
  return true;
}

let started = false;
export function startLive() {
  if (started || !sealRegistryAddress) return;
  started = true;
  window.setInterval(() => void liveTick(), 1000);
  const fromUrl = new URLSearchParams(location.search).get("oturum");
  if (fromUrl) follow(fromUrl, true);
  // Oturum verilmediyse kontrattaki en yeni çekimi kendiliğinden takip et.
  try {
    publicClient.watchContractEvent({
      address: sealRegistryAddress,
      abi: sealRegistryAbi,
      eventName: "Sealed",
      onLogs: (logs) => {
        const s = verifier.get();
        if (s.mode !== "live") return;
        for (const log of logs) {
          const id = log.args.sessionId;
          if (id && (!verifier.get().sessionId || log.args.index === 0)) follow(id);
        }
      },
      onError: () => {},
    });
  } catch {
    /* abonelik yoksa oturum elle girilir */
  }
}

// ---------- dosya doğrulama ----------
function fileSquares(result: MatchResult): Square[] {
  return result.chunks.map((c) => {
    const seal = seals[c.index];
    if (c.status === "ok") return { index: c.index, seal, inFile: true, color: "pending", word: blockWord(seal!), detail: "Parça tutuyor; kod ekranı denetleniyor…" };
    if (c.status === "cut") return { index: c.index, seal, inFile: false, color: "bad", word: "kesilmiş", detail: "Bu saniye dosyadan çıkarılmış: mührü zincirde var, baytları dosyada yok." };
    if (c.status === "modified") return { index: c.index, seal, inFile: true, color: "bad", word: "değişmiş", detail: "Bu saniyenin baytları mühürdeki özetle tutmuyor." };
    return { index: c.index, seal, inFile: false, color: "none", word: "eksik", detail: "Bu saniyenin mührü zincire hiç düşmemiş." };
  });
}

export async function verifyFile(file: File) {
  const run = ++runId;
  const prev = verifier.get();
  if (prev.videoUrl) URL.revokeObjectURL(prev.videoUrl);
  verifier.set({
    mode: "file", phase: "loading", fileName: file.name, videoUrl: null, squares: [],
    verdict: { tone: "none", text: "Doğrulanıyor…" }, range: "", qr: null, scan: null, error: null,
    stats: { matched: 0, total: 0, proven: null, medianGap: null },
  });
  const fail = (text: string, error: string) => verifier.set({ phase: "error", verdict: { tone: "bad", text }, error });

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());

    // Oturum önce dosyanın içeriğinden bulunur (zincirdeki parmak izi); dosya adı değişmiş
    // olabilir. Bulunamazsa dosya adına, o da yoksa açık olan oturuma bakılır.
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
    found ??= SESSION_RE.exec(file.name)?.[0];
    if (run !== runId) return;
    // Bağlantıyla gelindiyse dosyanın O çekime ait olması gerekir. Dosyanın başı kesilmişse
    // içerikten bulunamaz; o zaman bağlantıdaki çekimle karşılaştırılır ve kesik yer görünür.
    if (pinned) {
      if (found && found.toLowerCase() !== pinned) {
        return fail(
          "Bu video paylaşılan çekime ait değil",
          `Dosya başka bir çekimin videosu (oturum ${found.slice(0, 10)}…). Bağlantıdaki çekimin videosu bu değil.`,
        );
      }
      found ??= pinned;
    }
    if (!found) {
      return fail(
        "Bu dosya için zincirde kayıt yok",
        "Dosyanın başı hiçbir oturumla eşleşmiyor: bu uygulamayla çekilmemiş, yeniden kodlanmış (örn. WhatsApp) ya da başı kesilmiş olabilir.",
      );
    }
    const sessionId = found.toLowerCase() as Hex;
    history.replaceState(null, "", `?oturum=${sessionId}`);

    const list = await loadSeals(sessionId);
    if (run !== runId) return;
    seals = list;
    const result = await matchChunks(bytes, seals);
    const late = lateSeals(seals);
    const v = verdict(result, late);
    const matched = result.chunks.filter((c) => c.status === "ok").length;
    const videoUrl = URL.createObjectURL(file);
    verifier.set({
      sessionId, videoUrl, squares: fileSquares(result), verdict: v,
      stats: { matched, total: result.chunks.length, proven: null, medianGap: null },
      range: await timeRange(seals),
    });
    if (run !== runId) return;
    if (matched === 0) return verifier.set({ phase: "done" });
    await checkQr(videoUrl, result, late, run, v);
  } catch (e) {
    if (run === runId) fail("Doğrulanamadı", (e as Error).message.split("\n")[0]);
  }
}

type QrState = "fresh" | "stale" | "old" | "fake";

/**
 * Her saniye için karedeki kod ekranını denetler ve kareleri son rengine boyar:
 *   yeşil   = parça tutuyor VE o saniyede kod ekranı görünüyor, zincirle tutuyor, mühre yakın
 *   sarı    = parça tutuyor ama o saniyenin "o anda çekildiği" kanıtsız (QR yok, kod eski, geç mühür)
 *   kırmızı = kesilmiş, değiştirilmiş ya da koddaki hash zincirle tutmuyor
 */
async function checkQr(url: string, result: MatchResult, late: boolean[], run: number, v: { tone: Tone; text: string }) {
  // Kare zamanı → parça: parçalar 1'er saniyedir ve kesik dosyada da zaman damgaları özgün
  // kalır; bu yüzden karenin zamanı doğrudan parça numarasını verir.
  const matched = result.chunks.filter((c) => c.status === "ok");

  verifier.set({
    phase: "scanning",
    scan: { second: 0, found: 0 },
    verdict: v.tone === "bad" ? v : { tone: "none", text: `${v.text} · kod ekranı denetleniyor…` },
  });

  const samples = await scanVideo(url, 0.12, (t, found) => {
    if (run === runId) verifier.set({ scan: { second: Math.floor(t), found } });
  });
  if (run !== runId) return;

  // Her saniye için okunan ilk kod yeter.
  const firstBySecond = new Map<number, QrSample>();
  for (const s of samples) {
    const chunk = result.chunks[Math.floor(s.time)];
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
    else if (gap > OLD_GAP_BLOCKS) states.set(index, "old");
    else if (gap > MAX_GAP_BLOCKS) states.set(index, "stale");
    else {
      states.set(index, "fresh");
      gaps.push(gap);
    }
  }
  if (run !== runId) return;

  // Tek saniyelik okuma kaçağı: kod ekranı kadrajdayken bile bazı karelerde QR çözülemez
  // (hareket bulanıklığı, ekranın kod değiştirdiği an). Bir önceki ve bir sonraki saniye
  // doğrulanmışsa aradaki tek saniye de doğrulanmış sayılır; iki saniye ve üstü sarı kalır.
  const bridged = new Set<number>();
  for (const c of matched) {
    if (!states.has(c.index) && states.get(c.index - 1) === "fresh" && states.get(c.index + 1) === "fresh") bridged.add(c.index);
  }

  let green = 0;
  let yellow = 0;
  let fake = 0;
  let old = 0;
  let oldestGap = 0;
  const squares = verifier.get().squares.map((sq): Square => {
    if (sq.color !== "pending" || !sq.seal) return sq;
    const state = states.get(sq.index);
    const qrBlock = firstBySecond.has(sq.index) ? Number(firstBySecond.get(sq.index)!.block) : undefined;
    const base = sealDetail(sq.seal);
    if (state === "fake") {
      fake++;
      return { ...sq, qrBlock, color: "bad", word: "sahte kod", detail: `Karedeki kod zincirdeki blokla tutmuyor. ${base}` };
    }
    if (state === "old") {
      old++;
      const gap = sq.seal.sealedBlock - qrBlock!;
      oldestGap = Math.max(oldestGap, gap);
      return { ...sq, qrBlock, color: "bad", word: "eski görüntü", detail: `Karedeki kod ${qrBlock}. bloktan: mühürden ${ago(gap)} önce. Bu görüntü önceden çekilmiş. ${base}` };
    }
    if (state === "stale") {
      yellow++;
      return { ...sq, qrBlock, color: "late", word: "kod eski", detail: `Karedeki kod ${qrBlock}. bloktan; mühür ondan ${sq.seal.sealedBlock - qrBlock!} blok sonra. ${base}` };
    }
    if (!state && bridged.has(sq.index)) {
      green++;
      return { ...sq, color: "ok", detail: `Bu saniyede kod okunamadı, ama bir önceki ve bir sonraki saniyede doğrulandı. ${base}` };
    }
    if (!state) {
      yellow++;
      return { ...sq, color: "late", word: "QR yok", detail: `Bu saniyede kod ekranı okunamadı: ne zaman çekildiği kanıtsız. ${base}` };
    }
    if (late[sq.index]) {
      yellow++;
      return { ...sq, qrBlock, color: "late", word: "geç mühür", detail: `Mühür zincire geç girmiş (yeniden gönderilmiş). ${base}` };
    }
    green++;
    return { ...sq, qrBlock, color: "ok", detail: `Kod ekranı ${qrBlock}. bloğu gösteriyor, mühür ${sq.seal.sealedBlock - qrBlock!} blok sonra. ${base}` };
  });

  const n = matched.length;
  gaps.sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
  const gapText =
    median !== null
      ? ` Çekim ile mühür arası ortanca ${median} blok (≈${(median * SECONDS_PER_BLOCK).toFixed(1).replace(".", ",")} sn), en fazla ${gaps[gaps.length - 1]} blok.`
      : "";

  // Eşleştirme hükmü kırmızıysa o kalır; eksik mühür varsa (gri) o bilgi de korunur.
  const combine = (tone: Tone, text: string, short: string) => {
    if (v.tone === "bad") return v;
    if (v.tone === "none") return { tone: tone === "ok" ? ("none" as Tone) : tone, text: `${v.text} · ${short}` };
    return { tone, text };
  };

  let qr: VerifyState["qr"];
  let final: { tone: Tone; text: string };
  if (fake > 0) {
    qr = { tone: "bad", text: `${fake} saniyede karedeki kod zincirdeki blokla tutmuyor. Görüntü sahte bir kod ekranı içeriyor.` };
    final = { tone: "bad", text: v.tone === "bad" ? `${v.text} · ${fake} saniyede sahte kod` : `${fake} saniyede sahte kod ekranı` };
  } else if (old > 0) {
    qr = { tone: "bad", text: `${old} saniyede karedeki kod gerçek ama eski: mühürden ${ago(oldestGap)} önceki bloklardan. Görüntü o anda çekilmemiş, önceden çekilip sonradan mühürlenmiş.` };
    final = { tone: "bad", text: v.tone === "bad" ? `${v.text} · görüntü ${ago(oldestGap)} eski` : `Önceden çekilmiş · kodlar ${ago(oldestGap)} eski` };
  } else if (green === 0) {
    qr = { tone: "late", text: "Karelerde geçerli kod ekranı yok. Parçalar tutuyor, ama ne zaman çekildiği kanıtlanamıyor: önceden çekilmiş bir görüntü de böyle mühürlenebilir." };
    final = combine("late", "Kesilmemiş · ama ne zaman çekildiği kanıtsız", "kod ekranı yok");
  } else if (yellow > 0) {
    qr = { tone: "late", text: `Kod ekranı ${n} saniyenin ${green} tanesinde doğrulandı, ${yellow} saniye kanıtsız.${gapText}` };
    final = combine("late", `Kesilmemiş · ${yellow} saniye kanıtsız`, `${yellow} saniye kanıtsız`);
  } else {
    qr = { tone: "ok", text: `Kod ekranı ${n} saniyenin hepsinde doğrulandı.${gapText}` };
    final = combine("ok", "Kesintisiz · o anda çekildi", "kod ekranı her saniyede doğrulandı");
  }

  verifier.set({
    phase: "done", squares, qr, verdict: final, scan: null,
    stats: { matched: n, total: result.chunks.length, proven: green, medianGap: median },
  });
}

/** Dosya görünümünden canlı görünüme döner. */
export function reset() {
  runId++;
  const s = verifier.get();
  if (s.videoUrl) URL.revokeObjectURL(s.videoUrl);
  seals = [];
  pinned = null;
  verifier.set({
    mode: "live", phase: "idle", sessionId: null, fileName: null, videoUrl: null, squares: [], pinned: false, settled: false,
    verdict: idleVerdict, range: "", qr: null, scan: null, error: null,
    stats: { matched: 0, total: 0, proven: null, medianGap: null },
  });
  history.replaceState(null, "", location.pathname);
}
