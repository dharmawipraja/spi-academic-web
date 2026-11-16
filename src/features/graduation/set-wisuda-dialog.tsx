import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { type Candidate, wisudaPreview } from '@/lib/graduation'

/** Tetapkan Wisuda: who will be set, and by name who can't be and why. Those who qualify go through; the rest stay. */
export function SetWisudaDialog({ rows, pending, onConfirm, onClose }: { rows: Candidate[]; pending: boolean; onConfirm: () => void; onClose: () => void }) {
  const { ready, blocked } = wisudaPreview(rows)
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tetapkan Wisuda untuk {rows.length} mahasiswa?</DialogTitle>
          <DialogDescription>
            {ready.length ? `${ready.length} mahasiswa akan ditetapkan Wisuda, artinya terdaftar ikut upacara wisuda gelombang ini.` : 'Belum ada yang bisa ditetapkan Wisuda.'}
          </DialogDescription>
        </DialogHeader>
        {blocked.length > 0 && (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
            <p className="font-medium">{blocked.length} tidak bisa, dan tetap seperti sekarang:</p>
            <ul className="mt-1 max-h-48 list-disc overflow-y-auto pl-5">
              {blocked.map(({ row, why }) => (
                <li key={row.id}>
                  <span className="font-medium">{row.name}</span>: {why}
                </li>
              ))}
            </ul>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
            Batal
          </Button>
          <Button type="button" disabled={!ready.length || pending} onClick={onConfirm}>
            Tetapkan {ready.length} mahasiswa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
