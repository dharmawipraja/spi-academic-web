import { Link } from '@tanstack/react-router'
import { Fragment, useState } from 'react'
import { BackArrow } from '@/components/back-arrow'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useClashClass } from '@/features/offerings/use-term-offerings'
import type { components } from '@/lib/api/schema'
import { DAY_LABELS, JAM_ISTIRAHAT, JAM_KULIAH, blocksOverlapped, cellKey, clashLine, findClashes, gridCells, isBlockSlot, jam, jamBlock, jamRange, slotClashes } from '@/lib/schedule'
import { editable, lockedNote } from '@/lib/semester-setup'
import { groupBy } from '@/lib/group-by'
import { BlockPanel, type PanelTarget } from './block-panel'
import { useSetupData } from './use-setup-data'

type Offering = components['schemas']['ClassOffering']
type Placed = { item: Offering; index: number }

const DAYS = [1, 2, 3, 4, 5, 6]
const WARN = 'text-amber-700 dark:text-amber-400'
const CARD = 'rounded-md border p-1.5 text-left text-xs'
const CARD_OK = 'border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100'
const CARD_CLASH = 'border-orange-400 bg-orange-50 text-orange-900 dark:border-orange-700 dark:bg-orange-950/40 dark:text-orange-100'
const CLICK = 'cursor-pointer hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

const dosenOf = (o: Offering) => (o.lecturers.length ? o.lecturers.map((l) => l.name).join(', ') : 'Belum ada dosen')

export function JadwalStep({ id, kelas, onKelas }: { id: string; kelas?: string; onKelas: (kelas: string) => void }) {
  const { term, terms, plan, offerings, isLoading, error } = useSetupData(id)
  const [target, setTarget] = useState<PanelTarget | null>(null)
  const toClash = useClashClass(id)

  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (isLoading || !plan || !offerings) return <p className="text-sm text-muted-foreground">Memuat…</p>
  if (!term) return <p className="text-sm text-muted-foreground">Semester tidak ditemukan.</p>

  const canEdit = editable(term, terms)
  const live = offerings.filter((o) => !o.cancelled)
  const groups = groupBy(live, (o) => o.cohort.id)
  // Kelas in the plan's order; a kelas missing from the plan goes last
  const rank = (cohortId: string) => {
    const i = plan.findIndex((r) => r.cohort.id === cohortId)
    return i === -1 ? plan.length : i
  }
  const tabs = [...groups].sort(([a], [b]) => rank(a) - rank(b)).map(([cohortId, rows]) => ({ id: cohortId, name: rows[0].cohort.name, rows, belum: rows.filter((o) => o.slots.length === 0).length }))
  const at = Math.max(0, tabs.findIndex((t) => t.id === kelas))
  const current = tabs[at]
  // Over every live class of the term, so a dosen or room taken by another kelas shows too
  const clashes = findClashes(live.map(toClash))

  const header = (
    <div>
      <Link to="/manajemen/semester/$id" params={{ id }} className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline">
        <BackArrow />
        Siapkan Semester {term.name}
      </Link>
      <h1 className="text-xl font-semibold">Atur jadwal &amp; ruang</h1>
      <p className="text-sm text-muted-foreground">
        {canEdit
          ? 'Klik kotak kosong, lalu pilih kelas kuliah dan ruangnya. Kalau dosen atau ruang sudah dipakai di jam itu, akan muncul tanda oranye.'
          : lockedNote(term, terms ?? [])}
      </p>
    </div>
  )
  const back = (
    <Button asChild variant="outline">
      <Link to="/manajemen/semester/$id" params={{ id }}>
        <BackArrow />
        Kembali ke daftar langkah
      </Link>
    </Button>
  )
  if (!current)
    return (
      <div className="flex flex-col gap-6">
        {header}
        <p className="text-sm text-muted-foreground">Belum ada kelas kuliah.</p>
        <div>{back}</div>
      </div>
    )

  const { cells, outside } = gridCells(current.rows)
  const unscheduled = current.rows.filter((o) => o.slots.length === 0)
  const nextTab = tabs[at + 1]

  // One class's slot as a card. In a box after the first of its slot it says "lanjutan"; with no box it sits under the
  // grid, on its own day. gridCells places only slots the class has, so a missing one has nothing to show.
  const card = (p: Placed, key: number, box?: { day: number; block: number }) => {
    const s = p.item.slots[p.index]
    if (!s) return null
    const { day, block } = box ?? { day: s.day, block: null }
    const own = slotClashes(clashes, p.item.id, s)
    const blocks = blocksOverlapped(s)
    const first = block === null || blocks[0] === block
    const where = block === null ? `${DAY_LABELS[s.day]} ${jamRange(s.startsAt, s.endsAt)}` : `${DAY_LABELS[day]} ${jamRange(jamBlock(block).startsAt, jamBlock(block).endsAt)}`
    const body = (
      <>
        <span className={block === null ? 'block font-medium' : 'sr-only'}>{block === null ? where : `${where}, `}</span>
        <b className="block font-semibold">
          {own.length > 0 && '⚠ '}
          {p.item.course.code} {p.item.course.name}
        </b>
        {/* A slot at its own times says them in every box it overlaps */}
        {block !== null && !isBlockSlot(s) && (
          <span className="block font-medium">
            {jamRange(s.startsAt, s.endsAt)}
          </span>
        )}
        {first ? (
          <>
            <span className="block">{dosenOf(p.item)}</span>
            <span className="block">{s.room ?? 'Tanpa ruang'}</span>
            {/* One short line on the card; the full reason is in the tooltip and in the panel */}
            {own.length > 0 && <span className="mt-1 block">Bentrok: {own.map((c) => `${c.kind} ${c.who}`).join(', ')}</span>}
          </>
        ) : (
          <span className="block opacity-70">(lanjutan){own.length > 0 && ', bentrok'}</span>
        )}
      </>
    )
    const cls = `${CARD} ${own.length ? CARD_CLASH : CARD_OK}`
    const why = own.length ? own.map((c) => `Bentrok: ${clashLine(c)}`).join('\n') : undefined
    // Same element type and key as the empty box, so focus stays on the box after it fills or empties
    return canEdit ? (
      <button key={key} type="button" title={why} className={`${cls} ${CLICK}`} onClick={() => setTarget({ day, block, offeringId: p.item.id, index: p.index })}>
        {body}
      </button>
    ) : (
      <div key={key} title={why} className={cls}>
        {body}
      </div>
    )
  }

  const row = (block: number) => (
    <>
      <div className="pt-1.5 text-xs text-muted-foreground">
        {jam(jamBlock(block).startsAt)}
        <br />
        {jam(jamBlock(block).endsAt)}
      </div>
      {DAYS.map((day) => {
        const here = cells.get(cellKey(day, block)) ?? []
        const label = `${DAY_LABELS[day]} ${jamRange(jamBlock(block).startsAt, jamBlock(block).endsAt)}, kosong`
        return (
          <div key={day} className="flex min-h-16 flex-col gap-1">
            {/* Always an array, so the empty box and the card that replaces it share key 0 and one DOM node */}
            {here.length > 0
              ? here.map((p, i) => card(p, i, { day, block }))
              : [
                  canEdit ? (
                    <button key={0} type="button" aria-label={label} className={`flex flex-1 items-center justify-center rounded-md border border-dashed text-muted-foreground ${CLICK}`} onClick={() => setTarget({ day, block })}>
                      +
                    </button>
                  ) : (
                    <div key={0} role="img" aria-label={label} className="flex-1 rounded-md border border-dashed" />
                  ),
                ]}
          </div>
        )
      })}
    </>
  )

  return (
    <div className="flex flex-col gap-6">
      {header}

      {/* A picker, not tabs: a term can have a couple of dozen kelas */}
      <Field className="sm:max-w-sm">
        <FieldLabel htmlFor="jadwal-kelas">Kelas</FieldLabel>
        <Select value={current.id} onValueChange={onKelas}>
          <SelectTrigger id="jadwal-kelas" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {tabs.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
                {t.belum === 0 ? <span className="text-green-700 dark:text-green-400">✓</span> : <span className={WARN}>· {t.belum} belum</span>}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <section className="flex flex-col gap-2 lg:w-56 lg:shrink-0">
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Belum ada jadwal ({unscheduled.length})</h2>
          {unscheduled.length === 0 && <p className="text-sm text-muted-foreground">Semua kelas kuliah di kelas ini sudah ada jadwal.</p>}
          <ul className="flex flex-col gap-2">
            {unscheduled.map((o) => (
              <li key={o.id} className="rounded-md border border-dashed bg-muted/30 p-2 text-xs">
                <b className="block text-sm font-semibold">
                  {o.course.code} {o.course.name}
                </b>
                {o.course.sks} SKS · {dosenOf(o)}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Sudah dijadwalkan: {current.rows.length - unscheduled.length} dari {current.rows.length}
          </p>
        </section>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {/* On a narrow screen the grid scrolls inside this box, not the page */}
          <div className="overflow-x-auto">
            <div className="grid min-w-[48rem] grid-cols-[4rem_repeat(6,minmax(0,1fr))] gap-1">
              <div />
              {DAYS.map((d) => (
                <div key={d} className="py-1 text-center text-xs font-medium text-muted-foreground">
                  {DAY_LABELS[d]}
                </div>
              ))}
              {JAM_KULIAH.map((b, i) => (
                <Fragment key={b.startsAt}>
                  {row(i)}
                  {JAM_ISTIRAHAT.filter((r) => r.startsAt === b.endsAt).map((r) => (
                    <div key={r.startsAt} className="col-span-full rounded bg-muted/50 py-0.5 text-center text-xs text-muted-foreground">
                      {r.name} {jamRange(r.startsAt, r.endsAt)}
                    </div>
                  ))}
                </Fragment>
              ))}
            </div>
          </div>

          {outside.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-medium">Di luar jam kuliah</h2>
              <ul className="flex flex-col gap-1">
                {outside.map((p) => (
                  <li key={`${p.item.id}-${p.index}`} className="flex flex-col">
                    {card(p, 0)}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-2">
        {back}
        {nextTab ? (
          <Button onClick={() => onKelas(nextTab.id)}>Kelas berikutnya: {nextTab.name}</Button>
        ) : (
          <Button asChild>
            <Link to="/manajemen/semester/$id" params={{ id }}>
              Lanjut: Mulai semester
            </Link>
          </Button>
        )}
      </div>

      {target && canEdit && <BlockPanel target={target} kelasClasses={current.rows} live={live} toClash={toClash} onClose={() => setTarget(null)} />}
    </div>
  )
}
