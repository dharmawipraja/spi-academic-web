import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Pager } from '@/components/pager'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatWita } from '@/lib/format'
import { AUDIT_ACTION_LABELS } from './audit-labels'

type Entry = components['schemas']['AuditLogEntry']
const label = (action: string) => AUDIT_ACTION_LABELS[action] ?? action

export function AuditPage() {
  const [action, setAction] = useState<string | undefined>()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Entry | null>(null)

  const params = { page, pageSize: 20, action, from: from || undefined, to: to || undefined }
  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs', params],
    queryFn: async () => unwrap(await api.GET('/api/audit-logs', { params: { query: params } })),
    placeholderData: keepPreviousData,
  })

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Log Audit</h1>
      <div className="flex flex-wrap items-end gap-2">
        <Field className="w-56">
          <FieldLabel>Aksi</FieldLabel>
          <Select
            value={action ?? 'all'}
            onValueChange={(v) => {
              setAction(v === 'all' ? undefined : v)
              setPage(1)
            }}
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
          <Input id="from" type="date" value={from} onChange={(e) => (setFrom(e.target.value), setPage(1))} />
        </Field>
        <Field className="w-44">
          <FieldLabel htmlFor="to">Sampai</FieldLabel>
          <Input id="to" type="date" value={to} onChange={(e) => (setTo(e.target.value), setPage(1))} />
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
            {data?.items.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  Tidak ada log.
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
