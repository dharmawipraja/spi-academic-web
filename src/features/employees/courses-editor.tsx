import { useMutation } from '@tanstack/react-query'
import { PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Empty } from '@/components/detail-sections'
import { Button } from '@/components/ui/button'
import { useReportDirty } from '@/hooks/use-report-dirty'
import { api, unwrap } from '@/lib/api/client'
import type { CourseRef, Employee } from '@/lib/employee-form'
import { CourseMultiPicker } from './course-multi-picker'
import { CourseCodes } from './employee-badges'

// A dosen's mata kuliah, with Ubah turning the row into the picker; saved as a whole with Simpan
export function CoursesEditor({ employee, onSaved, onDirtyChange }: { employee: Employee; onSaved: (r: Employee) => void; onDirtyChange: (dirty: boolean) => void }) {
  const [draft, setDraft] = useState<CourseRef[] | null>(null)
  useReportDirty(draft !== null && draft.map((c) => c.id).join() !== employee.courses.map((c) => c.id).join(), onDirtyChange)
  const save = useMutation({
    mutationFn: async (next: CourseRef[]) =>
      unwrap(await api.PUT('/api/employees/{userId}/courses', { params: { path: { userId: employee.userId } }, body: { courseIds: next.map((c) => c.id) } })),
    onSuccess: (r) => {
      setDraft(null)
      onSaved(r)
    },
    onError: (e) => toast.error(e.message),
  })
  if (draft === null) {
    return (
      <div className="flex flex-wrap items-center gap-1">
        {employee.courses.length ? <CourseCodes courses={employee.courses} /> : <Empty />}
        <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(employee.courses)}>
          <PencilIcon />
          Ubah mata kuliah
        </Button>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <CourseMultiPicker value={draft} onChange={setDraft} disabled={save.isPending} />
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={save.isPending} onClick={() => save.mutate(draft)}>
          Simpan
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={save.isPending} onClick={() => setDraft(null)}>
          Batal
        </Button>
      </div>
    </div>
  )
}
