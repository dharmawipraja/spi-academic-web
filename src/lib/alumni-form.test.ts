import { expect, test } from 'vitest'
import { alumniBody, alumniFormSchema } from './alumni-form'

test('the workplace is asked for Landbase and Onboard, and dropped for Alumni', () => {
  const parse = (v: object) => alumniFormSchema.safeParse({ alumniStatus: 'landbase', workplace: '', since: '2026-01-05', ...v })
  expect(parse({}).error?.issues[0]).toMatchObject({ path: ['workplace'], message: 'Tempat kerja wajib diisi' })
  expect(parse({ workplace: '   ' }).success).toBe(false)
  expect(parse({ workplace: 'Hotel A', since: '' }).error?.issues[0]).toMatchObject({ path: ['since'], message: 'Tanggal wajib diisi' })
  const target = { ids: ['a'] }
  expect(alumniBody(parse({ workplace: ' The Mulia Resort ' }).data!, target)).toEqual({ target, alumniStatus: 'landbase', workplace: 'The Mulia Resort', since: '2026-01-05' })
  expect(alumniBody(parse({ alumniStatus: 'alumni', workplace: 'Hotel lama' }).data!, target)).toEqual({ target, alumniStatus: 'alumni', workplace: null, since: '2026-01-05' })
})

// The owner (2026-11-14): Status alumni starts on the day it is recorded or earlier
test('the alumni Sejak refuses a day after today, or before 2000', () => {
  const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date(Date.now() + 86_400_000))
  const issue = (since: string) => alumniFormSchema.safeParse({ alumniStatus: 'alumni', workplace: '', since }).error?.issues[0]
  expect(issue(tomorrow)).toMatchObject({ path: ['since'], message: 'Tanggal Sejak tidak boleh melewati hari ini' })
  expect(issue('1999-12-31')).toMatchObject({ path: ['since'], message: 'Tanggal Sejak paling awal 1 Januari 2000; periksa tahunnya' })
})
