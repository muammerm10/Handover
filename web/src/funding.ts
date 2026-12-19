// Kendi cüzdanını bağlama: test eden kişi tarayıcı cüzdanıyla (MetaMask vb.) mühür cüzdanını
// tek onayla fonlar. Mühürleri yine tarayıcıdaki geçici anahtar imzalar; aksi halde her
// saniye bir onay penceresi açılırdı.
import { createWalletClient, custom, parseEther, type Address, type Hex } from "viem";
import { chain, httpClient } from "./chain";
import { L } from "./lib/i18n";
import { createStore } from "./lib/store";
import { sealAccount } from "./wallet";

export interface FundingState {
  /** Tarayıcıda cüzdan eklentisi (EIP-1193 sağlayıcı) var mı. */
  available: boolean;
  connected: Address | null;
  connectedBalance: bigint | null;
  busy: "connect" | "fund" | "refund" | null;
  error: string | null;
}

const provider = () => (window as any).ethereum as { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> } | undefined;

export const funding = createStore<FundingState>({
  available: typeof window !== "undefined" && !!provider(),
  connected: null,
  connectedBalance: null,
  busy: null,
  error: null,
});

const client = () => createWalletClient({ chain, transport: custom(provider()!) });

const short = (e: unknown) => {
  const m = String((e as any)?.shortMessage ?? (e as Error)?.message ?? e).split("\n")[0];
  return /rejected|denied/i.test(m) ? L("İşlem cüzdanda reddedildi.", "The request was rejected in the wallet.") : m;
};

async function refreshConnected() {
  const { connected } = funding.get();
  if (!connected) return;
  try {
    funding.set({ connectedBalance: await httpClient.getBalance({ address: connected }) });
  } catch {
    /* geçici RPC hatası */
  }
}

/**
 * Cüzdanı Monad testnet'e geçirir. Ağ cüzdanda ekli değilse (4902) ekletir; kullanıcı ağ
 * değişimini reddettiyse ikinci bir pencere açmaz, hatayı yukarı verir.
 */
async function ensureChain() {
  const wallet = client();
  // Zaten doğru ağdaysa cüzdana hiç istek gitmez.
  if ((await wallet.getChainId()) === chain.id) return;
  try {
    await wallet.switchChain({ id: chain.id });
  } catch (e) {
    const code = (e as any)?.code ?? (e as any)?.cause?.code;
    if (code !== 4902 && !/unrecognized chain|not been added|4902/i.test(String((e as Error)?.message))) throw e;
    await wallet.addChain({ chain });
  }
}

/** Cüzdanı bağlar ve Monad testnet'e geçirir (ağ ekli değilse ekletir). */
export async function connectWallet() {
  if (!provider()) return;
  funding.set({ busy: "connect", error: null });
  try {
    const wallet = client();
    const [address] = await wallet.requestAddresses();
    await ensureChain();
    funding.set({ connected: address });
    await refreshConnected();
  } catch (e) {
    funding.set({ error: short(e) });
  } finally {
    funding.set({ busy: null });
  }
}

/** Bağlı cüzdandan mühür cüzdanına MON gönderir (tek onay). */
export async function fundSealWallet(amountMon: string, onDone?: () => void) {
  const { connected } = funding.get();
  if (!connected) return;
  funding.set({ busy: "fund", error: null });
  try {
    // Otomatik yeniden bağlanmada cüzdan başka bir ağda kalmış olabilir.
    await ensureChain();
    const hash = await client().sendTransaction({
      account: connected,
      to: sealAccount().address,
      value: parseEther(amountMon),
    });
    await httpClient.waitForTransactionReceipt({ hash });
    await refreshConnected();
    onDone?.();
  } catch (e) {
    funding.set({ error: short(e) });
  } finally {
    funding.set({ busy: null });
  }
}

/** Mühür cüzdanında kalan MON'u bağlı cüzdana geri gönderir. */
export async function refundToWallet(onDone?: () => void) {
  const { connected } = funding.get();
  if (!connected) return;
  funding.set({ busy: "refund", error: null });
  try {
    const account = sealAccount();
    const [balance, fees, nonce] = await Promise.all([
      httpClient.getBalance({ address: account.address }),
      httpClient.estimateFeesPerGas(),
      httpClient.getTransactionCount({ address: account.address, blockTag: "pending" }),
    ]);
    const gas = 21000n;
    const maxFeePerGas = fees.maxFeePerGas ?? 0n;
    const value = balance - gas * maxFeePerGas;
    if (value <= 0n) throw new Error(L("Geri gönderilecek bakiye yok.", "No balance to send back."));
    const raw: Hex = await account.signTransaction({
      chainId: chain.id,
      type: "eip1559",
      to: connected,
      value,
      nonce,
      gas,
      maxFeePerGas,
      maxPriorityFeePerGas: fees.maxPriorityFeePerGas ?? 0n,
    });
    const hash = await httpClient.sendRawTransaction({ serializedTransaction: raw });
    await httpClient.waitForTransactionReceipt({ hash });
    await refreshConnected();
    onDone?.();
  } catch (e) {
    funding.set({ error: short(e) });
  } finally {
    funding.set({ busy: null });
  }
}

/** Tek tıkla: bağlı değilse bağlar, ardından mühür cüzdanını fonlar. */
export async function connectAndFund(amountMon: string, onDone?: () => void) {
  if (!funding.get().connected) await connectWallet();
  if (funding.get().connected) await fundSealWallet(amountMon, onDone);
}

/** Daha önce izin verilmişse cüzdanı onay sormadan yeniden bağlar. */
async function restore() {
  const p = provider();
  if (!p) return;
  try {
    const accounts = (await p.request({ method: "eth_accounts" })) as Address[];
    if (accounts[0]) {
      funding.set({ connected: accounts[0] });
      void refreshConnected();
    }
    // Cüzdanda hesap değişirse bağlı adres de değişsin; yoksa fonlama eski adresle reddedilir.
    (p as any).on?.("accountsChanged", (next: Address[]) => {
      funding.set({ connected: next[0] ?? null, connectedBalance: null });
      void refreshConnected();
    });
  } catch {
    /* sessizce geç */
  }
}
void restore();