import { useQuery } from '@tanstack/react-query'
import { MapPinIcon, PhoneIcon } from 'lucide-react'
import { api, unwrap } from '@/lib/api/client'
import { formatTanggal } from '@/lib/format'
import { whatsappUrl } from '@/lib/graduation'
import { lamaText } from '@/lib/magang'

// A dosen's own Training students, one card each, to read only: Staf Akademik moves the tempat magang (owner, 2026-12-04)
export function SupervisedPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['supervised-students'],
    queryFn: async () => unwrap(await api.GET('/api/me/supervised-students')),
  })
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat mahasiswa bimbingan.</p>
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h1 className="text-xl font-semibold">Magang</h1>
        <p className="text-sm text-muted-foreground">Mahasiswa bimbingan Anda yang sedang magang. Bila tempat magangnya berubah, kabari Staf Akademik untuk mencatatnya.</p>
      </div>
      {data.items.length === 0 && <p className="text-muted-foreground">Belum ada mahasiswa bimbingan yang sedang magang</p>}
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
        </div>
        )
      })}
    </div>
  )
}
