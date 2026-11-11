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
