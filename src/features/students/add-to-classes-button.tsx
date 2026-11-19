import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, unwrap } from '@/lib/api/client'
import { refreshStudentViews } from '@/lib/student-views'
import { GuardedButton } from './record-steps'
import type { Student } from './student-table'

// An In house student with a kelas, who came back from a tempat magang: adds them to this semester's kelas kuliah of their kelas
// that they are not in yet. Nothing about classes happens by itself (owner, option A). The API refuses with its own next step.
export function AddToClassesButton({ student, locked }: { student: Pick<Student, 'id' | 'name' | 'status' | 'cohort'>; locked: boolean }) {
  const qc = useQueryClient()
  const add = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/students/{id}/kelas-classes', { params: { path: { id: student.id } } })),
    onSuccess: ({ added }) => {
      refreshStudentViews(qc)
      if (added) toast.success(`${student.name} ditambahkan ke ${added} kelas kuliah semester ini`)
      else toast.info(`${student.name} sudah ikut semua kelas kuliah kelasnya semester ini`)
    },
    onError: (e) => toast.error(e.message),
  })
  if (student.status !== 'in_house' || !student.cohort) return null
  return (
    <GuardedButton locked={locked} type="button" size="sm" variant="outline" className="w-fit" disabled={add.isPending} onClick={() => add.mutate()}>
      Tambah ke kelas kuliah semester ini
    </GuardedButton>
  )
}
