/// <reference types="vitest/config" />
import path from 'node:path'
import { sentryVitePlugin } from '@sentry/bundler-plugins/vite'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Only the production image has a token (academic-api/deploy/README.md): it uploads source maps, so a browser error's stack
// shows our files and lines, and tags the build with the deployed commit. SENTRY_ORG and SENTRY_PROJECT come from the
// environment too.
const uploadToSentry = Boolean(process.env.SENTRY_AUTH_TOKEN)

export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    // Last, as Sentry asks. The plugin turns on the maps itself and never writes them to dist, even when the upload fails.
    uploadToSentry &&
      sentryVitePlugin({
        release: { name: process.env.SOURCE_COMMIT },
        sourcemaps: { delete: true },
        telemetry: false,
        // The app has no iframes or shadow DOM for replay to record, and the SDK's debug logging is never on
        bundleSizeOptimizations: { excludeDebugStatements: true, excludeReplayIframe: true, excludeReplayShadowDom: true },
      }),
  ],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  // API_PROXY points the dev server at another API, such as the practice copy (pnpm dev:latihan)
  server: { proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:3000' } },
  // As the API's tests (ARCHITECTURE.md §6): a hidden dependency on the machine's timezone fails here, not only in Bali
  test: { env: { TZ: 'UTC' } },
})
