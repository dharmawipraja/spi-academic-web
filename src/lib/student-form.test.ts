import { describe, expect, it } from 'vitest'
import { changedFields, parseAmount, paymentFormSchema, remaining, studentFormSchema, toPayment } from './student-form'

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
  const ok = { nim: ' d3fbs-001 ', name: 'A', gender: 'l', status: 'in_house', intakeYear: '2025', nik: '', angkatan: '', level: 'd3', jurusanId: 'j', totalFee: '0', paidAmount: '0', email: '', phone: '', cohortId: 'none', ojtPartnerId: 'none', supervisorId: 'none' }
  it('keeps Sudah dibayar within Total bayar', () => {
    const over = studentFormSchema.safeParse({ ...ok, totalFee: '4.000.000', paidAmount: '4.500.000' })
    expect(over.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['paidAmount', 'Sudah dibayar tidak boleh lebih dari Total bayar']])
    expect(studentFormSchema.safeParse({ ...ok, totalFee: '20.000.000', paidAmount: '15.500.000' }).success).toBe(true)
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

describe('paymentFormSchema', () => {
  it('checks the two amounts the same way as the full form', () => {
    const over = paymentFormSchema.safeParse({ totalFee: '100', paidAmount: '200' })
    expect(over.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['paidAmount', 'Sudah dibayar tidak boleh lebih dari Total bayar']])
    expect(paymentFormSchema.safeParse({ totalFee: 'abc', paidAmount: '0' }).error?.issues.map((i) => i.path.join('.'))).toEqual(['totalFee'])
    expect(paymentFormSchema.parse({ totalFee: '20.000.000', paidAmount: '' })).toEqual({ totalFee: '20.000.000', paidAmount: '' })
  })
  it('works out Sisa bayar for the hint, or nothing while an amount is not a number', () => {
    expect(remaining('20.000.000', '15.500.000')).toBe(4500000)
    expect(remaining('20.000.000', '')).toBe(20000000)
    expect(remaining('abc', '0')).toBeNaN()
    expect(remaining('', '')).toBeNaN()
  })
  it('Sudah dibayar needs a Total bayar', () => {
    const r = paymentFormSchema.safeParse({ totalFee: '', paidAmount: '100' })
    expect(r.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['paidAmount', 'Isi Total bayar dulu']])
    expect(paymentFormSchema.safeParse({ totalFee: '', paidAmount: '' }).success).toBe(true)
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
