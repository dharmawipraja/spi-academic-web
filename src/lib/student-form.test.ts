import { describe, expect, it, test } from 'vitest'
import { canCancelContinue, canContinue, changedFields, continueFormSchema, dataDiriSchema, errorField, kelasMove, levelsAbove, levelsBelow, magangSchema, newStudentSchema, parseAmount, paymentSchema, phoneOk, programSchema, remaining, statusBody, statusOptions, statusSchemaFor, studentPatch, toPayment } from './student-form'

describe('parseAmount', () => {
  it('reads digits, dotted thousands, a leading Rp and spaces', () => {
    for (const s of ['20000000', '20.000.000', 'Rp 20.000.000', 'Rp. 20.000.000', 'rp20000000', 'RP 20 000 000', ' 20 000 000 ']) expect(parseAmount(s), s).toBe(20_000_000)
    expect(parseAmount('')).toBe(0)
  })
  it('rejects anything else', () => {
    for (const s of ['4,5', '-1', '1.5', 'abc', '4.50', '20,000,000', '20.000.000,00', '2jt', 'Rp', 'Rp -5']) expect(parseAmount(s), s).toBeNaN()
  })
  it('says what it accepts', () => {
    expect(paymentSchema.safeParse({ totalFee: '2jt', paidAmount: '' }).error?.issues.map((i) => i.message)).toEqual(['Isi angka, contoh 20.000.000'])
  })
})

it('each card validates only its own fields, and Tambah has no status or placement', () => {
  expect(Object.keys(dataDiriSchema.shape).sort()).toEqual(['email', 'gender', 'name', 'nik', 'nim', 'phone'])
  expect(Object.keys(programSchema.shape).sort()).toEqual(['angkatan', 'cameFromLevel', 'cohortId', 'intakeYear', 'jurusanId', 'level'])
  expect(Object.keys(magangSchema.shape).sort()).toEqual(['ojtPartnerId', 'supervisorId'])
  expect(Object.keys(paymentSchema.shape).sort()).toEqual(['paidAmount', 'totalFee'])
  for (const k of ['status', 'statusSince', 'statusReason', 'ojtPartnerId', 'supervisorId']) expect(Object.keys(newStudentSchema.shape)).not.toContain(k)
})

describe('errorField', () => {
  const DATA_DIRI = Object.keys(dataDiriSchema.shape)
  const PROGRAM = Object.keys(programSchema.shape)
  const MAGANG = Object.keys(magangSchema.shape)
  const STATUS = Object.keys(statusSchemaFor().shape)
  it('puts an API refusal under the field of the card that sent it', () => {
    expect(errorField({ code: 'NIM_TAKEN' }, DATA_DIRI)).toBe('nim')
    expect(errorField({ code: 'SAME_PROGRAM' }, PROGRAM)).toBe('level')
    expect(errorField({ code: 'SAME_PROGRAM' }, STATUS)).toBe('status')
    expect(errorField({ code: 'PLACEMENT_REQUIRED' }, STATUS)).toBe('status')
    expect(errorField({ code: 'PLACEMENT_REQUIRED' }, MAGANG)).toBe('ojtPartnerId')
    expect(errorField({ code: 'PAID_OVER_TOTAL' }, Object.keys(paymentSchema.shape))).toBe('paidAmount')
  })
  it('leaves a refusal about another card, or an unknown one, to the card error line', () => {
    expect(errorField({ code: 'NIM_TAKEN' }, PROGRAM)).toBeUndefined()
    expect(errorField({ code: 'SOMETHING_ELSE' }, DATA_DIRI)).toBeUndefined()
  })
  it('reads the field a VALIDATION_ERROR names', () => {
    expect(errorField({ code: 'VALIDATION_ERROR', details: [{ path: ['phone'] }] }, DATA_DIRI)).toBe('phone')
    expect(errorField({ code: 'VALIDATION_ERROR', details: [{ path: ['phone'] }] }, PROGRAM)).toBeUndefined()
  })
})

describe('statusOptions', () => {
  const placed = { ojtPartner: { id: 'p', name: 'P' }, supervisor: { id: 'd', name: 'D' } }
  it('offers Training only with both a tempat OJT and a pembimbing, or when it is already the status', () => {
    expect(statusOptions({ status: 'in_house', ojtPartner: null, supervisor: null })).toEqual(['in_house', 'cuti', 'keluar'])
    expect(statusOptions({ status: 'in_house', ...placed, supervisor: null })).toEqual(['in_house', 'cuti', 'keluar'])
    expect(statusOptions({ status: 'in_house', ...placed })).toEqual(['in_house', 'training', 'cuti', 'keluar'])
    expect(statusOptions({ status: 'training', ojtPartner: null, supervisor: null })).toEqual(['in_house', 'training', 'cuti', 'keluar'])
  })
})

describe('changedFields', () => {
  it('returns only changed fields, including a cleared kelas', () => {
    expect(changedFields({ a: 1, b: null, c: 'x' }, { a: 1, b: null, c: 'y' })).toEqual({ c: 'y' })
    expect(changedFields({ cohortId: 'k' as string | null }, { cohortId: null })).toEqual({ cohortId: null })
  })
})

describe('newStudentSchema', () => {
  const ok = { nim: ' d3fbs-001 ', name: 'A', gender: 'l', intakeYear: '2025', nik: '', angkatan: '25', level: 'd3', jurusanId: 'j', totalFee: '0', paidAmount: '0', email: '', phone: '081234567890', cohortId: 'k' }
  it('keeps Sudah dibayar within Total bayar', () => {
    const over = newStudentSchema.safeParse({ ...ok, totalFee: '4.000.000', paidAmount: '4.500.000' })
    expect(over.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['paidAmount', 'Sudah dibayar tidak boleh lebih dari Total bayar']])
    expect(newStudentSchema.safeParse({ ...ok, totalFee: '20.000.000', paidAmount: '15.500.000' }).success).toBe(true)
  })
  it('Sudah dibayar needs a Total bayar, and both must be numbers', () => {
    const r = newStudentSchema.safeParse({ ...ok, totalFee: '', paidAmount: '100' })
    expect(r.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['paidAmount', 'Isi Total bayar dulu']])
    expect(newStudentSchema.safeParse({ ...ok, totalFee: '', paidAmount: '' }).success).toBe(true)
    expect(newStudentSchema.safeParse({ ...ok, totalFee: 'abc', paidAmount: '0' }).error?.issues.map((i) => i.path.join('.'))).toEqual(['totalFee'])
  })
  it('asks for the NIM when it is empty', () => {
    const r = newStudentSchema.safeParse({ ...ok, nim: ' ' })
    expect(r.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['nim', 'NIM wajib diisi']])
  })
  it('upper-cases the NIM', () => {
    expect(newStudentSchema.parse(ok).nim).toBe('D3FBS-001')
  })
  it('requires gender, program and jurusan to be chosen', () => {
    const r = newStudentSchema.safeParse({ ...ok, gender: '', level: '', jurusanId: '' })
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Wajib dipilih', 'Wajib dipilih', 'Wajib dipilih'])
  })
  it('requires Angkatan and No HP; Kelas may stay empty for now', () => {
    const r = newStudentSchema.safeParse({ ...ok, angkatan: ' ', phone: '' })
    expect(r.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['angkatan', 'Angkatan wajib diisi'], ['phone', 'No HP wajib diisi']])
    expect(newStudentSchema.safeParse({ ...ok, cohortId: 'none' }).success).toBe(true)
  })
  it('takes a 16-digit NIK or none, and an angkatan number', () => {
    expect(newStudentSchema.parse({ ...ok, nik: ' 5171014501070001 ', angkatan: '25' })).toMatchObject({ nik: '5171014501070001', angkatan: '25' })
    const r = newStudentSchema.safeParse({ ...ok, nik: '517101450107', angkatan: '2025' })
    expect(r.error?.issues.map((i) => i.path.join('.'))).toEqual(['nik', 'angkatan'])
  })
})

describe('remaining', () => {
  it('works out Sisa bayar for the hint, or nothing while an amount is not a number', () => {
    expect(remaining('20.000.000', '15.500.000')).toBe(4500000)
    expect(remaining('20.000.000', '')).toBe(20000000)
    expect(remaining('abc', '0')).toBeNaN()
    expect(remaining('', '')).toBeNaN()
  })
})

describe('toPayment', () => {
  it('a blank Total bayar is belum diisi', () => {
    expect(toPayment('', '')).toEqual({ totalFee: null, paidAmount: null })
    expect(toPayment('20.000.000', '')).toEqual({ totalFee: 20000000, paidAmount: 0 })
    expect(toPayment('0', '')).toEqual({ totalFee: 0, paidAmount: 0 })
    expect(toPayment('20.000.000', '15.500.000')).toEqual({ totalFee: 20000000, paidAmount: 15500000 })
  })
})

describe('continueFormSchema', () => {
  it('asks for the next program, jurusan, tahun masuk and angkatan; the kelas may stay empty', () => {
    const ok = { level: 'd2', jurusanId: 'j', intakeYear: '2027', angkatan: '27', cohortId: 'k', totalFee: '' }
    expect(continueFormSchema.safeParse(ok).success).toBe(true)
    expect(continueFormSchema.safeParse({ ...ok, level: '' }).error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['level', 'Wajib dipilih']])
    expect(continueFormSchema.safeParse({ ...ok, angkatan: '2027' }).success).toBe(false)
    expect(continueFormSchema.safeParse({ ...ok, angkatan: '' }).error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['angkatan', 'Angkatan wajib diisi']])
    expect(continueFormSchema.safeParse({ ...ok, cohortId: 'none' }).success).toBe(true)
  })
  it('takes Total bayar baru blank or as digits with dotted thousands, and refuses anything else', () => {
    const ok = { level: 'd2', jurusanId: 'j', intakeYear: '2027', angkatan: '27', cohortId: 'k' }
    expect(continueFormSchema.safeParse({ ...ok, totalFee: '' }).success).toBe(true)
    expect(continueFormSchema.safeParse({ ...ok, totalFee: '3.000.000' }).success).toBe(true)
    expect(continueFormSchema.safeParse({ ...ok, totalFee: '3,5 juta' }).error?.issues.map((i) => i.path.join('.'))).toEqual(['totalFee'])
  })
})

describe('studentPatch', () => {
  const cuti = { name: 'Ayu', status: 'cuti', statusSince: '2026-10-01' as string | undefined, statusReason: 'Masalah biaya' as string | undefined }
  it('sends only the name when only the name changed, also for an imported student with no Sejak', () => {
    expect(studentPatch(cuti, { ...cuti, name: 'Ayu L' })).toEqual({ name: 'Ayu L' })
    const imported = { ...cuti, status: 'in_house', statusSince: undefined, statusReason: undefined }
    expect(studentPatch(imported, { ...imported, name: 'Ayu L' })).toEqual({ name: 'Ayu L' })
  })
  it('sends nothing when the status was changed and put back', () => {
    expect(studentPatch(cuti, { ...cuti })).toEqual({})
  })
  it('a status change carries the Sejak typed, even the same day as before', () => {
    expect(studentPatch(cuti, { ...cuti, status: 'keluar', statusReason: 'Pindah' })).toEqual({ status: 'keluar', statusSince: '2026-10-01', statusReason: 'Pindah' })
  })
  it('a status change carries the alasan, even the same words as before', () => {
    expect(studentPatch(cuti, { ...cuti, status: 'keluar', statusSince: '2026-11-12' })).toEqual({ status: 'keluar', statusSince: '2026-11-12', statusReason: 'Masalah biaya' })
  })
  it('a correction of Sejak alone sends only Sejak', () => {
    expect(studentPatch(cuti, { ...cuti, statusSince: '2026-09-15' })).toEqual({ statusSince: '2026-09-15' })
  })
})

describe('statusBody', () => {
  type S = Parameters<typeof statusBody>[0]
  const cuti: S = { status: 'cuti', statusSince: '2026-10-01', statusReason: 'Masalah biaya' }
  it('a correction of Sejak alone sends only Sejak', () => {
    expect(statusBody(cuti, { ...cuti, statusSince: '2026-09-15' })).toEqual({ statusSince: '2026-09-15' })
  })
  it('a status change carries its Sejak and alasan', () => {
    expect(statusBody(cuti, { status: 'keluar', statusSince: '2026-11-12', statusReason: ' Pindah ' })).toEqual({ status: 'keluar', statusSince: '2026-11-12', statusReason: 'Pindah' })
  })
  it('leaving Cuti drops the emptied alasan instead of sending a key for it', () => {
    const body = statusBody(cuti, { status: 'in_house', statusSince: '2026-11-12', statusReason: '' })
    expect(body).toEqual({ status: 'in_house', statusSince: '2026-11-12' })
    expect('statusReason' in body).toBe(false)
  })
  it('an imported entry with no Sejak getting one sends only Sejak', () => {
    const imported: S = { status: 'in_house', statusSince: '', statusReason: '' }
    expect(statusBody(imported, { ...imported, statusSince: '2026-11-01' })).toEqual({ statusSince: '2026-11-01' })
  })
  it('sends nothing when nothing changed', () => {
    expect(statusBody(cuti, { ...cuti })).toEqual({})
  })
  it('sends nothing when Sejak is cleared on an unchanged status', () => {
    expect(statusBody(cuti, { ...cuti, statusSince: '' })).toEqual({})
  })
  it('sends nothing when the alasan is cleared on an unchanged Cuti', () => {
    expect(statusBody(cuti, { ...cuti, statusReason: '' })).toEqual({})
  })
})

test('the phone check matches the API: spreadsheet and local spellings pass, too short or foreign fail', () => {
  for (const ok of ['081234567890', '81234567890', '6281234567890', '+62 812-3456-7890', '0812.3456.789']) expect(phoneOk(ok), ok).toBe(true)
  for (const bad of ['0812', '12345678901', '+6512345678', 'abc', '0812345678901234']) expect(phoneOk(bad), bad).toBe(false)
})

describe('Sejak', () => {
  const ok = { status: 'cuti', statusSince: '2026-10-01', statusReason: 'Sakit' }
  const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date(Date.now() + 86_400_000))
  const messages = (r: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) => r.error?.issues.filter((i) => i.path[0] === 'statusSince').map((i) => i.message)

  it('refuses a day after today, or before 2000, on a new student', () => {
    expect(messages(statusSchemaFor().safeParse({ ...ok, statusSince: tomorrow }))).toEqual(['Tanggal Sejak tidak boleh melewati hari ini'])
    expect(messages(statusSchemaFor().safeParse({ ...ok, statusSince: '0202-08-01' }))).toEqual(['Tanggal Sejak paling awal 1 Januari 2000; periksa tahunnya'])
    expect(statusSchemaFor().safeParse({ ...ok, statusSince: '' }).success).toBe(true)
  })

  // Older releases took any date; a save that doesn't touch the status or its Sejak doesn't send it, so it may stay
  it('keeps a stored Sejak the old release allowed while the status and the date stay as they were', () => {
    const kept = statusSchemaFor({ status: 'cuti', statusSince: tomorrow })
    expect(kept.safeParse({ ...ok, statusSince: tomorrow }).success).toBe(true)
    expect(messages(kept.safeParse({ ...ok, status: 'keluar', statusSince: tomorrow }))).toEqual(['Tanggal Sejak tidak boleh melewati hari ini'])
    expect(statusSchemaFor({ status: 'cuti', statusSince: '0202-08-01' }).safeParse({ ...ok, statusSince: '0202-08-01' }).success).toBe(true)
  })
})

// The API moves a student's kelas kuliah only for an In house student going to another kelas; otherwise they leave the
// old kelas's classes and join none (round 4's M1: the note said "ikut pindah" for a student left with no kelas)
describe('kelasMove', () => {
  const base = { from: 'a', to: 'b', toName: 'FBS D1 2026 B', status: 'in_house', cleared: false }
  it('says nothing when the kelas stays', () => {
    expect(kelasMove({ ...base, to: 'a' })).toBeNull()
  })
  it('moves the classes along for an In house student going to another kelas', () => {
    expect(kelasMove(base)).toEqual({ note: 'Kelas kuliahnya ikut pindah ke kelas FBS D1 2026 B.', toast: 'kelas kuliahnya ikut pindah ke FBS D1 2026 B' })
    expect(kelasMove({ ...base, from: null })).toEqual({ note: 'Ia masuk kelas kuliah kelas FBS D1 2026 B.', toast: 'ia masuk kelas kuliah FBS D1 2026 B' })
  })
  it('says the classes are lost when the kelas becomes empty, and why when a program change emptied it', () => {
    expect(kelasMove({ ...base, to: null, toName: undefined })).toEqual({ note: 'Ia keluar dari kelas kuliah kelas lamanya dan tidak masuk kelas kuliah lain.', toast: 'ia keluar dari kelas kuliah kelas lamanya' })
    expect(kelasMove({ ...base, to: null, toName: undefined, cleared: true })?.note).toBe('Kelas dikosongkan karena tahun masuk, jurusan atau program berubah. Ia keluar dari kelas kuliah kelas lamanya dan tidak masuk kelas kuliah lain.')
  })
  it('joins no classes for a student who is not In house, a Lulus one included', () => {
    for (const status of ['training', 'cuti', 'keluar', 'lulus']) {
      expect(kelasMove({ ...base, status })).toEqual({ note: 'Ia keluar dari kelas kuliah kelas lamanya. Kelas kuliah kelas FBS D1 2026 B hanya diikuti mahasiswa In house.', toast: 'ia keluar dari kelas kuliah kelas lamanya' })
    }
  })
})

type S = Parameters<typeof canContinue>[0]
const base = { status: 'in_house', level: 'd1', hasLaterProgram: false, origin: { kind: 'baru' }, ojtPartner: null, supervisor: null, graduation: null } as unknown as S
const s = (o: object) => ({ ...base, ...o }) as S

describe('levelsAbove', () => {
  it('lists the higher programs', () => {
    expect(levelsAbove('d1')).toEqual(['d2', 'd3'])
    expect(levelsAbove('d2')).toEqual(['d3'])
    expect(levelsAbove('d3')).toEqual([])
  })
})

describe('canContinue', () => {
  it('is true for In house, Cuti and Lulus below D3', () => {
    for (const status of ['in_house', 'cuti', 'lulus']) expect(canContinue(s({ status }))).toBe(true)
  })
  it('is false for Training, Keluar, Naik program, D3 and a student with a later program', () => {
    for (const status of ['training', 'keluar', 'naik_program']) expect(canContinue(s({ status }))).toBe(false)
    expect(canContinue(s({ level: 'd3' }))).toBe(false)
    expect(canContinue(s({ hasLaterProgram: true }))).toBe(false)
  })
})

describe('canCancelContinue', () => {
  const lanjut = { origin: { kind: 'lanjut' } }
  it('is true only for an untouched In house continued entry', () => {
    expect(canCancelContinue(s(lanjut))).toBe(true)
    expect(canCancelContinue(s({}))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, status: 'cuti' }))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, hasLaterProgram: true }))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, ojtPartner: { id: 'x' } }))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, supervisor: { id: 'x' } }))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, graduation: { roundId: null } }))).toBe(false)
  })
})

describe('levelsBelow', () => {
  it('lists the lower programs', () => {
    expect(levelsBelow('d1')).toEqual([])
    expect(levelsBelow('d2')).toEqual(['d1'])
    expect(levelsBelow('d3')).toEqual(['d1', 'd2'])
  })
})
