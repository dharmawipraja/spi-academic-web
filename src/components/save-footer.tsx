import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'

// A form dialog's Batal and Simpan; Simpan submits the form it sits in, and `disabled` holds it while saving or invalid
export function SaveFooter({ onCancel, disabled }: { onCancel: () => void; disabled?: boolean }) {
  return (
    <DialogFooter className="mt-4">
      <Button type="button" variant="outline" onClick={onCancel}>
        Batal
      </Button>
      <Button type="submit" disabled={disabled}>
        Simpan
      </Button>
    </DialogFooter>
  )
}
