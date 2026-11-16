import { type DetailSection, DetailSections, Empty } from '@/components/detail-sections'
import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatTanggalWita } from '@/lib/format'
import { type Candidate, GRADUATION_STATUS_LABELS, actionFits, tuitionText } from '@/lib/graduation'
import { LEVEL_LABELS } from '@/lib/labels'
import { GRADUATION_TONES } from './candidate-columns'

/**
 * A student's wisuda record, opened by clicking their row: the Mahasiswa panel's look, read-only.
 * The two actions that need a reason for this one student sit in the footer; `actions` is absent for a closed round.
 */
export function CandidatePanel({ candidate: c, roundName, late, actions, onClose }: {
  candidate: Candidate
  roundName: string | null
  late: boolean
  actions?: { onTidakIkut: () => void; onRemove: () => void }
  onClose: () => void
}) {
  const sections: DetailSection[] = [
    {
      title: 'Mahasiswa',
      rows: [
        { label: 'Jurusan', value: `${c.jurusanCode} · ${LEVEL_LABELS[c.level]}` },
        { label: 'No. HP', value: c.phone ?? <Empty /> },
      ],
    },
    {
      title: 'Laporan akhir',
      rows: [
        { label: 'File', value: c.laporan.name },
        { label: 'Diunggah', value: formatTanggalWita(c.laporan.uploadedAt) },
        {
          label: 'Google Drive',
          value: (
            <a href={c.laporan.url} target="_blank" rel="noreferrer" className="underline">
              Buka di Drive
            </a>
          ),
        },
      ],
    },
    {
      title: 'Pembayaran',
      rows: [
        { label: 'Biaya kuliah', value: <span className={c.tuition.lunas ? 'text-green-700 dark:text-green-400' : 'text-destructive'}>{tuitionText(c.tuition)}</span> },
        { label: 'Biaya wisuda', value: c.feePaidAt ? `Sudah · ${formatTanggalWita(c.feePaidAt)}` : <span className="text-muted-foreground">Belum</span> },
      ],
    },
    {
      title: 'Wisuda',
      rows: [
        { label: 'Gelombang', value: roundName ?? 'Menunggu gelombang berikutnya' },
        ...(c.reason ? [{ label: 'Alasan', value: c.reason }] : []),
      ],
    },
  ]
  return (
    // Non-modal like the Mahasiswa panel: the list stays readable and another row can be clicked straight away
    <Sheet open modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="gap-0 sm:max-w-md"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
        // The reason box opened from the footer counts as outside; stay open behind it, to show the new status after
        onInteractOutside={(e) => {
          if ((e.target as Element | null)?.closest('[role=dialog], [role=alertdialog], [data-slot=dialog-overlay]')) e.preventDefault()
        }}
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{c.name}</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{c.nim}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${GRADUATION_TONES[c.status]}`}>{GRADUATION_STATUS_LABELS[c.status]}</span>
            <Link to="/manajemen/mahasiswa/$id" params={{ id: c.studentProfileId }} search={{}} className="text-xs underline">
              Buka data mahasiswa →
            </Link>
            {late && (c.status === 'belum_bayar' || c.status === 'sudah_bayar') && <span className="text-xs text-destructive">Lewat batas</span>}
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col">
          <DetailSections sections={sections} />
          <SheetFooter className="flex-row flex-wrap items-center justify-end border-t">
            {actions && (
              <Button type="button" variant="ghost" className="mr-auto text-destructive hover:text-destructive" onClick={actions.onRemove}>
                Keluarkan dari wisuda
              </Button>
            )}
            {actions && actionFits('tidak_ikut', c) ? (
              <Button type="button" variant="outline" onClick={actions.onTidakIkut}>
                Tidak ikut wisuda
              </Button>
            ) : (
              // Next to both full-length actions Tutup would wrap to its own line; the ✕ and Esc still close the panel
              <Button type="button" variant="outline" onClick={onClose}>
                Tutup
              </Button>
            )}
          </SheetFooter>
        </div>
      </SheetContent>
    </Sheet>
  )
}
