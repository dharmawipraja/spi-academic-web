import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, ApiError, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { loadError } from '@/lib/query-state'
import { refreshStudentViews } from '@/lib/student-views'
import { useExcelDownload } from '@/hooks/use-excel-download'
import { boxState, changedRows, COMPONENT_LABELS, finalText, rowMark, typeInto, visibleComponents, type Component, type TypedScores } from '@/lib/nilai'
import { NilaiImportDialog } from './nilai-import-dialog'

type Sheet = components['schemas']['NilaiSheet']
type Row = Sheet['rows'][number]
// Only the cells that were typed in: enrollmentId -> component -> text, with the saved value when typing began
type Drafts = TypedScores

/** Nilai per kelas kuliah: one number box per weighted component, saved only by "Simpan nilai" (grades are an audited record). */
// reader: Pimpinan, who reads the sheet and gets no template (the API allows it only to those who fill it)
export function NilaiSheet({ offeringId, reader = false }: { offeringId: string; reader?: boolean }) {
  const qc = useQueryClient()
  const key = ['class-offerings', offeringId, 'nilai']
  const { data, error } = useQuery({
    queryKey: key,
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}/nilai', { params: { path: { id: offeringId } } })),
  })
  const [drafts, setDrafts] = useState<Drafts>({})
  const [importing, setImporting] = useState(false)
  const [discarding, setDiscarding] = useState(false)

  const save = useMutation({
    mutationFn: async (rows: ReturnType<typeof changedRows>['rows']) =>
      unwrap(await api.PUT('/api/class-offerings/{id}/nilai', { params: { path: { id: offeringId } }, body: { rows } })),
    onSuccess: (sheet) => {
      qc.setQueryData(key, sheet)
      // A student's syarat lulus, the Nilai filter and the dashboard count read nilai mata kuliah too
      refreshStudentViews(qc)
      qc.invalidateQueries({ queryKey: ['my-teaching'] })
      setDrafts({})
      toast.success('Nilai disimpan')
    },
    onError: (e) => {
      toast.error(e.message)
      // Someone else saved a cell of this row meanwhile: its draft goes so their value shows, the other rows' stay; then reload
      if (e instanceof ApiError && e.code === 'NILAI_BERUBAH') {
        const refused = (e.details as { enrollmentId?: string } | undefined)?.enrollmentId
        if (refused) setDrafts((d) => {
          const next = { ...d }
          delete next[refused]
          return next
        })
        qc.invalidateQueries({ queryKey: key })
      }
    },
  })
  // The API's own message on a refusal, like every other download
  const template = useExcelDownload('nilai.xlsx', () => api.GET('/api/class-offerings/{id}/nilai/template', { params: { path: { id: offeringId } }, parseAs: 'blob' }))

  const failed = loadError({ data, error })
  if (failed) return <p className="text-sm text-destructive">{failed.message}</p>
  if (!data) return null
  const cols = visibleComponents(data.weights)
  const editable = data.editable

  // The state of one box, for its dot and red border; the rows to send come from changedRows
  const state = (r: Row, c: Component) => boxState(r.scores[c] ?? null, drafts[r.enrollmentId]?.[c])
  const { rows: changes, invalid } = changedRows(data.rows, drafts, data.weights)
  const cells = changes.reduce((n, r) => n + Object.keys(r.scores).length, 0)
  // Typed but not saved, an entry that can't be saved as it stands included
  const unsaved = cells + invalid > 0

  const setCell = (r: Row, c: Component, text: string) => setDrafts((d) => ({ ...d, [r.enrollmentId]: typeInto(d[r.enrollmentId] ?? {}, c, text, r.scores[c]) }))
  const box = (r: Row, c: Component) => {
    const s = state(r, c)
    return (
      <span className="relative inline-block">
        <Input
          inputMode="decimal"
          enterKeyHint="next"
          className="h-9 w-20 text-center tabular-nums"
          aria-label={`${COMPONENT_LABELS[c]} ${r.name}`}
          aria-invalid={s.bad || undefined}
          value={s.value}
          disabled={!editable || save.isPending || r.locked}
          onChange={(e) => setCell(r, c, e.target.value)}
          onKeyDown={(e) => {
            // Enter moves to the next box, as the keypad's Next key does on a phone
            if (e.key !== 'Enter') return
            e.preventDefault()
            const all = Array.from(e.currentTarget.form!.querySelectorAll<HTMLInputElement>('input:not(:disabled)')).filter((el) => el.offsetParent !== null)
            all[all.indexOf(e.currentTarget) + 1]?.focus()
          }}
        />
        {s.changed && <span aria-hidden className="absolute -top-1 -right-1 size-2 rounded-full bg-amber-500" />}
      </span>
    )
  }
  // A Lulus student's nilai can't change (the API refuses the save), so their boxes are off and say why
  const leftBadge = (r: Row) => {
    const mark = rowMark(r, 'berhenti ikut')
    return (
      <>
        {mark && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">{mark.text}</span>}
        {editable && r.locked && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">sudah Lulus, nilai terkunci</span>}
      </>
    )
  }
  const muted = (r: Row) => !!rowMark(r, '')?.left

  return (
    <section id="nilai" className="flex flex-col gap-2">
      <UnsavedChangesGuard when={unsaved} saving={save.isPending} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">Nilai</h2>
        <div className="flex gap-2">
          {!reader && (
            <Button variant="outline" size="sm" disabled={template.isPending} onClick={() => template.mutate()}>
              Unduh template
            </Button>
          )}
          {editable && (
            <Button variant="outline" size="sm" disabled={unsaved} title={unsaved ? 'Simpan atau buang perubahan dulu' : undefined} onClick={() => setImporting(true)}>
              Unggah nilai
            </Button>
          )}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Bobot: {cols.map((c) => `${COMPONENT_LABELS[c]} ${data.weights[c]}%`).join(', ')}. Nilai akhir dihitung dari bobot, dan baru muncul bila semua komponen terisi.
      </p>
      {!editable && data.readOnlyReason && (
        <p role="status" className="rounded-md border bg-muted/50 p-3 text-sm">
          {data.readOnlyReason}
        </p>
      )}
      {data.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada mahasiswa di kelas kuliah ini.</p>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (cells > 0 && !invalid) save.mutate(changes)
          }}
        >
          {/* md and up: a table that scrolls sideways inside its card, never the page */}
          <div className="hidden overflow-x-auto rounded-md border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th scope="col" className="sticky left-0 bg-muted p-2">Mahasiswa</th>
                  {cols.map((c) => (
                    <th key={c} scope="col" className="p-2 text-center">{COMPONENT_LABELS[c]}</th>
                  ))}
                  <th scope="col" className="sticky right-0 bg-muted p-2 text-center">Nilai akhir</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.enrollmentId} className={`border-t ${muted(r) ? 'text-muted-foreground' : ''}`}>
                    <th scope="row" className="sticky left-0 bg-background p-2 text-left font-normal">
                      {r.name} <span className="font-mono text-xs text-muted-foreground">{r.nim}</span>
                      {leftBadge(r)}
                    </th>
                    {cols.map((c) => (
                      <td key={c} className="p-2 text-center">{box(r, c)}</td>
                    ))}
                    <td className="sticky right-0 bg-background p-2 text-center tabular-nums">{finalText(r.final)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Phones: one card per student, labelled boxes in two columns */}
          <ul className="flex flex-col gap-2 md:hidden">
            {data.rows.map((r) => (
              <li key={r.enrollmentId} className={`rounded-md border p-3 ${muted(r) ? 'bg-muted/40 text-muted-foreground' : ''}`}>
                <p className="wrap-break-word font-medium">
                  {r.name} <span className="font-mono text-xs text-muted-foreground">{r.nim}</span>
                  {leftBadge(r)}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {cols.map((c) => (
                    <label key={c} className="flex flex-col gap-1 text-sm">
                      {COMPONENT_LABELS[c]}
                      {box(r, c)}
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-sm">
                  Nilai akhir: <span className="tabular-nums">{finalText(r.final)}</span>
                </p>
              </li>
            ))}
          </ul>
          {editable && (
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t bg-background py-2">
              <span role="status" className="text-sm text-muted-foreground">
                {invalid > 0 ? `${invalid} isian tidak valid (0 sampai 100, paling banyak 2 desimal)` : cells > 0 ? `${cells} nilai berubah` : 'Belum ada perubahan'}
              </span>
              <div className="flex gap-2">
                {unsaved && (
                  <Button type="button" variant="outline" disabled={save.isPending} onClick={() => setDiscarding(true)}>
                    Buang
                  </Button>
                )}
                <Button type="submit" disabled={cells === 0 || invalid > 0 || save.isPending}>
                  {save.isPending ? 'Menyimpan…' : 'Simpan nilai'}
                </Button>
              </div>
            </div>
          )}
        </form>
      )}
      {/* Buang sits beside Simpan nilai: a whole class's typing goes only after a confirm (SAK-31) */}
      {discarding && (
        <ConfirmDialog
          title={`Buang ${cells + invalid} nilai yang belum disimpan?`}
          description="Nilai yang sudah diketik di halaman ini hilang. Nilai yang sudah disimpan tetap."
          confirmLabel="Buang"
          onConfirm={() => {
            setDrafts({})
            setDiscarding(false)
          }}
          onClose={() => setDiscarding(false)}
        />
      )}
      {importing && <NilaiImportDialog offeringId={offeringId} onImported={() => {
          // The file's values are saved now: a box typed back to its start would hide them (SAK-50)
          setDrafts({})
          refreshStudentViews(qc)
          qc.invalidateQueries({ queryKey: ['my-teaching'] })
        }} onClose={() => setImporting(false)} />}
    </section>
  )
}
