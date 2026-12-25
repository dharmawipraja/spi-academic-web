import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLecturerSearch } from '@/features/employees/use-lecturers'
import type { components } from '@/lib/api/schema'
import { dosenClashes } from '@/lib/schedule'
import { DosenClashes } from './clash-warning'
import { useSaveLecturers } from './use-save-lecturers'
import { toClashClass, useTermOfferings } from './use-term-offerings'

// The class page's Dosen: chips to remove, and every other dosen to add. Dosen with this mata kuliah on their list come
// first, marked "mengajar MK ini"
export function LecturersEditor({ offering }: { offering: components['schemas']['ClassOfferingDetail'] }) {
  const [searchInput, setSearchInput] = useState('')
  const { data, search } = useLecturerSearch(offering.course.id, searchInput)
  const { dosenOf, saving, save } = useSaveLecturers()
  const chosen = dosenOf(offering)
  // One change at a time here: the chips and names wait for the save
  const busy = saving(offering)
  const candidates = data?.items.filter((l) => !chosen.some((c) => c.id === l.id)) ?? []
  // The term's other classes, so a dosen who already teaches at the same time shows here, as on the jadwal (SAK-102)
  const termClasses = useTermOfferings(offering.term.id)
  const clashes = dosenClashes((termClasses.data ?? []).filter((o) => !o.cancelled).map(toClashClass), offering.id, chosen)

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">Dosen</h2>
      <div className="flex flex-wrap gap-2">
        {chosen.length === 0 && <span className="text-sm text-muted-foreground">Belum ada dosen.</span>}
        {chosen.map((l) => (
          <Badge key={l.id} variant="secondary" className="h-7 pr-0.5">
            {l.name}
            <button type="button" className="grid size-6 place-items-center rounded-full hover:bg-muted" disabled={busy} aria-label={`Hapus dosen ${l.name}`} onClick={() => save(offering, chosen.filter((c) => c.id !== l.id))}>
              <X />
            </button>
          </Badge>
        ))}
      </div>
      <DosenClashes clashes={clashes} />
      <Input aria-label="Cari dosen" placeholder="Cari dosen" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {candidates.map((l) => (
          <Button key={l.id} variant="outline" size="sm" disabled={busy} aria-label={`Tambah dosen ${l.name}`} onClick={() => save(offering, [...chosen, { id: l.id, name: l.name }])}>
            {l.name}
            {l.teaches && <span className="text-xs text-muted-foreground">· mengajar MK ini</span>}
          </Button>
        ))}
        {data && candidates.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {search ? 'Dosen tidak ditemukan.' : 'Belum ada dosen lain.'} Dosen baru ditambahkan oleh Admin Sistem; daftarnya ada di halaman{' '}
            <Link to="/manajemen/pegawai" className="underline underline-offset-4">
              Dosen
            </Link>
            .
          </p>
        )}
      </div>
    </section>
  )
}
