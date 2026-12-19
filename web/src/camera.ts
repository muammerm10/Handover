import { encodeFunctionData, formatEther, toHex, type Hex } from "viem";
import { chain, explorerTx, httpClient, publicClient, sealRegistryAbi, sealRegistryAddress } from "./chain";
import { fingerprint, hash20 } from "./match";
import { sealAccount } from "./wallet";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const preview = $<HTMLVideoElement>("preview");
const recDot = $("recDot");
const recText = $("recText");
const balEl = $("bal");
const countEl = $("count");
const spentEl = $("spent");
const lastEl = $("last");
const noteEl = $("note");
const startBtn = $<HTMLButtonElement>("start");
const stopBtn = $<HTMLButtonElement>("stop");
const downloadEl = $<HTMLAnchorElement>("download");
const downloadCutEl = $<HTMLAnchorElement>("downloadCut");
const toVerifyEl = $<HTMLAnchorElement>("toVerify");

const CHUNK_MS = 1000;
const MAX_RETRIES = 10;

const account = sealAccount();
$("addr").textContent = account.address;
$("copyAddr").onclick = () => void navigator.clipboard?.writeText(account.address);

const mon = (wei: bigint, digits = 3) => Number(formatEther(wei)).toFixed(digits).replace(".", ",");

function note(text: string | null, isError = false) {
  noteEl.hidden = !text;
  noteEl.textContent = text ?? "";
  noteEl.classList.toggle("err", isError);
}

// ---------- oturum durumu ----------
let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let sessionId: Hex = "0x";
let chunks: Blob[] = [];
let queue: Promise<void> = Promise.resolve();
let nonce = 0;
let gasLimit = 0n;
let tagGasLimit = 0n;
let maxFeePerGas = 0n;
let maxPriorityFeePerGas = 0n;
let sent = 0;
let failed = 0;
let onChain = 0;
let seenBlock = 0n;
let startBalance = 0n;
let balance = 0n;
let startedAt = 0;
let lastTx: Hex | null = null;
let timer: number | undefined;
let recording = false;
let limitTuned = false;

publicClient.watchBlockNumber({
  emitMissed: false,
  onBlockNumber: (n) => (seenBlock = n),
  onError: () => {},
});

async function refreshBalance() {
  try {
    balance = await httpClient.getBalance({ address: account.address });
    balEl.textContent = `bakiye ${mon(balance, 2)} MON`;
  } catch {
    /* sonraki turda yeniden denenir */
  }
}

function render() {
  if (recording) {
    const s = Math.floor((performance.now() - startedAt) / 1000);
    recText.textContent = `REC ${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }
  countEl.textContent = `${sent} mühür`;
  if (sent > 0) {
    const spent = startBalance > balance ? startBalance - balance : 0n;
    spentEl.textContent =
      `zincirde ${onChain}/${sent} · harcanan ${mon(spent)} MON` + (failed ? ` · ${failed} gönderilemedi` : "");
  }
  if (lastTx) {
    lastEl.innerHTML = `son mühür → <a href="${explorerTx(lastTx)}" target="_blank" rel="noopener">${lastTx.slice(0, 12)}…</a>`;
  }
}

/** Zincirdeki mühür sayısını ve bakiyeyi okur. Kayıt bitince bir süre daha döner. */
async function poll() {
  if (!sealRegistryAddress || sessionId === "0x") return;
  try {
    const seals = await httpClient.readContract({
      address: sealRegistryAddress,
      abi: sealRegistryAbi,
      functionName: "getSeals",
      args: [sessionId],
    });
    onChain = seals.filter((s) => s.sealedBlock !== 0).length;
    // Oturum açıldıktan sonraki mühürler daha ucuz (forge ölçümü: ilk ≈72k, sonraki ≈54k gas).
    // Ücret limitten kesildiği için limiti bir kez yeniden ölçüp düşür.
    if (onChain > 0 && !limitTuned) {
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
  render();
}

/** Aynı imzalı baytları (aynı nonce) gönderir; hata olursa yeniden dener, nonce'ta boşluk oluşmaz. */
async function send(raw: Hex, attempt = 0): Promise<void> {
  try {
    lastTx = await httpClient.sendRawTransaction({ serializedTransaction: raw });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).toLowerCase();
    if (msg.includes("already known") || msg.includes("nonce too low") || msg.includes("already exists")) return;
    if (attempt >= MAX_RETRIES) {
      failed++;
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
  sent++;
  render();
  void send(raw); // cevabı beklemeden sıradaki parçaya geç
}

async function start() {
  note(null);
  if (!sealRegistryAddress) return note("Kontrat adresi ayarlanmamış (VITE_SEAL_REGISTRY).", true);
  startBtn.disabled = true;

  try {
    stream ??= await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: true,
    });
    preview.srcObject = stream;
  } catch (e) {
    startBtn.disabled = false;
    return note(`Kamera açılamadı: ${(e as Error).message}. Sayfa HTTPS üzerinden açılmalı ve kamera izni verilmeli.`, true);
  }

  sessionId = toHex(crypto.getRandomValues(new Uint8Array(32)));
  $("session").textContent = `oturum ${sessionId}`;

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
    // Ücret gas limitinden kesilir: limit, ilk mührün (en pahalısı) ölçümünün %20 fazlası.
    gasLimit = (estimate * 12n) / 10n;
    tagGasLimit = (tagEstimate * 12n) / 10n;
    maxPriorityFeePerGas = fees.maxPriorityFeePerGas ?? 0n;
    maxFeePerGas = (fees.maxFeePerGas ?? 0n) * 2n;
    startBalance = balance = bal;
    if (seenBlock === 0n) seenBlock = await httpClient.getBlockNumber();
    if (bal < gasLimit * maxFeePerGas * 5n) {
      startBtn.disabled = false;
      return note(`Mühür cüzdanında yeterli MON yok (${mon(bal)}). Aşağıdaki "Cüzdan ve oturum" bölümündeki adrese MON gönderin.`, true);
    }
  } catch (e) {
    startBtn.disabled = false;
    return note(`Zincire bağlanılamadı: ${(e as Error).message.split("\n")[0]}`, true);
  }

  chunks = [];
  queue = Promise.resolve();
  sent = failed = onChain = 0;
  lastTx = null;
  limitTuned = false;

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
    queue = queue.then(() => sealChunk(ev.data, index)).catch(() => void failed++);
  };
  recorder.onstop = () => void finish();
  recorder.start(CHUNK_MS);

  recording = true;
  startedAt = performance.now();
  recDot.hidden = false;
  startBtn.hidden = true;
  stopBtn.hidden = false;
  downloadEl.hidden = downloadCutEl.hidden = toVerifyEl.hidden = true;
  timer = window.setInterval(() => void poll(), 1500);
  void (navigator as any).wakeLock?.request("screen").catch(() => {});
  render();
}

async function finish() {
  await queue;
  recording = false;
  recDot.hidden = true;
  recText.textContent = `KAYIT BİTTİ · ${chunks.length} sn`;
  stopBtn.hidden = true;
  startBtn.hidden = false;
  startBtn.disabled = false;
  startBtn.textContent = "Yeni çekim";

  const type = recorder?.mimeType || "video/webm";
  const ext = type.includes("mp4") ? "mp4" : "webm";

  downloadEl.href = URL.createObjectURL(new Blob(chunks, { type }));
  downloadEl.download = `oturum-${sessionId}.${ext}`;
  downloadEl.hidden = false;

  // Sunum için: aynı videonun ortadan bir parçası çıkarılmış hali. Video düzenleyici
  // kullanılmaz; yeniden kodlama bütün baytları değiştirir.
  if (chunks.length >= 3) {
    const mid = Math.floor(chunks.length / 2);
    downloadCutEl.href = URL.createObjectURL(new Blob(chunks.filter((_, i) => i !== mid), { type }));
    downloadCutEl.download = `oturum-${sessionId}-kesik.${ext}`;
    downloadCutEl.hidden = false;
  }

  toVerifyEl.href = `./verify.html?oturum=${sessionId}`;
  toVerifyEl.hidden = false;

  // Son mühürlerin zincire düşmesini izle.
  let rounds = 0;
  clearInterval(timer);
  timer = window.setInterval(() => {
    void poll();
    if (++rounds > 20 || onChain >= sent) clearInterval(timer);
  }, 1500);
  render();
}

startBtn.onclick = () => void start();
stopBtn.onclick = () => recorder?.state === "recording" && recorder.stop();

void refreshBalance();
if (!sealRegistryAddress) note("Kontrat henüz deploy edilmedi; çekim başlatılamaz.", true);
