import { describe, expect, it, test } from 'vitest'
import { canCancelContinue, canContinue, changedFields, continueFormSchema, dataDiriSchema, errorField, myDataDiriConflict, myDataDiriSchema, keluarkanNote, kelasMove, kelasMoves, levelsAbove, levelsBelow, newStudentSchema, phoneField, phoneOk, programSchema, statusBody, statusOptions, statusSchema, studentPatch } from './student-form'

it('each card validates only its own fields, and Tambah has no status or placement', () => {
  expect(Object.keys(dataDiriSchema.shape).sort()).toEqual(['address', 'birthDate', 'birthPlace', 'email', 'emergencyName', 'emergencyPhone', 'emergencyRelation', 'gender', 'name', 'nik', 'nim', 'phone'])
  expect(Object.keys(programSchema.shape).sort()).toEqual(['angkatan', 'cameFromLevel', 'cohortId', 'intakeWave', 'intakeYear', 'jurusanId', 'level'])
  for (const k of ['totalFee', 'paidAmount']) expect(Object.keys(newStudentSchema.shape)).not.toContain(k)
  for (const k of ['status', 'statusSince', 'statusReason', 'ojtPartnerId', 'supervisorId']) expect(Object.keys(newStudentSchema.shape)).not.toContain(k)
})

describe('errorField', () => {
  const DATA_DIRI = Object.keys(dataDiriSchema.shape)
  const PROGRAM = Object.keys(programSchema.shape)
  const STATUS = Object.keys(statusSchema.shape)
  it('puts an API refusal under the field of the card that sent it', () => {
    expect(errorField({ code: 'NIM_TAKEN' }, DATA_DIRI)).toBe('nim')
    expect(errorField({ code: 'SAME_PROGRAM' }, PROGRAM)).toBe('level')
    // SAK-23: the refusal sits under Program, where the change was made
    expect(errorField({ code: 'PROGRAM_HAS_PRIOR_GRADES' }, PROGRAM)).toBe('level')
    expect(errorField({ code: 'SAME_PROGRAM' }, STATUS)).toBe('status')
    expect(errorField({ code: 'NIM_LOCKED' }, DATA_DIRI)).toBe('nim')
    expect(errorField({ code: 'BIRTH_REQUIRED' }, DATA_DIRI)).toBe('birthPlace')
  })
  it('leaves a refusal about another card, or an unknown one, to the card error line', () => {
    expect(errorField({ code: 'NIM_TAKEN' }, PROGRAM)).toBeUndefined()
    expect(errorField({ code: 'SOMETHING_ELSE' }, DATA_DIRI)).toBeUndefined()
  })
  it('reads the field a VALIDATION_ERROR names', () => {
    expect(errorField({ code: 'VALIDATION_ERROR', details: [{ path: ['phone'] }] }, DATA_DIRI)).toBe('phone')
    expect(errorField({ code: 'VALIDATION_ERROR', details: [{ path: ['phone'] }] }, PROGRAM)).toBeUndefined()
  })
})

describe('statusOptions', () => {
  it('never offers training', () => {
    for (const status of ['in_house', 'cuti', 'keluar']) expect(statusOptions({ status })).not.toContain('training')
    expect(statusOptions({ status: 'in_house' })).toEqual(['in_house', 'cuti', 'keluar'])
  })
  it('from training offers cuti and keluar only', () => {
    expect(statusOptions({ status: 'training' })).toEqual(['cuti', 'keluar'])
  })
})

describe('changedFields', () => {
  it('returns only changed fields, including a cleared kelas', () => {
    expect(changedFields({ a: 1, b: null, c: 'x' }, { a: 1, b: null, c: 'y' })).toEqual({ c: 'y' })
    expect(changedFields({ cohortId: 'k' as string | null }, { cohortId: null })).toEqual({ cohortId: null })
  })
})

describe('newStudentSchema', () => {
  const ok = { nim: ' d3fbs-001 ', name: 'A', gender: 'l', birthPlace: 'Denpasar', birthDate: '2005-07-16', intakeYear: '2025', nik: '', angkatan: '25', level: 'd3', jurusanId: 'j', email: '', phone: '081234567890', cohortId: 'k' }
  it('asks for the NIM when it is empty', () => {
    const r = newStudentSchema.safeParse({ ...ok, nim: ' ' })
    expect(r.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['nim', 'NIM wajib diisi']])
  })
  it('upper-cases the NIM', () => {
    expect(newStudentSchema.parse(ok).nim).toBe('D3FBS-001')
  })
  it('requires gender, program and jurusan to be chosen', () => {
    const r = newStudentSchema.safeParse({ ...ok, gender: '', level: '', jurusanId: '' })
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Wajib dipilih', 'Wajib dipilih', 'Wajib dipilih'])
  })
  it('requires Angkatan and No HP; Kelas may stay empty for now', () => {
    const r = newStudentSchema.safeParse({ ...ok, angkatan: ' ', phone: '' })
    expect(r.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['angkatan', 'Angkatan wajib diisi'], ['phone', 'No HP wajib diisi']])
    expect(newStudentSchema.safeParse({ ...ok, cohortId: 'none' }).success).toBe(true)
  })
  it('requires Tempat lahir and a Tanggal lahir between 1950 and today', () => {
    const issues = (v: object) => newStudentSchema.safeParse({ ...ok, ...v }).error?.issues.map((i) => [i.path.join('.'), i.message])
    expect(issues({ birthPlace: ' ', birthDate: '' })).toEqual([['birthPlace', 'Tempat lahir wajib diisi'], ['birthDate', 'Tanggal lahir wajib diisi']])
    expect(issues({ birthDate: '1949-12-31' })).toEqual([['birthDate', 'Tanggal lahir paling awal 1 Januari 1950']])
    expect(issues({ birthDate: '2999-01-01' })).toEqual([['birthDate', 'Tanggal lahir tidak boleh melewati hari ini']])
    expect(newStudentSchema.parse({ ...ok, birthPlace: ' Denpasar ' }).birthPlace).toBe('Denpasar')
  })
  it('takes an Alamat or none, up to 500 characters (SAK-63)', () => {
    expect(newStudentSchema.parse(ok).address).toBe('')
    expect(newStudentSchema.parse({ ...ok, address: '  Jl. Kenanga 3\nDenpasar  ' }).address).toBe('Jl. Kenanga 3\nDenpasar')
    expect(newStudentSchema.safeParse({ ...ok, address: 'x'.repeat(500) }).success).toBe(true)
    expect(newStudentSchema.safeParse({ ...ok, address: 'x'.repeat(501) }).error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['address', 'Alamat paling panjang 500 karakter']])
  })
  it('takes a 16-digit NIK or none, and an angkatan number', () => {
    expect(newStudentSchema.parse({ ...ok, nik: ' 5171014501070001 ', angkatan: '25' })).toMatchObject({ nik: '5171014501070001', angkatan: '25' })
    const r = newStudentSchema.safeParse({ ...ok, nik: '517101450107', angkatan: '2025' })
    expect(r.error?.issues.map((i) => i.path.join('.'))).toEqual(['nik', 'angkatan'])
  })
})

describe('continueFormSchema', () => {
  it('asks for the next program, jurusan, tahun masuk and angkatan; the kelas may stay empty', () => {
    const ok = { level: 'd2', jurusanId: 'j', intakeYear: '2027', intakeWave: 'reguler', angkatan: '27', cohortId: 'k' }
    expect(continueFormSchema.safeParse(ok).success).toBe(true)
    expect(continueFormSchema.safeParse({ ...ok, level: '' }).error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['level', 'Wajib dipilih']])
    expect(continueFormSchema.safeParse({ ...ok, angkatan: '2027' }).success).toBe(false)
    expect(continueFormSchema.safeParse({ ...ok, angkatan: '' }).error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['angkatan', 'Angkatan wajib diisi']])
    expect(continueFormSchema.safeParse({ ...ok, cohortId: 'none' }).success).toBe(true)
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

describe('statusBody', () => {
  type S = Parameters<typeof statusBody>[0]
  const cuti: S = { status: 'cuti', statusSince: '2026-10-01', statusReason: 'Masalah biaya' }
  it('a correction of Sejak alone sends only Sejak', () => {
    expect(statusBody(cuti, { ...cuti, statusSince: '2026-09-15' })).toEqual({ statusSince: '2026-09-15' })
  })
  it('a status change carries its Sejak and alasan', () => {
    expect(statusBody(cuti, { status: 'keluar', statusSince: '2026-11-12', statusReason: ' Pindah ' })).toEqual({ status: 'keluar', statusSince: '2026-11-12', statusReason: 'Pindah' })
  })
  it('leaving Cuti drops the emptied alasan instead of sending a key for it', () => {
    const body = statusBody(cuti, { status: 'in_house', statusSince: '2026-11-12', statusReason: '' })
    expect(body).toEqual({ status: 'in_house', statusSince: '2026-11-12' })
    expect('statusReason' in body).toBe(false)
  })
  it('an imported entry with no Sejak getting one sends only Sejak', () => {
    const imported: S = { status: 'in_house', statusSince: '', statusReason: '' }
    expect(statusBody(imported, { ...imported, statusSince: '2026-11-01' })).toEqual({ statusSince: '2026-11-01' })
  })
  it('sends nothing when nothing changed', () => {
    expect(statusBody(cuti, { ...cuti })).toEqual({})
  })
  it('sends nothing when Sejak is cleared on an unchanged status', () => {
    expect(statusBody(cuti, { ...cuti, statusSince: '' })).toEqual({})
  })
  it('sends nothing when the alasan is cleared on an unchanged Cuti', () => {
    expect(statusBody(cuti, { ...cuti, statusReason: '' })).toEqual({})
  })
})

test('the phone check matches the API: spreadsheet and local spellings pass, too short or foreign fail', () => {
  for (const ok of ['081234567890', '81234567890', '6281234567890', '+62 812-3456-7890', '0812.3456.789']) expect(phoneOk(ok), ok).toBe(true)
  for (const bad of ['0812', '12345678901', '+6512345678', 'abc', '0812345678901234']) expect(phoneOk(bad), bad).toBe(false)
})

describe('Sejak', () => {
  const ok = { status: 'cuti', statusSince: '2026-10-01', statusReason: 'Sakit' }
  const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date(Date.now() + 86_400_000))
  const messages = (r: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) => r.error?.issues.filter((i) => i.path[0] === 'statusSince').map((i) => i.message)

  it('refuses a day after today, or before 2000, on a new student', () => {
    expect(messages(statusSchema.safeParse({ ...ok, statusSince: tomorrow }))).toEqual(['Tanggal Sejak tidak boleh melewati hari ini'])
    expect(messages(statusSchema.safeParse({ ...ok, statusSince: '0202-08-01' }))).toEqual(['Tanggal Sejak paling awal 1 Januari 2000; periksa tahunnya'])
    expect(statusSchema.safeParse({ ...ok, statusSince: '' }).success).toBe(true)
  })
})

// The API moves a student's mata kuliah only for an In house student going to another kelas; otherwise they leave the
// old kelas's classes and join none (round 4's M1: the note said "ikut pindah" for a student left with no kelas)
describe('kelasMove', () => {
  const base = { from: 'a', to: 'b', toName: 'FBS1-26B', status: 'in_house', cleared: false }
  it('says nothing when the kelas stays', () => {
    expect(kelasMove({ ...base, to: 'a' })).toBeNull()
  })
  it('moves the classes along for an In house student going to another kelas', () => {
    expect(kelasMove(base)).toEqual({ note: 'Kelas kuliahnya ikut pindah ke kelas FBS1-26B.', toast: 'kelas kuliahnya ikut pindah ke FBS1-26B' })
    expect(kelasMove({ ...base, from: null })).toEqual({ note: 'Ia masuk kelas kuliah di kelas FBS1-26B.', toast: 'ia masuk kelas kuliah di FBS1-26B' })
  })
  it('says the classes are lost when the kelas becomes empty, and why when a program change emptied it', () => {
    expect(kelasMove({ ...base, to: null, toName: undefined })).toEqual({ note: 'Ia keluar dari kelas kuliah di kelas lamanya dan tidak masuk kelas kuliah lain.', toast: 'ia keluar dari kelas kuliah di kelas lamanya' })
    expect(kelasMove({ ...base, to: null, toName: undefined, cleared: true })?.note).toBe('Kelas dikosongkan karena tahun masuk, gelombang masuk atau jurusan berubah. Ia keluar dari kelas kuliah di kelas lamanya dan tidak masuk kelas kuliah lain.')
  })
  it('keeps a student who is not In house marked on the old lists when the kelas becomes empty', () => {
    expect(kelasMove({ ...base, to: null, toName: undefined, status: 'cuti' })).toEqual({ note: 'Bila ia ikut kelas kuliah di kelas lamanya semester ini, namanya tetap di sana, ditandai berhenti ikut. Ia tidak masuk kelas kuliah lain.', toast: '' })
  })
  it('joins no classes for a student who is not In house, a Lulus one included, and keeps them marked on the old lists', () => {
    for (const status of ['training', 'cuti', 'keluar', 'lulus']) {
      expect(kelasMove({ ...base, status })).toEqual({
        note: 'Bila ia ikut kelas kuliah di kelas lamanya semester ini, namanya tetap di sana, ditandai berhenti ikut, sampai ia kembali In house. Kelas kuliah di kelas FBS1-26B hanya diikuti mahasiswa In house.',
        toast: '',
      })
    }
  })
})

type S = Parameters<typeof canContinue>[0]
const base = { status: 'in_house', level: 'd1', hasLaterProgram: false, origin: { kind: 'baru' }, ojtPartner: null, supervisor: null, graduation: null } as unknown as S
const s = (o: object) => ({ ...base, ...o }) as S

describe('levelsAbove', () => {
  it('lists the higher programs', () => {
    expect(levelsAbove('d1')).toEqual(['d2', 'd3'])
    expect(levelsAbove('d2')).toEqual(['d3'])
    expect(levelsAbove('d3')).toEqual([])
  })
})

describe('canContinue', () => {
  it('is true for In house, Cuti and Lulus below D3', () => {
    for (const status of ['in_house', 'cuti', 'lulus']) expect(canContinue(s({ status }))).toBe(true)
  })
  it('is false for Training, Keluar, Naik program, D3 and a student with a later program', () => {
    for (const status of ['training', 'keluar', 'naik_program']) expect(canContinue(s({ status }))).toBe(false)
    expect(canContinue(s({ level: 'd3' }))).toBe(false)
    expect(canContinue(s({ hasLaterProgram: true }))).toBe(false)
  })
})

describe('canCancelContinue', () => {
  const lanjut = { origin: { kind: 'lanjut' } }
  it('is true for an In house continued entry with no wisuda data; the API judges classes and magang', () => {
    expect(canCancelContinue(s(lanjut))).toBe(true)
    expect(canCancelContinue(s({}))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, status: 'cuti' }))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, hasLaterProgram: true }))).toBe(false)
    // a D3 on its D2 magang (carried) shows that magang's place and pembimbing, and may still be undone
    expect(canCancelContinue(s({ ...lanjut, ojtPartner: { id: 'x' }, supervisor: { id: 'x' } }))).toBe(true)
    expect(canCancelContinue(s({ ...lanjut, graduation: { roundId: null } }))).toBe(false)
  })
})

describe('levelsBelow', () => {
  it('lists the lower programs', () => {
    expect(levelsBelow('d1')).toEqual([])
    expect(levelsBelow('d2')).toEqual(['d1'])
    expect(levelsBelow('d3')).toEqual(['d1', 'd2'])
  })
})

test('gelombang masuk is Reguler or Non-reguler, Reguler unless picked', () => {
  const base = { intakeYear: '2026', angkatan: '26', jurusanId: 'j', level: 'd1', cohortId: 'none' }
  expect(programSchema.parse(base).intakeWave).toBe('reguler')
  expect(programSchema.parse({ ...base, intakeWave: 'non_reguler' }).intakeWave).toBe('non_reguler')
  expect(programSchema.safeParse({ ...base, intakeWave: 'malam' }).success).toBe(false)
})

describe('kelasMoves (Tambah mahasiswa ke kelas)', () => {
  const ayu = { name: 'Ayu', status: 'in_house', cohort: { name: 'FBS-26A' } }
  const budi = { name: 'Budi', status: 'training', cohort: { name: 'FBS-26C' } }
  const citra = { name: 'Citra', status: 'cuti', cohort: { name: 'FBS-26A' } }
  const dewi = { name: 'Dewi', status: 'in_house', cohort: null }
  test('nothing to confirm when no one leaves another kelas', () => {
    expect(kelasMoves([dewi], 'FBS-26B')).toBeNull()
  })
  test('In house students take their kelas kuliah along now', () => {
    expect(kelasMoves([ayu, dewi], 'FBS-26B')).toEqual({
      count: 1,
      footer: '1 mahasiswa pindah dari kelas lain; kelas kuliahnya ikut pindah ke FBS-26B.',
      confirm: 'Ayu (dari FBS-26A) keluar dari kelas lamanya dan dari kelas kuliahnya mulai semester yang berjalan; kelas kuliah FBS-26B untuk programnya menggantikannya. 1 mahasiswa lain yang belum punya kelas ikut ditambahkan.',
    })
  })
  test('Magang and Cuti students move kelas now and switch kelas kuliah when back In house (SAK-53)', () => {
    expect(kelasMoves([ayu, budi, citra], 'FBS-26B')).toEqual({
      count: 3,
      footer: '1 mahasiswa pindah dari kelas lain; kelas kuliahnya ikut pindah ke FBS-26B. 2 mahasiswa Magang atau Cuti pindah kelas sekarang; kelas kuliahnya menyusul saat kembali In house.',
      confirm: 'Ayu (dari FBS-26A) keluar dari kelas lamanya dan dari kelas kuliahnya mulai semester yang berjalan; kelas kuliah FBS-26B untuk programnya menggantikannya. '
        + 'Budi (Magang, dari FBS-26C), Citra (Cuti, dari FBS-26A) pindah kelas sekarang, tetapi kelas kuliahnya belum: bila mereka ikut kelas kuliah di kelas lamanya semester ini, namanya tetap di sana, ditandai berhenti ikut, dan mereka masuk kelas kuliah FBS-26B saat kembali In house.',
    })
    expect(kelasMoves([budi], 'FBS-26B')!.confirm).toBe('Budi (Magang, dari FBS-26C) pindah kelas sekarang, tetapi kelas kuliahnya belum: bila ia ikut kelas kuliah di kelas lamanya semester ini, namanya tetap di sana, ditandai berhenti ikut, dan ia masuk kelas kuliah FBS-26B saat kembali In house.')
  })
})

test('kontak darurat is optional, the three together or none, its No HP checked as a No HP; a student edits only theirs (SAK-10)', () => {
  expect(Object.keys(myDataDiriSchema.shape).sort()).toEqual(['address', 'emergencyName', 'emergencyPhone', 'emergencyRelation', 'phone'])
  const mine = { phone: '081234567890', address: '', emergencyName: '', emergencyRelation: '', emergencyPhone: '' }
  expect(myDataDiriSchema.safeParse(mine).success).toBe(true)
  expect(myDataDiriSchema.safeParse({ ...mine, emergencyName: ' Made Sari ', emergencyRelation: 'Ibu', emergencyPhone: '0813 3333 4444' }).success).toBe(true)
  const half = myDataDiriSchema.safeParse({ ...mine, emergencyName: 'Made Sari' })
  expect(half.success).toBe(false)
  expect(half.error?.issues.map((i) => [i.path.join('.'), i.message])).toEqual([
    ['emergencyRelation', 'Isi hubungannya, atau kosongkan kontak darurat'],
    ['emergencyPhone', 'Isi No HP-nya, atau kosongkan kontak darurat'],
  ])
  expect(myDataDiriSchema.safeParse({ ...mine, emergencyName: 'Made', emergencyRelation: 'Ibu', emergencyPhone: '0813' }).error?.issues[0]?.message).toBe('Nomor HP tidak valid')
  expect(myDataDiriSchema.safeParse({ ...mine, phone: '' }).success).toBe(false)
  // The staff form takes the same rule
  const staff = { name: 'A', nim: '26FBS1001', nik: '', gender: 'l', birthPlace: 'Denpasar', birthDate: '2005-07-16', phone: '081234567890', email: '', address: '' }
  expect(dataDiriSchema.safeParse({ ...staff, emergencyName: '', emergencyRelation: 'Ibu', emergencyPhone: '' }).success).toBe(false)
  expect(dataDiriSchema.safeParse(staff).success).toBe(true)
})

test('a student\'s save refused because Bagian Akademik changed the record since is told in their words, and the page reloads it (SAK-10)', () => {
  // The staff message names the staff member and says Batalkan, which this page has no button for
  expect(myDataDiriConflict({ code: 'STUDENT_CHANGED' })).toBe('Bagian Akademik baru saja mengubah data diri Anda. Isian di bawah sudah diperbarui; periksa, lalu simpan lagi.')
  expect(myDataDiriConflict({ code: 'VALIDATION_ERROR' })).toBeUndefined()
  expect(myDataDiriConflict(new Error('network'))).toBeUndefined()
})

test('keluarkanNote: Keluarkan says what happens to the classes, per status, as kelasMove does (SAK-75)', () => {
  expect(keluarkanNote('in_house')).toBe('Ia keluar dari kelas kuliah di kelas lamanya dan tidak masuk kelas kuliah lain. Masukkan lagi lewat Tambah mahasiswa bila perlu.')
  expect(keluarkanNote('cuti')).toBe('Bila ia ikut kelas kuliah di kelas lamanya semester ini, namanya tetap di sana, ditandai berhenti ikut. Ia tidak masuk kelas kuliah lain. Masukkan lagi lewat Tambah mahasiswa bila perlu.')
})

test('phoneField: a No HP is empty or one phoneOk takes, trimmed; the student\'s own No HP is also required, with one message either way', () => {
  expect(phoneField.safeParse(' 0812-3456-7890 ').data).toBe('0812-3456-7890')
  expect(phoneField.safeParse('').success).toBe(true)
  expect(phoneField.safeParse('0812').error?.issues.map((i) => i.message)).toEqual(['Nomor HP tidak valid'])
  const phone = (v: string) => myDataDiriSchema.safeParse({ phone: v, address: '', emergencyName: '', emergencyRelation: '', emergencyPhone: '' }).error?.issues.map((i) => [i.path.join('.'), i.message])
  expect(phone('')).toEqual([['phone', 'No HP wajib diisi']])
  expect(phone('0812')).toEqual([['phone', 'Nomor HP tidak valid']])
  expect(phone('081234567890')).toBeUndefined()
})
