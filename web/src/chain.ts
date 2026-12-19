import { createPublicClient, fallback, http, webSocket, type Address } from "viem";
import { monadTestnet } from "viem/chains";

export const chain = monadTestnet;

const HTTP_RPC = import.meta.env.VITE_RPC_HTTP ?? "https://testnet-rpc.monad.xyz";
const WS_RPC = import.meta.env.VITE_RPC_WS ?? "wss://testnet-rpc.monad.xyz";

/** Yalnızca okuma. Abonelikler WebSocket'ten, o düşerse sorgular HTTP'den gider. */
export const publicClient = createPublicClient({
  chain,
  transport: fallback([webSocket(WS_RPC), http(HTTP_RPC)]),
});

/** Abonelik kullanmayan, yalnızca HTTP istemcisi (sorgu döngüsü için). */
export const httpClient = createPublicClient({ chain, transport: http(HTTP_RPC) });

/** Monad testnetteki SealRegistry. Başka bir deploy için VITE_SEAL_REGISTRY ile değiştirilebilir. */
export const sealRegistryAddress = (import.meta.env.VITE_SEAL_REGISTRY ||
  "0xb6bD202465d3286f56212dA25aDE9C9662f169b4") as Address | undefined;

export const explorerTx = (hash: string) => `${chain.blockExplorers.default.url}/tx/${hash}`;

export const sealRegistryAbi = [
  {
    type: "function",
    name: "seal",
    stateMutability: "nonpayable",
    inputs: [
      { name: "sessionId", type: "bytes32" },
      { name: "index", type: "uint32" },
      { name: "chunkHash", type: "bytes20" },
      { name: "length", type: "uint32" },
      { name: "seenBlock", type: "uint32" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getSeals",
    stateMutability: "view",
    inputs: [{ name: "sessionId", type: "bytes32" }],
    outputs: [
      {
        name: "",
        type: "tuple[]",
        components: [
          { name: "chunkHash", type: "bytes20" },
          { name: "length", type: "uint32" },
          { name: "sealedBlock", type: "uint32" },
          { name: "seenBlock", type: "uint32" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "ownerOf",
    stateMutability: "view",
    inputs: [{ name: "sessionId", type: "bytes32" }],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "event",
    name: "Sealed",
    inputs: [
      { name: "sessionId", type: "bytes32", indexed: true },
      { name: "index", type: "uint32", indexed: false },
      { name: "chunkHash", type: "bytes20", indexed: false },
      { name: "sealedBlock", type: "uint32", indexed: false },
    ],
  },
  { type: "error", name: "NotOwner", inputs: [] },
  { type: "error", name: "AlreadySealed", inputs: [] },
  { type: "error", name: "IndexTooHigh", inputs: [] },
] as const;
