import { replayIntegration } from '@sentry/react'
import { scrubRecording } from './sentry'

// Its own chunk (main.tsx imports it after Sentry.init), so the ~60 KB of replay code doesn't hold up the first paint.
// Text, inputs and media are masked by replay's defaults. maskAttributes replaces its list, so it repeats the defaults
// and adds data-value (cmdk writes each picker option's text there: student names). It can't mask href or src: the
// recorder makes those absolute first, so the page URL and links that keep the list search (?q=) stay whole
// (ARCHITECTURE.md §8.4).
export const replay = () =>
  replayIntegration({
    maskAttributes: ['title', 'placeholder', 'aria-label', 'data-value'],
    beforeAddRecordingEvent: scrubRecording,
  })
