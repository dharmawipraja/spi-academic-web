import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { BackArrow } from '@/components/back-arrow'
import { Button } from '@/components/ui/button'
import { formatTanggal } from '@/lib/format'
import { STEP_HELP, editable, lockedNote, setupSteps, type StepKey } from '@/lib/semester-setup'
import { DatesDialog } from './dates-dialog'
import { StartDialog } from './start-dialog'
import { useSetupData, useStudentsWithoutKelas } from './use-setup-data'

const STEP_TO = { kelas: '/manajemen/semester/$id/kelas', dosen: '/manajemen/semester/$id/dosen', jadwal: '/manajemen/semester/$id/jadwal' } as const

export function SetupPage({ id }: { id: string }) {
  const { term, terms, plan, offerings, anyActiveTerm, isLoading, error } = useSetupData(id)
  const [dialog, setDialog] = useState<'dates' | 'start' | null>(null)
  const canEdit = !!term && editable(term, terms)
  const noKelas = useStudentsWithoutKelas(canEdit && !term?.isActive)

  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (isLoading || !plan || !offerings) return <p className="text-sm text-muted-foreground">Memuat…</p>
  if (!term) return <p className="text-sm text-muted-foreground">Semester tidak ditemukan.</p>

  const steps = setupSteps({ term, plan, offerings, anyActiveTerm })
  const doneCount = steps.filter((s) => s.done).length
  const current = canEdit ? steps.find((s) => !s.done)?.key : undefined
  const running = terms?.find((t) => t.isActive)

  // The step's own button: the current one is the main action, the others are quiet
  const action = (key: StepKey, done: boolean) => {
    if (key === 'mulai') {
      if (!canEdit || done) return null
      return <Button variant={key === current ? 'default' : 'outline'} size={key === current ? 'default' : 'sm'} onClick={() => setDialog('start')}>Mulai semester</Button>
    }
    const label = key === current ? { kelas: 'Buat kelas kuliah', dosen: 'Pilih dosen', jadwal: 'Atur jadwal' }[key] : done || !canEdit ? 'Lihat' : 'Buka'
    return (
      <Button asChild variant={key === current ? 'default' : done || !canEdit ? 'link' : 'outline'} size={key === current ? 'default' : 'sm'}>
        <Link to={STEP_TO[key]} params={{ id }}>{label}</Link>
      </Button>
    )
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <Link to="/manajemen/semester" className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline">
          <BackArrow />
          Semester
        </Link>
        <h1 className="text-xl font-semibold">
          {term.closed ? `Semester ${term.name} · ditutup` : term.isActive ? `Semester ${term.name} · sedang berjalan` : canEdit ? `Siapkan Semester ${term.name}` : `Semester ${term.name}`}
        </h1>
        {/* The dates are set when the semester is made: a line to read and change, not a step */}
        <p className="text-sm text-muted-foreground">
          {term.startsOn && term.endsOn ? `${formatTanggal(term.startsOn)} – ${formatTanggal(term.endsOn)}` : 'Tanggal belum diisi'}
          {canEdit && (
            <>
              {' · '}
              <button type="button" className="text-primary underline underline-offset-4" onClick={() => setDialog('dates')}>Ubah tanggal</button>
            </>
          )}
          {!term.isActive && running && running.id !== term.id && !term.closed && !running.closed && ` · ${running.name} masih berjalan${running.endsOn ? ` sampai ${formatTanggal(running.endsOn)}` : ''}`}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {canEdit
            ? 'Ikuti langkah dari atas ke bawah. Semua tersimpan otomatis, jadi bisa ditinggal dan dilanjutkan kapan saja.'
            : lockedNote(term, terms ?? [])}
        </p>
      </div>

      {canEdit && !term.isActive && !!noKelas.data && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 p-3 text-sm">
          <span className="flex-1">{noKelas.data} mahasiswa In house belum punya kelas, jadi tidak ikut kelas kuliah. Masukkan ke kelasnya sebelum membuat kelas kuliah.</span>
          <Button asChild size="sm" variant="outline">
            <Link to="/manajemen/mahasiswa" search={{ status: ['in_house'], kelas: ['none'] }}>Lihat mahasiswanya</Link>
          </Button>
        </div>
      )}

      <div>
        <div className="text-sm text-muted-foreground">{doneCount} dari {steps.length} langkah selesai</div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount}>
          <div className="h-full bg-primary" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
        </div>
      </div>
      <ol className="divide-y rounded-lg border">
        {steps.map((s, i) => (
          <li key={s.key} className={`flex items-start gap-3 p-4 ${s.key === current ? 'bg-muted/60' : ''}`}>
            <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${s.done ? 'bg-primary/15 text-primary' : s.key === current ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              {s.done ? '✓' : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-medium">{s.title}</div>
              <div className={`text-sm ${s.key === current ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}`}>{s.summary}</div>
              {/* The step staff are on opens: what it asks and its button, as a setup guide does */}
              {s.key === current && (
                <div className="mt-2 flex flex-col items-start gap-2 rounded-md border bg-background p-3 text-sm">
                  <p className="text-muted-foreground">{STEP_HELP[s.key]}</p>
                  {action(s.key, s.done)}
                </div>
              )}
            </div>
            {s.key !== current && <div className="self-center">{action(s.key, s.done)}</div>}
          </li>
        ))}
      </ol>
      {dialog === 'dates' && <DatesDialog term={term} onClose={() => setDialog(null)} />}
      {dialog === 'start' && <StartDialog term={term} terms={terms ?? []} running={running} steps={steps} plan={plan} offerings={offerings} withoutKelas={noKelas.data ?? 0} onClose={() => setDialog(null)} />}
    </div>
  )
}
