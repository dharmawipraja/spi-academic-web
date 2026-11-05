import { createFileRoute } from '@tanstack/react-router'
import { OfferingsPage } from '@/features/offerings/offerings-page'

export const Route = createFileRoute('/_auth/manajemen/kelas-kuliah/')({ component: OfferingsPage })
