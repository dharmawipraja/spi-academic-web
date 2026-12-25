import { describe, expect, it } from 'vitest'
import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'
import { allCancelled, atSemester, beforeIntakeNote, canGetClasses, canPickSemester, intakeNote, classPrograms, coursePrograms, editable, generateSummary, kuliahSemesters, lockedNote, needsActiveTerm, needsClasses, nextTermCard, pastMeetingsWarning, termDatesError, endMeetingsWarning, startWarnings, noClassesReason, noKuliahKinds, offProposalWarning, setupSteps, startSummary, freeText } from './semester-setup'

type Term = components['schemas']['Term']
type Row = components['schemas']['ClassPlanRow']
type Offering = components['schemas']['ClassOffering']

const term = (o: Partial<Term> = {}): Term =>
  ({ id: 't', academicYear: 2026, kind: 'genap', name: 'Genap 2026/2027', isActive: false, startsOn: '2027-02-01', endsOn: '2027-07-31', closed: false, ...o }) as Term
const row = (o: Partial<Row> = {}): Row =>
  ({ cohort: { id: 'c', name: 'A' }, programs: ['d3'], emptyPrograms: [], cutiPrograms: [], activeStudents: 10, trainingStudents: 0, currentSemester: 1, proposedSemester: 2, intakeSemester: null, maxSemester: 6, generated: true, jurusanId: 'j', missingCourses: 0, packageCourses: 5, existingClasses: 5, ...o }) as Row
const off = (o: Partial<Offering> = {}): Offering =>
  ({ cohort: { id: 'c', name: 'A' }, cancelled: false, lecturers: [{}], slots: [{}], ...o }) as unknown as Offering
const step = (steps: ReturnType<typeof setupSteps>, key: string) => steps.find((s) => s.key === key)!
const run = (o: { term?: Term; plan?: Row[]; offerings?: Offering[]; anyActiveTerm?: boolean } = {}) =>
  setupSteps({ term: term(), plan: [], offerings: [off()], anyActiveTerm: true, ...o })

describe('setupSteps', () => {
  it('returns four rows in order with titles', () => {
    expect(run().map((s) => s.title)).toEqual(['Buat kelas kuliah', 'Pilih dosen', 'Atur jadwal & ruang', 'Mulai semester'])
  })
  it('kelas done with 6 kelas, their kelas kuliah and 142 students', () => {
    const plan = [24, 24, 24, 24, 23, 23].map((n) => row({ activeStudents: n }))
    const s = step(run({ plan, offerings: [off(), off()] }), 'kelas')
    expect(s.done).toBe(true)
    expect(s.summary).toBe('6 kelas · 2 kelas kuliah · 142 mahasiswa')
  })
  it('dosen not done with 8 of 20 missing', () => {
    const offerings = Array.from({ length: 20 }, (_, i) => off({ lecturers: i < 8 ? [] : [{}] as Offering['lecturers'] }))
    const s = step(run({ offerings }), 'dosen')
    expect(s.done).toBe(false)
    expect(s.summary).toBe('8 dari 20 kelas kuliah belum ada dosennya')
  })
  it('kelas not done while a kelas that can get classes has none, its kurikulum is empty, or it has new courses; says each', () => {
    expect(step(run({ plan: [row(), row({ generated: false }), row({ generated: false })] }), 'kelas')).toMatchObject({ done: false, summary: '2 dari 3 kelas belum dibuat kelas kuliahnya' })
    const empty = row({ packageCourses: 0, emptyPrograms: ['d3'], generated: false })
    const missing = row({ missingCourses: 2 })
    expect(step(run({ plan: [row(), empty, empty] }), 'kelas')).toMatchObject({ done: false, summary: '2 kelas kurikulumnya kosong' })
    expect(step(run({ plan: [row(), missing] }), 'kelas')).toMatchObject({ done: false, summary: '1 kelas ada mata kuliah baru di kurikulum' })
    expect(step(run({ plan: [empty, missing] }), 'kelas').summary).toBe('1 kelas kurikulumnya kosong · 1 kelas ada mata kuliah baru di kurikulum')
    // A mixed kelas whose D3 kurikulum is empty while D1's has courses: its D3 students would sit in no class
    expect(step(run({ plan: [row({ programs: ['d1', 'd3'], emptyPrograms: ['d3'], packageCourses: 3 })] }), 'kelas').summary).toBe('1 kelas kurikulumnya kosong')
  })
  it('kelas not done when every kelas with students has an empty kurikulum', () => {
    const s = step(run({ plan: [row({ packageCourses: 0, emptyPrograms: [], generated: false })] }), 'kelas')
    expect(s).toMatchObject({ done: false, summary: 'Kurikulum kelasnya masih kosong' })
  })
  // SAK-102: every kelas with students sits in a semester without kuliah: nothing to make, and the step says why
  it('kelas done when every kelas with students is in a magang or tugas akhir semester, naming it', () => {
    const magang = row({ programs: ['d1'], proposedSemester: 2, maxSemester: 2, packageCourses: 0, generated: false })
    const ta = row({ programs: ['d3'], proposedSemester: 6, packageCourses: 0, generated: false })
    expect(step(run({ plan: [magang] }), 'kelas')).toMatchObject({ done: true, summary: 'Semua kelas sedang di semester magang, tanpa mata kuliah' })
    expect(step(run({ plan: [magang, ta, magang] }), 'kelas')).toMatchObject({ done: true, summary: 'Semua kelas sedang di semester magang atau tugas akhir, tanpa mata kuliah' })
  })
  it('nothing to do', () => {
    for (const plan of [[], [row({ activeStudents: 0, generated: false })]]) expect(step(run({ plan }), 'kelas')).toMatchObject({ done: false, summary: 'Belum ada kelas dengan mahasiswa In house' })
  })
  it('the first semester ever: says to start it first', () => {
    expect(step(run({ plan: [row({ generated: false })], anyActiveTerm: false }), 'kelas').summary).toBe('Mulai semester dulu (langkah 4): kelas kuliah baru bisa dibuat saat ada semester berjalan')
  })
  it('cancelled classes are ignored; zero live classes is not done', () => {
    const live = off()
    const cancelled = off({ cancelled: true, lecturers: [], slots: [] })
    const steps = run({ offerings: [live, cancelled] })
    expect(step(steps, 'dosen').done).toBe(true)
    expect(step(steps, 'jadwal').done).toBe(true)
    const none = run({ offerings: [cancelled] })
    expect(step(none, 'dosen').done).toBe(false)
    expect(step(none, 'jadwal').done).toBe(false)
  })
  it('a kelas whose classes were all cancelled is not done: it can be given another semester', () => {
    const cancelled = off({ cancelled: true })
    expect(step(run({ plan: [row()], offerings: [cancelled] }), 'kelas')).toMatchObject({ done: false, summary: '1 dari 1 kelas belum dibuat kelas kuliahnya' })
    expect(step(run({ plan: [row()], offerings: [cancelled, off()] }), 'kelas').done).toBe(true)
  })
  it('mulai names the start date until it runs', () => {
    expect(step(run(), 'mulai')).toMatchObject({ done: false, summary: `Mulai pada tanggal mulainya, ${formatTanggal('2027-02-01')}` })
    expect(step(run({ term: term({ isActive: true }) }), 'mulai')).toMatchObject({ done: true, summary: 'Semester sudah berjalan' })
    expect(step(run({ term: term({ closed: true }) }), 'mulai')).toMatchObject({ done: true, summary: 'Semester sudah selesai' })
  })
})

describe('startSummary', () => {
  it('counts kelas with kelas kuliah, live kelas kuliah, their students and distinct dosen', () => {
    const plan = [row({ activeStudents: 10 }), row({ activeStudents: 5 }), row({ generated: false, activeStudents: 7 })]
    const offerings = [off({ lecturers: [{ id: 'a' }, { id: 'b' }] as Offering['lecturers'] }), off({ lecturers: [{ id: 'a' }] as Offering['lecturers'] }), off({ cancelled: true, lecturers: [{ id: 'c' }] as Offering['lecturers'] })]
    expect(startSummary(plan, offerings).map((r) => r.value)).toEqual([2, 2, 15, 2])
  })
})

describe('helpers', () => {
  it('canGetClasses', () => {
    expect(canGetClasses(row())).toBe(true)
    expect(canGetClasses(row({ activeStudents: 0 }))).toBe(false)
    expect(canGetClasses(row({ proposedSemester: 7 }))).toBe(false)
    expect(canGetClasses(row({ packageCourses: 0 }))).toBe(false)
  })
  it('allCancelled and needsClasses: a generated kelas with no live class needs classes again', () => {
    expect(allCancelled(row(), [off({ cancelled: true })])).toBe(true)
    expect(allCancelled(row(), [off({ cancelled: true }), off()])).toBe(false)
    expect(allCancelled(row({ generated: false }), [])).toBe(false)
    expect(allCancelled(row(), [off({ cohort: { id: 'other', name: 'B' } })])).toBe(true)
    expect(needsClasses(row(), [off({ cancelled: true })])).toBe(true)
    expect(needsClasses(row(), [off()])).toBe(false)
    expect(needsClasses(row({ generated: false }), [])).toBe(true)
    expect(needsClasses(row({ generated: false, activeStudents: 0 }), [])).toBe(false)
  })
  it('kuliahSemesters leaves out semesters with no kuliah for any program of the kelas, but keeps the current pick', () => {
    expect(kuliahSemesters(row({ programs: ['d3'], maxSemester: 6 }), 2)).toEqual([1, 2, 5])
    expect(kuliahSemesters(row({ programs: ['d1', 'd3'], maxSemester: 6 }), 1)).toEqual([1, 2, 5])
    expect(kuliahSemesters(row({ programs: ['d2'], maxSemester: 4 }), 3)).toEqual([1, 2, 3])
  })
  // SAK-92: a D3 kelas back from magang a term late is proposed 3 (magang), and staff must still be able to pick 5
  it('canPickSemester: any kelas with In house students, whatever semester the plan proposes', () => {
    expect(canPickSemester(row({ proposedSemester: 3, packageCourses: 0 }))).toBe(true)
    expect(canPickSemester(row({ proposedSemester: 7, packageCourses: 0 }))).toBe(true)
    expect(canPickSemester(row({ activeStudents: 0 }))).toBe(false)
    expect(canPickSemester(row({ programs: [] }))).toBe(false)
  })
  // SAK-92: a kelas with no classes yet is proposed the semester typed on it, which never moves on by itself
  it('intakeNote: names the semester the intake reaches when it differs from the one picked', () => {
    expect(intakeNote(row({ intakeSemester: 6 }), 2)).toBe('Menurut tahun masuknya, kelas ini sekarang di semester 6, bukan 2.')
    expect(intakeNote(row({ intakeSemester: 6 }), 6)).toBeNull()
    expect(intakeNote(row({ intakeSemester: null }), 2)).toBeNull()
  })
  it('beforeIntakeNote: a kelas whose intake begins after the term gets its classes in its own first term (SAK-96)', () => {
    const ganjil = { academicYear: 2026, kind: 'ganjil' } as Parameters<typeof beforeIntakeNote>[0]
    const genap = { academicYear: 2026, kind: 'genap' } as Parameters<typeof beforeIntakeNote>[0]
    expect(beforeIntakeNote(ganjil, { intakeYear: 2026, intakeWave: 'non_reguler' })).toBe('Kelas ini baru mulai kuliah di Genap 2026/2027, setelah semester ini. Kelas kuliahnya dibuat di semester itu.')
    expect(beforeIntakeNote(genap, { intakeYear: 2027, intakeWave: 'reguler' })).toBe('Kelas ini baru mulai kuliah di Ganjil 2027/2028, setelah semester ini. Kelas kuliahnya dibuat di semester itu.')
    expect(beforeIntakeNote(ganjil, { intakeYear: 2026, intakeWave: 'reguler' })).toBeNull()
    expect(beforeIntakeNote(genap, { intakeYear: 2026, intakeWave: 'non_reguler' })).toBeNull()
  })
  it('classPrograms: the kelas programs whose kurikulum of its jurusan holds the course in that semester; unknown when none', () => {
    const pkg = (jurusanId: string, level: 'd1' | 'd2' | 'd3', semester: number, ids: string[]) => ({ jurusan: { id: jurusanId }, level, semester, courses: ids.map((id) => ({ id })) })
    const packages = [pkg('j', 'd1', 1, ['x']), pkg('j', 'd2', 1, ['x', 'y']), pkg('j', 'd3', 1, ['y']), pkg('k', 'd3', 1, ['x'])]
    const plan = [row({ programs: ['d1', 'd3'] })]
    const o = (courseId: string) => ({ cohort: { id: 'c' }, course: { id: courseId }, semester: 1 })
    expect(classPrograms(packages, plan, o('x'))).toEqual(['d1'])
    expect(classPrograms(packages, plan, o('y'))).toEqual(['d3'])
    expect(classPrograms(packages, plan, o('z'))).toBeUndefined()
    expect(classPrograms(packages, [], o('x'))).toBeUndefined()
  })
  it('editable', () => {
    expect(editable(term({ closed: true }))).toBe(false)
    expect(editable(term())).toBe(true)
  })
  it('a term ranked before a started one is not editable: it can never start', () => {
    const running = term({ id: 'r', academicYear: 2026, kind: 'genap', isActive: true })
    const older = term({ id: 'o', academicYear: 2026, kind: 'ganjil', name: 'Ganjil 2026/2027' })
    const later = term({ id: 'l', academicYear: 2027, kind: 'ganjil' })
    expect(editable(older, [running, older, later])).toBe(false)
    expect(lockedNote(older, [running, older])).toBe('Ganjil 2026/2027 lebih lama dari semester yang sudah berjalan, jadi tidak bisa dimulai dan hanya bisa dilihat.')
    expect(editable(older, [term({ ...running, isActive: false, closed: true }), older])).toBe(false)
    expect(editable(later, [running, older, later])).toBe(true)
    expect(editable(running, [running, later])).toBe(true)
    expect(lockedNote(term({ closed: true }), [])).toBe('Genap 2026/2027 sudah lewat, jadi hanya bisa dilihat.')
  })
  it('needsActiveTerm', () => {
    const input = (anyActiveTerm: boolean, isActive = false) => ({ term: term({ isActive }), plan: [], offerings: [], anyActiveTerm })
    expect(needsActiveTerm(input(false))).toBe(true)
    expect(needsActiveTerm(input(true))).toBe(false)
    expect(needsActiveTerm(input(true, true))).toBe(false)
  })
})

describe('nextTermCard', () => {
  const active = term({ id: 'a', academicYear: 2026, kind: 'ganjil', isActive: true, endsOn: '2027-01-31' })
  const next = term({ id: 'n', academicYear: 2026, kind: 'genap' })
  it('siapkan for an upcoming term', () => {
    expect(nextTermCard([active, next], '2026-11-21')).toEqual({ kind: 'siapkan', term: next })
  })
  it('ignores earlier and closed terms', () => {
    const old = term({ id: 'o', academicYear: 2025, kind: 'genap' })
    const closed = term({ id: 'c', closed: true })
    expect(nextTermCard([active, old, closed], '2026-11-21')).toBeNull()
  })
  it('saatnya at 59 days, null at 61', () => {
    expect(nextTermCard([active], '2026-12-03')).toEqual({ kind: 'saatnya' }) // 59 days
    expect(nextTermCard([active], '2026-12-01')).toBeNull() // 61 days
  })
  it('saatnya when the active term already ended; null without endsOn', () => {
    expect(nextTermCard([active], '2027-03-01')).toEqual({ kind: 'saatnya' })
    expect(nextTermCard([{ ...active, endsOn: null }], '2026-11-21')).toBeNull()
  })
  it('upcoming with no active term', () => {
    expect(nextTermCard([next], '2026-11-21')).toEqual({ kind: 'siapkan', term: next })
  })
})

describe('generateSummary', () => {
  type Item = components['schemas']['GenerateClassesResult']['items'][number]
  const item = (name: string, offeringsCreated: number, skipped: string | null = null): Item =>
    ({ cohort: { id: name, name }, semester: 2, offeringsCreated, enrollmentsCreated: 0, skipped }) as Item
  it('one line for all kelas, no skips', () => {
    expect(generateSummary([item('A', 3), item('B', 4)])).toEqual({ summary: '2 kelas: 7 kelas kuliah dibuat', skips: [] })
  })
  it('counts only kelas that were not skipped, and lists each skip', () => {
    expect(generateSummary([item('A', 3), item('B', 0, 'Kurikulum kosong'), item('C', 2)])).toEqual({
      summary: '2 kelas: 5 kelas kuliah dibuat; 1 dilewati',
      skips: ['B: Kurikulum kosong'],
    })
  })
  it('no summary when every kelas was skipped', () => {
    expect(generateSummary([item('A', 0, 'x'), item('B', 0, 'y')])).toEqual({ summary: null, skips: ['A: x', 'B: y'] })
  })
})

describe('offProposalWarning', () => {
  it('is null while every kelas keeps the proposed semester', () => {
    expect(offProposalWarning([{ name: 'A', semester: 2, proposed: 2 }])).toBeNull()
  })
  it('names each kelas changed from the proposal and what that means', () => {
    expect(offProposalWarning([{ name: 'A', semester: 2, proposed: 2 }, { name: 'FBS-26B', semester: 3, proposed: 2 }]))
      .toBe('FBS-26B: semester ke-3 (usulan ke-2). Kelas kuliahnya dibuat dari kurikulum semester yang dipilih, dan semesternya baru bisa diganti lagi setelah semua kelas kuliahnya dibatalkan.')
  })
  it('says the cancelled kelas kuliah of a kelas whose classes were all cancelled are deleted', () => {
    expect(offProposalWarning([{ name: 'A', semester: 3, proposed: 2 }, { name: 'B', semester: 3, proposed: 2, reopened: true }]))
      .toBe('A: semester ke-3 (usulan ke-2); B: semester ke-3 (usulan ke-2). Kelas kuliahnya dibuat dari kurikulum semester yang dipilih, dan semesternya baru bisa diganti lagi setelah semua kelas kuliahnya dibatalkan. Kelas kuliah yang dibatalkan di kelas B akan dihapus dan tidak bisa dipulihkan lagi dengan Pulihkan.')
  })
})

describe('noClassesReason', () => {
  const k = { studentCount: 3, inHouseCount: 2 }
  it('is null when Buat mata kuliah can run', () => {
    expect(noClassesReason(k, row({ proposedSemester: 1, maxSemester: 2, packageCourses: 4 }))).toBeNull()
  })
  it('says why, in the order staff can fix it', () => {
    expect(noClassesReason({ studentCount: 0, inHouseCount: 0 })).toMatch(/belum punya mahasiswa/)
    expect(noClassesReason({ studentCount: 1, inHouseCount: 0 }, row({ trainingStudents: 1 }))).toMatch(/^Kelas kuliah belum bisa dibuat: 1 mahasiswanya sedang magang/)
    expect(noClassesReason({ studentCount: 1, inHouseCount: 0 })).toMatch(/Cuti atau sudah Keluar/)
    expect(noClassesReason(k, row({ proposedSemester: 3, maxSemester: 2 }))).toMatch(/semester terakhir programnya \(semester ke-2\)/)
    expect(noClassesReason(k, row({ proposedSemester: 2, maxSemester: 2, packageCourses: 0, emptyPrograms: ['d3'] }))).toMatch(/kurikulum semester 2 .* masih kosong/)
  })
  it('names a magang or tugas akhir semester, which has no kelas kuliah, instead of an empty kurikulum (SPI, 2026-12-01)', () => {
    expect(noClassesReason(k, row({ programs: ['d1'], proposedSemester: 2, maxSemester: 2, packageCourses: 0 }))).toBe('Kelas kuliah tidak dibuat: semester 2 adalah semester magang untuk program kelas ini, jadi tidak ada mata kuliah.')
    expect(noKuliahKinds(row({ programs: ['d1', 'd3'], proposedSemester: 2, packageCourses: 0, emptyPrograms: ['d3'] }))).toBeNull()
    expect(noKuliahKinds(row({ programs: ['d3'], proposedSemester: 6, packageCourses: 0 }))).toBe('tugas akhir')
    expect(noKuliahKinds(row({ programs: ['d2'], proposedSemester: 2, maxSemester: 4, packageCourses: 3 }))).toBeNull()
  })
})

describe('coursePrograms', () => {
  it('names the programs whose kurikulum has the course in that semester, once each, in order', () => {
    const pkgs = [
      { level: 'd3' as const, semester: 1, courses: [{ id: 'a' }, { id: 'c' }] },
      { level: 'd1' as const, semester: 1, courses: [{ id: 'a' }, { id: 'b' }] },
      { level: 'd1' as const, semester: 2, courses: [{ id: 'c' }] },
    ]
    expect(coursePrograms(pkgs, 'a', 1)).toEqual(['d1', 'd3'])
    expect(coursePrograms(pkgs, 'c', 1)).toEqual(['d3'])
    expect(coursePrograms(pkgs, 'x', 1)).toEqual([])
  })
})

describe('pastMeetingsWarning', () => {
  const running = term({ isActive: true, startsOn: '2027-02-10' })
  const msg = 'Pertemuan untuk tanggal yang sudah lewat akan dibuat di setiap kelas kuliah, dengan absensi kosong.'
  it('warns when a running term starts earlier, before today WITA', () => {
    expect(pastMeetingsWarning(running, '2027-02-01', '2027-02-15')).toBe(msg)
  })
  it('stays quiet when the start does not move earlier, the new start is today or later, or the term never started', () => {
    expect(pastMeetingsWarning(running, '2027-02-10', '2027-02-15')).toBeNull()
    expect(pastMeetingsWarning(running, '2027-02-12', '2027-02-15')).toBeNull()
    expect(pastMeetingsWarning(running, '2027-02-05', '2027-02-05')).toBeNull()
    expect(pastMeetingsWarning(term({ startsOn: '2027-02-10' }), '2027-02-01', '2027-02-15')).toBeNull()
    expect(pastMeetingsWarning(term({ isActive: true, startsOn: null }), '2027-02-01', '2027-02-15')).toBeNull()
    expect(pastMeetingsWarning(running, '', '2027-02-15')).toBeNull()
  })
})

describe('endMeetingsWarning (SAK-74)', () => {
  const running = term({ isActive: true, endsOn: '2027-06-30' })
  it('warns when a running term ends earlier: meetings after it go or are flagged, and held ones or absensi refuse the save', () => {
    expect(endMeetingsWarning(running, '2027-06-15')).toBe('Pertemuan setelah tanggal selesai ini dihapus dari setiap kelas kuliah, kecuali yang sudah diubah: itu ditandai perlu dicek. Pertemuan yang sudah lewat atau sudah ada absensinya setelah tanggal ini membuat simpan ditolak.')
  })
  it('stays quiet when the end does not move earlier, or the term never started or is closed', () => {
    expect(endMeetingsWarning(running, '2027-06-30')).toBeNull()
    expect(endMeetingsWarning(running, '2027-07-15')).toBeNull()
    expect(endMeetingsWarning(term({ endsOn: '2027-06-30' }), '2027-06-15')).toBeNull()
    expect(endMeetingsWarning(term({ isActive: true, closed: true, endsOn: '2027-06-30' }), '2027-06-15')).toBeNull()
    expect(endMeetingsWarning(running, '')).toBeNull()
  })
})

describe('startWarnings', () => {
  const ganjil = term({ id: 'g', academicYear: 2026, kind: 'ganjil', name: 'Ganjil 2026/2027' })
  const genap = term({ id: 'n', academicYear: 2026, kind: 'genap', name: 'Genap 2026/2027', startsOn: '2027-02-01' })
  const typo = term({ id: 'x', academicYear: 2030, kind: 'ganjil', name: 'Ganjil 2030/2031', startsOn: '2030-08-01' })
  const running = term({ id: 'r', academicYear: 2025, kind: 'genap', isActive: true, closed: true })
  it('names every earlier term not started yet, which Mulai closes; not the running, closed or later ones', () => {
    const later = term({ id: 'l', academicYear: 2031, kind: 'ganjil' })
    const old = term({ id: 'o', academicYear: 2024, kind: 'ganjil', closed: true })
    expect(startWarnings(typo, [running, old, genap, ganjil, typo, later], '2030-07-01')).toEqual([
      'Ganjil 2026/2027 belum dimulai dan akan ditutup tanpa pernah berjalan; kelas kuliahnya tidak bisa dipakai lagi.',
      'Genap 2026/2027 belum dimulai dan akan ditutup tanpa pernah berjalan; kelas kuliahnya tidak bisa dipakai lagi.',
    ])
  })
  it('warns when the start is more than 60 days after today', () => {
    expect(startWarnings(genap, [genap], '2026-12-03')).toEqual([]) // 60 days
    expect(startWarnings(genap, [genap], '2026-12-02')).toEqual([`Tanggal mulainya ${formatTanggal('2027-02-01')}, lebih dari 60 hari lagi. Pastikan semesternya benar, karena Mulai semester tidak bisa diurungkan.`])
    expect(startWarnings({ ...genap, startsOn: null }, [], '2020-01-01')).toEqual([])
  })
})

describe('atSemester (Buat kelas kuliah, a semester other than the proposed one)', () => {
  const bySemester = [
    { semester: 1, emptyPrograms: [], packageCourses: 4 },
    { semester: 2, emptyPrograms: ['d3' as const], packageCourses: 3 },
    { semester: 5, emptyPrograms: ['d1' as const, 'd3' as const], packageCourses: 0 },
  ]
  const mixed = row({ programs: ['d1', 'd3'], generated: false, proposedSemester: 2, emptyPrograms: ['d3'], packageCourses: 3, bySemester })
  it('reads the picked semester\'s kurikulum, not the proposed one\'s (SAK-41)', () => {
    expect(atSemester(mixed, 1)).toMatchObject({ proposedSemester: 1, emptyPrograms: [], packageCourses: 4 })
    expect(canGetClasses(atSemester(mixed, 1))).toBe(true)
    // Empty for every program: not Siap dibuat
    expect(canGetClasses(atSemester(mixed, 5))).toBe(false)
  })
  it('the proposed semester, or one the plan has no line for, stays as it is', () => {
    expect(atSemester(mixed, 2)).toBe(mixed)
    expect(atSemester(mixed, 9)).toBe(mixed)
  })
})

describe('termDatesError', () => {
  it('a semester ends after it starts; a missing day is the form\'s to require', () => {
    expect(termDatesError('2026-08-01', '2027-01-31')).toBeUndefined()
    expect(termDatesError('2026-08-01', '2026-08-01')).toBe('Tanggal selesai harus setelah tanggal mulai')
    expect(termDatesError('2026-08-01', '2026-07-31')).toBe('Tanggal selesai harus setelah tanggal mulai')
    expect(termDatesError('', '2026-07-31')).toBeUndefined()
    expect(termDatesError('2026-08-01', '')).toBeUndefined()
  })
})

describe('freeText: a slot with no clash says only what was checked', () => {
  it('room and dosen', () => expect(freeText({ room: true, dosen: true })).toBe('✓ Ruang dan dosen kosong di jam ini'))
  it('no room picked yet', () => expect(freeText({ room: false, dosen: true })).toBe('✓ Dosen kosong di jam ini. Ruang belum dipilih.'))
  it('no dosen yet', () => expect(freeText({ room: true, dosen: false })).toBe('✓ Ruang kosong di jam ini. Dosen belum dipilih.'))
  it('neither: only the kelas itself was checked', () => expect(freeText({ room: false, dosen: false })).toBe('✓ Kelas ini kosong di jam ini. Ruang dan dosen belum dipilih.'))
})
