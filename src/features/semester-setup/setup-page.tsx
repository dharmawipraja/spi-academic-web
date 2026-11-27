import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { BackArrow } from '@/components/back-arrow'
import { Button } from '@/components/ui/button'
import { formatTanggal } from '@/lib/format'
import { editable, setupSteps, type StepKey } from '@/lib/semester-setup'
import { DatesDialog } from './dates-dialog'
import { StartDialog } from './start-dialog'
import { useSetupData } from './use-setup-data'

const STEP_TO = { kelas: '/manajemen/semester/$id/kelas', mata_kuliah: '/manajemen/semester/$id/kelas', dosen: '/manajemen/semester/$id/dosen', jadwal: '/manajemen/semester/$id/jadwal' } as const

export function SetupPage({ id }: { id: string }) {
  const { term, terms, plan, offerings, anyActiveTerm, isLoading, error } = useSetupData(id)
  const [dialog, setDialog] = useState<'dates' | 'start' | null>(null)

  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (isLoading || !plan || !offerings) return <p className="text-sm text-muted-foreground">Memuat…</p>
  if (!term) return <p className="text-sm text-muted-foreground">Semester tidak ditemukan.</p>

  const steps = setupSteps({ term, plan, offerings, anyActiveTerm })
  const doneCount = steps.filter((s) => s.done).length
  const canEdit = editable(term)
  const current = canEdit ? steps.find((s) => !s.done)?.key : undefined
  const running = terms?.find((t) => t.isActive)

  const open = (key: StepKey) => (key === 'tanggal' ? setDialog('dates') : key === 'mulai' ? setDialog('start') : undefined)
  const action = (key: StepKey, done: boolean) => {
    const label = key === 'tanggal' ? 'Ubah' : 'Lihat'
    if (key === 'tanggal' || key === 'mulai') {
      // A closed semester has nothing to change, so no button at all on these two steps
      if (!canEdit || (key === 'mulai' && done)) return null
      return done ? <Button variant="link" size="sm" onClick={() => open(key)}>{label}</Button> : key === current ? <Button onClick={() => open(key)}>Lanjutkan</Button> : <Button variant="outline" size="sm" onClick={() => open(key)}>Mulai semester</Button>
    }
    return (
      <Button asChild variant={key === current ? 'default' : done || !canEdit ? 'link' : 'outline'} size={key === current ? 'default' : 'sm'}>
        <Link to={STEP_TO[key]} params={{ id }}>{key === current ? 'Lanjutkan' : done || !canEdit ? 'Lihat' : 'Buka'}</Link>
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
          {term.isActive ? `Semester ${term.name} · sedang berjalan` : term.closed ? `Semester ${term.name}` : `Siapkan Semester ${term.name}`}
        </h1>
        <p className="text-sm text-muted-foreground">
          {canEdit
            ? 'Ikuti langkah di bawah dari atas ke bawah. Semua tersimpan otomatis, jadi bisa ditinggal dan dilanjutkan kapan saja.'
            : 'Semester ini sudah lewat, jadi hanya bisa dilihat.'}
        </p>
      </div>
      <div>
        <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
          <span>{doneCount} dari 6 langkah selesai</span>
          {!term.isActive && running && running.id !== term.id && !term.closed && (
            <span>{running.name} masih berjalan{running.endsOn ? ` sampai ${formatTanggal(running.endsOn)}` : ''}</span>
          )}
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={6} aria-valuenow={doneCount}>
          <div className="h-full bg-primary" style={{ width: `${(doneCount / 6) * 100}%` }} />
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
              <div className="text-sm text-muted-foreground">
                {s.summary}
              </div>
              {s.key === 'kelas' && (
                <div className="text-sm text-muted-foreground">Mahasiswa otomatis ikut semua mata kuliah kelasnya, tidak perlu dimasukkan satu per satu.</div>
              )}
            </div>
            <div className="self-center">{action(s.key, s.done)}</div>
          </li>
        ))}
      </ol>
      {dialog === 'dates' && <DatesDialog term={term} onClose={() => setDialog(null)} />}
      {dialog === 'start' && <StartDialog term={term} running={running} steps={steps} onClose={() => setDialog(null)} />}
    </div>
  )
}
