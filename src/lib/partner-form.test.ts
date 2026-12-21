import { expect, test } from 'vitest'
import { partnerFormSchema } from './partner-form'

test('a partner needs a name, a type and an MoU that does not end before it starts', () => {
  const ok = { name: ' Hotel Mulia Bali ', type: 'hotel', startDate: '2026-01-01', endDate: '2026-01-01' }
  expect(partnerFormSchema.parse(ok)).toEqual({ ...ok, name: 'Hotel Mulia Bali' })
  const issues = (over: object) => partnerFormSchema.safeParse({ ...ok, ...over }).error?.issues.map((i) => [i.path.join('.'), i.message])
  expect(issues({ endDate: '2025-12-31' })).toEqual([['endDate', 'Tanggal berakhir tidak boleh sebelum tanggal mulai']])
  expect(issues({ name: ' ', type: '', startDate: '', endDate: '' })).toEqual([
    ['name', 'Nama mitra wajib diisi'], ['type', 'Wajib dipilih'], ['startDate', 'Tanggal mulai wajib diisi'], ['endDate', 'Tanggal berakhir wajib diisi'],
  ])
})

test('Alamat and the PIC are optional, trimmed, and as long as the API takes', () => {
  const ok = { name: 'Hotel Mulia Bali', type: 'hotel', startDate: '2026-01-01', endDate: '2026-12-31' }
  expect(partnerFormSchema.parse({ ...ok, address: '', picName: '' })).toMatchObject({ address: '', picName: '' })
  expect(partnerFormSchema.parse({ ...ok, address: ' Jl. Nusa Dua ', picName: ' Kadek Ayu ' })).toMatchObject({ address: 'Jl. Nusa Dua', picName: 'Kadek Ayu' })
  const issues = (over: object) => partnerFormSchema.safeParse({ ...ok, ...over }).error?.issues.map((i) => [i.path.join('.'), i.message])
  expect(issues({ address: 'a'.repeat(501), picName: 'a'.repeat(201) })).toEqual([['address', 'Alamat paling panjang 500 karakter'], ['picName', 'Nama PIC paling panjang 200 karakter']])
  expect(issues({ address: 'a'.repeat(500), picName: 'a'.repeat(200) })).toBeUndefined()
})
