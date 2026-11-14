import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, unwrap } from '@/lib/api/client'
import { formatWita } from '@/lib/format'
import { type Candidate, type Round, ceremonyPassed } from '@/lib/graduation'

/**
 * Tutup gelombang, which is final and so only offered once the ceremony has taken place. Works only when every student is
 * Wisuda (biaya kuliah still lunas) or Tidak ikut with a reason; otherwise it names who's left. `blocked` comes from the API's ROUND_NOT_READY details when it disagrees.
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
  const held = ceremonyPassed(round.ceremonyAt)
  const ready = held && !left.length && !unpaid.length
  const preview = useQuery({
    // Outside the 'graduation' keys and never cached: the refresh after a successful close would otherwise ask for the
    // preview of a round that is now closed, and show its refusal as an error
    queryKey: ['round-close-preview', round.id],
    gcTime: 0,
    queryFn: async () => unwrap(await api.GET('/api/graduation-rounds/{id}/close-preview', { params: { path: { id: round.id } } })),
    enabled: ready,
  })
  const p = preview.data
  const names = (list: string[]) => <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">{list.map((n, i) => <li key={`${n}-${i}`}>{n}</li>)}</ul>
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tutup {round.name}?</DialogTitle>
          <DialogDescription>
            {ready ? 'Ini yang terjadi saat gelombang ditutup. Penutupan tidak bisa dibatalkan.' : 'Gelombang belum bisa ditutup.'}
          </DialogDescription>
        </DialogHeader>
        {ready && preview.isLoading && <p className="text-sm text-muted-foreground">Memuat ringkasan…</p>}
        {ready && preview.isError && <p className="text-sm text-destructive">{preview.error.message}</p>}
        {ready && p && (
          <ul className="space-y-2 text-sm">
            <li><span className="font-medium">Wisuda {p.wisuda}</span> — Tercatat Wisuda di {round.name}.</li>
            <li><span className="font-medium">Tidak ikut {p.tidakIkut}</span> — Masuk gelombang berikutnya sebagai Bisa wisuda. Biaya wisuda yang sudah dibayar tetap berlaku.</li>
            <li><span className="font-medium">Keluar wisuda {p.keluarWisuda}</span> — Tidak masuk gelombang mana pun lagi.</li>
            <li><span className="font-medium">Status alumni</span> — {p.becomeAlumni} menjadi Alumni. {p.keepAlumni} sudah punya status alumni, tidak berubah.</li>
            <li className="text-muted-foreground">Setelah ditutup, mahasiswa Wisuda tercatat sudah diwisuda untuk seterusnya. Yang masih bisa diubah hanya nama gelombang, tanggal dan lokasi wisuda.</li>
          </ul>
        )}
        {!ready && (
          <div className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
            {!held && (
              <p className="font-medium">
                {round.ceremonyAt
                  ? `Gelombang baru bisa ditutup setelah upacara wisuda berlangsung (${formatWita(round.ceremonyAt)} WITA).`
                  : 'Tanggal wisuda belum diisi. Isi dulu lewat tombol Ubah; gelombang baru bisa ditutup setelah upacaranya berlangsung.'}
              </p>
            )}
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
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
            Batal
          </Button>
          {/* Final, so it looks like an action that can't be taken back */}
          <Button type="button" variant="destructive" disabled={!ready || !p || pending} onClick={onConfirm}>
            Tutup gelombang
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
