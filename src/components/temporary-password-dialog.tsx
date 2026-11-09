import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { components } from '@/lib/api/schema'

type EmailStatus = components['schemas']['EmployeeCreated']['emailStatus']

// Whether the password also went to the user's inbox; a failure means the admin hands it over by hand
const EMAIL_NOTES: Record<Exclude<EmailStatus, 'not_requested'>, { text: (login?: string) => string; warn: boolean }> = {
  sent: { text: (login) => `Kata sandi ini sudah dikirim ke ${login ?? 'email pengguna'}. Bila email tidak sampai, berikan langsung.`, warn: false },
  failed: { text: () => 'Email gagal dikirim. Berikan kata sandi ini langsung kepada pengguna.', warn: true },
  not_configured: { text: () => 'Pengiriman email belum diatur di server. Berikan kata sandi ini langsung kepada pengguna.', warn: true },
}

export function TemporaryPasswordDialog({ password, login, emailStatus, onClose }: { password: string; login?: string; emailStatus?: EmailStatus; onClose: () => void }) {
  const note = emailStatus && emailStatus !== 'not_requested' ? EMAIL_NOTES[emailStatus] : null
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
        {note && (
          <p role={note.warn ? 'alert' : 'status'} className={`rounded-md px-3 py-2 text-sm ${note.warn ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : 'bg-muted'}`}>
            {note.text(login)}
          </p>
        )}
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
