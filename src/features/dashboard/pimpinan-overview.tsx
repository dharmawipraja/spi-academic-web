import { useQuery } from '@tanstack/react-query'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import { formatPercent } from '@/lib/format'
import { LEVEL_LABELS, STUDENT_STATUS_LABELS, TERM_KIND_LABELS } from '@/lib/labels'

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="flex flex-col rounded-md border px-4 py-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-lg font-semibold tabular-nums">{value}</span>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
  )
}

const num = 'text-right tabular-nums'

// Pimpinan's Beranda: how many students, who is leaving, and whether teaching happens. Numbers only, read-only.
export function PimpinanOverview() {
  const q = useQuery({ queryKey: ['overview'], queryFn: async () => unwrap(await api.GET('/api/overview')) })
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Memuat ringkasan…</p>
  if (q.isError) return <p className="text-sm text-destructive">{q.error.message}</p>
  const o = q.data!
  const s = o.students
  const term = o.term
  const filled = term ? term.absensi.hadir + term.absensi.izin + term.absensi.sakit + term.absensi.alpa : 0

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="ringkasan-mahasiswa" className="flex flex-col gap-2">
        <h2 id="ringkasan-mahasiswa" className="font-medium">Mahasiswa</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Sedang kuliah" value={s.inHouse + s.training + s.cuti} />
          <Stat label={STUDENT_STATUS_LABELS.in_house} value={s.inHouse} />
          <Stat label={STUDENT_STATUS_LABELS.training} value={s.training} />
          <Stat label={STUDENT_STATUS_LABELS.cuti} value={s.cuti} />
        </div>
        {o.programs.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Jurusan</TableHead>
                <TableHead>Program</TableHead>
                <TableHead className={num}>{STUDENT_STATUS_LABELS.in_house}</TableHead>
                <TableHead className={num}>{STUDENT_STATUS_LABELS.training}</TableHead>
                <TableHead className={num}>{STUDENT_STATUS_LABELS.cuti}</TableHead>
                <TableHead className={num}>Jumlah</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {o.programs.map((p) => (
                <TableRow key={`${p.jurusan.code}-${p.level}`}>
                  <TableCell className="whitespace-normal">{p.jurusan.name}</TableCell>
                  <TableCell>{LEVEL_LABELS[p.level]}</TableCell>
                  <TableCell className={num}>{p.inHouse}</TableCell>
                  <TableCell className={num}>{p.training}</TableCell>
                  <TableCell className={num}>{p.cuti}</TableCell>
                  <TableCell className={`${num} font-medium`}>{p.inHouse + p.training + p.cuti}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section aria-labelledby="ringkasan-angkatan" className="flex flex-col gap-2">
        <h2 id="ringkasan-angkatan" className="font-medium">Angkatan</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={`Keluar tahun ${o.keluar.year}`} value={o.keluar.count} />
        </div>
        {o.angkatan.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Angkatan</TableHead>
                <TableHead className={num}>Masuk</TableHead>
                <TableHead className={num}>Sedang kuliah</TableHead>
                <TableHead className={num}>Lulus</TableHead>
                <TableHead className={num}>Keluar</TableHead>
                <TableHead className={num}>% keluar</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {o.angkatan.map((a) => (
                <TableRow key={a.angkatan}>
                  <TableCell>{a.angkatan}</TableCell>
                  <TableCell className={num}>{a.masuk}</TableCell>
                  <TableCell className={num}>{a.studying}</TableCell>
                  <TableCell className={num}>{a.lulus}</TableCell>
                  <TableCell className={num}>{a.keluar}</TableCell>
                  <TableCell className={num}>{formatPercent(a.keluar, a.masuk)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <p className="text-xs text-muted-foreground">Mahasiswa yang lanjut program dihitung sekali, di angkatan saat pertama masuk.</p>
      </section>

      <section aria-labelledby="ringkasan-perkuliahan" className="flex flex-col gap-2">
        <h2 id="ringkasan-perkuliahan" className="font-medium">
          Perkuliahan{term && ` ${TERM_KIND_LABELS[term.kind]} ${term.academicYear}/${term.academicYear + 1}`}
          {term?.closed && <span className="ml-2 text-sm font-normal text-muted-foreground">(sudah ditutup)</span>}
        </h2>
        {term ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label="Kelas kuliah" value={term.classes} />
            <Stat label="Belum ada dosen" value={term.withoutDosen} />
            <Stat label="Belum ada jadwal" value={term.withoutJadwal} />
            <Stat label="Kehadiran mahasiswa" value={formatPercent(term.absensi.hadir, filled)} note={filled ? `${term.absensi.alpa} alpa, ${term.absensi.izin + term.absensi.sakit} izin/sakit` : 'Belum ada absensi'} />
            <Stat label="Pertemuan belum diabsen" value={term.meetingsWithoutAbsensi} note={`dari ${term.meetingsHeld} pertemuan yang sudah lewat`} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada semester yang berjalan.</p>
        )}
      </section>
    </div>
  )
}
