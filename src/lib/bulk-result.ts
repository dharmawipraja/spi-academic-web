import type { components } from '@/lib/api/schema'

export type Skip = components['schemas']['Skip']

/** "8 berhasil · 2 dilewati" and one "NIM · Nama: message" line per skip; the message is the API's own words. A skip with no NIM and name (the record is gone) shows only the message. */
export function summarizeBulk(r: { changed: number; skipped: Skip[] }): { title: string; lines: string[] } {
  return {
    title: r.skipped.length ? `${r.changed} berhasil · ${r.skipped.length} dilewati` : `${r.changed} berhasil`,
    lines: r.skipped.map((s) => (s.nim || s.name ? `${s.nim} · ${s.name}: ${s.message}` : s.message)),
  }
}

/** After a bulk action the selection is exactly the skipped ones, so the next try reaches them. */
export const selectionAfter = (r: { skipped: Skip[] }): string[] => r.skipped.map((s) => s.id)
