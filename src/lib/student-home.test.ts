import { expect, test } from 'vitest'
import type { AheadMeeting, MyAbsensi, MyNilai } from './student-home'
import { aheadDays, aheadLabels, alpaMeetings, magangCard, movedLabel, newNilai } from './student-home'

const course = (code: string, final: number | null, scoredAt: string | null) => ({ enrollmentId: code, code, name: `Mata Kuliah ${code}`, sks: 2, level: 'd2' as const, final, counts: true, scoredAt })

test('Nilai baru: complete nilai last saved in the 14 days up to today (WITA), newest first, the exams too (SAK-8)', () => {
  const nilai: MyNilai = {
    terms: [{ termId: 't', name: 'Ganjil 2026/2027', semester: 1, courses: [
      course('MK1', 80, '2026-12-13T02:00:00.000Z'),
      // Incomplete: not new even though saved
      course('MK2', null, '2026-12-13T02:00:00.000Z'),
      // 30 Nov 23:00 WITA is 14 days before 14 Dec: too old; 30 Nov 16:30 UTC is 1 Dec 00:30 WITA: in
      course('MK3', 70, '2026-11-30T15:00:00.000Z'),
      course('MK4', 0, '2026-11-30T16:30:00.000Z'),
      course('MK5', 90, null),
    ] }],
    prior: [],
    exams: [{ level: 'd2', ujianLaporan: { final: 85, scoredAt: '2026-12-10T01:00:00.000Z' }, tugasAkhir: { final: null, scoredAt: '2026-12-12T01:00:00.000Z' } }],
  }
  expect(newNilai(nilai, '2026-12-14').map((n) => [n.label, n.final])).toEqual([
    ['MK1 Mata Kuliah MK1', 80],
    ['Ujian laporan magang', 85],
    ['MK4 Mata Kuliah MK4', 0],
  ])
})

test('Alpa: the meetings marked Alpa in the semester the Absensi page shows, newest first (SAK-8)', () => {
  const meeting = (id: string, date: string, status: 'hadir' | 'alpa' | null) => ({ id, number: 1, date, startsAt: '08:00', endsAt: '10:00', status, cancelled: false, materi: null })
  const item = (code: string, meetings: ReturnType<typeof meeting>[]) => ({ offeringId: code, course: { code, name: code }, kelas: 'A', lecturers: [], counts: { hadir: 0, izin: 0, sakit: 0, alpa: 0, empty: 0 }, meetings })
  const absensi: MyAbsensi = { term: { id: 't', name: 'Ganjil' }, terms: [], items: [
    item('MK1', [meeting('a', '2026-12-07', 'alpa'), meeting('b', '2026-11-30', 'hadir')]),
    item('MK2', [meeting('c', '2026-12-09', 'alpa'), meeting('d', '2026-11-02', 'alpa'), meeting('e', '2026-11-09', null)]),
  ] }
  expect(alpaMeetings(absensi).map((a) => [a.course.code, a.meeting.id])).toEqual([['MK2', 'c'], ['MK1', 'a'], ['MK2', 'd']])
})

const ahead = (over: Partial<AheadMeeting>): AheadMeeting => ({
  id: 'm', date: '2026-12-14', startsAt: '08:00', endsAt: '10:00', course: { code: 'MK1', name: 'Bahasa Inggris' }, kelas: 'FBS26A', room: null,
  lecturers: [], cancelledReason: null, changes: [], originalDate: '2026-12-14', originalStartsAt: '08:00', makeUpReason: null, ...over,
})

test('Hari ini: today\'s meetings, then every day up to the next class day, each with what moved off it (SAK-8, SAK-77)', () => {
  const items: [AheadMeeting, AheadMeeting, AheadMeeting] = [ahead({ id: 'a' }), ahead({ id: 'b', date: '2026-12-16' }), ahead({ id: 'c', date: '2026-12-16', startsAt: '10:00' })]
  // Today has a class, and the next class day shows all the same (owner, 2026-12-13)
  expect(aheadDays({ items, movedAway: [] }, '2026-12-14')).toEqual({
    today: { items: [items[0]], moved: [], held: true },
    later: [{ date: '2026-12-16', items: [items[1], items[2]], moved: [], next: true }],
  })
  expect(aheadDays({ items: [], movedAway: [] }, '2026-12-14')).toEqual({ today: { items: [], moved: [], held: false }, later: [] })
  // Today's MK2 moved to Thursday; tomorrow's only meeting is cancelled and its other moved to Friday; Wednesday is the next class day
  const cancelled = ahead({ id: 'x', date: '2026-12-15', cancelledReason: 'Libur' })
  const offToday = ahead({ id: 'm1', course: { code: 'MK2', name: 'Tata Boga' }, date: '2026-12-17', changes: ['tanggal'], originalDate: '2026-12-14' })
  const offTomorrow = ahead({ id: 'm2', date: '2026-12-18', startsAt: '13:00', endsAt: '15:00', changes: ['tanggal', 'jam'], originalDate: '2026-12-15', originalStartsAt: '10:00' })
  expect(aheadDays({ items: [cancelled, items[1]], movedAway: [offToday, offTomorrow] }, '2026-12-14')).toEqual({
    today: { items: [], moved: [offToday], held: false },
    later: [
      { date: '2026-12-15', items: [cancelled], moved: [offTomorrow], next: false },
      { date: '2026-12-16', items: [items[1]], moved: [], next: true },
    ],
  })
  expect(movedLabel(offToday)).toBe('Dipindah ke Kamis 17 Des, 08.00–10.00')
  expect(movedLabel(offTomorrow)).toBe('Dipindah ke Jumat 18 Des, 13.00–15.00')
  expect(aheadLabels(ahead({ cancelledReason: 'Dosen sakit' }))).toEqual(['Dibatalkan · Dosen sakit'])
  expect(aheadLabels(ahead({ changes: ['tanggal', 'ruang', 'dosen'], originalDate: '2026-12-21' }))).toEqual(['Pengganti dari Senin 21 Des', 'Ruang diganti', 'Dosen pengganti'])
})

test('Magang card: where, since when and the pembimbing, then what comes next (SAK-109)', () => {
  const item = { level: 'd1' as const, state: 'sedang' as const, place: 'Hotel Mulia', placeSince: '2026-09-01', startedOn: '2026-09-01', endedOn: null, supervisor: 'Pak Made' }
  expect(magangCard(item)).toEqual({
    title: 'Sedang magang di Hotel Mulia',
    lines: ['Sejak 1 Sep 2026', 'Dosen pembimbing: Pak Made'],
    next: 'Berikutnya: laporan akhir, setelah magang selesai.',
  })
  // After Pindah tempat: since the move, and when magang began
  expect(magangCard({ ...item, place: 'Resto Bali', placeSince: '2026-10-01' }).lines).toEqual(['Di sini sejak 1 Okt 2026, mulai magang 1 Sep 2026', 'Dosen pembimbing: Pak Made'])
  // An imported magang may not know its days
  expect(magangCard({ ...item, placeSince: null, startedOn: null }).lines).toEqual(['Dosen pembimbing: Pak Made'])
  expect(magangCard({ ...item, state: 'menunggu_laporan', place: 'Resto Bali', placeSince: '2026-10-01', endedOn: '2026-10-20' })).toEqual({
    title: 'Magang selesai',
    lines: ['Kembali dari Resto Bali pada 20 Okt 2026', 'Dosen pembimbing: Pak Made'],
    next: 'Berikutnya: laporan akhir. Bagian Akademik belum menerimanya.',
  })
})
