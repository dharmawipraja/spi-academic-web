import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouteContext, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { refreshMe } from '@/lib/auth'
import { roleOptions, type Role } from '@/lib/roles'
import { RoleChecklist, type UserSummary } from './user-form-dialog'

export function RolesDialog({ user, onClose }: { user: UserSummary; onClose: () => void }) {
  const qc = useQueryClient()
  const router = useRouter()
  const { me } = useRouteContext({ from: '/_auth' })
  const [roles, setRoles] = useState<string[]>(user.roles)
  const save = useMutation({
    mutationFn: async () =>
      unwrap(await api.PUT('/api/users/{id}/roles', { params: { path: { id: user.id } }, body: { roles: roles as Role[] } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      if (user.id === me.id) void refreshMe(router)
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const empty = roles.length === 0

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Atur Peran: {user.name}</DialogTitle>
        </DialogHeader>
        <FieldGroup>
          <RoleChecklist value={roles} onChange={setRoles} error={empty ? { message: 'Pilih minimal satu peran' } : undefined} options={roleOptions(user.roles)} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" disabled={save.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button disabled={empty || save.isPending} onClick={() => save.mutate()}>
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
