import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { BulkResultDialog } from '@/components/bulk-result-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import type { summarizeBulk } from '@/lib/bulk-result'
import { activationErrorMessage, activationSummary } from '@/lib/login-activation'
import { refreshStudentViews } from '@/lib/student-views'
import { useDebounced } from '@/hooks/use-debounced'

type Body = components['schemas']['LoginActivationBody']

// Aktifkan akun login: a temporary password, emailed to each picked student's own address. onPickSkipped: the failed and
// skipped students become the page's selection, so Kirim ulang reaches them next.
export function LoginActivationDialog({ target, onDone, onPickSkipped, onClose }: { target: Body['target']; onDone: () => void; onPickSkipped?: (ids: string[]) => void; onClose: () => void }) {
  const qc = useQueryClient()
  const [resend, setResend] = useState(false)
  const [result, setResult] = useState<ReturnType<typeof summarizeBulk> | null>(null)
  const body: Body = { target, resend }
  // Debounced by its text, as Ubah status does: the object is new on every render
  const countedText = useDebounced(JSON.stringify(body))
  const counted = useMemo(() => JSON.parse(countedText) as Body, [countedText])

  const preview = useQuery({
    queryKey: ['students-login-preview', counted],
    queryFn: async () => unwrap(await api.POST('/api/students/login-activation/preview', { body: counted })),
    gcTime: 0,
  })
  const apply = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/students/login-activation', { body })),
    onSuccess: (r) => {
      refreshStudentViews(qc)
      if (r.failed.length || r.skipped.length) {
        const { summary, pick } = activationSummary(r)
        onPickSkipped?.(pick)
        return setResult(summary)
      }
      toast.success(`${r.sent} email terkirim`)
      onDone()
    },
    onError: (e) => {
      // Some may have been sent before the answer was lost: the list shows who
      refreshStudentViews(qc)
      toast.error(activationErrorMessage(e), { duration: 15_000 })
    },
  })

  const data = preview.data
  if (result) return <BulkResultDialog heading="Aktifkan akun login" summary={result} onClose={onPickSkipped ? onClose : onDone} />
  const stale = JSON.stringify(counted) !== JSON.stringify(body)
  const blocked = !data || stale || data.sending === 0 || data.tooMany || !data.mailConfigured
  return (
    <Dialog open onOpenChange={(open) => !open && !apply.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Aktifkan akun login</DialogTitle>
          <DialogDescription>
            Setiap mahasiswa menerima kata sandi sementara di emailnya sendiri, berlaku 7 hari. Mereka masuk dengan NIM atau email itu, lalu membuat kata sandi sendiri.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <Field orientation="horizontal">
            <Checkbox id="login-resend" checked={resend} onCheckedChange={(c) => setResend(c === true)} />
            <FieldLabel htmlFor="login-resend" className="font-normal">
              Kirim ulang ke yang belum masuk (kata sandi lamanya tidak berlaku lagi). Untuk satu mahasiswa yang dipilih sendirian, juga bila ia lupa kata sandinya.
            </FieldLabel>
          </Field>
          {!data && !preview.isError && <p className="text-sm text-muted-foreground">Memuat...</p>}
          {preview.isError && <p className="text-sm text-destructive">Gagal memuat pratinjau.</p>}
          {data && (
            <>
              <p className="text-sm">{data.sending} mahasiswa akan menerima email</p>
              {data.skipped.length > 0 && (
                <div className="text-sm">
                  <p>{data.skipped.length} mahasiswa dilewati:</p>
                  <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-muted-foreground">
                    {data.skipped.map((s) => (
                      <li key={s.id} className="wrap-break-word">
                        {s.nim} · {s.name}: {s.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.tooMany && (
                <p role="alert" className="text-sm text-destructive">
                  Paling banyak {data.limit} mahasiswa sekali kirim. Pilih lebih sedikit, misalnya per kelas.
                </p>
              )}
              {!data.mailConfigured && (
                <p role="alert" className="text-sm text-destructive">
                  Email SPI belum diatur, jadi akun login belum bisa diaktifkan. Hubungi Admin Sistem.
                </p>
              )}
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={apply.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button disabled={blocked || apply.isPending} onClick={() => apply.mutate()}>
            {apply.isPending ? 'Mengirim...' : `Kirim ke ${data?.sending ?? 0} mahasiswa`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
