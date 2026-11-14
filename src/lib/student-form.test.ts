import { describe, expect, it, test } from 'vitest'
import { changedFields, continueFormSchema, parseAmount, phoneOk, remaining, studentFormSchema, studentPatch, toPayment } from './student-form'

describe('parseAmount', () => {
  it('reads digits and dotted thousands', () => {
    expect(parseAmount('')).toBe(0)
    expect(parseAmount('4500000')).toBe(4500000)
    expect(parseAmount('4.500.000')).toBe(4500000)
  })
  it('rejects anything else', () => {
    for (const s of ['4,5', '-1', '1.5', 'abc', '4.50']) expect(parseAmount(s)).toBeNaN()
  })
})

describe('changedFields', () => {
  it('returns only changed fields, including a cleared kelas', () => {
    expect(changedFields({ a: 1, b: null, c: 'x' }, { a: 1, b: null, c: 'y' })).toEqual({ c: 'y' })
    expect(changedFields({ cohortId: 'k' as string | null }, { cohortId: null })).toEqual({ cohortId: null })
  })
})

describe('studentFormSchema', () => {
  const ok = { nim: ' d3fbs-001 ', name: 'A', gender: 'l', status: 'in_house', statusSince: '', statusReason: '', intakeYear: '2025', nik: '', angkatan: '', level: 'd3', jurusanId: 'j', totalFee: '0', paidAmount: '0', email: '', phone: '', cohortId: 'none', ojtPartnerId: 'none', supervisorId: 'none' }
  it('keeps Sudah dibayar within Total bayar', () => {
    const over = studentFormSchema.safeParse({ ...ok, totalFee: '4.000.000', paidAmount: '4.500.000' })
    expect(over.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['paidAmount', 'Sudah dibayar tidak boleh lebih dari Total bayar']])
    expect(studentFormSchema.safeParse({ ...ok, totalFee: '20.000.000', paidAmount: '15.500.000' }).success).toBe(true)
  })
  it('Sudah dibayar needs a Total bayar, and both must be numbers', () => {
    const r = studentFormSchema.safeParse({ ...ok, totalFee: '', paidAmount: '100' })
    expect(r.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['paidAmount', 'Isi Total bayar dulu']])
    expect(studentFormSchema.safeParse({ ...ok, totalFee: '', paidAmount: '' }).success).toBe(true)
    expect(studentFormSchema.safeParse({ ...ok, totalFee: 'abc', paidAmount: '0' }).error?.issues.map((i) => i.path.join('.'))).toEqual(['totalFee'])
  })
  it('upper-cases the NIM', () => {
    expect(studentFormSchema.parse(ok).nim).toBe('D3FBS-001')
  })
  it('requires gender, program and jurusan to be chosen', () => {
    const r = studentFormSchema.safeParse({ ...ok, gender: '', level: '', jurusanId: '' })
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Wajib dipilih', 'Wajib dipilih', 'Wajib dipilih'])
  })
  it('takes a 16-digit NIK and an angkatan number, or neither', () => {
    expect(studentFormSchema.parse({ ...ok, nik: ' 5171014501070001 ', angkatan: '25' })).toMatchObject({ nik: '5171014501070001', angkatan: '25' })
    const r = studentFormSchema.safeParse({ ...ok, nik: '517101450107', angkatan: '2025' })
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
  it('asks for the next program, jurusan and tahun masuk; angkatan and kelas may stay empty', () => {
    const ok = { level: 'd2', jurusanId: 'j', intakeYear: '2027', angkatan: '', cohortId: 'none' }
    expect(continueFormSchema.safeParse(ok).success).toBe(true)
    expect(continueFormSchema.safeParse({ ...ok, level: '' }).error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['level', 'Wajib dipilih']])
    expect(continueFormSchema.safeParse({ ...ok, angkatan: '2027' }).success).toBe(false)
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

test('the phone check matches the API: spreadsheet and local spellings pass, too short or foreign fail', () => {
  for (const ok of ['081234567890', '81234567890', '6281234567890', '+62 812-3456-7890', '0812.3456.789']) expect(phoneOk(ok), ok).toBe(true)
  for (const bad of ['0812', '12345678901', '+6512345678', 'abc', '0812345678901234']) expect(phoneOk(bad), bad).toBe(false)
})
