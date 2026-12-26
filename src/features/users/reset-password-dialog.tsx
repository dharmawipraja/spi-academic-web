import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { resetEmailChoice } from '@/lib/user-form'
import type { UserSummary } from './user-form-dialog'

// Reset Kata Sandi for a pegawai: the new password shows once on screen, and goes to their email when ticked
export function ResetPasswordDialog({ user, onClose, onReset }: { user: UserSummary; onClose: () => void; onReset: (r: components['schemas']['PasswordReset']) => void }) {
  const qc = useQueryClient()
  const { possible, ticked, hint } = resetEmailChoice(user)
  const [sendEmail, setSendEmail] = useState(ticked)
  const reset = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/users/{id}/reset-password', { params: { path: { id: user.id } }, body: { sendEmail } })),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['users'] })
      onReset(r)
    },
    onError: (e) => {
      onClose()
      toast.error(e.message)
    },
  })
  return (
    <ConfirmDialog
      title="Reset kata sandi?"
      description={`Kata sandi ${user.name} akan diganti dengan kata sandi sementara, dan semua sesi masuknya berakhir.`}
      confirmLabel="Reset"
      pending={reset.isPending}
      onConfirm={() => reset.mutate()}
      onClose={onClose}
    >
      <Field orientation="horizontal">
        <Checkbox id="reset-send-email" checked={sendEmail} disabled={!possible || reset.isPending} onCheckedChange={(c) => setSendEmail(c === true)} />
        <FieldContent>
          <FieldLabel htmlFor="reset-send-email" className="font-normal">
            <span className="min-w-0 wrap-anywhere">Kirim kata sandi sementara ke {user.email ?? 'email pengguna'}</span>
          </FieldLabel>
          {hint && <FieldDescription>{hint}</FieldDescription>}
        </FieldContent>
      </Field>
    </ConfirmDialog>
  )
}
