import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { DataTable, OpenButton } from '@/components/data-table'
import { Pager } from '@/components/pager'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatWita } from '@/lib/format'
import { useListSearch } from '@/hooks/use-list-search'
import { auditPeople, isBlank } from '@/lib/audit-details'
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

      {selected && <EntryDialog entry={selected} names={data?.names ?? {}} onClose={() => setSelected(null)} />}
    </div>
  )
}

function EntryDialog({ entry, names, onClose }: { entry: Entry; names: Record<string, string>; onClose: () => void }) {
  const { people, rest } = auditPeople(entry.after, names)
  const about = entry.entityId ? names[entry.entityId] : undefined
  // A nilai or absensi save keeps the old value beside the new one, per mahasiswa, so an empty Sebelum says nothing there
  const parts = [['Sebelum', entry.before], ['Sesudah', rest]].filter(([, v]) => !(people.length && isBlank(v))) as [string, unknown][]
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{label(entry.action)}</DialogTitle>
          <DialogDescription>
            {about && <span className="block text-foreground">{about}</span>}
            {formatWita(entry.createdAt)} · {entry.actor?.name ?? 'Sistem'}
          </DialogDescription>
        </DialogHeader>
        {people.length > 0 && (
          <div>
            <h3 className="mb-1 text-sm font-medium">{people.length} mahasiswa diubah</h3>
            <ul className="max-h-96 divide-y overflow-auto rounded-md border text-sm">
              {people.map((p) => (
                <li key={p.id} className="flex flex-col gap-x-4 gap-y-1 p-2 sm:flex-row">
                  <span className="wrap-break-word sm:w-1/2">{p.who}</span>
                  <span className="flex flex-col tabular-nums">{p.lines.map((l) => <span key={l}>{l}</span>)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {parts.map(([title, v]) => (
          <div key={title}>
            <h3 className="mb-1 text-sm font-medium">{title}</h3>
            {isBlank(v) ? (
              <p className="text-sm text-muted-foreground">Tidak ada data yang dicatat.</p>
            ) : (
              <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs wrap-break-word whitespace-pre-wrap">{JSON.stringify(v, null, 2)}</pre>
            )}
          </div>
        ))}
      </DialogContent>
    </Dialog>
  )
}
