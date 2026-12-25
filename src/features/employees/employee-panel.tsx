import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouteContext, useRouter } from '@tanstack/react-router'
import { PencilIcon } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { type DetailSection, DetailSections, Empty } from '@/components/detail-sections'
import { Button } from '@/components/ui/button'
import { SheetClose, SheetFooter } from '@/components/ui/sheet'
import { api, unwrap } from '@/lib/api/client'
import { refreshMe } from '@/lib/auth'
import type { Employee } from '@/lib/employee-form'
import { statusLocked } from '@/lib/roles'
import { CoursesEditor } from './courses-editor'
import { EditEmployeeForm } from './edit-employee-form'
import { CourseCodes, RoleBadges, StatusBadge } from './employee-badges'
import { EmployeeSheet } from './employee-sheet'

/**
 * One record, read-only first. Admin Sistem turns it into the form with Ubah; Staf Akademik sets a dosen's mata kuliah and
 * status. `dirty`: typed changes are unsaved, in the form or the mata kuliah, never both, as Ubah hides the detail.
 */
export function EmployeePanel({ employee, dirty, onDirtyChange, onClose }: { employee: Employee; dirty: boolean; onDirtyChange: (dirty: boolean) => void; onClose: () => void }) {
  const qc = useQueryClient()
  const router = useRouter()
  const { me } = useRouteContext({ from: '/_auth' })
  // The record as last saved here, so the detail doesn't wait for the list to refetch
  const [current, setCurrent] = useState(employee)
  const [editing, setEditing] = useState(false)
  const [confirmOff, setConfirmOff] = useState(false)
  const isAdmin = me.roles.includes('admin_sistem')
  const isDosen = current.roles.includes('dosen')
  const mayDosen = isAdmin || me.roles.includes('staf_akademik')

  // Any save here: the detail shows its answer, and the list and the dosen pickers refetch
  const saved = (r: Employee, message: string) => {
    qc.invalidateQueries({ queryKey: ['employees'] })
    qc.invalidateQueries({ queryKey: ['lecturers'] })
    toast.success(message)
    setCurrent(r)
  }
  const setStatus = useMutation({
    mutationFn: async (isActive: boolean) => unwrap(await api.PATCH('/api/employees/{userId}/status', { params: { path: { userId: current.userId } }, body: { isActive } })),
    onSuccess: (r) => saved(r, `${r.name} ${r.isActive ? 'diaktifkan' : 'dinonaktifkan'}`),
    onError: (e) => toast.error(e.message),
    onSettled: () => setConfirmOff(false),
  })
  // Nonaktif ends the whole login, so Staf Akademik may switch only a dosen-only account (the API says the same)
  const locked = statusLocked(current, isAdmin)
  // Admin Sistem switches any employee but themselves; Staf Akademik sees the button on dosen (greyed when locked)
  const showStatus = current.userId !== me.id && (isAdmin || (mayDosen && isDosen))

  return (
    <EmployeeSheet
      title={current.name}
      description={
        <>
          <StatusBadge active={current.isActive} />
          {current.position && <span>{current.position}</span>}
          {editing && <span className="text-xs">· Sedang diubah</span>}
        </>
      }
      dirty={dirty}
      confirming={confirmOff}
      focusPanel
      onClose={onClose}
    >
      {editing ? (
        <EditEmployeeForm
          employee={current}
          onDirtyChange={onDirtyChange}
          onSaved={(r) => {
            saved(r, `Data ${r.name} disimpan`)
            if (r.userId === me.id) void refreshMe(router)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <EmployeeDetail
            employee={current}
            courses={mayDosen && isDosen ? <CoursesEditor employee={current} onDirtyChange={onDirtyChange} onSaved={(r) => saved(r, `Mata kuliah ${r.name} disimpan`)} /> : undefined}
          />
          {showStatus && locked && <p className="px-4 pb-2 text-xs text-muted-foreground">Status akun ini diubah oleh Admin Sistem</p>}
          <SheetFooter className="flex-row flex-wrap justify-end border-t">
            {showStatus && (
              <Button
                type="button"
                variant="outline"
                className="mr-auto"
                disabled={locked || setStatus.isPending}
                onClick={() => (current.isActive ? setConfirmOff(true) : setStatus.mutate(true))}
              >
                {current.isActive ? 'Nonaktifkan' : 'Aktifkan'}
              </Button>
            )}
            <SheetClose asChild>
              <Button type="button" variant="outline">
                Tutup
              </Button>
            </SheetClose>
            {isAdmin && (
              // Ubah would drop an unsaved mata kuliah change; Simpan or Batal it first
              <Button type="button" disabled={dirty} onClick={() => setEditing(true)}>
                <PencilIcon />
                Ubah
              </Button>
            )}
          </SheetFooter>
        </div>
      )}
      {confirmOff && (
        <ConfirmDialog
          title={`Nonaktifkan ${current.name}?`}
          description={`${current.name} tidak bisa masuk lagi sampai diaktifkan kembali.`}
          confirmLabel="Nonaktifkan"
          pending={setStatus.isPending}
          onConfirm={() => setStatus.mutate(false)}
          onClose={() => setConfirmOff(false)}
        />
      )}
    </EmployeeSheet>
  )
}

// `courses` replaces the Mata kuliah value with an editor for those who may change it
function EmployeeDetail({ employee: e, courses }: { employee: Employee; courses?: ReactNode }) {
  const sections: DetailSection[] = [
    {
      title: 'Identitas',
      rows: [
        { label: 'Nama', value: e.name },
        { label: 'NIP', value: e.employeeNumber ? <span className="font-mono">{e.employeeNumber}</span> : <Empty /> },
      ],
    },
    {
      title: 'Pekerjaan',
      rows: [
        { label: 'Jabatan', value: e.position ?? <Empty /> },
        { label: 'Peran', value: <RoleBadges roles={e.roles} /> },
        ...(e.roles.includes('dosen') ? [{ label: 'Mata kuliah', value: courses ?? (e.courses.length ? <CourseCodes courses={e.courses} /> : <Empty />) }] : []),
        { label: 'Status akun', value: <StatusBadge active={e.isActive} /> },
      ],
    },
    {
      title: 'Kontak',
      rows: [
        { label: 'Email', value: e.email ?? <Empty /> },
        { label: 'No HP', value: e.phone ?? <Empty /> },
      ],
    },
  ]
  return <DetailSections sections={sections} />
}
