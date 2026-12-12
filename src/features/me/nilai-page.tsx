import { LEVEL_LABELS } from '@/lib/labels'
import { repeatedIds, scoreText, studentFinal } from '@/lib/nilai'
import { useMyNilai } from './use-my'

/**
 * Nilai saya (SAK-6): the student's own nilai, as the staff student page's Nilai section shows them, newest semester first.
 * Only finals, as the API sends them (never recomputed here): "belum lengkap" until complete, a 0 as tidak lulus in words; a
 * replaced attempt muted and marked. A student with two programs sees which each row is of.
 */
export function NilaiSayaPage() {
  const { data, isLoading } = useMyNilai()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat nilai.</p>
  const marks = repeatedIds(data.terms)
  const levels = new Set([...data.terms.flatMap((t) => t.courses.map((c) => c.level)), ...data.exams.map((e) => e.level), ...data.prior.map((p) => p.level)])
  const empty = !data.terms.length && !data.prior.length && !data.exams.length
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Nilai</h1>
      {empty && <p className="text-muted-foreground">Belum ada nilai</p>}
      {data.terms.toReversed().map((t) => (
        <section key={t.termId} className="flex flex-col gap-1">
          <h2 className="text-sm text-muted-foreground">
            {t.name} · semester ke-{t.semester}
          </h2>
          <ul className="divide-y rounded-md border text-sm">
            {t.courses.map((c) => {
              const mark = marks.get(c.enrollmentId)
              const f = studentFinal(c.final)
              return (
                <li key={c.enrollmentId} className={`flex items-baseline justify-between gap-3 px-3 py-2 ${mark ? 'text-muted-foreground' : ''}`}>
                  <span className="min-w-0 wrap-break-word">
                    {c.code} {c.name}
                    <span className="block text-muted-foreground">{c.sks} SKS</span>
                    {levels.size > 1 && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs">{LEVEL_LABELS[c.level]}</span>}
                    {mark && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs">{mark}</span>}
                  </span>
                  <span className={`shrink-0 tabular-nums ${mark ? 'line-through' : c.final === null ? 'text-muted-foreground' : f.failed ? 'font-medium text-destructive' : 'font-medium'}`}>{f.text}</span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {data.prior.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-sm text-muted-foreground">Sebelum sistem</h2>
          <ul className="divide-y rounded-md border text-sm">
            {data.prior.map((p) => (
              <li key={p.id} className={`flex items-baseline justify-between gap-3 px-3 py-2 ${p.used ? '' : 'text-muted-foreground'}`}>
                <span className="min-w-0 wrap-break-word">
                  {p.code} {p.name}
                  <span className="block text-muted-foreground">
                    {p.sks} SKS · semester ke-{p.semester}
                  </span>
                  {levels.size > 1 && <span className="rounded-full border px-1.5 py-0.5 text-xs">{LEVEL_LABELS[p.level]}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  {/* The transkrip prints another nilai of this mata kuliah, as on the staff card */}
                  {!p.used && <span className="rounded-full border px-1.5 py-0.5 text-xs">tidak di transkrip</span>}
                  <span className={p.used ? 'font-medium' : 'line-through'}>{scoreText(p.score)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.exams.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-sm text-muted-foreground">{data.exams.some((e) => e.tugasAkhir) ? 'Magang dan tugas akhir' : 'Magang'}</h2>
          <ul className="divide-y rounded-md border text-sm">
            {data.exams.flatMap((e) => {
              const of = levels.size > 1 ? ` (${LEVEL_LABELS[e.level]})` : ''
              return [
                e.ujianLaporan && { key: `${e.level}-ul`, label: `Ujian laporan magang${of}`, final: e.ujianLaporan.final },
                e.tugasAkhir && { key: `${e.level}-ta`, label: `Tugas akhir${of}`, final: e.tugasAkhir.final },
              ].filter((x) => !!x).map((x) => {
                const f = studentFinal(x.final)
                return (
                  <li key={x.key} className="flex items-baseline justify-between gap-3 px-3 py-2">
                    <span className="min-w-0 wrap-break-word">{x.label}</span>
                    <span className={`shrink-0 tabular-nums ${x.final === null ? 'text-muted-foreground' : f.failed ? 'font-medium text-destructive' : 'font-medium'}`}>{f.text}</span>
                  </li>
                )
              })
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
