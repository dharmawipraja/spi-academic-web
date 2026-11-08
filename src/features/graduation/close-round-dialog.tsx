import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Candidate, Round } from '@/lib/graduation'

/**
 * Tutup gelombang, after the ceremony. Works only when every student is Wisuda (biaya kuliah still lunas) or Tidak ikut
 * with a reason; otherwise it names who's left. `blocked` comes from the API's ROUND_NOT_READY details when it disagrees.
 */
export function CloseRoundDialog({ round, rows, blocked, pending, onConfirm, onClose }: {
  round: Round
  rows: Candidate[]
  blocked?: { pending: string[]; unpaidTuition: string[] }
  pending: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  // With the NIM, since names repeat (the API's lists come the same way)
  const label = (c: Candidate) => `${c.name} (${c.nim})`
  const left = blocked?.pending ?? rows.filter((c) => c.status === 'belum_bayar' || c.status === 'sudah_bayar').map(label)
  const unpaid = blocked?.unpaidTuition ?? rows.filter((c) => c.status === 'wisuda' && !c.tuition.lunas).map(label)
  const graduates = rows.filter((c) => c.status === 'wisuda').length
  const carried = rows.filter((c) => c.status === 'tidak_ikut').length
  const ready = !left.length && !unpaid.length
  const names = (list: string[]) => <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">{list.map((n, i) => <li key={`${n}-${i}`}>{n}</li>)}</ul>
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tutup {round.name}?</DialogTitle>
          <DialogDescription>
            {ready
              ? `${graduates} mahasiswa menjadi Sudah diwisuda. ${carried} yang Tidak ikut menunggu gelombang berikutnya, pembayarannya tetap berlaku.`
              : 'Gelombang belum bisa ditutup.'}
          </DialogDescription>
        </DialogHeader>
        {!ready && (
          <div className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
            {left.length > 0 && (
              <div>
                <p className="font-medium">Belum Wisuda atau Tidak ikut ({left.length}); catat alasannya dulu:</p>
                {names(left)}
              </div>
            )}
            {unpaid.length > 0 && (
              <div>
                <p className="font-medium">Sudah Wisuda tetapi biaya kuliahnya belum lunas lagi ({unpaid.length}):</p>
                {names(unpaid)}
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="button" disabled={!ready || pending} onClick={onConfirm}>
            Tutup gelombang
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
