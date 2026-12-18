import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  base: "/Myreptrack/",
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      manifest: {
        name: "MYREPTRACK",
        short_name: "MYREPTRACK",
        start_url: "/Myreptrack/",
        scope: "/Myreptrack/",
        display: "standalone",
        background_color: "#101410",
        theme_color: "#101410",
        icons: [192, 512].flatMap((n) =>
          ["any", "maskable"].map((purpose) => ({
            purpose,
            src: (purpose === "any" ? "app-" : "maskable-") + n + ".png",
            sizes: n + "x" + n,
            type: "image/png",
          })),
        ),
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ["**/*.{html,js,css,woff2,webp,svg,png,webmanifest}"],
      },
    }),
  ],
});
