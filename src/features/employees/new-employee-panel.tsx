import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldLabel } from '@/components/ui/field'
import { RoleChecklist } from '@/features/users/user-form-dialog'
import { useReportDirty } from '@/hooks/use-report-dirty'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { NEW_EMPLOYEE, type NewEmployeeValues, newEmployeeBody, newEmployeeSchema, takenField } from '@/lib/employee-form'
import { EMPLOYEE_ROLES } from '@/lib/roles'
import { CourseMultiPicker } from './course-multi-picker'
import { EmployeeForm } from './employee-form'
import { EmployeeSheet } from './employee-sheet'

export type Created = components['schemas']['EmployeeCreated']

// Tambah pegawai, for Admin Sistem
export function NewEmployeePanel({ dirty, onDirtyChange, onClose, onCreated }: { dirty: boolean; onDirtyChange: (dirty: boolean) => void; onClose: () => void; onCreated: (r: Created) => void }) {
  const qc = useQueryClient()
  const form = useForm<NewEmployeeValues>({ resolver: zodResolver(newEmployeeSchema), defaultValues: NEW_EMPLOYEE })
  const { control } = form
  const roles = useWatch({ control, name: 'roles' })
  useReportDirty(form.formState.isDirty, onDirtyChange)
  const save = useMutation({
    mutationFn: async (v: NewEmployeeValues) => unwrap(await api.POST('/api/employees', { body: newEmployeeBody(v) })),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['employees'] })
      onCreated(r)
    },
    onError: (e) => {
      const field = takenField(e)
      if (field) form.setError(field, { message: e.message })
      else toast.error(e.message)
    },
  })
  return (
    <EmployeeSheet title="Tambah Pegawai" dirty={dirty} onClose={onClose}>
      <EmployeeForm
        form={form}
        saving={save.isPending}
        onSubmit={(v) => save.mutate(v)}
        onCancel={onClose}
        work={
          <>
            <Controller name="roles" control={control} render={({ field, fieldState }) => <RoleChecklist value={field.value} onChange={field.onChange} error={fieldState.error} options={EMPLOYEE_ROLES} />} />
            {roles.includes('dosen') && (
              <Controller
                name="courses"
                control={control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="courses">Mata kuliah yang diajar (opsional)</FieldLabel>
                    <CourseMultiPicker id="courses" value={field.value} onChange={field.onChange} />
                  </Field>
                )}
              />
            )}
          </>
        }
        contact={
          <Controller
            name="sendEmail"
            control={control}
            render={({ field }) => (
              <Field orientation="horizontal">
                <Checkbox id="sendEmail" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />
                <FieldLabel htmlFor="sendEmail" className="font-normal">
                  Kirim kata sandi sementara ke email ini
                </FieldLabel>
              </Field>
            )}
          />
        }
      />
    </EmployeeSheet>
  )
}
