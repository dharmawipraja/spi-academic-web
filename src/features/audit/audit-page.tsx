import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { DataTable, OpenButton } from '@/components/data-table'
import { Pager } from '@/components/pager'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatWita } from '@/lib/format'
import { useListSearch } from '@/hooks/use-list-search'
import { AUDIT_ACTION_LABELS } from '@/lib/audit-labels'

type Entry = components['schemas']['AuditLogEntry']
const label = (action: string) => AUDIT_ACTION_LABELS[action] ?? action
const route = getRouteApi('/_auth/manajemen/audit')

export function AuditPage() {
  // Filters, sort and page live in the URL, so a refresh or Back keeps them; with no sort the newest comes first
  const navigate = route.useNavigate()
  const search = route.useSearch()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), '')
  const { action, from = '', to = '' } = search
  const [selected, setSelected] = useState<Entry | null>(null)

  const params = { page: list.page, pageSize: 20, sort: search.sort, dir: search.dir, action, from: from || undefined, to: to || undefined }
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

      <DataTable
        rows={data?.items ?? []}
        rowKey={(e) => e.id}
        sort={search.sort}
        dir={list.dir}
        onSort={list.sortBy}
        query={query}
        empty="Tidak ada log."
        onOpen={setSelected}
        openId={selected?.id}
        columns={[
          { key: 'createdAt', label: 'Waktu', cell: (e) => formatWita(e.createdAt) },
          { key: 'actor', label: 'Pengguna', cell: (e) => e.actor?.name ?? 'Sistem' },
          { label: 'Aksi', cell: (e, open) => <OpenButton onOpen={() => open(e)}>{label(e.action)}</OpenButton> },
          { key: 'entity', label: 'Objek', cell: (e) => [e.entityType, e.entityId].filter(Boolean).join('/') },
          { label: 'IP', cell: (e) => e.ip },
        ]}
      />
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
