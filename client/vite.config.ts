/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

// The API is always reached same-origin under /api. In development Vite
// proxies it; in containers nginx does (see nginx/default.conf.template).
const apiTarget = process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:4200'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 3200,
    strictPort: true,
    proxy: { '/api': { target: apiTarget, changeOrigin: false } },
  },
  preview: { port: 3200, proxy: { '/api': { target: apiTarget } } },
  build: {
    target: 'es2022',
    // No public source maps; upload hidden maps to Sentry if error tracking needs them.
    sourcemap: false,
    // No manualChunks: recharts shares Redux internals with the app, and
    // forcing it into its own chunk made every page preload it. The lazy
    // Dashboard route splits it out on its own.
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/unit/**/*.spec.ts', 'tests/components/**/*.spec.tsx'],
    css: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/**/*.d.ts'],
      reporter: ['text-summary', 'html'],
    },
  },
})
