import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AUDIT_ACTION_LABELS } from '@/features/audit/audit-labels'
import { api, unwrap } from '@/lib/api/client'
import { formatTanggalWita, formatWita } from '@/lib/format'
import { LEVEL_LABELS } from '@/lib/labels'
import { type StudentChange, changeLines, stepOnly } from '@/lib/student-changes'
import { Shell } from './section-card'

const BOX = 3
const PAGE = 20

// Under 'students', so every student save refreshes it (refreshStudentViews)
const useChanges = (id: string, page: number, pageSize: number) =>
  useQuery({
    queryKey: ['students', id, 'changes', page, pageSize],
    queryFn: async () => unwrap(await api.GET('/api/students/{id}/changes', { params: { path: { id }, query: { page, pageSize } } })),
    placeholderData: keepPreviousData,
  })

// Riwayat perubahan: who added the student, then the last 3 changes on any of their programs; Lihat semua opens the rest
export function ChangeHistory({ id, several }: { id: string; several: boolean }) {
  const [all, setAll] = useState(false)
  const box = useChanges(id, 1, BOX)
  const d = box.data
  return (
    <Shell title="Riwayat perubahan">
      {!d ? (
        <p className="text-sm text-muted-foreground">{box.error ? `Riwayat gagal dimuat. ${box.error.message}` : 'Memuat…'}</p>
      ) : (
        <>
          {d.created && (
            <p className="text-sm text-muted-foreground">
              Ditambahkan oleh {d.created.by ?? 'sistem'} · {formatTanggalWita(d.created.at)}
            </p>
          )}
          {d.items.length ? <ChangeList items={d.items} several={several} /> : <p className="text-sm text-muted-foreground">Belum ada perubahan yang tercatat.</p>}
          {d.total > BOX && (
            <Button type="button" variant="link" size="sm" className="h-auto self-start px-0" onClick={() => setAll(true)}>
              Lihat semua ({d.total})
            </Button>
          )}
        </>
      )}
      {all && <AllChanges id={id} several={several} onClose={() => setAll(false)} />}
    </Shell>
  )
}

function ChangeList({ items, several }: { items: StudentChange[]; several: boolean }) {
  return (
    <ul className="flex flex-col gap-3 text-sm">
      {items.map((c) => (
        <li key={c.id} className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium wrap-break-word">
            {AUDIT_ACTION_LABELS[c.action] ?? c.action}
            {several && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">{LEVEL_LABELS[c.level]}</span>}
          </span>
          {!stepOnly(c.action) && changeLines(c).map((line) => (
            <span key={line} className="wrap-break-word">
              {line}
            </span>
          ))}
          <span className="text-xs text-muted-foreground">
            {c.by ?? 'Sistem'} · {formatWita(c.at)}
          </span>
        </li>
      ))}
    </ul>
  )
}

function AllChanges({ id, several, onClose }: { id: string; several: boolean; onClose: () => void }) {
  const [page, setPage] = useState(1)
  const q = useChanges(id, page, PAGE)
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / PAGE)) : 1
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Riwayat perubahan</DialogTitle>
          <DialogDescription>Semua perubahan pada data mahasiswa ini, terbaru lebih dulu.</DialogDescription>
        </DialogHeader>
        {q.data ? <ChangeList items={q.data.items} several={several} /> : <p className="text-sm text-muted-foreground">{q.error ? q.error.message : 'Memuat…'}</p>}
        {pages > 1 && (
          <div className="flex items-center justify-between gap-2 text-sm">
            <Button type="button" variant="outline" size="sm" disabled={page === 1 || q.isFetching} onClick={() => setPage(page - 1)}>
              Sebelumnya
            </Button>
            <span className="text-muted-foreground">
              Halaman {page} dari {pages}
            </span>
            <Button type="button" variant="outline" size="sm" disabled={page >= pages || q.isFetching} onClick={() => setPage(page + 1)}>
              Berikutnya
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
