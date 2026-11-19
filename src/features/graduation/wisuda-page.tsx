import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { BulkResultDialog } from '@/components/bulk-result-dialog'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTable } from '@/components/data-table'
import { SelectionBar } from '@/components/row-selection'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useRowSelection } from '@/hooks/use-row-selection'
import { api, unwrap } from '@/lib/api/client'
import { selectionAfter, summarizeBulk } from '@/lib/bulk-result'
import { fileNameOf, downloadBlob } from '@/lib/download'
import { type Candidate, CLOSED_CHIPS, type Round, actionFits, canFixAttendance, phaseLine, visibleCandidates } from '@/lib/graduation'
import { type ListSearch, useListSearch } from '@/lib/list-search'
import { WISUDA_WORD_LABELS } from '@/lib/labels'
import { namesLine, kasirText } from '@/lib/magang'
import { WISUDA_ACTION_LABELS, type WisudaAction } from '@/lib/entry-actions'
import { WISUDA_DONE } from '@/lib/student-record'
import { refreshStudentViews } from '@/lib/student-views'
import { undoToast } from '@/lib/undo-toast'
import { AttendanceFixDialog } from './attendance-fix-dialog'
import { type CandidateList, candidateColumns } from './candidate-columns'
import { CandidatePanel } from './candidate-panel'
import { ReasonDialog } from './reason-dialog'
import { RoundFormDialog } from './round-form-dialog'
import { UploadLaporanDialog } from './upload-laporan-dialog'

const route = getRouteApi('/_auth/manajemen/wisuda')

const PHASE_LABELS: Record<Round['phase'], string> = { pendaftaran_dibuka: 'Pendaftaran dibuka', pendaftaran_ditutup: 'Pendaftaran ditutup', upacara_lewat: 'Upacara sudah lewat', selesai: 'Selesai' }
// The chips of an open gelombang, in the order a student moves through them
const OPEN_CHIPS = ['belum_bayar', 'belum_lunas', 'terdaftar', 'tidak_ikut'] as const
const BULK_ORDER: WisudaAction[] = ['tandai_bayar', 'ikutkan_gelombang', 'ikutkan_wisuda', 'hapus_tanda_bayar', 'tidak_ikut', 'batal']
const EFFECT: Partial<Record<WisudaAction, string>> = {
  tandai_bayar: 'Biaya wisuda ditandai sudah dibayar. Bila biaya kuliahnya belum lunas, statusnya menjadi Biaya kuliah belum lunas.',
  hapus_tanda_bayar: 'Tanda bayar biaya wisuda dihapus.',
  ikutkan_gelombang: 'Mereka ikut gelombang ini lagi.',
  ikutkan_wisuda: 'Mereka masuk gelombang seperti Lulus yang baru.',
}
const REASON_TEXT = {
  tidak_ikut: (who: string) => `${who} tidak ikut gelombang ini dan menunggu gelombang berikutnya. Alasannya tersimpan di catatan.`,
  batal: (who: string) => `${who} tidak akan ikut wisuda. Bila hanya salah unggah laporan, pakai Urungkan unggah laporan.`,
}

// dropped: how many of the ticked rows the action does not fit, left out of `rows`
// fromTicks: run from the ticked rows (the bulk bar), not from one row's button or the panel, whatever else is ticked
type Asking = { action: WisudaAction; rows: Candidate[]; step: 'reason' | 'confirm'; dropped: number; fromTicks: boolean }
type Search = ListSearch & { round?: string; word?: string }

// Staf Akademik's Wisuda page: each student's word and what is missing, acted on one at a time (the panel) or ticked in bulk.
// The panel and the bulk bar never show together.
export function WisudaPage() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const qc = useQueryClient()
  const list = useListSearch<Search>(search, (fn) => navigate({ search: fn as never, replace: true }), 'nim')
  const [form, setForm] = useState<{ round?: Round } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [asking, setAsking] = useState<Asking | null>(null)
  const [result, setResult] = useState<{ summary: ReturnType<typeof summarizeBulk>; ids: string[] } | null>(null)
  const [openId, setOpenId] = useState<string>()
  const [fixing, setFixing] = useState<Candidate | null>(null)

  const rounds = useQuery({ queryKey: ['graduation', 'rounds'], queryFn: async () => unwrap(await api.GET('/api/graduation-rounds')) })
  const all = rounds.data?.rounds ?? []
  const open = all.find((r) => !r.closedAt)
  const history = all.filter((r) => r.closedAt).sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
  // No ?round= opens the open gelombang; with none open, the waiting list (under the "Buka gelombang baru" banner)
  const asked = search.round
  const current = all.find((r) => r.id === asked) ?? (asked === 'menunggu' || asked === 'batal' || !rounds.data ? undefined : open)
  const view = asked === 'menunggu' || asked === 'batal' ? asked : (current?.id ?? (rounds.data ? 'menunggu' : ''))
  const kind: CandidateList = view === 'menunggu' ? 'menunggu' : view === 'batal' ? 'batal' : current?.closedAt ? 'closed' : 'open'

  const candidates = useQuery({
    queryKey: ['graduation', 'candidates', view],
    enabled: !!view,
    queryFn: async (): Promise<Candidate[]> =>
      view === 'menunggu'
        ? unwrap(await api.GET('/api/graduation-candidates/waiting'))
        : view === 'batal'
          ? unwrap(await api.GET('/api/graduation-candidates/batal'))
          : unwrap(await api.GET('/api/graduation-rounds/{id}/candidates', { params: { path: { id: view } } })),
  })
  const batal = useQuery({ queryKey: ['graduation', 'candidates', 'batal'], queryFn: async () => unwrap(await api.GET('/api/graduation-candidates/batal')) })
  const chipped = kind === 'open' || kind === 'closed'
  const rows = visibleCandidates(candidates.data ?? [], { q: search.q, word: chipped ? search.word : undefined, closed: kind === 'closed', sort: search.sort, dir: search.dir })
  const selection = useRowSelection(`${view}|${search.q ?? ''}|${search.word ?? ''}`, rows, (c) => c.id, rows.length)
  const ticked = rows.filter((c) => selection.ids.has(c.id))
  const panelRow = selection.count === 0 && kind !== 'closed' ? rows.find((c) => c.id === openId) : undefined

  const refresh = () => refreshStudentViews(qc)
  const act = useMutation({
    mutationFn: async ({ action, rows: picked, reason }: { action: WisudaAction; rows: Candidate[]; reason?: string; ticked: boolean }) => {
      const ids = picked.map((c) => c.id)
      return unwrap(await api.POST('/api/graduation-candidates/actions', { body: action === 'tidak_ikut' || action === 'batal' ? { action, ids, reason: reason ?? '' } : { action, ids } }))
    },
    onSuccess: (r, { action, rows: picked, ticked: fromTicks }) => {
      // Returned below, so the action stays pending until the list has refetched and a late second click can't repeat it
      const refreshed = refresh()
      setAsking(null)
      const bulk = picked.length > 1
      if (r.changed > 0)
        undoToast(WISUDA_DONE[action](bulk ? `${r.changed} mahasiswa` : picked[0].name), async () => {
          const undone = unwrap(await api.POST('/api/graduation-candidates/undo', { body: { auditIds: r.undo } }))
          refresh()
          // The API's words as they are: a skip may carry no NIM or name when the record is gone
          if (undone.skipped.length) throw new Error(undone.skipped.map((s) => s.message).join(' '))
        })
      if (r.skipped.length) {
        if (bulk) setResult({ summary: summarizeBulk(r), ids: selectionAfter(r) })
        else toast.error(r.skipped[0].message)
      }
      // Run from ticked rows (even when only one fit), the ticks become exactly the skipped ones; from the panel there are none
      if (fromTicks) selection.pick(selectionAfter(r))
      return refreshed
    },
    onError: (e) => {
      setAsking(null)
      toast.error(e.message)
    },
  })
  // One rule says who an action fits; the bulk button's number, the confirm and the result all count those students
  const request = (action: WisudaAction, picked: Candidate[], fromTicks = false) => {
    const fit = picked.filter((c) => actionFits(action, c))
    // A second click while the first is still on its way (a row button or the panel has no disabled state of its own)
    if (fit.length === 0 || act.isPending) return
    const dropped = picked.length - fit.length
    if (action === 'tidak_ikut' || action === 'batal') setAsking({ action, rows: fit, step: 'reason', dropped, fromTicks })
    // Rows left out are named in the confirm, so a single fit with others ticked asks too
    else if (fit.length > 1 || dropped > 0) setAsking({ action, rows: fit, step: 'confirm', dropped, fromTicks })
    else act.mutate({ action, rows: fit, ticked: fromTicks })
  }

  const exportWord = chipped && search.word && (kind === 'open' ? (OPEN_CHIPS as readonly string[]).includes(search.word) : CLOSED_CHIPS.some((c) => c.word === search.word)) ? search.word : undefined
  const download = useMutation({
    mutationFn: async () => {
      const { data, error, response } =
        kind === 'menunggu'
          ? await api.GET('/api/graduation-candidates/waiting/export', { parseAs: 'blob' })
          : await api.GET('/api/graduation-rounds/{id}/export', { params: { path: { id: view }, query: { word: exportWord, search: search.q } }, parseAs: 'blob' })
      // The export documents no error body type, so the error is narrowed to the standard shape unwrap reads.
      const blob = unwrap<Blob>({ data, error: error as Parameters<typeof unwrap>[0]['error'], response })
      return { blob, name: fileNameOf(response, 'wisuda.xlsx') }
    },
    onSuccess: ({ blob, name }) => downloadBlob(blob, name),
    onError: (e) => toast.error(e.message),
  })

  const go = (round: string | undefined) => {
    setOpenId(undefined)
    list.set({ round, word: undefined })
  }
  // Koreksi kehadiran is allowed only until a later gelombang has closed, so only the newest closed one offers it
  const latestClosed = !!current?.closedAt && current.id === history[0]?.id
  const waitingCount = rounds.data?.waiting ?? 0
  const batalCount = batal.data?.length ?? 0
  const title = kind === 'menunggu' ? 'Menunggu gelombang berikutnya' : kind === 'batal' ? 'Batal wisuda' : (current?.name ?? 'Pilih gelombang')
  const filtering = list.text !== '' || !!search.word

  const chips = (r: Round) => {
    const items = kind === 'closed' ? CLOSED_CHIPS.map((c) => ({ word: c.word as string, label: c.label, n: r.counts[c.word] })) : OPEN_CHIPS.map((w) => ({ word: w as string, label: WISUDA_WORD_LABELS[w], n: r.counts[w] }))
    const total = items.reduce((n, c) => n + c.n, 0)
    return (
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter status">
        <Button size="sm" variant={search.word ? 'outline' : 'secondary'} aria-pressed={!search.word} onClick={() => list.set({ word: undefined })}>
          Semua <span className="tabular-nums opacity-70">{total}</span>
        </Button>
        {items.map((c) => (
          <Button key={c.word} size="sm" variant={search.word === c.word ? 'secondary' : 'outline'} aria-pressed={search.word === c.word} onClick={() => list.set({ word: search.word === c.word ? undefined : c.word })}>
            {c.label} <span className="tabular-nums opacity-70">{c.n}</span>
          </Button>
        ))}
      </div>
    )
  }

  const names = asking?.rows.map((c) => c.name) ?? []
  const label = asking ? WISUDA_ACTION_LABELS[asking.action] : ''
  const notFit = asking?.dropped ? ` ${asking.dropped} tidak cocok untuk tindakan ini.` : ''
  const who = asking ? (asking.rows.length === 1 ? asking.rows[0].name : `${asking.rows.length} mahasiswa`) : ''
  const confirmLabel = asking && asking.rows.length > 1 ? `${label} untuk ${asking.rows.length} mahasiswa` : label

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h1 className="text-xl font-semibold">Wisuda</h1>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="max-w-full">
                <span className="truncate">{title}</span>
                <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-96 overflow-y-auto">
              {open ? <DropdownMenuItem onSelect={() => go(undefined)}>{open.name}</DropdownMenuItem> : <DropdownMenuItem onSelect={() => setForm({})}>Buka gelombang baru</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Riwayat</DropdownMenuLabel>
              {history.length === 0 && <DropdownMenuItem disabled>Belum ada gelombang yang ditutup</DropdownMenuItem>}
              {history.map((r) => (
                <DropdownMenuItem key={r.id} onSelect={() => go(r.id)}>
                  {r.name}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => go('menunggu')}>Menunggu gelombang berikutnya ({waitingCount})</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => go('batal')}>Batal wisuda ({batalCount})</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button onClick={() => setUploading(true)}>Unggah laporan akhir</Button>
        </div>
      </div>

      {rounds.isError && <p className="text-sm text-destructive">Gagal memuat gelombang.</p>}

      {current ? (
        <section className="flex flex-col gap-2 rounded-lg border p-4" aria-label={current.name}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="font-semibold">{current.name}</h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{PHASE_LABELS[current.phase]}</span>
          </div>
          <p className="text-sm wrap-break-word">{phaseLine(current).text}</p>
          <div className="flex flex-wrap items-center gap-2">
            {phaseLine(current).action === 'tutup' && (
              <Button asChild>
                <Link to="/manajemen/wisuda/$roundId/tutup" params={{ roundId: current.id }}>
                  Catat kehadiran dan tutup
                </Link>
              </Button>
            )}
            <Button variant="outline" onClick={() => setForm({ round: current })}>
              Ubah gelombang
            </Button>
            <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
              Unduh Excel
            </Button>
            {!current.closedAt && <span className="text-xs text-muted-foreground sm:ml-auto">{kasirText(current.kasirSyncedAt) || 'Data kasir belum pernah dibaca'}</span>}
          </div>
        </section>
      ) : (
        rounds.data &&
        !open &&
        kind !== 'closed' && (
          <section className="flex flex-col items-start gap-2 rounded-lg border p-4">
            <p className="font-medium">Belum ada gelombang yang dibuka</p>
            <p className="text-sm text-muted-foreground">Mahasiswa yang Lulus menunggu di daftar di bawah. Saat gelombang dibuka, semuanya ikut.</p>
            <Button onClick={() => setForm({})}>Buka gelombang baru</Button>
          </section>
        )
      )}

      {(kind === 'menunggu' || kind === 'batal') && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="link" size="sm" className="px-0" onClick={() => go(undefined)}>
            ‹ Kembali ke gelombang
          </Button>
          {kind === 'menunggu' && (
            <Button variant="outline" size="sm" disabled={download.isPending} onClick={() => download.mutate()}>
              Unduh Excel
            </Button>
          )}
        </div>
      )}

      {current && chips(current)}
      {kind === 'closed' && !latestClosed && <p className="text-sm text-muted-foreground">Gelombang berikutnya sudah ditutup, jadi Koreksi kehadiran tidak bisa lagi dipakai di sini.</p>}
      <Input className="max-w-xs" aria-label="Cari nama atau NIM" placeholder="Cari nama atau NIM" value={list.text} onChange={(e) => list.setText(e.target.value)} />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="relative flex min-w-0 flex-1 flex-col">
          {candidates.isError && !candidates.data ? (
            <p className="text-sm text-destructive">Gagal memuat mahasiswa.</p>
          ) : candidates.isLoading || rounds.isLoading ? (
            <p className="text-sm text-muted-foreground">Memuat...</p>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-md border py-10 text-sm text-muted-foreground">
              <p>{filtering ? 'Tidak ada mahasiswa yang cocok' : kind === 'menunggu' ? 'Tidak ada mahasiswa yang menunggu' : kind === 'batal' ? 'Tidak ada yang Batal wisuda' : 'Belum ada mahasiswa di gelombang ini'}</p>
              {filtering && (
                <Button
                  variant="outline"
                  onClick={() => {
                    list.setText('')
                    list.set({ q: undefined, word: undefined })
                  }}
                >
                  Hapus semua filter dan pencarian
                </Button>
              )}
            </div>
          ) : (
            <DataTable
              rows={rows}
              rowKey={(c) => c.id}
              columns={candidateColumns(kind, (c) => request('ikutkan_wisuda', [c]), setFixing, (c) => latestClosed && canFixAttendance(c))}
              sort={list.sort}
              dir={list.dir}
              onSort={list.sortBy}
              onOpen={(c) => setOpenId(c.id)}
              openId={panelRow?.id}
              selection={kind === 'closed' ? undefined : { ids: selection.ids, locked: selection.all, label: (c) => c.name, onToggle: selection.toggle, onTogglePage: selection.togglePage }}
            />
          )}
          <SelectionBar selection={selection} total={rows.length}>
            {BULK_ORDER.map((a) => {
              const n = ticked.filter((c) => actionFits(a, c)).length
              return (
                n > 0 && (
                  <Button key={a} size="sm" disabled={act.isPending} onClick={() => request(a, ticked, true)}>
                    {WISUDA_ACTION_LABELS[a]} ({n})
                  </Button>
                )
              )
            })}
          </SelectionBar>
        </div>
        {panelRow && <CandidatePanel c={panelRow} pending={act.isPending} onAct={(a, c) => request(a, [c])} onClose={() => setOpenId(undefined)} />}
      </div>

      {kind !== 'menunggu' && kind !== 'batal' && (
        <p className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <button type="button" className="hover:underline" onClick={() => go('menunggu')}>
            Menunggu gelombang berikutnya ({waitingCount}) ›
          </button>
          <button type="button" className="hover:underline" onClick={() => go('batal')}>
            Batal wisuda ({batalCount}) ›
          </button>
        </p>
      )}

      {asking?.step === 'reason' && (
        <ReasonDialog
          title={label}
          description={REASON_TEXT[asking.action as 'tidak_ikut' | 'batal'](asking.rows.length === 1 ? who : `${who} (${namesLine(names)})`) + notFit}
          confirmLabel={confirmLabel}
          pending={act.isPending}
          onSubmit={(reason) => act.mutate({ action: asking.action, rows: asking.rows, reason, ticked: asking.fromTicks })}
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.step === 'confirm' && (
        <ConfirmDialog
          title={label}
          description={`${asking.rows.length} mahasiswa: ${namesLine(names)}. ${EFFECT[asking.action] ?? ''}${notFit}`}
          confirmLabel={confirmLabel}
          pending={act.isPending}
          onConfirm={() => act.mutate({ action: asking.action, rows: asking.rows, ticked: asking.fromTicks })}
          onClose={() => setAsking(null)}
        />
      )}
      {result && (
        <BulkResultDialog
          heading="Hasil"
          summary={result.summary}
          onClose={() => setResult(null)}
          onPickSkipped={() => selection.pick(result.ids)}
        />
      )}
      {fixing && current && <AttendanceFixDialog c={fixing} roundId={current.id} onClose={() => setFixing(null)} />}
      {form && <RoundFormDialog round={form.round} waiting={waitingCount} onClose={() => setForm(null)} onSaved={(r) => go(r.closedAt ? r.id : undefined)} onDeleted={() => go(undefined)} />}
      {uploading && <UploadLaporanDialog onClose={() => setUploading(false)} onUploaded={refresh} />}
    </div>
  )
}
