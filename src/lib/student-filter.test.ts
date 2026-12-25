import { describe, expect, it, test } from 'vitest'
import { employeeSearch } from './employee-filter'
import { FACETS, MAGANG_FACETS, MORE_FACETS, magangSearch, notLulus, paymentTab, studentSearch } from './student-filter'

test('filter options read as the screens show them', () => {
  const name = (k: string, v: string) => FACETS.find((x) => x.key === k)!.name(v)
  expect(name('intakeYear', '2026')).toBe('2026')
  expect(name('level', 'd1')).toBe('D1')
  expect(name('status', 'in_house')).toBe('In house')
  expect(name('payment', 'belum')).toBe('Belum lunas')
  expect(name('gender', 'l')).toBe('Laki-laki')
})

test('a Mahasiswa or Pegawai link keeps what it can read and drops the rest', () => {
  const dosen = '0b7e5f7e-2f6a-4c2b-9a51-3c1f0f6a9d10'
  expect(studentSearch.parse({ q: 'ayu', status: ['training'], supervisor: [dosen], sort: 'ojtPartner', page: 2 })).toEqual({ q: 'ayu', status: ['training'], supervisor: [dosen], sort: 'ojtPartner', page: 2 })
  expect(studentSearch.parse({ intakeYear: ['2026-genap'], supervisor: ['not-an-id'], sort: 'password', level: ['d1'] })).toEqual({ level: ['d1'] })
  expect(employeeSearch.parse({ role: ['dosen'], status: ['aktif'], sort: 'status' })).toEqual({ role: ['dosen'], status: ['aktif'], sort: 'status' })
  expect(employeeSearch.parse({ role: ['mahasiswa'] })).toEqual({})
})

test('the three statuses are three filters', () => {
  const facet = (k: string) => FACETS.find((x) => x.key === k)!
  expect(['status', 'wisuda', 'alumni'].map((k) => facet(k).label)).toEqual(['Status perkuliahan', 'Status wisuda', 'Status alumni'])
  expect([facet('status').name('lulus'), facet('wisuda').name('belum_lunas'), facet('wisuda').name('batal'), facet('alumni').name('on_board')]).toEqual(['Lulus', 'Biaya kuliah belum lunas', 'Batal wisuda', 'Onboard'])
  expect(studentSearch.parse({ status: ['lulus'], wisuda: ['tidak_ikut'], alumni: ['on_board'] })).toEqual({ status: ['lulus'], wisuda: ['tidak_ikut'], alumni: ['on_board'] })
  expect(studentSearch.parse({ status: ['alumni'], wisuda: ['sudah_bayar', 'bisa_wisuda'], alumni: ['pensiun'] })).toEqual({})
})

test('the four filters in view come first, the rest sit under Filter lain', () => {
  expect(FACETS.map((f) => f.key)).toEqual(['status', 'jurusan', 'level', 'intakeYear', 'intakeWave', 'origin', 'login', 'wisuda', 'alumni', 'payment', 'gender', 'supervisor', 'kelas'])
  expect(FACETS.filter((f) => !MORE_FACETS.includes(f.key)).map((f) => f.key)).toEqual(['status', 'jurusan', 'level', 'intakeYear'])
  expect(MAGANG_FACETS.map((f) => f.key)).toEqual(['jurusan', 'level', 'angkatan', 'kelas', 'partner', 'supervisor', 'nilai'])
})

test('the Magang URL keeps a known list and its sort, and drops an unknown list', () => {
  expect(magangSearch.parse({ list: 'menunggu_laporan', sort: 'magangEndedOn' })).toEqual({ list: 'menunggu_laporan', sort: 'magangEndedOn' })
  expect(magangSearch.parse({ list: 'menunggu_lunas' })).toEqual({ list: 'menunggu_lunas' })
  expect(magangSearch.parse({ list: 'lulus' })).toEqual({})
  // A stale or hand-edited value is dropped, not an error
  expect(magangSearch.parse({ lama6: 'ya', partner: ['bukan-id'], angkatan: ['25'], kelas: 3 })).toEqual({ angkatan: ['25'] })
  expect(magangSearch.parse({ lama6: true })).toEqual({ lama6: true })
})

describe('notLulus', () => {
  it('counts ticked rows that are not Lulus', () => {
    expect(notLulus({ statuses: ['lulus', 'in_house', 'training'] })).toBe(2)
  })
  it('leaves out a ticked row whose status this page never saw', () => {
    // After a bulk action the ticks become the skipped rows, some from pages never opened
    expect(notLulus({ statuses: ['lulus', undefined, 'cuti', undefined] })).toBe(1)
  })
  it('works out the rest of a whole filter result from the status counts, which ignore their own filter', () => {
    const statusCounts = [{ value: 'in_house', count: 5 }, { value: 'lulus', count: 4 }]
    expect(notLulus({ total: 10, statusCounts })).toBe(6)
    expect(notLulus({ total: 3, statusFilter: ['in_house'], statusCounts })).toBe(3)
    expect(notLulus({ total: 7, statusFilter: ['lulus', 'naik_program'], statusCounts })).toBe(3)
    expect(notLulus({ total: 2, statusCounts: [] })).toBe(2)
  })
})

test('the list filters by gelombang masuk', () => {
  expect(FACETS.find((x) => x.key === 'intakeWave')!.name('non_reguler')).toBe('Non-reguler')
  expect(studentSearch.parse({ intakeWave: ['non_reguler', 'malam'] })).toEqual({})
  expect(studentSearch.parse({ intakeWave: ['non_reguler'], sort: 'intakeWave' })).toEqual({ intakeWave: ['non_reguler'], sort: 'intakeWave' })
})

// SAK-62: the payment tabs and the Pembayaran filter are one setting, so either one shows what the other picked
test('the payment tab follows the Pembayaran filter', () => {
  expect(paymentTab(undefined)).toBe('semua')
  expect(paymentTab([])).toBe('semua')
  expect(paymentTab(['lunas'])).toBe('lunas')
  expect(paymentTab(['belum_diisi'])).toBe('belum_diisi')
  // Two picked in Filter lain: no single tab says that, so none is shown as picked
  expect(paymentTab(['lunas', 'belum'])).toBeNull()
})
