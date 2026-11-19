import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { StateRow } from '@/components/data-table'
import { Pager } from '@/components/pager'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatWita } from '@/lib/format'
import { useListSearch } from '@/lib/list-search'
import { AUDIT_ACTION_LABELS } from './audit-labels'

type Entry = components['schemas']['AuditLogEntry']
const label = (action: string) => AUDIT_ACTION_LABELS[action] ?? action
const route = getRouteApi('/_auth/manajemen/audit')

export function AuditPage() {
  // Filters and page live in the URL, so a refresh or Back keeps them; this list has no sort
  const navigate = route.useNavigate()
  const search = route.useSearch()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), '')
  const { action, from = '', to = '' } = search
  const [selected, setSelected] = useState<Entry | null>(null)

  const params = { page: list.page, pageSize: 20, action, from: from || undefined, to: to || undefined }
  const query = useQuery({
    queryKey: ['audit-logs', params],
    queryFn: async () => unwrap(await api.GET('/api/audit-logs', { params: { query: params } })),
    placeholderData: keepPreviousData,
  })
  const { data } = query

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Log Audit</h1>
      <div className="flex flex-wrap items-end gap-2">
        <Field className="w-56">
          <FieldLabel>Aksi</FieldLabel>
          <Select
            value={action ?? 'all'}
            onValueChange={(v) => list.set({ action: v === 'all' ? undefined : v })}
          >
            <SelectTrigger aria-label="Filter aksi">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua aksi</SelectItem>
              {Object.entries(AUDIT_ACTION_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field className="w-44">
          <FieldLabel htmlFor="from">Dari</FieldLabel>
          <Input id="from" type="date" value={from} onChange={(e) => list.set({ from: e.target.value })} />
        </Field>
        <Field className="w-44">
          <FieldLabel htmlFor="to">Sampai</FieldLabel>
          <Input id="to" type="date" value={to} onChange={(e) => list.set({ to: e.target.value })} />
        </Field>
      </div>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Waktu</TableHead>
              <TableHead>Pengguna</TableHead>
              <TableHead>Aksi</TableHead>
              <TableHead>Objek</TableHead>
              <TableHead>IP</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((e) => (
              <TableRow key={e.id} className="cursor-pointer" onClick={() => setSelected(e)}>
                <TableCell className="whitespace-nowrap">{formatWita(e.createdAt)}</TableCell>
                <TableCell>{e.actor?.name ?? 'Sistem'}</TableCell>
                <TableCell>
                  {/* The row click is a mouse shortcut; this button is what keyboard and screen reader users get */}
                  <button type="button" className="text-left underline-offset-4 hover:underline" onClick={() => setSelected(e)}>
                    {label(e.action)}
                  </button>
                </TableCell>
                <TableCell>{[e.entityType, e.entityId].filter(Boolean).join('/')}</TableCell>
                <TableCell>{e.ip}</TableCell>
              </TableRow>
            ))}
            <StateRow colSpan={5} query={query} empty="Tidak ada log." />
          </TableBody>
        </Table>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}

      {selected && (
        <Dialog open onOpenChange={(open) => !open && setSelected(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{label(selected.action)}</DialogTitle>
            </DialogHeader>
            {(['before', 'after'] as const).map((k) => (
              <div key={k}>
                <h3 className="mb-1 text-sm font-medium">{k === 'before' ? 'Sebelum' : 'Sesudah'}</h3>
                <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(selected[k] ?? null, null, 2)}</pre>
              </div>
            ))}
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
