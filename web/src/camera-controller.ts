// Kamera denetleyicisi: kayıt, mühürleme ve zincir takibi. DOM'a dokunmaz; durum yayınlar.
import { encodeFunctionData, formatEther, toHex, type Hex } from "viem";
import { chain, httpClient, publicClient, sealRegistryAbi, sealRegistryAddress } from "./chain";
import { createStore } from "./lib/store";
import { fingerprint, hash20 } from "./match";
import { sealAccount } from "./wallet";

const CHUNK_MS = 1000;
const MAX_RETRIES = 10;

export type SealDot = "sent" | "onchain";

export interface CameraState {
  phase: "idle" | "starting" | "recording" | "finishing" | "done";
  error: string | null;
  address: Hex;
  balance: bigint | null;
  spent: bigint;
  stream: MediaStream | null;
  sessionId: Hex | null;
  seconds: number;
  /** Her parça için: gönderildi mi, zincire düştü mü. */
  dots: SealDot[];
  failed: number;
  lastTx: Hex | null;
  video: { url: string; name: string } | null;
  cutVideo: { url: string; name: string } | null;
}

const account = sealAccount();

export const camera = createStore<CameraState>({
  phase: "idle",
  error: sealRegistryAddress ? null : "Kontrat adresi ayarlanmamış.",
  address: account.address,
  balance: null,
  spent: 0n,
  stream: null,
  sessionId: null,
  seconds: 0,
  dots: [],
  failed: 0,
  lastTx: null,
  video: null,
  cutVideo: null,
});

export const mon = (wei: bigint, digits = 3) => Number(formatEther(wei)).toFixed(digits).replace(".", ",");

// ---------- React durumunun dışında tutulanlar ----------
let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let queue: Promise<void> = Promise.resolve();
let nonce = 0;
let gasLimit = 0n;
let tagGasLimit = 0n;
let maxFeePerGas = 0n;
let maxPriorityFeePerGas = 0n;
let seenBlock = 0n;
let startBalance = 0n;
let startedAt = 0;
let pollTimer: number | undefined;
let clockTimer: number | undefined;
let limitTuned = false;
let sessionId: Hex = "0x";

publicClient.watchBlockNumber({
  emitMissed: false,
  onBlockNumber: (n) => (seenBlock = n),
  onError: () => {},
});

export async function refreshBalance() {
  try {
    const balance = await httpClient.getBalance({ address: account.address });
    camera.set({ balance, spent: startBalance > balance ? startBalance - balance : 0n });
  } catch {
    /* sonraki turda yeniden denenir */
  }
}

/** Zincirdeki mühürleri ve bakiyeyi okur. */
async function poll() {
  if (!sealRegistryAddress || sessionId === "0x") return;
  try {
    const seals = await httpClient.readContract({
      address: sealRegistryAddress,
      abi: sealRegistryAbi,
      functionName: "getSeals",
      args: [sessionId],
    });
    const dots = camera.get().dots.map<SealDot>((d, i) => (seals[i] && seals[i].sealedBlock !== 0 ? "onchain" : d));
    camera.set({ dots });

    // Oturum açıldıktan sonraki mühürler daha ucuz. Ücret limitten kesildiği için limiti
    // bir kez yeniden ölçüp düşür.
    if (dots.includes("onchain") && !limitTuned) {
      limitTuned = true;
      try {
        const next = await httpClient.estimateContractGas({
          address: sealRegistryAddress,
          abi: sealRegistryAbi,
          functionName: "seal",
          args: [sessionId, 3599, `0x${"00".repeat(20)}`, 1, 0],
          account: account.address,
        });
        gasLimit = (next * 12n) / 10n;
      } catch {
        limitTuned = false;
      }
    }
  } catch {
    /* geçici RPC hatası */
  }
  await refreshBalance();
}

/** Aynı imzalı baytları (aynı nonce) gönderir; hata olursa yeniden dener, nonce'ta boşluk oluşmaz. */
async function send(raw: Hex, attempt = 0): Promise<void> {
  try {
    const lastTx = await httpClient.sendRawTransaction({ serializedTransaction: raw });
    camera.set({ lastTx });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).toLowerCase();
    if (msg.includes("already known") || msg.includes("nonce too low") || msg.includes("already exists")) return;
    if (attempt >= MAX_RETRIES) {
      camera.set({ failed: camera.get().failed + 1 });
      return;
    }
    await new Promise((r) => setTimeout(r, 400 + attempt * 300));
    return send(raw, attempt + 1);
  }
}

async function sealChunk(blob: Blob, index: number) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkHash = (await hash20(bytes)) as Hex;
  const fees = { chainId: chain.id, type: "eip1559", to: sealRegistryAddress!, maxFeePerGas, maxPriorityFeePerGas } as const;

  // İlk parçayla birlikte dosyanın parmak izini yaz: doğrulayıcı oturumu dosyadan bulur.
  if (index === 0) {
    const tagData = encodeFunctionData({
      abi: sealRegistryAbi,
      functionName: "tag",
      args: [sessionId, (await fingerprint(bytes)) as Hex],
    });
    void send(await account.signTransaction({ ...fees, data: tagData, nonce: nonce++, gas: tagGasLimit }));
  }

  const data = encodeFunctionData({
    abi: sealRegistryAbi,
    functionName: "seal",
    args: [sessionId, index, chunkHash, bytes.length, Number(seenBlock)],
  });
  const raw = await account.signTransaction({ ...fees, data, nonce: nonce++, gas: gasLimit });
  camera.set({ dots: [...camera.get().dots, "sent"] });
  void send(raw); // cevabı beklemeden sıradaki parçaya geç
}

/** Kamerayı önizleme için açar (izin penceresi burada çıkar). */
export async function openCamera(): Promise<MediaStream | null> {
  const existing = camera.get().stream;
  if (existing) return existing;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: true,
    });
    camera.set({ stream, error: null });
    return stream;
  } catch (e) {
    camera.set({ error: `Kamera açılamadı: ${(e as Error).message}. Sayfa HTTPS üzerinden açılmalı ve kamera izni verilmeli.` });
    return null;
  }
}

export async function startRecording() {
  if (!sealRegistryAddress) return;
  const phase = camera.get().phase;
  if (phase !== "idle" && phase !== "done") return;
  camera.set({ phase: "starting", error: null });
  const fail = (error: string) => camera.set({ phase: camera.get().video ? "done" : "idle", error });

  const stream = await openCamera();
  if (!stream) return camera.set({ phase: "idle" });

  sessionId = toHex(crypto.getRandomValues(new Uint8Array(32)));
  try {
    const zeroHash = `0x${"00".repeat(20)}` as Hex;
    const [tagEstimate, n, fees, estimate, bal] = await Promise.all([
      httpClient.estimateContractGas({
        address: sealRegistryAddress,
        abi: sealRegistryAbi,
        functionName: "tag",
        args: [sessionId, toHex(crypto.getRandomValues(new Uint8Array(20)))],
        account: account.address,
      }),
      httpClient.getTransactionCount({ address: account.address, blockTag: "pending" }),
      httpClient.estimateFeesPerGas(),
      httpClient.estimateContractGas({
        address: sealRegistryAddress,
        abi: sealRegistryAbi,
        functionName: "seal",
        args: [sessionId, 0, zeroHash, 1, 0],
        account: account.address,
      }),
      httpClient.getBalance({ address: account.address }),
    ]);
    nonce = n;
    // Ücret gas limitinden kesilir: limit, ölçümün %20 fazlası.
    gasLimit = (estimate * 12n) / 10n;
    tagGasLimit = (tagEstimate * 12n) / 10n;
    maxPriorityFeePerGas = fees.maxPriorityFeePerGas ?? 0n;
    maxFeePerGas = (fees.maxFeePerGas ?? 0n) * 2n;
    startBalance = bal;
    if (seenBlock === 0n) seenBlock = await httpClient.getBlockNumber();
    if (bal < gasLimit * maxFeePerGas * 5n) {
      return fail(`Mühür cüzdanında yeterli MON yok (${mon(bal)} MON). Cüzdan adresine MON gönderin.`);
    }
  } catch (e) {
    return fail(`Zincire bağlanılamadı: ${(e as Error).message.split("\n")[0]}`);
  }

  for (const v of [camera.get().video, camera.get().cutVideo]) if (v) URL.revokeObjectURL(v.url);
  chunks = [];
  queue = Promise.resolve();
  limitTuned = false;
  camera.set({ sessionId, seconds: 0, dots: [], failed: 0, lastTx: null, video: null, cutVideo: null, spent: 0n, balance: startBalance });

  // iPhone/iPad webm kaydedebilir ama kendi oynatıcısı webm açamaz; orada mp4 tercih edilir.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  const webm = ["video/webm;codecs=vp8,opus", "video/webm"];
  const mimeType = (apple ? ["video/mp4", ...webm] : [...webm, "video/mp4"]).find((m) => MediaRecorder.isTypeSupported(m));
  recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_500_000 });
  recorder.ondataavailable = (ev) => {
    if (ev.data.size === 0) return;
    const index = chunks.length;
    chunks.push(ev.data);
    // Parçalar sırayla imzalanır ki nonce sırası parça sırasıyla aynı kalsın.
    queue = queue.then(() => sealChunk(ev.data, index)).catch(() => camera.set({ failed: camera.get().failed + 1 }));
  };
  recorder.onstop = () => void finish();
  recorder.start(CHUNK_MS);

  startedAt = performance.now();
  camera.set({ phase: "recording" });
  clearInterval(pollTimer);
  clearInterval(clockTimer);
  pollTimer = window.setInterval(() => void poll(), 1500);
  clockTimer = window.setInterval(() => camera.set({ seconds: Math.floor((performance.now() - startedAt) / 1000) }), 250);
  void (navigator as any).wakeLock?.request("screen").catch(() => {});
}

export function stopRecording() {
  if (recorder?.state === "recording") {
    camera.set({ phase: "finishing" });
    recorder.stop();
  }
}

async function finish() {
  clearInterval(clockTimer);
  await queue;

  const type = recorder?.mimeType || "video/webm";
  const ext = type.includes("mp4") ? "mp4" : "webm";
  const video = { url: URL.createObjectURL(new Blob(chunks, { type })), name: `oturum-${sessionId}.${ext}` };

  // Sunum için: aynı videonun ortadan bir parçası çıkarılmış hali. Video düzenleyici
  // kullanılmaz; yeniden kodlama bütün baytları değiştirir.
  let cutVideo: CameraState["cutVideo"] = null;
  if (chunks.length >= 3) {
    const mid = Math.floor(chunks.length / 2);
    cutVideo = {
      url: URL.createObjectURL(new Blob(chunks.filter((_, i) => i !== mid), { type })),
      name: `oturum-${sessionId}-kesik.${ext}`,
    };
  }
  camera.set({ phase: "done", seconds: chunks.length, video, cutVideo });

  // Son mühürlerin zincire düşmesini izle.
  let rounds = 0;
  clearInterval(pollTimer);
  pollTimer = window.setInterval(() => {
    void poll();
    const { dots } = camera.get();
    if (++rounds > 20 || dots.every((d) => d === "onchain")) clearInterval(pollTimer);
  }, 1500);
}

void refreshBalance();
