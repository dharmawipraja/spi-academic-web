import { expect, test } from 'vitest'
import { fileNameOf } from './download'

const res = (h?: string) => new Response('', { headers: h ? { 'content-disposition': h } : {} })

test('an export keeps the name the API gave it', () => {
  expect(fileNameOf(res('attachment; filename="wisuda-gelombang-1-2027-belum-bayar.xlsx"'), 'x.xlsx')).toBe('wisuda-gelombang-1-2027-belum-bayar.xlsx')
  expect(fileNameOf(res("attachment; filename=\"a.xlsx\"; filename*=UTF-8''wisuda%20satu.xlsx"), 'x.xlsx')).toBe('wisuda satu.xlsx')
  expect(fileNameOf(res(), 'wisuda.xlsx')).toBe('wisuda.xlsx')
})
