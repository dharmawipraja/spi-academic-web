import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'

// A form dialog's Batal and Simpan; Simpan submits the form it sits in. Both are off while `saving`, as the dialog stays
// open until the answer is in; `invalid` holds only Simpan
export function SaveFooter({ onCancel, saving, invalid }: { onCancel: () => void; saving: boolean; invalid?: boolean }) {
  return (
    <DialogFooter className="mt-4">
      <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
        Batal
      </Button>
      <Button type="submit" disabled={saving || invalid}>
        Simpan
      </Button>
    </DialogFooter>
  )
}
