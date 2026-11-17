import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { SkippedStudent } from '@/lib/bulk-result'

export function BulkResultDialog({
  title,
  done,
  skipped,
  onClose,
}: {
  title: string
  done: string
  skipped: SkippedStudent[]
  onClose: () => void
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{done}</DialogDescription>
        </DialogHeader>
        <p className="text-sm font-medium">{skipped.length} dilewati:</p>
        <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">
          {skipped.map((s) => (
            <li key={s.nim}>
              {s.nim} · {s.name}: {s.why}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
