import { ApiError } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { selectionAfter, summarizeBulk } from '@/lib/bulk-result'

type Result = components['schemas']['LoginActivationResult']

/** Aktifkan akun login's result: the failed emails first, then the skips; those students become the selection */
export function activationSummary(r: Result) {
  const skipped = [...r.failed, ...r.skipped]
  return { summary: summarizeBulk({ changed: r.sent, skipped }), pick: selectionAfter({ skipped }) }
}

/**
 * A run of many emails can outlast the connection or the proxy, while the API keeps going: the passwords are saved and
 * the emails go out, or stop when the mail service keeps failing. So no answer, or the proxy's own, says what may have happened and how to carry on; an
 * API refusal (nothing changed) keeps its own words.
 */
export function activationErrorMessage(e: unknown): string {
  if (e instanceof ApiError && (e.code === 'NETWORK_ERROR' || e.code === 'UNKNOWN')) {
    // Every password is saved before the first email goes out, so after a reload all of them show Menunggu login,
    // emailed or not (SAK-56)
    return 'Hasilnya tidak sampai, dan sebagian email mungkin tidak terkirim. Muat ulang halaman. Yang masih Belum aktif bisa dipilih lagi. Yang Menunggu login sudah punya kata sandi, tetapi emailnya belum tentu sampai: pakai Kirim ulang untuk yang bilang tidak menerima email.'
  }
  return e instanceof Error ? e.message : String(e)
}
