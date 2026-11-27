import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { ChevronDownIcon } from 'lucide-react'
import { Fragment, useState } from 'react'
import { toast } from 'sonner'
import { BackArrow } from '@/components/back-arrow'
import { DataTable } from '@/components/data-table'
import { SelectionBar } from '@/components/row-selection'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useRowSelection } from '@/hooks/use-row-selection'
import { api, unwrap } from '@/lib/api/client'
import { fileNameOf, downloadBlob } from '@/lib/download'
import { type Candidate, CLOSED_CHIPS, type Round, actionFits, canFixAttendance, phaseLine, visibleCandidates } from '@/lib/graduation'
import { type ListSearch, useListSearch } from '@/lib/list-search'
import { WISUDA_WORDS, WISUDA_WORD_HELP, WISUDA_WORD_LABELS } from '@/lib/labels'
import { kasirText } from '@/lib/magang'
import { WISUDA_ACTION_LABELS, type WisudaAction } from '@/lib/entry-actions'
import { refreshStudentViews } from '@/lib/student-views'
import { AttendanceFixDialog } from './attendance-fix-dialog'
import { type CandidateList, candidateColumns } from './candidate-columns'
import { CandidatePanel } from './candidate-panel'
import { RoundFormDialog } from './round-form-dialog'
import { UploadLaporanDialog } from './upload-laporan-dialog'
import { useWisudaActions } from './use-wisuda-actions'

const route = getRouteApi('/_auth/manajemen/wisuda')

const PHASE_LABELS: Record<Round['phase'], string> = { pendaftaran_dibuka: 'Pendaftaran dibuka', pendaftaran_ditutup: 'Pendaftaran ditutup', upacara_lewat: 'Upacara sudah lewat', selesai: 'Selesai' }
// The chips of an open gelombang, in the order a student moves through them
const OPEN_CHIPS = ['belum_bayar', 'belum_lunas', 'terdaftar', 'tidak_ikut'] as const
const BULK_ORDER: WisudaAction[] = ['tandai_bayar', 'ikutkan_gelombang', 'ikutkan_wisuda', 'hapus_tanda_bayar', 'tidak_ikut', 'batal']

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
  const [openId, setOpenId] = useState<string>()
  const [fixing, setFixing] = useState<Candidate | null>(null)

  const rounds = useQuery({ queryKey: ['graduation', 'rounds'], queryFn: async () => unwrap(await api.GET('/api/graduation-rounds')) })
  const all = rounds.data?.rounds ?? []
  const open = all.find((r) => !r.closedAt)
  const history = all.filter((r) => r.closedAt).sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
  // No ?round= opens the open gelombang; with none open, the waiting list (under the "Buka gelombang wisuda baru" banner)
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
  const wisuda = useWisudaActions(selection.pick)
  // One rule says who an action fits; the bulk button's number, the confirm and the result all count those students.
  // fromTicks: run from the bulk bar, not one row's button or the panel, whatever else is ticked.
  const request = (action: WisudaAction, picked: Candidate[], fromTicks = false) => {
    const fit = picked.filter((c) => actionFits(action, c))
    wisuda.ask(action, fit, { dropped: picked.length - fit.length, fromTicks })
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
  const title = kind === 'menunggu' ? 'Menunggu gelombang wisuda berikutnya' : kind === 'batal' ? 'Batal wisuda' : (current?.name ?? 'Pilih gelombang wisuda')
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
              {open ? <DropdownMenuItem onSelect={() => go(undefined)}>{open.name}</DropdownMenuItem> : <DropdownMenuItem onSelect={() => setForm({})}>Buka gelombang wisuda baru</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Riwayat</DropdownMenuLabel>
              {history.length === 0 && <DropdownMenuItem disabled>Belum ada gelombang yang ditutup</DropdownMenuItem>}
              {history.map((r) => (
                <DropdownMenuItem key={r.id} onSelect={() => go(r.id)}>
                  {r.name}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => go('menunggu')}>Menunggu gelombang wisuda berikutnya ({waitingCount})</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => go('batal')}>Batal wisuda ({batalCount})</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button onClick={() => setUploading(true)}>Unggah laporan akhir</Button>
        </div>
      </div>
      {/* The seven words, so staff can read a row without the panduan */}
      <details className="rounded-md border px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium">Arti status wisuda</summary>
        <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr]">
          {WISUDA_WORDS.map((w) => (
            <Fragment key={w}>
              <dt className="font-medium">{WISUDA_WORD_LABELS[w]}</dt>
              <dd className="text-muted-foreground">{WISUDA_WORD_HELP[w]}</dd>
            </Fragment>
          ))}
        </dl>
      </details>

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
            <Button onClick={() => setForm({})}>Buka gelombang wisuda baru</Button>
          </section>
        )
      )}

      {(kind === 'menunggu' || kind === 'batal') && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="link" size="sm" className="px-0" onClick={() => go(undefined)}>
            <BackArrow />
            Kembali ke gelombang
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
                  <Button key={a} size="sm" disabled={wisuda.pending} onClick={() => request(a, ticked, true)}>
                    {WISUDA_ACTION_LABELS[a]} ({n})
                  </Button>
                )
              )
            })}
          </SelectionBar>
        </div>
        {panelRow && <CandidatePanel c={panelRow} pending={wisuda.pending} onAct={(a, c) => request(a, [c])} onClose={() => setOpenId(undefined)} />}
      </div>

      {kind !== 'menunggu' && kind !== 'batal' && (
        <p className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <button type="button" className="hover:underline" onClick={() => go('menunggu')}>
            Menunggu gelombang wisuda berikutnya ({waitingCount}) ›
          </button>
          <button type="button" className="hover:underline" onClick={() => go('batal')}>
            Batal wisuda ({batalCount}) ›
          </button>
        </p>
      )}

      {wisuda.dialogs}
      {fixing && current && <AttendanceFixDialog c={fixing} roundId={current.id} onClose={() => setFixing(null)} />}
      {form && <RoundFormDialog round={form.round} waiting={waitingCount} onClose={() => setForm(null)} onSaved={(r) => go(r.closedAt ? r.id : undefined)} onDeleted={() => go(undefined)} />}
      {uploading && <UploadLaporanDialog onClose={() => setUploading(false)} onUploaded={refresh} />}
    </div>
  )
}
