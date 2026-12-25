import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { components } from '@/lib/api/schema'
import type { EntryAction } from '@/lib/entry-actions'
import { FIX_ANCHORS, type FixOption, type FixTarget, fixOptions } from '@/lib/fix-options'
import { useCanChange } from '@/hooks/use-can-change'

type Student = components['schemas']['StudentSummary']
type History = components['schemas']['StudentHistory']

// Each fix's button names what it opens, as the same button elsewhere on the page does
const BUTTON: Record<Exclude<FixTarget, 'undo_lulus'>, string> = {
  status: 'Ubah status perkuliahan',
  cancel_continue: 'Urungkan lanjut program…',
  edit_program: 'Ubah program',
  edit_data: 'Ubah data diri',
  magang: 'Ke kotak Magang',
  riwayat_status: 'Ke Riwayat status',
  wisuda: 'Buka halaman Wisuda',
}

/**
 * Perbaiki kesalahan: every kind of mistake on this program, whether it can be fixed now and how, or why not. Folded by
 * default; staff open it when something is wrong and don't have to know which Urungkan or Perbaiki it is.
 */
export function FixPanel({ student, history, locked, onAction, onEdit }: { student: Student; history: History; locked: boolean; onAction: (a: EntryAction) => void; onEdit: (card: 'program' | 'dataDiri') => void }) {
  const [open, setOpen] = useState(false)
  const canEdit = useCanChange()
  const options = fixOptions(student, history)
  const go = (f: FixOption) => {
    if (f.target === 'status' || f.target === 'undo_lulus' || f.target === 'cancel_continue') return onAction(f.target)
    if (f.target === 'edit_program') return onEdit('program')
    if (f.target === 'edit_data') return onEdit('dataDiri')
    if (f.target === 'magang' || f.target === 'riwayat_status') document.getElementById(FIX_ANCHORS[f.target])?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  // Perbaiki kesalahan is Staf Akademik's: Pimpinan only reads
  if (!canEdit) return null
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="perbaiki-kesalahan">
      <button type="button" className="flex items-center justify-between gap-2 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          <h2 id="perbaiki-kesalahan" className="font-medium">Perbaiki kesalahan</h2>
          <span className="text-sm text-muted-foreground">Ada data yang salah? Pilih yang salah untuk melihat cara memperbaikinya.</span>
        </span>
        <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <ul className="flex flex-col divide-y text-sm">
          {options.map((f) => (
            <li key={f.key} className="flex flex-col gap-1 py-2">
              <span className="font-medium">{f.problem}</span>
              <span className={f.ok ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400'}>{f.how}</span>
              {f.target === 'wisuda' ? (
                <Link to="/manajemen/wisuda" className="self-start text-sm underline underline-offset-4">Buka halaman Wisuda</Link>
              ) : f.target && (f.ok || f.target === 'edit_program') ? (
                <Button variant="outline" size="sm" className="self-start" disabled={locked} onClick={() => go(f)}>
                  {f.target === 'undo_lulus' ? f.button : BUTTON[f.target]}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
