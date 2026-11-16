import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { MoreHorizontalIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { downloadBlob } from '@/lib/download'
import { formatWita, joinNames } from '@/lib/format'
import { type BulkAction, type Candidate, GRADUATION_STATUS_LABELS, type GraduationStatus, ROUND_PHASE_LABELS, type Round, STAGE_CHIP_LABELS, actionTargets, deadlineText, isPastDeadline } from '@/lib/graduation'
import type { Dir } from '@/lib/list-search'
import { type CandidateSort, type RowMenu, candidateColumns } from './candidate-columns'
import { CandidatePanel } from './candidate-panel'
import { CloseRoundDialog } from './close-round-dialog'
import { ReasonDialog } from './reason-dialog'
import { RoundFormDialog } from './round-form-dialog'
import { SetWisudaDialog } from './set-wisuda-dialog'
import { UploadLaporanDialog } from './upload-laporan-dialog'

type ActionBody = { action: 'tandai_bayar' | 'tandai_belum_bayar' | 'tetapkan_wisuda' | 'batalkan_wisuda' | 'batalkan_tidak_ikut'; ids: string[] } | { action: 'tidak_ikut'; ids: string[]; reason: string }
type Skip = 'BIAYA_KULIAH_BELUM_LUNAS' | 'BIAYA_WISUDA_BELUM' | 'TIDAK_DI_GELOMBANG_INI' | 'STATUS_TIDAK_SESUAI'
const SKIP_TEXT: Record<Skip, string> = {
  BIAYA_KULIAH_BELUM_LUNAS: 'biaya kuliah belum lunas',
  BIAYA_WISUDA_BELUM: 'biaya wisuda belum dibayar',
  TIDAK_DI_GELOMBANG_INI: 'tidak di gelombang ini',
  STATUS_TIDAK_SESUAI: 'statusnya tidak sesuai',
}
const WAITING = 'menunggu'
const route = getRouteApi('/_auth/manajemen/wisuda')
// The counted chips that filter an open or a closed round
const OPEN_CHIPS: (keyof typeof STAGE_CHIP_LABELS)[] = ['belum_bayar', 'sudah_bayar', 'wisuda', 'tidak_ikut']
const CLOSED_CHIPS: (keyof typeof STAGE_CHIP_LABELS)[] = ['sudah_diwisuda', 'tidak_ikut']
const STATUS_ORDER = Object.keys(GRADUATION_STATUS_LABELS)
// The bulk bar's undo actions, kept in its ⋯ menu: they only fix mistakes
// What each wisuda action did, for its toast
const DONE: Record<ActionBody['action'], (n: number) => string> = {
  tandai_bayar: (n) => `Biaya wisuda ${n} mahasiswa ditandai sudah dibayar`,
  tandai_belum_bayar: (n) => `Biaya wisuda ${n} mahasiswa ditandai belum dibayar`,
  tetapkan_wisuda: (n) => `${n} mahasiswa ditetapkan Wisuda`,
  batalkan_wisuda: (n) => `Wisuda ${n} mahasiswa dibatalkan`,
  tidak_ikut: (n) => `${n} mahasiswa dicatat Tidak ikut`,
  batalkan_tidak_ikut: (n) => `Tidak ikut ${n} mahasiswa dibatalkan`,
}
const UNDO: { action: 'batalkan_wisuda' | 'batalkan_tidak_ikut'; label: string }[] = [
  { action: 'batalkan_wisuda', label: 'Batalkan Wisuda' },
  { action: 'batalkan_tidak_ikut', label: 'Batalkan tidak ikut' },
]

/** Akademik → Wisuda: one tab per round, plus the students waiting for the next one */
export function WisudaPage() {
  const qc = useQueryClient()
  const rounds = useQuery({ queryKey: ['graduation', 'rounds'], queryFn: async () => unwrap(await api.GET('/api/graduation-rounds')) })
  // ?round= opens a given round (or the waiting list), e.g. from a student's panel on the Mahasiswa page
  const asked = route.useSearch().round
  const [tab, setTab] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'new-round' | 'upload' | null>(null)
  const data = rounds.data
  const open = data?.rounds.find((r) => !r.closedAt)
  const wanted = tab ?? asked
  const current = wanted && (wanted === WAITING || data?.rounds.some((r) => r.id === wanted)) ? wanted : (open?.id ?? WAITING)
  const round = data?.rounds.find((r) => r.id === current)
  const refresh = () => qc.invalidateQueries({ queryKey: ['graduation'] })
  const roundTab = (r: Round) => (
    <Button key={r.id} role="tab" aria-selected={current === r.id} variant={current === r.id ? 'default' : 'outline'} size="sm" onClick={() => setTab(r.id)}>
      {r.name} · {ROUND_PHASE_LABELS[r.phase]}
    </Button>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Wisuda</h1>
        <div className="flex flex-wrap gap-2">
          {data && !open && (
            <Button variant="outline" onClick={() => setDialog('new-round')}>
              + Gelombang baru
            </Button>
          )}
          <Button onClick={() => setDialog('upload')}>+ Unggah laporan</Button>
        </div>
      </div>
      {rounds.isError && <p className="text-sm text-destructive">Gagal memuat gelombang wisuda.</p>}
      {data && (
        <div className="flex flex-wrap gap-2" role="tablist">
          {/* The open round, then the students waiting for the next one, then closed rounds */}
          {data.rounds.filter((r) => !r.closedAt).map(roundTab)}
          <Button role="tab" aria-selected={current === WAITING} variant={current === WAITING ? 'default' : 'outline'} size="sm" onClick={() => setTab(WAITING)}>
            Menunggu gelombang berikutnya · {data.waiting}
          </Button>
          {data.rounds.filter((r) => r.closedAt).map(roundTab)}
        </div>
      )}
      {data && <RoundView key={current} round={round ?? null} waiting={data.waiting} onChanged={refresh} />}
      {dialog === 'new-round' && <RoundFormDialog onClose={() => setDialog(null)} onSaved={(r) => setTab(r.id)} />}
      {dialog === 'upload' && <UploadLaporanDialog openRoundName={open?.name ?? null} onClose={() => setDialog(null)} onUploaded={refresh} />}
    </div>
  )
}

// One round's students, or the waiting list when `round` is null. Keyed by tab, so filters and ticks start fresh.
function RoundView({ round, waiting, onChanged }: { round: Round | null; waiting: number; onChanged: () => void }) {
  const closed = !!round?.closedAt
  const late = !!round && !closed && isPastDeadline(round.paymentDeadline)
  const list = useQuery({
    queryKey: ['graduation', 'candidates', round?.id ?? WAITING],
    queryFn: async () =>
      round ? unwrap(await api.GET('/api/graduation-rounds/{id}/candidates', { params: { path: { id: round.id } } })) : unwrap(await api.GET('/api/graduation-candidates/waiting')),
  })
  const [chip, setChip] = useState<GraduationStatus | null>(null)
  const [text, setText] = useState('')
  const [sort, setSort] = useState<{ key: CandidateSort; dir: Dir }>({ key: 'nim', dir: 'asc' })
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [dialog, setDialog] = useState<{ kind: 'edit' | 'wisuda' | 'close' | 'tidak-ikut-bulk' } | { kind: 'remove' | 'tidak-ikut'; row: Candidate } | null>(null)
  // The student whose panel is open, looked up in the whole list so a chip or search change doesn't close it
  const [openId, setOpenId] = useState<string | null>(null)
  const [closeBlocked, setCloseBlocked] = useState<{ pending: string[]; unpaidTuition: string[] }>()

  const all = list.data ?? []
  const term = text.trim().toLowerCase()
  const rows = all
    .filter((c) => !chip || c.status === chip)
    .filter((c) => !term || c.name.toLowerCase().includes(term) || c.nim.toLowerCase().includes(term))
    .sort((a, b) => {
      const by = sort.key === 'status' ? STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) : a[sort.key].localeCompare(b[sort.key])
      return (sort.dir === 'asc' ? by : -by) || a.nim.localeCompare(b.nim)
    })
  // Only ticked rows still on screen count, so a chip or search change never leaves hidden rows in an action
  const ticked = rows.filter((c) => picked.has(c.id))
  const targets = (action: BulkAction) => actionTargets(rows, picked, action)
  const toggle = (id: string) => setPicked((p) => (p.delete(id) ? new Set(p) : new Set(p).add(id)))
  const clearTicks = () => setPicked(new Set())
  const opened = all.find((c) => c.id === openId)
  const menu: RowMenu | undefined = closed ? undefined : { onTidakIkut: (row) => setDialog({ kind: 'tidak-ikut', row }), onRemove: (row) => setDialog({ kind: 'remove', row }) }
  const count = (s: GraduationStatus) => all.filter((c) => c.status === s).length

  const act = useMutation({
    mutationFn: async (body: ActionBody) => unwrap(await api.POST('/api/graduation-candidates/actions', { body })),
    onSuccess: (r, body) => {
      if (r.updated) toast.success(DONE[body.action](r.updated))
      if (r.skipped.length) toast.warning(`Dilewati: ${r.skipped.map((s) => `${s.name ? `${s.name} (${s.nim})` : 'data lain'}: ${SKIP_TEXT[s.reason as Skip]}`).join('; ')}`)
      setDialog(null)
      onChanged()
    },
    onError: (e) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: async ({ row, reason }: { row: Candidate; reason: string }) => {
      unwrap(await api.POST('/api/graduation-candidates/{id}/remove', { params: { path: { id: row.id } }, body: { reason } }))
    },
    onSuccess: () => {
      toast.success('Mahasiswa dikeluarkan dari wisuda')
      setDialog(null)
      onChanged()
    },
    onError: (e) => toast.error(e.message),
  })
  const closeRound = useMutation({
    mutationFn: async (id: string) => unwrap(await api.POST('/api/graduation-rounds/{id}/close', { params: { path: { id } } })),
    onSuccess: (r) => {
      toast.success(`Gelombang ditutup: ${r.graduated} Wisuda, ${r.carried} masuk gelombang berikutnya, ${r.alumni} menjadi Alumni`)
      setDialog(null)
      onChanged()
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'ROUND_NOT_READY') setCloseBlocked(e.details as { pending: string[]; unpaidTuition: string[] })
      else toast.error(e.message)
      // The refusal means the table is out of date (a colleague changed a student, or the ceremony moved): load it again
      onChanged()
    },
  })
  const download = useMutation({
    mutationFn: async (id: string) => {
      // The download is the list as filtered: the status chip and the search box
      const query = { ...(chip ? { status: chip } : {}), ...(term ? { search: term } : {}) }
      const { data, error, response } = await api.GET('/api/graduation-rounds/{id}/export', { params: { path: { id }, query }, parseAs: 'blob' })
      return unwrap<Blob>({ data, error: error as Parameters<typeof unwrap>[0]['error'], response })
    },
    onSuccess: (blob) => downloadBlob(blob, 'daftar-wisuda.xlsx'),
    onError: (e) => toast.error(e.message),
  })

  const canTick = !closed
  // Sends only the ticked rows the action fits; a bulk action clears the ticks once done
  const runBulk = (action: Exclude<BulkAction, 'tidak_ikut'>) => act.mutate({ action, ids: targets(action).map((c) => c.id) }, { onSuccess: clearTicks })
  // A bulk button shows only when the action fits some ticked row, with how many it will change
  const bulk = (label: string, action: 'tandai_bayar' | 'tandai_belum_bayar' | 'tetapkan_wisuda', variant: 'default' | 'outline' = 'outline') => {
    const n = targets(action).length
    return (
      n > 0 && (
        <Button size="sm" variant={variant} disabled={act.isPending} onClick={() => (action === 'tetapkan_wisuda' ? setDialog({ kind: 'wisuda' }) : runBulk(action))}>
          {label} <span className="tabular-nums">({n})</span>
        </Button>
      )
    )
  }
  const undo = UNDO.filter((u) => targets(u.action).length > 0)

  return (
    <>
      {round ? (
        <div className="rounded-md border p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap gap-6 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">Batas bayar</div>
                <div className="font-medium">{deadlineText(round.paymentDeadline)}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Tanggal wisuda</div>
                <div className="font-medium">{round.ceremonyAt ? `${formatWita(round.ceremonyAt)} WITA` : 'Menyusul'}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Lokasi</div>
                <div className="font-medium">{round.location ?? 'Menyusul'}</div>
              </div>
              <div className="max-w-md">
                <div className="text-xs text-muted-foreground">Cara bayar (tampil di portal mahasiswa)</div>
                <div className="whitespace-pre-line">{round.paymentInstructions}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'edit' })}>
                Ubah
              </Button>
              <Button variant="outline" size="sm" disabled={download.isPending} onClick={() => download.mutate(round.id)}>
                Unduh Excel
              </Button>
              {!closed && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCloseBlocked(undefined)
                    setDialog({ kind: 'close' })
                  }}
                >
                  Tutup gelombang
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Mahasiswa yang laporannya diunggah setelah batas bayar, atau yang Tidak ikut gelombang sebelumnya. Mereka masuk otomatis saat gelombang baru dibuka; tanda sudah bayar tetap berlaku.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {round && (
          <>
            <Button size="sm" variant={chip === null ? 'default' : 'outline'} onClick={() => setChip(null)}>
              Semua {all.length}
            </Button>
            {(closed ? CLOSED_CHIPS : OPEN_CHIPS).map((s) => (
              <Button key={s} size="sm" variant={chip === s ? 'default' : 'outline'} onClick={() => setChip(s)}>
                {STAGE_CHIP_LABELS[s]} {count(s)}
              </Button>
            ))}
          </>
        )}
        <Input className="max-w-xs" aria-label="Cari nama atau NIM" placeholder="Cari nama atau NIM" value={text} onChange={(e) => setText(e.target.value)} />
      </div>

      <div className="relative">
        {list.isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : list.isError ? (
          <p className="text-sm text-destructive">Gagal memuat mahasiswa.</p>
        ) : rows.length === 0 ? (
          <p className="rounded-md border py-10 text-center text-sm text-muted-foreground">{all.length ? 'Tidak ada mahasiswa yang cocok' : 'Belum ada mahasiswa di sini'}</p>
        ) : (
          <DataTable
            rows={rows}
            rowKey={(c) => c.id}
            columns={candidateColumns(late, menu)}
            sort={sort.key}
            dir={sort.dir}
            onSort={(key) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }))}
            onOpen={(c) => setOpenId(c.id)}
            selection={
              canTick
                ? {
                    ids: picked,
                    locked: false,
                    label: (c) => c.name,
                    onToggle: toggle,
                    onTogglePage: (checked) => setPicked(checked ? new Set(rows.map((c) => c.id)) : new Set()),
                  }
                : undefined
            }
          />
        )}
        {ticked.length > 0 && (
          <div className="sticky bottom-4 z-20 mx-auto mt-2 flex w-fit max-w-full flex-wrap items-center gap-2 rounded-lg border bg-popover px-3 py-2 text-sm shadow-lg">
            <span className="tabular-nums">{ticked.length} dipilih</span>
            <Button size="icon" variant="ghost" className="size-7" aria-label="Hapus pilihan" title="Hapus pilihan" onClick={clearTicks}>
              <XIcon />
            </Button>
            <span className="h-5 w-px bg-border" aria-hidden />
            {bulk('Tandai sudah bayar', 'tandai_bayar')}
            {bulk('Tandai belum bayar', 'tandai_belum_bayar')}
            {bulk('Tetapkan Wisuda', 'tetapkan_wisuda', 'default')}
            {/* One reason for everyone ticked, as the wisuda design has it (§6) */}
            {targets('tidak_ikut').length > 0 && (
              <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => setDialog({ kind: 'tidak-ikut-bulk' })}>
                Tidak ikut <span className="tabular-nums">({targets('tidak_ikut').length})</span>
              </Button>
            )}
            {undo.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="icon" variant="ghost" className="size-8" aria-label="Aksi lain" disabled={act.isPending}>
                    <MoreHorizontalIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-auto">
                  {undo.map((u) => (
                    <DropdownMenuItem key={u.action} className="whitespace-nowrap" onSelect={() => runBulk(u.action)}>
                      {u.label} <span className="tabular-nums">({targets(u.action).length})</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}
      </div>

      {dialog?.kind === 'edit' && round && <RoundFormDialog round={round} waiting={waiting} onClose={() => setDialog(null)} onSaved={() => onChanged()} />}
      {dialog?.kind === 'wisuda' && (
        <SetWisudaDialog rows={targets('tetapkan_wisuda')} pending={act.isPending} onClose={() => setDialog(null)} onConfirm={() => runBulk('tetapkan_wisuda')} />
      )}
      {dialog?.kind === 'tidak-ikut' && (
        <ReasonDialog
          title={`${dialog.row.name} tidak ikut ${round?.name ?? ''}?`}
          description={`Alasannya dicatat untuk ${dialog.row.name} (${dialog.row.nim}) dan tampil di portalnya. Ia otomatis ikut gelombang berikutnya setelah gelombang ini ditutup.`}
          pending={act.isPending}
          onClose={() => setDialog(null)}
          onSubmit={(reason) => act.mutate({ action: 'tidak_ikut', ids: [dialog.row.id], reason })}
        />
      )}
      {dialog?.kind === 'tidak-ikut-bulk' && (
        <ReasonDialog
          title={`${targets('tidak_ikut').length} mahasiswa tidak ikut ${round?.name ?? ''}?`}
          description={`Alasan yang sama dicatat untuk ${joinNames(targets('tidak_ikut').map((c) => c.name))} dan tampil di portal mereka. Mereka otomatis ikut gelombang berikutnya setelah gelombang ini ditutup.`}
          pending={act.isPending}
          onClose={() => setDialog(null)}
          onSubmit={(reason) => act.mutate({ action: 'tidak_ikut', ids: targets('tidak_ikut').map((c) => c.id), reason }, { onSuccess: clearTicks })}
        />
      )}
      {dialog?.kind === 'remove' && (
        <ReasonDialog
          title={`Keluarkan ${dialog.row.name} dari wisuda?`}
          description={`Ia tidak akan ikut wisuda, misalnya karena sudah keluar dari SPI, dan tidak ikut gelombang berikutnya. Bila salah klik, "Batalkan keluar wisuda" di halaman mahasiswanya mengembalikannya ke tempat semula; mengunggah laporannya lagi juga mengembalikannya. Laporan yang terunggah untuk mahasiswa yang salah dibatalkan dengan "Batalkan lulus" di data mahasiswa itu di halaman Mahasiswa.${dialog.row.feePaidAt ? ' Biaya wisudanya sudah ditandai dibayar: tanda itu tetap tersimpan dan berlaku lagi bila ia kembali ikut wisuda.' : ''}`}
          pending={remove.isPending}
          onClose={() => setDialog(null)}
          onSubmit={(reason) => remove.mutate({ row: dialog.row, reason })}
        />
      )}
      {opened && (
        // Keyed by row: the old panel unmounts before its click-outside close can undo the new row's open
        <CandidatePanel
          key={opened.id}
          candidate={opened}
          roundName={round?.name ?? null}
          late={late}
          actions={menu && { onTidakIkut: () => menu.onTidakIkut(opened), onRemove: () => menu.onRemove(opened) }}
          onClose={() => setOpenId(null)}
        />
      )}
      {dialog?.kind === 'close' && round && (
        <CloseRoundDialog round={round} rows={all} blocked={closeBlocked} pending={closeRound.isPending} onClose={() => setDialog(null)} onConfirm={() => closeRound.mutate(round.id)} />
      )}
    </>
  )
}
