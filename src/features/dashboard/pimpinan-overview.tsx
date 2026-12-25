import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import { formatPercent, formatTanggalWita } from '@/lib/format'
import { ALUMNI_STATUS_LABELS, LEVEL_LABELS, STUDENT_STATUS_LABELS, TERM_KIND_LABELS, type AlumniStatus, type Level, type StudentStatus } from '@/lib/labels'

// The Mahasiswa list filtered to the students a number counts. Only numbers the list shows the same count for link there.
type ListSearch = { status?: StudentStatus[]; jurusan?: string[]; level?: Level[]; alumni?: AlumniStatus[] }
const STUDYING: StudentStatus[] = ['in_house', 'training', 'cuti']

function Stat({ label, value, note, search }: { label: string; value: string | number; note?: string; search?: ListSearch }) {
  const body = (
    <>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-lg font-semibold tabular-nums">{value}</span>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </>
  )
  const box = 'flex flex-col rounded-md border px-4 py-3'
  return search ? (
    <Link to="/manajemen/mahasiswa" search={search} className={`${box} transition-colors hover:bg-muted/50`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  )
}

const num = 'text-right tabular-nums'

// Pimpinan's Beranda: how many students, who is leaving, whether teaching and nilai happen, magang, and who finished.
// Numbers only, read-only.
export function PimpinanOverview() {
  const q = useQuery({ queryKey: ['overview'], queryFn: async () => unwrap(await api.GET('/api/overview')) })
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Memuat ringkasan…</p>
  if (q.isError && !q.data) return <p className="text-sm text-destructive">{q.error.message}</p>
  const o = q.data!
  const s = o.students
  const term = o.term
  const filled = term ? term.absensi.hadir + term.absensi.izin + term.absensi.sakit + term.absensi.alpa : 0

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="ringkasan-mahasiswa" className="flex flex-col gap-2">
        <h2 id="ringkasan-mahasiswa" className="font-medium">Mahasiswa</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Sedang kuliah" value={s.inHouse + s.training + s.cuti} search={{ status: STUDYING }} />
          <Stat label={STUDENT_STATUS_LABELS.in_house} value={s.inHouse} search={{ status: ['in_house'] }} />
          <Stat label={STUDENT_STATUS_LABELS.training} value={s.training} search={{ status: ['training'] }} />
          <Stat label={STUDENT_STATUS_LABELS.cuti} value={s.cuti} search={{ status: ['cuti'] }} />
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
                  <TableCell className={`${num} font-medium`}>
                    <Link to="/manajemen/mahasiswa" search={{ status: STUDYING, jurusan: [p.jurusan.code], level: [p.level] }} className="underline underline-offset-4">
                      {p.inHouse + p.training + p.cuti}
                    </Link>
                  </TableCell>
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            <Stat label="Kelas kuliah" value={term.classes} />
            <Stat label="Belum ada dosen" value={term.withoutDosen} />
            <Stat label="Belum ada jadwal" value={term.withoutJadwal} />
            <Stat label="Kehadiran mahasiswa" value={formatPercent(term.absensi.hadir, filled)} note={filled ? `${term.absensi.alpa} alpa, ${term.absensi.izin + term.absensi.sakit} izin/sakit` : 'Belum ada absensi'} />
            <Stat label="Pertemuan belum diabsen" value={term.meetingsWithoutAbsensi} note={`dari ${term.meetingsHeld} pertemuan yang sudah lewat`} />
            <Stat label="Nilai lengkap" value={term.nilai.classesComplete} note={`dari ${term.classes} kelas kuliah`} />
            <Stat label="Nilai tidak lulus" value={term.nilai.rowsFailed} note={`dari ${term.nilai.rowsScored} nilai akhir yang sudah ada`} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada semester yang berjalan.</p>
        )}
      </section>

      <section aria-labelledby="ringkasan-magang" className="flex flex-col gap-2">
        <h2 id="ringkasan-magang" className="font-medium">Magang</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Sedang magang" value={o.magang.running} />
          <Stat label="Lebih dari 6 bulan" value={o.magang.overSixMonths} note="atau tanggal mulainya belum diketahui" />
        </div>
        {o.magang.partners.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tempat magang terbanyak</TableHead>
                <TableHead className={num}>Mahasiswa</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {o.magang.partners.map((p) => (
                <TableRow key={p.name}>
                  <TableCell className="whitespace-normal">{p.name}</TableCell>
                  <TableCell className={num}>{p.count}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section aria-labelledby="ringkasan-lulusan" className="flex flex-col gap-2">
        <h2 id="ringkasan-lulusan" className="font-medium">Lulusan</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={`Lulus tahun ${o.lulus.year}`} value={o.lulus.count} />
          {o.wisuda ? (
            <Stat
              label={`Ikut ${o.wisuda.name}`}
              value={o.wisuda.joined}
              note={`${o.wisuda.terdaftar} sudah terdaftar, ${o.wisuda.ceremonyAt ? formatTanggalWita(o.wisuda.ceremonyAt) : 'tanggal belum ditentukan'}`}
            />
          ) : (
            <Stat label="Wisuda" value="–" note="Belum ada gelombang yang dibuka" />
          )}
        </div>
        <h3 className="text-sm text-muted-foreground">Status alumni semua lulusan</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={ALUMNI_STATUS_LABELS.on_board} value={o.alumni.onBoard} search={{ alumni: ['on_board'] }} />
          <Stat label={ALUMNI_STATUS_LABELS.landbase} value={o.alumni.landbase} search={{ alumni: ['landbase'] }} />
          <Stat label={ALUMNI_STATUS_LABELS.alumni} value={o.alumni.alumni} search={{ alumni: ['alumni'] }} />
          <Stat label="Belum diisi" value={o.alumni.belumDiisi} />
        </div>
      </section>
    </div>
  )
}
