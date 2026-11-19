import { useQuery } from '@tanstack/react-query'
import { MapPinIcon, PhoneIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { api, unwrap } from '@/lib/api/client'
import { formatTanggal } from '@/lib/format'
import { whatsappUrl } from '@/lib/graduation'
import { lamaText } from '@/lib/magang'
import type { components } from '@/lib/api/schema'
import { useMagangOutcome } from './magang-dialog'
import { MoveDialog } from './move-dialog'

type Supervised = components['schemas']['SupervisedStudents']['items'][number]

// A dosen's own Training students, one card each; the Pindah tempat button opens the form
export function SupervisedPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['supervised-students'],
    queryFn: async () => unwrap(await api.GET('/api/me/supervised-students')),
  })
  const [open, setOpen] = useState<Supervised | null>(null)
  const outcome = useMagangOutcome()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat mahasiswa bimbingan.</p>
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h1 className="text-xl font-semibold">Magang</h1>
        <p className="text-sm text-muted-foreground">Mahasiswa bimbingan Anda yang sedang Training</p>
      </div>
      {data.items.length === 0 && <p className="text-muted-foreground">Belum ada mahasiswa bimbingan yang sedang Training</p>}
      {data.items.map((s) => {
        const wa = whatsappUrl(s.phone)
        return (
        <div key={s.id} className="flex flex-col gap-1 rounded-md border p-3">
          <span className="font-medium wrap-break-word">{s.name}</span>
          <span className="text-sm text-muted-foreground">
            <span className="font-mono">{s.nim}</span> · <span title={s.jurusan.name}>{s.jurusan.code}</span>
          </span>
          <span className="flex items-center gap-1.5 text-sm">
            <MapPinIcon role="img" aria-label="Tempat magang" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="wrap-break-word">{s.ojtPartner.name}</span>
          </span>
          <span className="text-sm text-muted-foreground">{s.startedOn ? `Mulai ${formatTanggal(s.startedOn)} · Lama ${lamaText(s.startedOn)}` : 'Mulai belum diketahui'}</span>
          <span className="flex items-center gap-1.5 text-sm">
            <PhoneIcon role="img" aria-label="No HP" className="size-3.5 shrink-0 text-muted-foreground" />
            {wa ? (
              <a href={wa} target="_blank" rel="noreferrer" className="underline break-all">
                {s.phone} · WhatsApp
              </a>
            ) : (
              <span className="text-muted-foreground">No HP belum diisi</span>
            )}
          </span>
          <Button variant="outline" size="sm" className="mt-1 min-h-11 self-start md:min-h-8" onClick={() => setOpen(s)}>
            Pindah tempat
          </Button>
        </div>
        )
      })}
      {open && (
        <MoveDialog
          dosen
          target={{ ids: [open.id] }}
          count={1}
          name={open.name}
          // This list's placeSince is null for the first place, which began on Mulai
          current={{ ojtPartner: open.ojtPartner, placeSince: open.placeSince ?? open.startedOn }}
          onDone={(r) => {
            outcome.report('move', r)
            setOpen(null)
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {outcome.dialog}
    </div>
  )
}
