import { expect, test } from 'vitest'
import { ApiError } from './api/client'
import { importErrors } from './import-errors'

test('importErrors pulls row errors out of an IMPORT_INVALID error only', () => {
  const rows = [{ row: 3, column: 'SKS', message: 'SKS harus angka 1 sampai 20' }]
  expect(importErrors(new ApiError(422, 'IMPORT_INVALID', 'x', { errors: rows }))).toEqual(rows)
  expect(importErrors(new ApiError(422, 'VALIDATION_ERROR', 'x'))).toBeNull()
  expect(importErrors(new Error('x'))).toBeNull()
})
