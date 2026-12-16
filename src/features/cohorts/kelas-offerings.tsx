import { useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS } from '@/lib/labels'
import { restoredMessage } from '@/lib/restored-message'
import { formatSlot } from '@/lib/schedule'
import { coursePrograms } from '@/lib/semester-setup'
import { refreshKelasClasses } from './use-kelas-data'

type Offering = components['schemas']['ClassOffering']
type Packages = Parameters<typeof coursePrograms>[0]

/**
 * The kelas's classes in the term, cancelled ones dimmed, each with its dosen, jadwal and a menu to its class page. A kelas
 * that mixes programs names the programs each class is for, from the kurikulum (packages) once it is in.
 */
export function KelasOfferingList({
  offerings,
  term,
  termsFailed,
  programs,
  packages,
}: {
  offerings: UseQueryResult<Offering[]>
  term: { name: string } | undefined
  termsFailed: boolean
  programs: string[]
  packages: Packages | undefined
}) {
  const qc = useQueryClient()
  // Pulihkan only: Batalkan opens the class page, which says when a Lulus student's nilai keeps it (SAK-33)
  const restore = useMutation({
    mutationFn: async (offeringId: string) => unwrap(await api.POST('/api/class-offerings/{id}/restore', { params: { path: { id: offeringId } } })),
    onSuccess: (r) => {
      toast.success(restoredMessage(r))
      refreshKelasClasses(qc)
    },
    onError: (e) => toast.error(e.message),
  })
  const items = offerings.data ?? []

  if (offerings.isLoading) return <p className="text-sm text-muted-foreground">Memuat...</p>
  if (!term) return termsFailed ? <p className="text-sm text-destructive">Gagal memuat semester.</p> : <p className="text-sm text-muted-foreground">Belum ada semester.</p>
  if (!offerings.data && offerings.isError) return <p className="text-sm text-destructive">Gagal memuat kelas kuliah.</p>
  if (items.length === 0) return <p className="text-sm text-muted-foreground">Belum ada kelas kuliah di {term.name}.</p>
  return (
    <ul className="divide-y rounded-md border">
      {items.map((o) => {
        const forPrograms = programs.length > 1 && packages ? coursePrograms(packages, o.course.id, o.semester) : []
        return (
          <li key={o.id} className={`flex flex-wrap items-start justify-between gap-2 p-3 text-sm ${o.cancelled ? 'opacity-60' : ''}`}>
            <div className="flex flex-col gap-0.5">
              <Link to="/manajemen/jadwal/$id" params={{ id: o.id }} className="font-medium underline-offset-4 hover:underline">
                {o.course.code} {o.course.name}
              </Link>
              <span className="text-muted-foreground">
                {forPrograms.length ? `untuk ${forPrograms.map((l) => LEVEL_LABELS[l]).join(', ')} · ` : ''}
                {o.course.sks} SKS · {o.studentCount} mahasiswa{o.leftCount > 0 && ` · ${o.leftCount} berhenti ikut`}{o.cancelled && ' · dibatalkan'}
              </span>
              <span>{o.lecturers.length ? o.lecturers.map((l) => l.name).join(', ') : <span className="text-destructive">Belum ada dosen</span>}</span>
              <span>{o.slots.length ? o.slots.map(formatSlot).join('; ') : <span className="text-destructive">Belum ada jadwal</span>}</span>
            </div>
            <OfferingMenu o={o} pending={restore.isPending} onRestore={() => restore.mutate(o.id)} />
          </li>
        )
      })}
    </ul>
  )
}

function OfferingMenu({ o, pending, onRestore }: { o: Offering; pending: boolean; onRestore: () => void }) {
  const link = (hash: string, label: string) => (
    <DropdownMenuItem asChild>
      <Link to="/manajemen/jadwal/$id" params={{ id: o.id }} hash={hash}>
        {label}
      </Link>
    </DropdownMenuItem>
  )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Ubah ${o.course.name}`}>
          Ubah <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!o.cancelled && !o.termClosed && (
          <>
            {link('dosen', 'Ganti dosen')}
            {link('jadwal', 'Ubah jadwal')}
          </>
        )}
        {link('mahasiswa', 'Lihat mahasiswa')}
        {!o.cancelled && !o.termClosed && link('mahasiswa', 'Tambah mahasiswa dari kelas lain')}
        {!o.termClosed && (
          <>
            <DropdownMenuSeparator />
            {o.cancelled ? (
              <DropdownMenuItem disabled={pending} onSelect={onRestore}>
                Pulihkan
              </DropdownMenuItem>
            ) : (
              // On the class page, whose Batalkan says when it can't be done (a Lulus counted its nilai)
              <DropdownMenuItem asChild variant="destructive">
                <Link to="/manajemen/jadwal/$id" params={{ id: o.id }}>
                  Batalkan kelas kuliah ini…
                </Link>
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
