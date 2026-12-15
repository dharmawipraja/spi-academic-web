import { expect, test } from 'vitest'
import { ASPECT_LABELS, boxState, changedRows, COMPONENT_LABELS, EXAM_WEIGHTS, finalText, graderChange, parseScoreInput, progressText, lulusRow, repeatedIds, rowMark, studentFinal, rowStatus, visibleComponents } from './nilai'
import { defined } from './test-support'

test('parseScoreInput reads a comma or point decimal, empty as null, and refuses out of range or over 2 decimals', () => {
  expect(parseScoreInput('54,5')).toBe(54.5)
  expect(parseScoreInput(' 54.5 ')).toBe(54.5)
  expect(parseScoreInput('')).toBeNull()
  expect(parseScoreInput('  ')).toBeNull()
  expect(parseScoreInput('0')).toBe(0)
  expect(parseScoreInput('100')).toBe(100)
  expect(parseScoreInput('100.01')).toBe('invalid')
  expect(parseScoreInput('54.555')).toBe('invalid')
  expect(parseScoreInput('-1')).toBe('invalid')
  expect(parseScoreInput('abc')).toBe('invalid')
})

test('visibleComponents drops weight 0 and keeps the fixed order', () => {
  expect(visibleComponents({ kehadiran: 0, tugas: 30, sikap: 0, praktik: 20, ujian: 50 })).toEqual(['tugas', 'praktik', 'ujian'])
  expect(COMPONENT_LABELS.kehadiran).toBe('Kehadiran')
})

test('progressText and finalText', () => {
  expect(progressText(18, 24)).toBe('nilai 18/24 lengkap')
  expect(finalText(null)).toBe('belum lengkap')
  expect(finalText(0)).toBe('0')
  expect(finalText(71.75)).toBe('71,75')
  expect(finalText(80)).toBe('80')
})

const w = { kehadiran: 0, tugas: 50, sikap: 0, praktik: 0, ujian: 50 }
const saved = [{ enrollmentId: 'a', scores: { kehadiran: null, tugas: 60, sikap: null, praktik: null, ujian: null } }]

// A typed cell keeps the value it had when typing began (base)
const typed = (text: string, base: number | null) => ({ text, base })

test('changedRows: clearing gives null, 0 is a real score, the saved value typed back drops out', () => {
  expect(changedRows(saved, { a: { tugas: typed('', 60) } }, w).rows).toEqual([{ enrollmentId: 'a', scores: { tugas: null }, before: { tugas: 60 } }])
  expect(changedRows(saved, { a: { ujian: typed('0', null) } }, w).rows).toEqual([{ enrollmentId: 'a', scores: { ujian: 0 }, before: { ujian: null } }])
  expect(changedRows(saved, { a: { tugas: typed('60', 60) } }, w)).toEqual({ rows: [], invalid: 0 })
})

test('changedRows: a weight-0 component is never sent and a bad entry counts invalid', () => {
  expect(changedRows(saved, { a: { sikap: typed('50', null) } }, w).rows).toEqual([])
  expect(changedRows(saved, { a: { ujian: typed('54,555', null) } }, w)).toEqual({ rows: [], invalid: 1 })
})

test('changedRows: `before` is the value when typing began, so a colleague\'s save the sheet reloaded since is refused, not overwritten', () => {
  // Typed 85 over an empty Ujian; a refetch then brought the colleague's 70
  const reloaded = [{ enrollmentId: 'a', scores: { ...defined(saved[0]).scores, ujian: 70 } }]
  expect(changedRows(reloaded, { a: { ujian: typed('85', null) } }, w).rows).toEqual([{ enrollmentId: 'a', scores: { ujian: 85 }, before: { ujian: null } }])
  // The colleague's value typed in: nothing to send
  expect(changedRows(reloaded, { a: { ujian: typed('70', null) } }, w).rows).toEqual([])
})

// The API counts one row of each course it lists (StudentCourseNilai.counts), so every course here has one
test('repeatedIds: only a not-counted row with a later attempt of the same code is diulang', () => {
  const terms = [
    { courses: [{ enrollmentId: 'a', code: 'X1', counts: false, final: null }, { enrollmentId: 'b', code: 'Y1', counts: true, final: 80 }] },
    { courses: [{ enrollmentId: 'c', code: 'X1', counts: true, final: 80 }, { enrollmentId: 'd', code: 'Z1', counts: true, final: null }] },
  ]
  expect([...repeatedIds(terms)]).toEqual([['a', 'diulang']])
})

// The API lists one term's rows of a course oldest first (term, course, then when the row was made)
test('repeatedIds: two programs\' rows of one course in one term: the older row is diulang when the newer one counts', () => {
  expect([...repeatedIds([{ courses: [{ enrollmentId: 'd1', code: 'X1', counts: false, final: null }, { enrollmentId: 'd2', code: 'X1', counts: true, final: 80 }] }])]).toEqual([['d1', 'diulang']])
})

test('repeatedIds: a newer row of the same term with no nilai after the older row passed is marked as passed before', () => {
  expect([...repeatedIds([{ courses: [{ enrollmentId: 'd1', code: 'X1', counts: true, final: 80 }, { enrollmentId: 'd2', code: 'X1', counts: false, final: null }] }])]).toEqual([['d2', 'sudah lulus sebelumnya']])
})

test('repeatedIds: a newer row with no nilai after a pass is not diulang but marked as passed before', () => {
  const terms = [{ courses: [{ enrollmentId: 'old', code: 'X1', counts: true, final: 80 }] }, { courses: [{ enrollmentId: 'new', code: 'X1', counts: false, final: null }] }]
  expect([...repeatedIds(terms)]).toEqual([['new', 'sudah lulus sebelumnya']])
})

test('repeatedIds: a newer row after a counted row that did not pass says the earlier nilai counts, not that it passed', () => {
  const terms = [{ courses: [{ enrollmentId: 'pass', code: 'X1', counts: false, final: 80 }] }, { courses: [{ enrollmentId: 'retake', code: 'X1', counts: true, final: 0 }] }, { courses: [{ enrollmentId: 'empty', code: 'X1', counts: false, final: null }] }]
  expect([...repeatedIds(terms)]).toEqual([['pass', 'diulang'], ['empty', 'nilai sebelumnya dihitung']])
})

test('rowMark: a row an earlier program holds for the later one is active and says so; a row left In house is marked left', () => {
  expect(rowMark({ left: false, continuedAs: null }, 'berhenti ikut')).toBeNull()
  expect(rowMark({ left: true, continuedAs: null }, 'berhenti ikut')).toEqual({ left: true, text: 'berhenti ikut' })
  expect(rowMark({ left: true, continuedAs: 'd2' }, 'berhenti ikut')).toEqual({ left: false, text: 'lanjut ke D2' })
})

test('rowStatus: a continued seat is In house; a left earlier row shows the later program\'s status unless that is In house elsewhere', () => {
  const row = (o: object) => ({ status: 'naik_program', left: true, continuedAs: null, laterStatus: null, ...o })
  expect(rowStatus(row({ continuedAs: 'd2', laterStatus: 'in_house' }))).toBe('in_house')
  expect(rowStatus(row({ laterStatus: 'cuti' }))).toBe('cuti')
  expect(rowStatus(row({ laterStatus: 'in_house' }))).toBe('naik_program')
  expect(rowStatus(row({}))).toBe('naik_program')
  expect(rowStatus(row({ status: 'cuti', left: false, laterStatus: 'keluar' }))).toBe('cuti')
})

test('EXAM_WEIGHTS mirrors the API: pembimbing 40/30/30, penguji 5 x 20, each summing to 100', () => {
  expect(EXAM_WEIGHTS.pembimbing).toEqual({ format: 40, bimbingan: 30, ketepatan: 30 })
  expect(Object.values(EXAM_WEIGHTS.penguji)).toEqual([20, 20, 20, 20, 20])
})

test('graderChange: a dosen pick goes without the typed boxes; Kosongkan is null alone, and no change on a row with no dosen is null', () => {
  const g = { role: 'penguji_2' as const, dosen: { id: 'd1' }, scores: { teori: 80 } }
  expect(graderChange(g, 'd1', { teori: typed('80', 80) })).toBeNull()
  // SAK-35: the new dosen clears the role's aspects, so the pick carries all five as shown (empty ones null), and the API
  // refuses it when the old dosen saved since (NILAI_BERUBAH)
  const shown = { pendahuluan: null, teori: 80, pembahasan: null, presentasi: null, materi: null }
  expect(graderChange(g, 'd2', { teori: typed('70', 80) })).toEqual({ dosenId: 'd2', before: shown })
  expect(graderChange({ ...g, scores: {} }, null, { teori: typed('70', null) })).toEqual({ dosenId: null })
  expect(graderChange({ ...g, dosen: null, scores: {} }, null, {})).toBeNull()
})

const penguji = { role: 'penguji_1' as const, dosen: { id: 'd' }, scores: { pendahuluan: 70 } }

test('graderChange: a penguji\'s typed aspect is sent as a number, a saved value typed back drops out', () => {
  expect(graderChange(penguji, undefined, { teori: typed('85', null) })).toEqual({ scores: { teori: 85 }, before: { teori: null } })
  expect(graderChange(penguji, undefined, { pendahuluan: typed('70', 70), teori: typed('', null) })).toBeNull()
  expect(graderChange(penguji, undefined, { pendahuluan: typed('', 70) })).toEqual({ scores: { pendahuluan: null }, before: { pendahuluan: 70 } })
  expect(graderChange(penguji, undefined, { teori: typed('101', null) })).toBe('invalid')
})

test('graderChange: `before` is the aspect when typing began, so a save reloaded since is refused, not overwritten', () => {
  // Typed 85 over an empty Teori; a refetch then brought Staf Akademik's 70
  expect(graderChange({ ...penguji, scores: { teori: 70 } }, undefined, { teori: typed('85', null) })).toEqual({ scores: { teori: 85 }, before: { teori: null } })
})

test('graderChange: a pembimbing ignores no-change boxes and another role\'s aspects, a new dosen goes without the boxes', () => {
  const pembimbing = { role: 'pembimbing' as const, dosen: { id: 'd' }, scores: { format: 90 } }
  expect(graderChange(pembimbing, undefined, { format: typed('90', 90), materi: typed('50', null) })).toBeNull()
  expect(graderChange(pembimbing, undefined, { ketepatan: typed('80,5', null) })).toEqual({ scores: { ketepatan: 80.5 }, before: { ketepatan: null } })
  expect(graderChange(pembimbing, 'e', { format: typed('10', 90) })).toEqual({ dosenId: 'e', before: { format: 90, bimbingan: null, ketepatan: null } })
  expect(ASPECT_LABELS.teori).toBe('Konsep dan landasan teori')
})

test('lulusRow: the row\'s own entry or a later one is Lulus', () => {
  expect(lulusRow({ status: 'lulus', laterStatus: null })).toBe(true)
  expect(lulusRow({ status: 'naik_program', laterStatus: 'lulus' })).toBe(true)
  expect(lulusRow({ status: 'naik_program', laterStatus: 'in_house' })).toBe(false)
  expect(lulusRow({ status: 'in_house', laterStatus: null })).toBe(false)
})

// SAK-50: a box typed back to its starting value is no change, so a newer saved value (an import, another save) shows
test('boxState: a typed value equal to its start shows a newer saved value; otherwise the typed text stays', () => {
  expect(boxState(80, undefined)).toEqual({ value: '80', changed: false, bad: false })
  // Typed back to 80 after clearing, then 90 was saved elsewhere: 90 shows
  expect(boxState(90, { text: '80', base: 80 })).toEqual({ value: '90', changed: false, bad: false })
  // Nothing saved since: the typed text stays as typed, even half way ("80,0" on the way to "80,05")
  expect(boxState(80, { text: '80,0', base: 80 })).toEqual({ value: '80,0', changed: false, bad: false })
  expect(boxState(80, { text: '85', base: 80 })).toEqual({ value: '85', changed: true, bad: false })
  expect(boxState(90, { text: '85', base: 80 })).toEqual({ value: '85', changed: true, bad: false })
  expect(boxState(null, { text: 'abc', base: null })).toEqual({ value: 'abc', changed: false, bad: true })
})

test('a student\'s own final reads as the number, belum lengkap until complete, and tidak lulus in words at 0 (SAK-6)', () => {
  expect(studentFinal(85.5)).toEqual({ text: '85,5', failed: false })
  expect(studentFinal(null)).toEqual({ text: 'belum lengkap', failed: false })
  expect(studentFinal(0)).toEqual({ text: '0 · tidak lulus', failed: true })
})
