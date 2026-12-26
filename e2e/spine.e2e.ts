import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { ACCOUNTS } from '../playwright.config.ts'

// The system's main path (SAK-12), through the real screens: Staf Akademik prepares and starts the
// semester running today, makes the kelas's classes and gives E2E101 a dosen and a weekly slot; the dosen fills the newest
// held meeting's absensi and every nilai component; the student sees both on Absensi and Nilai. The data and accounts come
// from ../academic-api/test/e2e-server.ts.
type Account = { email: string; password: string; name: string }
type Seed = { staf: Account; dosen: Account; mahasiswa: Account; today: string; course: { code: string; name: string }; kelas: string }

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
// The latest Monday to Saturday before today, so the slot already has a meeting held (the semester began before it)
function pastClassDay(today: string): string {
  const d = new Date(`${today}T12:00:00Z`)
  do d.setUTCDate(d.getUTCDate() - 1)
  while (d.getUTCDay() === 0)
  const day = DAYS[d.getUTCDay()]
  if (!day) throw new Error(`No day name for ${d.toISOString()}`)
  return day
}

async function login(page: Page, who: Account, lands: RegExp) {
  await page.context().clearCookies()
  await page.goto('/login')
  await page.locator('input').first().fill(who.email)
  await page.locator('input[type=password]').fill(who.password)
  await page.locator('button[type=submit]').click()
  await page.waitForURL(lands)
}

test('staff makes the classes, the dosen fills absensi and nilai, the student sees them', async ({ page }) => {
  const seed: Seed = JSON.parse(readFileSync(ACCOUNTS, 'utf8'))
  const mk = `${seed.course.code} ${seed.course.name}`

  await test.step('Staf Akademik prepares and starts the semester, and makes the classes', async () => {
    await login(page, seed.staf, /\/manajemen/)
    await page.goto('/manajemen/semester')
    await page.getByRole('button', { name: /^Siapkan / }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Simpan dan siapkan' }).click()
    await page.getByRole('button', { name: 'Mulai semester' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mulai semester' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('sedang berjalan')

    await page.getByRole('link', { name: 'Buat kelas kuliah' }).click()
    await expect(page.getByRole('row', { name: new RegExp(`^${seed.kelas} .*Siap dibuat`) })).toBeVisible()
    await page.getByRole('button', { name: /^Buat kelas kuliah untuk 1 kelas/ }).click()
    await expect(page.getByRole('row', { name: new RegExp(`^${seed.kelas} .*1 dibuat Selesai`) })).toBeVisible()

    await page.getByRole('link', { name: 'Lanjut: Pilih dosen' }).click()
    await page.getByRole('combobox', { name: `Dosen ${seed.course.name}: belum dipilih` }).click()
    await page.getByRole('option', { name: seed.dosen.name }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByText('1 dari 1 sudah ada dosen')).toBeVisible()

    await page.getByRole('link', { name: 'Lanjut: Atur jadwal & ruang' }).click()
    await page.getByRole('button', { name: `${pastClassDay(seed.today)} 09.00–10.30, kosong` }).click()
    await expect(page.getByRole('dialog').getByRole('combobox', { name: 'Kelas kuliah' })).toContainText(mk)
    await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click()
    await expect(page.getByText('Sudah dijadwalkan: 1 dari 1')).toBeVisible()
  })

  await test.step('the dosen fills the newest held meeting\'s absensi and every nilai component', async () => {
    await login(page, seed.dosen, /\/dosen/)
    await page.goto('/dosen/kelas')
    await page.getByRole('link', { name: new RegExp(seed.course.code) }).click()
    // Meetings to come are plain text; the held ones are links, oldest first
    await page.getByRole('link', { name: /^Pertemuan \d+ · / }).last().click()
    await page.getByRole('button', { name: `Hadir ${seed.mahasiswa.name}` }).click()
    // Materi Pokok and Metode Pembelajaran are both required: Simpan says so and goes to the first empty one
    await page.getByRole('button', { name: 'Simpan', exact: true }).click()
    await expect(page.getByText('Materi Pokok wajib diisi')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Materi Pokok' })).toBeFocused()
    await page.getByRole('textbox', { name: 'Materi Pokok' }).fill('Pengenalan tata hidang')
    await page.getByRole('textbox', { name: 'Metode Pembelajaran' }).fill('Demonstrasi dan praktik')
    await page.getByRole('textbox', { name: 'Catatan (opsional)' }).fill('Proyektor rusak')
    // A slow save, left before it lands: Kembali goes straight back, and the save still finishes (the question about
    // unsaved changes waits while a save runs; it used to block here and lose the tap when the save landed)
    await page.route('**/api/class-meetings/*/attendance', async (r) => {
      if (r.request().method() === 'PUT') await new Promise((done) => setTimeout(done, 1500))
      await r.continue()
    })
    await page.getByRole('button', { name: 'Simpan', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/^Hadir 1\s*Izin 0\s*Sakit 0\s*Alpa 0\s*Belum diisi 0$/)

    await page.getByRole('link', { name: 'Kembali ke Kelas kuliah saya' }).click()
    await expect(page).toHaveURL(/\/dosen\/kelas$/, { timeout: 1000 })
    await expect(page.getByText('Absensi disimpan')).toBeVisible()
    await page.getByRole('link', { name: new RegExp(seed.course.code) }).click()
    // Weights 20, 10, 10, 35, 25: 16 + 9 + 8.5 + 26.25 + 17.5
    for (const [component, score] of [['Kehadiran', '80'], ['Tugas', '90'], ['Sikap', '85'], ['Praktik', '75'], ['UAS', '70']] as const)
      await page.getByRole('textbox', { name: `${component} ${seed.mahasiswa.name}` }).fill(score)
    await page.getByRole('button', { name: 'Simpan nilai' }).click()
    await expect(page.getByText('Belum ada perubahan')).toBeVisible()
    // The nilai table's row starts with the student's name (the Mahasiswa list below starts with the NIM)
    await expect(page.getByRole('row', { name: new RegExp(`^${seed.mahasiswa.name} `) }).getByRole('cell').last()).toHaveText('77,25')
  })

  await test.step('the student sees the absensi on Absensi and the nilai on Nilai', async () => {
    await login(page, seed.mahasiswa, /\/mahasiswa/)
    await page.goto('/mahasiswa/absensi')
    const absensi = page.getByRole('listitem').filter({ hasText: mk })
    await expect(absensi).toContainText('Hadir 1 · Izin 0 · Sakit 0 · Alpa 0')
    await absensi.getByText('lihat pertemuan').click()
    await expect(absensi).toContainText('Pengenalan tata hidang')

    await page.goto('/mahasiswa/jadwal')
    await expect(page.getByRole('listitem').filter({ hasText: mk.replace(`${seed.course.code} `, '') })).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: /^Istirahat / })).toHaveText(['Istirahat pagi 10.30–11.00', 'Istirahat pergantian kelas 12.30–13.30', 'Istirahat kelas siang 15.00–15.30'])

    await page.goto('/mahasiswa/nilai')
    await expect(page.getByRole('listitem').filter({ hasText: mk })).toContainText('77,25')
  })
})
