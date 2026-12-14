import { Link } from '@tanstack/react-router'
import { Empty } from '@/components/detail-sections'
import type { components } from '@/lib/api/schema'
import { formatTanggal, formatTanggalWita } from '@/lib/format'
import { LEVEL_LABELS } from '@/lib/labels'
import { useCanChange } from '@/hooks/use-can-change'

type Kelas = components['schemas']['StudentHistory']['kelas']

const ENDED_BY: Record<NonNullable<Kelas[number]['endedBy']>, string> = {
  moved: 'Pindah kelas',
  lulus: 'Lulus',
  naik_program: 'Naik program',
  removed: 'Keluar dari kelas',
}

// Riwayat kelas: every kelas of this program and the ones before it, newest first. A program's first kelas shows no start
// day (the API knows only when it was entered), so it reads "Awal program". The program is named only when the
// student has more than one, as the Mata kuliah list does. A kelas ended by Lulus or Naik program ends on that step's day.
export function KelasHistory({ kelas, several }: { kelas: Kelas; several: boolean }) {
  const canEdit = useCanChange()
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="riwayat-kelas">
      <h2 id="riwayat-kelas" className="font-medium">
        Riwayat kelas
      </h2>
      {kelas.length === 0 && <Empty />}
      <ul className="flex flex-col gap-2 text-sm">
        {kelas.map((k) => (
          <li key={`${k.profileId}${k.startedAt}`} className="flex flex-wrap items-baseline gap-x-2">
            {canEdit ? (
              <Link to="/manajemen/kelas/$id" params={{ id: k.cohort.id }} className="font-medium underline-offset-4 hover:underline">
                {k.cohort.name}
              </Link>
            ) : (
              <span className="font-medium">{k.cohort.name}</span>
            )}
            {several && <span className="rounded-full border px-1.5 py-0.5 text-xs">{LEVEL_LABELS[k.level]}</span>}
            <span className="text-muted-foreground">
              {k.startedAt ? formatTanggalWita(k.startedAt) : 'Awal program'} – {k.endedOn ? formatTanggal(k.endedOn) : 'sekarang'}
              {k.endedBy && ` · ${ENDED_BY[k.endedBy]}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
