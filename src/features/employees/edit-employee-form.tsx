import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { FieldDescription } from '@/components/ui/field'
import { useReportDirty } from '@/hooks/use-report-dirty'
import { api, unwrap } from '@/lib/api/client'
import { type Employee, type EmployeeEditValues, employeeEditBody, employeeEditSchema, employeeEditValues, takenField } from '@/lib/employee-form'
import { EmployeeForm } from './employee-form'

// Ubah on a record, for Admin Sistem; roles and the account status are set on the Pengguna page
export function EditEmployeeForm({ employee, onDirtyChange, onSaved, onCancel }: { employee: Employee; onDirtyChange: (dirty: boolean) => void; onSaved: (r: Employee) => void; onCancel: () => void }) {
  const form = useForm<EmployeeEditValues>({ resolver: zodResolver(employeeEditSchema(employee.email !== null)), defaultValues: employeeEditValues(employee) })
  const { setFocus } = form
  useReportDirty(form.formState.isDirty, onDirtyChange)
  // Ubah unmounted the button that had focus, so move it to the first field
  useEffect(() => setFocus('name'), [setFocus])
  const save = useMutation({
    mutationFn: async (v: EmployeeEditValues) => unwrap(await api.PATCH('/api/employees/{userId}', { params: { path: { userId: employee.userId } }, body: employeeEditBody(v) })),
    onSuccess: onSaved,
    onError: (e) => {
      const field = takenField(e)
      if (field) form.setError(field, { message: e.message })
      else toast.error(e.message)
    },
  })
  return (
    <EmployeeForm
      form={form}
      saving={save.isPending}
      onSubmit={(v) => save.mutate(v)}
      onCancel={onCancel}
      // The API ends a temporary password not yet used when the email changes (SAK-72)
      emailHint="Mengganti email akun yang belum pernah masuk membatalkan kata sandi sementaranya. Reset Kata Sandi lagi di Pengguna."
      work={<FieldDescription>Peran dan status akun diatur di menu Pengguna</FieldDescription>}
    />
  )
}
