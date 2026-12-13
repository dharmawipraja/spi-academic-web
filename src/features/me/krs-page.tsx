import { useMyKrs } from './use-my'

export function KrsPage() {
  const { data, isLoading } = useMyKrs()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat KRS.</p>
  if (!data.term)
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">KRS</h1>
        <p className="text-muted-foreground">Belum ada semester aktif</p>
      </div>
    )
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">KRS</h1>
      <p className="text-sm text-muted-foreground">{data.term.name}</p>
      {/* Neutral when empty: a Cuti, magang or Lulus student has none, and none is coming (SAK-87) */}
      {data.items.length === 0 ? (
        <p className="text-muted-foreground">Tidak ada kelas kuliah yang Anda ikuti semester ini.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {data.items.map((i) => (
              <li key={i.offeringId} className="rounded-md border p-3">
                <p className="font-medium wrap-break-word">
                  {i.course.code} {i.course.name}
                </p>
                <p className="text-sm text-muted-foreground">{i.course.sks} SKS</p>
                <p className="text-sm wrap-break-word">{i.lecturers.length ? i.lecturers.join(', ') : 'Dosen belum ditentukan'}</p>
              </li>
            ))}
          </ul>
          <p className="font-medium">Total SKS: {data.totalSks}</p>
        </>
      )}
    </div>
  )
}
