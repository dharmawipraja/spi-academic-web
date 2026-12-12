import { createFileRoute } from '@tanstack/react-router'
import { NilaiSayaPage } from '@/features/me/nilai-page'

export const Route = createFileRoute('/_auth/mahasiswa/nilai')({ component: NilaiSayaPage })
