import type { ReactNode } from 'react'
import { type FieldValues, FormProvider, type SubmitHandler, type UseFormReturn } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { FieldGroup, FieldLegend, FieldSeparator, FieldSet } from '@/components/ui/field'
import { SheetFooter } from '@/components/ui/sheet'
import { TextField } from '@/features/students/student-fields'

// The fields Tambah and Ubah share, in the detail's sections; `work` and `contact` are what each adds under Pekerjaan and Kontak
export function EmployeeForm<T extends FieldValues>({ form, saving, emailHint, work, contact, onSubmit, onCancel }: {
  form: UseFormReturn<T>
  saving: boolean
  emailHint?: string
  work: ReactNode
  contact?: ReactNode
  onSubmit: SubmitHandler<T>
  onCancel: () => void
}) {
  return (
    <FormProvider {...form}>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <FieldGroup className="flex-1 overflow-y-auto p-4">
          <FieldSet>
            <FieldLegend>Identitas</FieldLegend>
            <FieldGroup>
              <TextField name="name" label="Nama" />
              <TextField name="employeeNumber" label="NIP (opsional)" mono />
            </FieldGroup>
          </FieldSet>
          <FieldSeparator />
          <FieldSet>
            <FieldLegend>Pekerjaan</FieldLegend>
            <FieldGroup>
              <TextField name="position" label="Jabatan (opsional)" />
              {work}
            </FieldGroup>
          </FieldSet>
          <FieldSeparator />
          <FieldSet>
            <FieldLegend>Kontak</FieldLegend>
            <FieldGroup>
              <TextField name="email" label="Email" hint={emailHint} />
              <TextField name="phone" label="No HP (opsional)" />
              {contact}
            </FieldGroup>
          </FieldSet>
        </FieldGroup>
        <SheetFooter className="flex-row justify-end border-t">
          <Button type="button" variant="outline" onClick={onCancel}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            Simpan
          </Button>
        </SheetFooter>
      </form>
    </FormProvider>
  )
}
