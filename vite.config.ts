/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  // API_PROXY points the dev server at another API, such as the practice copy (pnpm dev:latihan)
  server: { proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:3000' } },
  // As the API's tests (ARCHITECTURE.md §6): a hidden dependency on the machine's timezone fails here, not only in Bali
  test: { env: { TZ: 'UTC' } },
})
