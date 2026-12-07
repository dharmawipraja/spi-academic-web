import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useRouteContext } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { useExcelDownload } from '@/hooks/use-excel-download'
import { api, unwrap } from '@/lib/api/client'
import { refreshStudentViews } from '@/lib/student-views'

// The dokumen kelulusan of a Lulus program (owner, 2026-12-01), each as Word (to touch up) or PDF (to print).
// Laid out as a list of certificates with their download links, like Codecademy's certificates card and Elicit's format choice.

const DOCUMENTS = [
  { key: 'transkrip', label: 'Transkrip nilai' },
  { key: 'sertifikat-kelulusan', label: 'Sertifikat kelulusan' },
] as const
type DocumentKey = (typeof DOCUMENTS)[number]['key']

function DocumentRow({ id, nim, document, label }: { id: string; nim: string; document: DocumentKey; label: string }) {
  const get = (format: 'docx' | 'pdf') => () =>
    api.GET('/api/students/{id}/documents/{document}', { params: { path: { id, document }, query: { format } }, parseAs: 'blob' })
  const qc = useQueryClient()
  // A first transkrip download gives the No Sertifikat: Riwayat and the last number given change
  const refresh = () => {
    if (document !== 'transkrip') return
    void refreshStudentViews(qc)
    void qc.invalidateQueries({ queryKey: ['settings'] })
  }
  const word = useExcelDownload(`${document}-${nim}.docx`, get('docx'), refresh)
  const pdf = useExcelDownload(`${document}-${nim}.pdf`, get('pdf'), refresh)
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
      <span>{label}</span>
      <span className="flex gap-2">
        <Button variant="outline" size="sm" aria-label={`${label} (Word)`} disabled={word.isPending} onClick={() => word.mutate()}>
          Word
        </Button>
        <Button variant="outline" size="sm" aria-label={`${label} (PDF)`} disabled={pdf.isPending} onClick={() => pdf.mutate()}>
          PDF
        </Button>
      </span>
    </li>
  )
}

export function DocumentsCard({ student }: { student: { id: string; nim: string; birthPlace?: string | null; birthDate?: string | null } }) {
  // Same key as the Pengaturan dokumen page, so saving there clears the notice here
  const settings = useQuery({ queryKey: ['settings'], queryFn: async () => unwrap(await api.GET('/api/settings')) })
  // Pengaturan is Admin Sistem's alone (owner, 2026-12-08)
  const { me } = useRouteContext({ from: '/_auth' })
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="dokumen-kelulusan">
      <h2 id="dokumen-kelulusan" className="font-medium">Dokumen kelulusan</h2>
      <ul className="divide-y rounded-md border text-sm">
        {DOCUMENTS.map((d) => (
          <DocumentRow key={d.key} id={student.id} nim={student.nim} document={d.key} label={d.label} />
        ))}
      </ul>
      {settings.data && !settings.data.confirmedAt && (
        <p className="text-sm text-muted-foreground">
          {me.roles.includes('admin_sistem') ? (
            <>
              Transkrip bisa diunduh setelah <Link to="/manajemen/pengaturan-dokumen" className="underline">Pengaturan dokumen</Link> disimpan.
            </>
          ) : (
            'Transkrip bisa diunduh setelah Admin Sistem menyimpan Pengaturan dokumen.'
          )}
        </p>
      )}
      {(!student.birthPlace || !student.birthDate) && <p className="text-sm text-muted-foreground">Tempat/tanggal lahir belum diisi.</p>}
    </section>
  )
}
