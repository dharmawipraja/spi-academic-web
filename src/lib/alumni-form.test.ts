import { expect, test } from 'vitest'
import { alumniBody, alumniFormSchema } from './alumni-form'

test('the workplace is asked for Landbase and Onboard, and dropped for Alumni', () => {
  const parse = (v: object) => alumniFormSchema.safeParse({ alumniStatus: 'landbase', workplace: '', since: '2027-01-05', ...v })
  expect(parse({}).error?.issues[0]).toMatchObject({ path: ['workplace'], message: 'Tempat kerja wajib diisi' })
  expect(parse({ workplace: '   ' }).success).toBe(false)
  expect(parse({ workplace: 'Hotel A', since: '' }).error?.issues[0]).toMatchObject({ path: ['since'], message: 'Tanggal wajib diisi' })
  const target = { ids: ['a'] }
  expect(alumniBody(parse({ workplace: ' The Mulia Resort ' }).data!, target)).toEqual({ target, alumniStatus: 'landbase', workplace: 'The Mulia Resort', since: '2027-01-05' })
  expect(alumniBody(parse({ alumniStatus: 'alumni', workplace: 'Hotel lama' }).data!, target)).toEqual({ target, alumniStatus: 'alumni', workplace: null, since: '2027-01-05' })
})
