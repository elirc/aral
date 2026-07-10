import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// No @vitejs/plugin-react (not on the approved list): esbuild transforms
// JSX/TSX natively; we only lose fast-refresh (full reload in dev instead).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  optimizeDeps: {
    exclude: ["@capacitor-community/sqlite", "jeep-sqlite"],
  },
  server: {
    port: 5173,
    proxy: {
      "/trpc": "http://localhost:8787",
      "/bundles": "http://localhost:8787",
    },
  },
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["assets/sql-wasm.wasm"],
      manifest: {
        name: "Aral — Learn Tagalog",
        short_name: "Aral",
        description: "Free Tagalog lessons that work offline.",
        theme_color: "#16a34a",
        background_color: "#ffffff",
        display: "standalone",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,wasm,png,svg}"],
        runtimeCaching: [
          {
            // audio + bundle files: CacheFirst (immutable, versioned by name)
            urlPattern: /\/bundles\/.*/,
            handler: "CacheFirst",
            options: {
              cacheName: "aral-bundles",
              expiration: { maxEntries: 2000 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
