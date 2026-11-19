import type { Breadcrumb, Event } from '@sentry/react'

// Same stripping as the API's scrubEvent, plus the query string and fragment of the page URL.
export function beforeSend<T extends Pick<Event, 'request' | 'extra' | 'exception'>>(event: T): T {
  delete event.extra
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = ex.value.split('\nparams:')[0]
  }
  if (event.request) {
    delete event.request.data
    delete event.request.cookies
    delete event.request.query_string
    if (event.request.url) event.request.url = event.request.url.split(/[?#]/)[0]
    const ua = event.request.headers?.['user-agent']
    event.request.headers = ua === undefined ? {} : { 'user-agent': ua }
  }
  return event
}

// Click and input breadcrumbs describe the element, aria-label included ("Kirim WhatsApp ke 0812…", "Pilih <name>"), so a
// student's phone number or name would reach Sentry with any error that follows; navigation and fetch ones stay.
export function beforeBreadcrumb<T extends Pick<Breadcrumb, 'category'>>(breadcrumb: T): T | null {
  return breadcrumb.category?.startsWith('ui.') ? null : breadcrumb
}
