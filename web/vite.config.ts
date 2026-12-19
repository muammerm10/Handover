import { defineConfig } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { resolve } from "node:path";

const __dirname = import.meta.dirname;

// base "./": aynı derleme hem kök alan adında (Vercel) hem alt klasörde (GitHub Pages) çalışır.
// basicSsl yalnızca yerel geliştirmede: telefonda kamera HTTPS olmadan açılmaz.
export default defineConfig(({ command }) => ({
  base: "./",
  plugins: command === "serve" ? [basicSsl()] : [],
  server: { host: true },
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        index: resolve(__dirname, "index.html"),
        screen: resolve(__dirname, "screen.html"),
        camera: resolve(__dirname, "camera.html"),
        verify: resolve(__dirname, "verify.html"),
      },
    },
  },
}));
