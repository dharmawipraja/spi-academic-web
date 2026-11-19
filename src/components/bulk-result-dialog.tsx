import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

/** What a bulk action did: `summary` is "8 berhasil · 2 dilewati" and `lines` name each skipped student and what to do. */
export function BulkResultDialog({
  heading,
  summary,
  onClose,
  onPickSkipped,
}: {
  heading: string
  summary: { title: string; lines: string[] }
  onClose: () => void
  // Makes the skipped students the selection; the dialog closes after it
  onPickSkipped?: () => void
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>{summary.title}</DialogDescription>
        </DialogHeader>
        <ul className="space-y-1 text-sm">
          {summary.lines.map((l) => (
            <li key={l} className="wrap-break-word">
              {l}
            </li>
          ))}
        </ul>
        <DialogFooter>
          {onPickSkipped && (
            <Button
              variant="outline"
              onClick={() => {
                onPickSkipped()
                onClose()
              }}
            >
              Pilih yang dilewati
            </Button>
          )}
          <Button onClick={onClose}>Tutup</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
