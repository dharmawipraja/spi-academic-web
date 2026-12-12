import * as Sentry from '@sentry/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { followWhoChanges, queryClient } from './lib/auth'
import { parseSearch, stringifySearch } from './lib/router-search'
import { beforeBreadcrumb, beforeSend, beforeSendSpan, scrubReplayEvent } from './lib/sentry'
import { routeTree } from './routeTree.gen'

const router = createRouter({ routeTree, context: { queryClient }, parseSearch, stringifySearch })
// A 403 that turns out to be a role taken away re-runs the guards, so the menu and the page follow (SAK-59)
followWhoChanges(router)

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    // development under pnpm dev, production in a build, unless VITE_SENTRY_ENVIRONMENT names another
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
    // Sent to our own origin, which passes it on to Sentry (Caddyfile, vite.config.ts): ad blockers drop requests to
    // *.sentry.io, and the staff who use one would otherwise send nothing
    tunnel: '/lapor',
    // Sentry 11 replaced sendDefaultPii with dataCollection; switch off everything that can carry personal data
    dataCollection: { userInfo: false, cookies: false, httpBodies: [], urlQueryParams: false, stackFrameVariables: false },
    // Page loads, navigations and Web Vitals, each joined to the API's trace of the requests it made (trace headers go
    // only to our own origin). shortcut: a fifth of page loads and navigations, to stay in the free tier; raise it if
    // the span quota allows.
    tracesSampleRate: 0.2,
    // Only a session that hits an error sends a replay: the last minute before it, masked (lib/sentry-replay.ts)
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1,
    // Tracing is set up here, not later, so the first page load and its /api requests are traced too
    integrations: [Sentry.tanstackRouterBrowserTracingIntegration(router)],
    beforeSend,
    beforeSendSpan,
    beforeBreadcrumb,
  })
  Sentry.addEventProcessor(scrubReplayEvent)
  // A chunk that fails to load (offline, or a deploy replaced it) only means no replay for this tab
  import('./lib/sentry-replay').then(({ replay }) => Sentry.addIntegration(replay()), () => {})
}

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
