import type { components } from '@/lib/api/schema'
import { STUDENT_STATUS_LABELS, WISUDA_WORD_LABELS, hasTugasAkhir } from './labels'
import { canCancelContinue } from './student-form'

type Student = components['schemas']['StudentSummary']
type History = components['schemas']['StudentHistory']

// Where a fix is done: an action the page already opens, a card's own edit, or a box further down the page
export type FixTarget = 'status' | 'undo_lulus' | 'cancel_continue' | 'edit_program' | 'edit_data' | 'magang' | 'riwayat_status' | 'wisuda'
// The boxes further down the student page a fix points to, by element id
export const FIX_ANCHORS = { magang: 'kotak-magang', riwayat_status: 'kotak-riwayat-status' } as const

export type FixOption = { key: string; problem: string; ok: boolean; how: string; target?: FixTarget }

// The Urungkan link of each magang step, as the kotak Magang names it
export const MAGANG_UNDO_TITLES: Record<NonNullable<History['magangUndo']>, string> = {
  mulai: 'Urungkan mulai magang',
  pindah: 'Urungkan pindah',
  kembali: 'Urungkan kembali dari tempat magang',
  berhenti: 'Urungkan berhenti',
}

/**
 * Perbaiki kesalahan: for each kind of mistake on this program entry, whether it can be fixed now, how, and if not, why.
 * The same rules as the buttons and links elsewhere on the page (entry-actions.ts, the API's refusals), said in one place
 * so staff who made a mistake find the fix, or learn why there is none, without knowing which Urungkan it is.
 */
export function fixOptions(s: Student, h: Pick<History, 'magang' | 'magangUndo' | 'periods' | 'classes'>): FixOption[] {
  const final = s.status === 'lulus' || s.status === 'naik_program'
  const hasClasses = h.classes.some((c) => c.profileId === s.id)
  const g = s.graduation
  const out: FixOption[] = []

  out.push(
    final
      ? { key: 'status', problem: 'Status perkuliahan salah', ok: false, how: `Status ${STUDENT_STATUS_LABELS[s.status]} tidak diubah langsung. ${s.status === 'lulus' ? 'Bila Lulus-nya keliru, lihat "Lulus keliru" di bawah.' : 'Bila lanjut programnya keliru, urungkan dari data program yang baru.'}` }
      : { key: 'status', problem: 'Status perkuliahan salah', ok: true, how: 'Pilih status yang benar. Status Magang dimulai lewat Mulai magang, Lulus lewat Luluskan di daftar Laporan diterima.', target: 'status' },
  )

  const fixableDay = h.periods.some((p) => p.editable)
  out.push({ key: 'tanggal', problem: 'Tanggal status salah', ok: fixableDay, how: fixableDay ? 'Pakai Perbaiki pada barisnya di Riwayat status.' : 'Tidak ada tanggal status yang bisa dipindah: tanggal Lulus dan tanggal yang diapit status lain tidak diperbaiki.', target: fixableDay ? 'riwayat_status' : undefined })

  if (h.magang.length) {
    out.push(
      h.magangUndo
        ? { key: 'magang_step', problem: 'Langkah magang terakhir keliru', ok: true, how: `Pakai ${MAGANG_UNDO_TITLES[h.magangUndo]} di kotak Magang.`, target: 'magang' }
        : { key: 'magang_step', problem: 'Langkah magang terakhir keliru', ok: false, how: final ? 'Magangnya sudah selesai dengan status ini; urungkan dulu Lulus atau lanjut programnya.' : 'Langkah terakhirnya sudah tidak bisa diurungkan (sudah ada langkah sesudahnya).' },
    )
    out.push(
      final
        ? { key: 'magang_data', problem: 'Tempat, dosen atau tanggal magang salah tercatat', ok: false, how: 'Data magang mahasiswa yang sudah Lulus atau Naik program dikunci.' }
        : { key: 'magang_data', problem: 'Tempat, dosen atau tanggal magang salah tercatat', ok: true, how: 'Pakai Perbaiki di kotak Magang.', target: 'magang' },
    )
  }

  // D3's tugas akhir on the wrong student or the wrong file: Urungkan unggah tugas akhir, as the API allows it
  const ta = hasTugasAkhir(s.level) ? s.tugasAkhir : null
  if (ta?.document) {
    const why = s.status !== 'in_house' ? `statusnya ${STUDENT_STATUS_LABELS[s.status]}` : ta.nilai?.graders.some((g) => Object.values(g.scores).some((v) => v !== null)) ? 'nilai tugas akhirnya sudah diisi. Kosongkan dulu nilainya lewat Isi nilai' : null
    out.push(why ? { key: 'tugas_akhir', problem: 'Tugas akhir salah diunggah', ok: false, how: `Urungkan unggah tugas akhir tidak bisa: ${why}.` } : { key: 'tugas_akhir', problem: 'Tugas akhir salah diunggah', ok: true, how: 'Pakai Urungkan unggah tugas akhir di kotak Magang.', target: 'magang' })
  }

  if (s.status === 'lulus' && g) {
    const via = g.lulusVia === 'luluskan' ? 'Urungkan lulus' : 'Urungkan unggah laporan'
    const why = g.feePaid ? 'biaya wisudanya sudah ditandai bayar: hapus tanda bayarnya dulu di halaman Wisuda'
      : s.alumni ? 'status alumninya sudah diisi: hapus dulu status alumninya'
      : s.hasLaterProgram ? 'ia sudah Lanjut program: urungkan dulu lanjut programnya dari data program yang baru'
      : !['belum_bayar', 'belum_lunas', 'menunggu'].includes(g.word) ? `ia sudah tercatat ${WISUDA_WORD_LABELS[g.word]} di gelombang wisuda`
      // The API's UNDO_NOMOR_SERTIFIKAT (SAK-54)
      : s.certificateGiven ? 'No Sertifikatnya sudah diberikan saat transkripnya diunduh. Minta Admin Sistem menarik nomor itu lewat Tarik kembali nomor di Pengaturan dokumen dulu'
      : null
    out.push(why ? { key: 'lulus', problem: 'Lulus keliru', ok: false, how: `${via} tidak bisa: ${why}.` } : { key: 'lulus', problem: 'Lulus keliru', ok: true, how: g.lulusVia === 'luluskan' ? `${via}: Lulus dan data wisudanya dihapus; laporan akhirnya tetap ada.` : `${via}: laporan, Lulus dan data wisudanya dibatalkan.`, target: 'undo_lulus' })
  }

  if (s.origin.kind === 'lanjut') {
    // cancelContinueBlocked: the API's CONTINUE_IN_USE check on this entry's own data
    const ok = canCancelContinue(s) && !s.cancelContinueBlocked
    const why = s.hasLaterProgram ? 'program ini sudah dilanjutkan lagi' : s.status !== 'in_house' ? `statusnya sudah ${STUDENT_STATUS_LABELS[s.status]}` : s.graduation ? 'program ini sudah punya data wisuda' : 'program ini sudah punya nilai, absensi, kelas kuliah yang ditambahkan sendiri atau di semester yang sudah ditutup, atau magang'
    out.push(ok ? { key: 'lanjut', problem: 'Lanjut program keliru', ok: true, how: 'Urungkan lanjut program: data program ini dihapus dan program sebelumnya kembali seperti semula.', target: 'cancel_continue' } : { key: 'lanjut', problem: 'Lanjut program keliru', ok: false, how: `Urungkan lanjut program tidak bisa: ${why}.` })
  }

  out.push(
    final
      ? { key: 'program', problem: 'Program, jurusan atau kelas salah', ok: false, how: `Program, jurusan dan kelas data yang sudah ${STUDENT_STATUS_LABELS[s.status]} dikunci; tahun masuk dan angkatan masih bisa diubah di kotak Program.`, target: 'edit_program' }
      : { key: 'program', problem: 'Program, jurusan, tahun masuk atau kelas salah', ok: true, how: hasClasses ? 'Ubah di kotak Program. Program dan jurusan bisa diubah selama kelas kuliahnya belum punya nilai, absensi, kelas yang ditambahkan sendiri atau semester yang sudah ditutup; kelas bisa dipindah kapan saja.' : 'Ubah di kotak Program.', target: 'edit_program' },
  )
  out.push({ key: 'data', problem: 'Nama, NIM, NIK, gender, email atau No HP salah', ok: true, how: 'Ubah di kotak Data diri.', target: 'edit_data' })
  if (g) out.push({ key: 'wisuda', problem: 'Langkah wisuda keliru (tanda bayar, Tidak ikut, Batal)', ok: true, how: 'Pakai Urungkan atau aksi lawannya di halaman Wisuda, pada baris mahasiswa ini.', target: 'wisuda' })
  return out
}
