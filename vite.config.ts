import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const envBase = (
  globalThis as { process?: { env?: Record<string, string | undefined> } }
).process?.env?.VITE_BASE_PATH;
const basePath = envBase && envBase.trim() ? envBase.trim() : './';

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // 關閉 manifest icons 自動重複注入 precache，統一交由 workbox.globPatterns 管理，確保每個資源只快取一次
      includeManifestIcons: false,
      manifest: {
        id: basePath,
        name: 'ShotSpec 攝影參數輔助',
        short_name: 'ShotSpec',
        description: '專為 Sony A7 V 與固定鏡頭閃燈組合打造的離線戶外參數計算與校準工具',
        start_url: basePath,
        scope: basePath,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#090A0D',
        theme_color: '#090A0D',
        lang: 'zh-Hant',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json,woff2}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    environment: 'node',
  },
});
