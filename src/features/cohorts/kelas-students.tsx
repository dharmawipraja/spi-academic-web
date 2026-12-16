import { useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { SortButton } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { useRowSort } from '@/hooks/use-row-sort'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { sortAria } from '@/lib/sort-rows'
import { keluarkanNote } from '@/lib/student-form'
import { refreshStudentViews } from '@/lib/student-views'

type Kelas = components['schemas']['Cohort']
type Member = components['schemas']['StudentSummary']
type MemberKey = 'name' | 'nim' | 'level' | 'status'
const MEMBER_COLUMNS: { key: MemberKey; label: string }[] = [{ key: 'name', label: 'Nama' }, { key: 'nim', label: 'NIM' }, { key: 'level', label: 'Program' }, { key: 'status', label: 'Status' }]

// The Mahasiswa tab: the way to the Mahasiswa page filtered to the kelas, Tambah mahasiswa, and the kelas's students
export function KelasStudentsTab({ kelas, students, onAdd }: { kelas: Kelas; students: UseQueryResult<{ items: Member[]; total: number }>; onAdd: () => void }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/manajemen/mahasiswa" search={{ kelas: [kelas.id] }} className="text-sm underline-offset-4 hover:underline">
          Buka di halaman Mahasiswa
        </Link>
        <Button size="sm" onClick={onAdd}>
          Tambah mahasiswa
        </Button>
      </div>
      {students.isLoading ? (
        <p className="text-sm text-muted-foreground">Memuat...</p>
      ) : !students.data && students.isError ? (
        <p className="text-sm text-destructive">Gagal memuat mahasiswa.</p>
      ) : !students.data?.items.length ? (
        <p className="text-sm text-muted-foreground">Belum ada mahasiswa.</p>
      ) : (
        <KelasStudents kelas={kelas} students={students.data.items} />
      )}
    </>
  )
}

// The kelas's students (at most 100, all on one page), sorted here by a click on a header. Keluarkan takes one out of the
// kelas, as emptying Kelas on the student page does: they leave its mata kuliah and join no other kelas.
function KelasStudents({ kelas, students }: { kelas: Kelas; students: Member[] }) {
  const qc = useQueryClient()
  const sorted = useRowSort(students, { name: (s) => s.name, nim: (s) => s.nim, level: (s) => s.level, status: (s) => STUDENT_STATUS_LABELS[s.status] })
  const [removing, setRemoving] = useState<Member | null>(null)
  const remove = useMutation({
    mutationFn: async (s: Member) => unwrap(await api.PATCH('/api/students/{id}', { params: { path: { id: s.id } }, body: { cohortId: null, fromCohortId: kelas.id } })),
    onSuccess: async (_, s) => {
      await Promise.all([refreshStudentViews(qc), qc.invalidateQueries({ queryKey: ['cohorts'] })])
      toast.success(`${s.name} keluar dari kelas ${kelas.name}`)
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => setRemoving(null),
  })
  return (
    <>
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            {MEMBER_COLUMNS.map((c) => (
              <th key={c.key} className="p-2" aria-sort={sortAria(sorted.sort === c.key, sorted.dir)}>
                <SortButton label={c.label} sorted={sorted.sort === c.key} dir={sorted.dir} onSort={() => sorted.sortBy(c.key)} />
              </th>
            ))}
            <th className="p-2">
              <span className="sr-only">Aksi</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.rows.map((s) => (
            <tr key={s.id} className="border-t">
              <td className="p-2">{s.name}</td>
              <td className="p-2 tabular-nums">{s.nim}</td>
              <td className="p-2">{LEVEL_LABELS[s.level]}</td>
              <td className="p-2">
                <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_TONES[s.status]}`}>{STUDENT_STATUS_LABELS[s.status]}</span>
              </td>
              <td className="p-2 text-right">
                <Button variant="outline" size="sm" aria-label={`Keluarkan ${s.name} (${s.nim}) dari kelas`} onClick={() => setRemoving(s)}>
                  Keluarkan
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {removing && (
        <ConfirmDialog
          title={`Keluarkan ${removing.name} dari kelas ${kelas.name}?`}
          description={keluarkanNote(removing.status)}
          confirmLabel="Keluarkan"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  )
}
