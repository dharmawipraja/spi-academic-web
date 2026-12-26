import { expect, test } from 'vitest'
import { bulkStatusBodies } from './bulk-status'

const target = { ids: ['a', 'b'] }
const of = (o: Partial<Parameters<typeof bulkStatusBodies>[0]> = {}) => bulkStatusBodies({ target, picked: 'cuti', reason: '', since: '2026-10-01', ...o })

test('the preview leaves out the Alasan, so typing it asks for no new one; the save sends it trimmed', () => {
  const typed = of({ reason: ' Sakit ' })
  expect(typed.preview).toEqual({ target, status: 'cuti', since: '2026-10-01' })
  expect(typed.preview).toEqual(of().preview)
  expect(typed.apply).toEqual({ target, status: 'cuti', since: '2026-10-01', reason: 'Sakit' })
})

test('Cuti and Keluar wait for their Alasan; In house has none and drops one typed before', () => {
  expect(of().missingReason).toBe(true)
  expect(of({ picked: 'keluar', reason: '  ' }).missingReason).toBe(true)
  expect(of({ reason: 'Sakit' }).missingReason).toBe(false)
  const inHouse = of({ picked: 'in_house', reason: 'Sakit' })
  expect(inHouse.missingReason).toBe(false)
  expect(inHouse.apply).toEqual({ target, status: 'in_house', since: '2026-10-01' })
})

test('with nothing picked there is a preview, for who is selected, and nothing to save', () => {
  const none = of({ picked: '' })
  expect(none.preview).toMatchObject({ target, since: '2026-10-01' })
  expect(none.apply).toBeNull()
  expect(none.missingReason).toBe(false)
})
