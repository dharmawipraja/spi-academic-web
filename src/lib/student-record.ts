import type { components } from '@/lib/api/schema'
import { formatRupiah, formatTanggal } from './format'
import { waitingText } from './graduation'
import { type ExamProgress, examNilaiText, nilaiPassed, nilaiText } from './magang'
import { isLunas, paymentState } from './payment'
import { ALUMNI_STATUS_LABELS, ALUMNI_TONES, LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS, WISUDA_WORD_LABELS, WISUDA_WORD_TONES, type Level, hasTugasAkhir, isAway } from './labels'

type Student = components['schemas']['StudentSummary']
type History = components['schemas']['StudentHistory']

export type SyaratLine = { key: 'magang' | 'biaya_kuliah' | 'laporan' | 'nilai_ujian_laporan' | 'tugas_akhir' | 'nilai_tugas_akhir' | 'kurikulum' | 'nilai_mata_kuliah' | 'biaya_wisuda'; mark: 'done' | 'todo' | 'running'; text: string }

export type RecordStep = {
  key: 'perkuliahan' | 'wisuda' | 'alumni'
  title: string
  started: boolean
  status?: string
  tone?: string
  date?: string
  lines: string[]
  // Syarat lulus (only while In house or Training) or, on the Wisuda step, what a gelombang needs
  checklist?: SyaratLine[]
}

const sejak = (date: string | null) => (date ? `sejak ${formatTanggal(date)}` : undefined)

const BIAYA_TODO: Record<ReturnType<typeof paymentState>, (s: Student) => string> = {
  tidak_tersedia: () => 'Biaya kuliah · data pembayaran tidak ada di kasir',
  belum_diisi: () => 'Biaya kuliah · total bayar belum diisi di kasir',
  lunas: () => 'Biaya kuliah lunas',
  dikonfirmasi: () => 'Biaya kuliah lunas, dikonfirmasi keuangan',
  belum_lunas: (s) => `Biaya kuliah belum lunas · sisa ${formatRupiah(s.outstandingBalance ?? 0)}`,
}

/** What a student needs before Lulus, in the order it happens. Magang is a running dot, not a tick, until it is back; the laporan comes last. */
export function syaratLulus(s: Student): SyaratLine[] {
  const laporan = s.magang.laporan
  // Magang counts once the laporan is in; until then, also after Kembali, it is a neutral dot
  const magang: SyaratLine =
    s.status === 'lulus' || laporan
      ? { key: 'magang', mark: 'done', text: 'Magang' }
      : s.magang.state === 'sedang'
        ? { key: 'magang', mark: 'running', text: `Sedang magang${s.ojtPartner ? ` di ${s.ojtPartner.name}` : ''}` }
        : s.magang.state === 'menunggu_laporan'
          ? { key: 'magang', mark: 'running', text: `Kembali${s.magang.endedOn ? ` ${formatTanggal(s.magang.endedOn)}` : ''} · menunggu laporan akhir` }
          : { key: 'magang', mark: 'todo', text: 'Belum magang' }
  // The ujian laporan magang's nilai comes with the magang once back (the owner, 2026-11-28): only shown from then, so a
  // student still on magang isn't told about a nilai that can't be given yet
  const back = s.magang.endedAs === 'kembali'
  // Mata kuliah too (2026-11-29): Luluskan checks every one taken, so the list says so before Luluskan does
  const mataKuliah: SyaratLine[] = back && s.courseGaps
    ? [s.courseGaps.length ? { key: 'nilai_mata_kuliah', mark: 'todo', text: `Nilai mata kuliah belum lengkap atau 0: ${gapsText(s.courseGaps)}` } : { key: 'nilai_mata_kuliah', mark: 'done', text: 'Nilai mata kuliah lulus semua' }]
    : []
  // D3's tugas akhir once the laporan is in, then the kurikulum semesters Luluskan would stop at: Luluskan's own order
  const ta = s.magang.laporan && hasTugasAkhir(s.level) ? s.tugasAkhir : null
  const tugasAkhir: SyaratLine[] = ta
    ? ta.document
      ? [{ key: 'tugas_akhir', mark: 'done', text: `Tugas akhir diterima ${formatTanggal(ta.document.receivedOn)}` }, nilaiLine('nilai_tugas_akhir', 'Nilai tugas akhir', ta.nilai)]
      : [{ key: 'tugas_akhir', mark: 'todo', text: 'Tugas akhir belum diunggah' }]
    : []
  const kurikulum: SyaratLine[] = back && s.kurikulumGaps?.length ? [{ key: 'kurikulum', mark: 'todo', text: `Belum mengikuti perkuliahan semester ${semestersText(s.kurikulumGaps)}` }] : []
  return [
    magang,
    biayaKuliah(s),
    laporanLine(s),
    ...(back ? [nilaiLine('nilai_ujian_laporan', 'Nilai ujian laporan magang', s.magang.ujianLaporan)] : []),
    ...tugasAkhir,
    ...kurikulum,
    ...mataKuliah,
  ]
}

// "5", "2 dan 5", "2, 3 dan 5", as Luluskan's KURIKULUM_BELUM_SELESAI words them
const semestersText = (semesters: number[]) => (semesters.length < 2 ? String(semesters[0]) : `${semesters.slice(0, -1).join(', ')} dan ${semesters.at(-1)}`)

type CourseGap = NonNullable<Student['courseGaps']>[number]
// The first three by code, as Luluskan names them: belum diisi while incomplete, else the final (0)
const gapsText = (gaps: CourseGap[]) =>
  gaps.slice(0, 3).map((g) => `${g.code} (${g.final === null ? 'belum diisi' : nilaiText(g.final)})`).join(', ') + (gaps.length > 3 ? ` dan ${gaps.length - 3} lainnya` : '')

// What a failed nilai leads to
const RETAKE = { nilai_ujian_laporan: 'laporan diperbaiki dan diuji lagi', nilai_tugas_akhir: 'tugas akhir diperbaiki dan diuji lagi' } as const
// An exam's nilai: the average of its three dosen, or how many of them are in while not all are
const nilaiLine = (key: keyof typeof RETAKE, label: string, n: ExamProgress | null): SyaratLine => {
  const average = n?.average ?? null
  if (average === null) return { key, mark: 'todo', text: `${label} belum lengkap · ${examNilaiText(n)}` }
  return nilaiPassed(average) ? { key, mark: 'done', text: `${label} ${nilaiText(average)}` } : { key, mark: 'todo', text: `${label} ${nilaiText(average)}, tidak lulus · ${RETAKE[key]}` }
}

const missingNilai = (label: string, n: ExamProgress | null) => !nilaiPassed(n?.average ?? null) && `${label} ${examNilaiText(n)}`

/** What still stands between a student whose laporan is in and Luluskan, in the order Luluskan checks it; empty when ready */
export function luluskanMissing(s: Student): string[] {
  // D3's tugas akhir comes only on one student's own answers; a list row without it is not checked here
  const ta = hasTugasAkhir(s.level) ? s.tugasAkhir : null
  return [
    missingNilai('nilai ujian laporan magang', s.magang.ujianLaporan),
    ta && (ta.document ? missingNilai('nilai tugas akhir', ta.nilai) : 'tugas akhir belum diunggah'),
    !!s.kurikulumGaps?.length && `belum mengikuti perkuliahan semester ${semestersText(s.kurikulumGaps)}`,
    !!s.courseGaps?.length && `nilai mata kuliah ${gapsText(s.courseGaps)}`,
    !isLunas(paymentState(s)) && biayaKuliah(s).text.replace(/^Biaya kuliah/, 'biaya kuliah'),
  ].filter((x): x is string => !!x)
}

// A finished program's own biaya kuliah was lunas for its Lulus. Once the student went on, kasir's one account per student
// shows the next program's total, which doesn't hold back this wisuda (the API's tuitionLunas)
const biayaKuliahWisuda = (s: Student): SyaratLine =>
  s.hasLaterProgram && !isLunas(paymentState(s)) ? { key: 'biaya_kuliah', mark: 'done', text: 'Biaya kuliah lunas · sudah Lanjut program' } : biayaKuliah(s)

const biayaKuliah = (s: Student): SyaratLine => ({ key: 'biaya_kuliah', mark: isLunas(paymentState(s)) ? 'done' : 'todo', text: BIAYA_TODO[paymentState(s)](s) })
const laporanLine = (s: Student): SyaratLine =>
  s.magang.laporan ? { key: 'laporan', mark: 'done', text: `Laporan akhir diterima ${formatTanggal(s.magang.laporan.receivedOn)}` } : { key: 'laporan', mark: 'todo', text: 'Laporan akhir belum diunggah' }

function perkuliahan(s: Student): RecordStep {
  const checklist = s.status === 'in_house' || s.status === 'training' ? syaratLulus(s) : []
  return {
    key: 'perkuliahan',
    title: 'Perkuliahan',
    started: true,
    status: STUDENT_STATUS_LABELS[s.status],
    tone: STATUS_TONES[s.status],
    // Lulus is a day that happened; the other statuses are "since"
    date: s.status === 'lulus' ? (s.statusSince ? formatTanggal(s.statusSince) : undefined) : sejak(s.statusSince),
    // The reason only comes with Cuti and Keluar; those and Naik program (a closed entry) have no checklist
    lines: s.statusReason ? [s.statusReason] : [],
    checklist,
  }
}

function wisuda(s: Student): RecordStep {
  const g = s.graduation
  if (!g) return { key: 'wisuda', title: 'Wisuda', started: false, status: undefined, lines: ['Belum — dimulai setelah Lulus'] }
  return {
    key: 'wisuda',
    title: 'Wisuda',
    started: true,
    status: WISUDA_WORD_LABELS[g.word],
    tone: WISUDA_WORD_TONES[g.word],
    // A waiting student's sentence is the one the staff panel reads (it names the gelombang); the others name their gelombang and the reason staff wrote
    lines: (g.word === 'menunggu'
      ? [waitingText({ waitingBecause: g.waitingBecause, lastRoundName: g.lastRoundName, tidakIkutReason: g.reason })]
      : [g.roundName, g.word === 'tidak_ikut' && g.reason && `Alasan: ${g.reason}`, g.word === 'batal' && g.batalReason && `Alasan: ${g.batalReason}`]
    ).filter((l): l is string => !!l),
    // The three things a gelombang asks for
    checklist: [laporanLine(s), { key: 'biaya_wisuda', mark: g.feePaid ? 'done' : 'todo', text: g.feePaid ? 'Biaya wisuda sudah dibayar' : 'Biaya wisuda belum dibayar' }, biayaKuliahWisuda(s)],
  }
}

function alumni(s: Student): RecordStep {
  const a = s.alumni
  if (!a) return { key: 'alumni', title: 'Alumni', started: false, lines: [s.status === 'lulus' ? 'Belum' : 'Belum — dimulai setelah Lulus'] }
  return {
    key: 'alumni',
    title: 'Alumni',
    started: true,
    status: ALUMNI_STATUS_LABELS[a.status],
    tone: ALUMNI_TONES[a.status],
    date: sejak(a.since),
    lines: a.workplace ? [a.workplace] : [],
  }
}

// 'D1', 'D1 dan D2', 'D1, D2 dan D3'
export const levelsLabel = (levels: readonly Level[]): string => {
  const names = levels.map((l) => LEVEL_LABELS[l])
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} dan ${names[names.length - 1]}`
}

type Period = History['periods'][number]

/** A day as staff read it, or "tanggal belum diketahui" (an imported magang or period may have none). */
export const dayText = (d: string | null | undefined): string => (d ? formatTanggal(d) : 'tanggal belum diketahui')

/** One Riwayat status line: "Cuti · 3 Mar 2026 · alasan: sakit · dicatat Bu Ayu". An imported first period may have no day. */
export const periodLine = (p: Pick<Period, 'status' | 'startedOn' | 'reason' | 'by'>): string =>
  [STUDENT_STATUS_LABELS[p.status], dayText(p.startedOn), p.reason && `alasan: ${p.reason}`, p.by && `dicatat ${p.by}`].filter(Boolean).join(' · ')

/** The Magang card's line when no magang is under way (`history` newest first): back and waiting, laporan in and what is still owed, why it stopped, done, or none yet. */
export function magangStatusLine(s: Student, history: History['magang'], periods: History['periods']): string {
  const latest = history.at(0)
  const laporan = s.magang.laporan
  // A magang carried from a Lulus D2 isn't in this entry's own history; the summary's latest magang has its day (SAK-55)
  if (s.magang.state === 'menunggu_laporan') return `Kembali ${dayText(latest?.endedOn ?? s.magang.endedOn)} · menunggu laporan akhir`
  // D3 waiting for its tugas akhir reads the same: the laporan is in, and what Luluskan still needs
  if (s.magang.state === 'menunggu_lunas' || s.magang.state === 'tugas_akhir') return [`Laporan diterima ${dayText(laporan?.receivedOn)}`, ...luluskanMissing(s), luluskanMissing(s).length === 0 && 'siap diluluskan'].filter(Boolean).join(' · ')
  // Never "Belum magang" above a history that shows one. The Cuti or Keluar that stopped it began on its last day.
  if (latest?.endedAs === 'berhenti') {
    const why = periods.find((p) => isAway(p.status) && p.startedOn === latest.endedOn)?.status
    return `Magang berhenti${why ? ` (${STUDENT_STATUS_LABELS[why]})` : ''} ${dayText(latest.endedOn)}`
  }
  if (s.status === 'lulus' && laporan) return `Magang selesai · laporan diterima ${dayText(laporan.receivedOn)}`
  return s.status === 'in_house' ? 'Belum magang' : 'Tidak sedang magang'
}

export const recordSteps = (s: Student): [RecordStep, RecordStep, RecordStep] => [perkuliahan(s), wisuda(s), alumni(s)]

/**
 * The student in one sentence, under their name: the status and since when, where they study or train, and what is next
 * for Lulus or wisuda. It joins what the status, Magang and Wisuda boxes each say, so staff read it before the details.
 */
export function summaryLine(s: Student, history: History['magang'], periods: History['periods']): string {
  const since = dayText(s.statusSince)
  switch (s.status) {
    case 'training':
      return `Sedang magang di ${s.ojtPartner?.name ?? 'tempat magang'} sejak ${dayText(s.magang.placeSince ?? s.magang.startedOn)}${s.supervisor ? `, pembimbing ${s.supervisor.name}` : ''}. Lulus lewat Luluskan, setelah laporan akhir, nilai dan mata kuliahnya lengkap dan biaya kuliah lunas.`
    case 'in_house':
      return `In house sejak ${since} · ${s.cohort ? `kelas ${s.cohort.name}` : 'belum punya kelas'} · ${magangStatusLine(s, history, periods)}.`
    case 'cuti':
    case 'keluar':
      return `${STUDENT_STATUS_LABELS[s.status]} sejak ${since}${s.statusReason ? ` (${s.statusReason})` : ''}.`
    case 'lulus': {
      const g = s.graduation
      return `Lulus ${since}${g ? ` · wisuda: ${WISUDA_WORD_LABELS[g.word]}${g.roundName ? ` (${g.roundName})` : ''}` : ''}${s.alumni ? ` · ${ALUMNI_STATUS_LABELS[s.alumni.status]}` : ''}.`
    }
    case 'naik_program':
      return 'Naik program: sudah lanjut ke program berikutnya; data ini riwayat program sebelumnya.'
  }
}
