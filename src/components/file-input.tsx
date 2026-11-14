import { useRef } from 'react'
import { Button } from '@/components/ui/button'

// A file picker in Bahasa Indonesia: the browser's own input says "Choose File · No file chosen" in its language.
// `id` is the button's, so a FieldLabel's htmlFor names it and a click on the label presses it (not while disabled);
// `label` names it where there is no visible label.
// The picked file is copied at once and the input emptied: picking the same file again after editing it then registers,
// and what is sent is what was picked (Chrome refuses to send a file that changed on disk after it was picked).
export function FileInput({ id, accept, file, onChange, disabled, label }: { id: string; accept?: string; file: File | null; onChange: (file: File | null) => void; disabled?: boolean; label?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="flex min-w-0 items-center gap-3">
      <input
        ref={ref}
        type="file"
        accept={accept}
        hidden
        disabled={disabled}
        onChange={async (e) => {
          const picked = e.target.files?.[0]
          e.target.value = ''
          try {
            onChange(picked ? new File([await picked.arrayBuffer()], picked.name, { type: picked.type }) : null)
          } catch {
            onChange(null)
          }
        }}
      />
      <Button id={id} type="button" variant="outline" size="sm" disabled={disabled} onClick={() => ref.current?.click()} aria-label={label} aria-describedby={`${id}-name`}>
        Pilih file
      </Button>
      <span id={`${id}-name`} className="min-w-0 truncate text-sm text-muted-foreground">
        {file ? file.name : 'Belum ada file dipilih'}
      </span>
    </div>
  )
}
