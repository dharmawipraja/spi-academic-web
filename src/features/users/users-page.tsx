import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Pager } from '@/components/pager'
import { TemporaryPasswordDialog } from '@/components/temporary-password-dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import { ROLE_LABELS, type Role } from '@/lib/roles'
import { RolesDialog } from './roles-dialog'
import { UserFormDialog, type UserSummary } from './user-form-dialog'

const PAGE_SIZE = 20
type Dialog = { kind: 'create' } | { kind: 'edit' | 'roles' | 'reset'; user: UserSummary }

export function UsersPage() {
  const qc = useQueryClient()
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<Role | undefined>()
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [password, setPassword] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const params = { page, pageSize: PAGE_SIZE, search: search || undefined, role }
  const { data, isLoading } = useQuery({
    queryKey: ['users', params],
    queryFn: async () => unwrap(await api.GET('/api/users', { params: { query: params } })),
    placeholderData: keepPreviousData,
  })

  const reset = useMutation({
    mutationFn: async (id: string) => unwrap(await api.POST('/api/users/{id}/reset-password', { params: { path: { id } } })),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['users'] })
      setDialog(null)
      setPassword(r.temporaryPassword)
    },
    onError: (e) => {
      setDialog(null)
      toast.error(e.message)
    },
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Pengguna</h1>
        <Button onClick={() => setDialog({ kind: 'create' })}>Tambah Pengguna</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Cari nama atau email" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <Select
          value={role ?? 'all'}
          onValueChange={(v) => {
            setRole(v === 'all' ? undefined : (v as Role))
            setPage(1)
          }}
        >
          <SelectTrigger className="w-48" aria-label="Filter peran">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua peran</SelectItem>
            {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Peran</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((u) => (
              <TableRow key={u.id}>
                <TableCell>{u.name}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <Badge key={r} variant="secondary">
                        {ROLE_LABELS[r]}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>{u.isActive ? 'Aktif' : 'Nonaktif'}</TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Aksi untuk ${u.name}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setDialog({ kind: 'edit', user: u })}>Ubah</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setDialog({ kind: 'roles', user: u })}>Atur Peran</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setDialog({ kind: 'reset', user: u })}>Reset Kata Sandi</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  Tidak ada pengguna.
                </TableCell>
              </TableRow>
            )}
            {isLoading && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  Memuat...
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}

      {dialog?.kind === 'create' && (
        <UserFormDialog
          onClose={() => setDialog(null)}
          onCreated={(p) => {
            setDialog(null)
            setPassword(p)
          }}
        />
      )}
      {dialog?.kind === 'edit' && <UserFormDialog user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'roles' && <RolesDialog user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'reset' && (
        <AlertDialog open onOpenChange={(open) => !open && setDialog(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Reset kata sandi?</AlertDialogTitle>
              <AlertDialogDescription>
                Kata sandi {dialog.user.name} akan diganti dengan kata sandi sementara, dan semua sesi masuknya berakhir.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction
                disabled={reset.isPending}
                onClick={(e) => {
                  e.preventDefault()
                  reset.mutate(dialog.user.id)
                }}
              >
                Reset
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {password && <TemporaryPasswordDialog password={password} onClose={() => setPassword(null)} />}
    </div>
  )
}
