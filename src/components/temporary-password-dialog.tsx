import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function TemporaryPasswordDialog({ password, login, onClose }: { password: string; login?: string; onClose: () => void }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password)
      toast.success('Disalin')
    } catch {
      toast.error('Gagal menyalin. Salin secara manual.')
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Kata Sandi Sementara</DialogTitle>
          <DialogDescription>
            Kata sandi ini hanya ditampilkan sekali. Berikan kepada pengguna dan minta mereka menggantinya saat pertama masuk.
          </DialogDescription>
        </DialogHeader>
        {login && <p className="text-sm">Masuk dengan: {login}</p>}
        <code className="rounded-md bg-muted px-3 py-2 text-center font-mono text-lg select-all">{password}</code>
        <DialogFooter>
          <Button variant="outline" onClick={copy}>
            Salin
          </Button>
          <Button onClick={onClose}>Tutup</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
