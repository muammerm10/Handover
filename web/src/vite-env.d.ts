/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SEAL_REGISTRY?: string;
  readonly VITE_RPC_HTTP?: string;
  readonly VITE_RPC_WS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
