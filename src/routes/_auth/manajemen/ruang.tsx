import { createFileRoute } from '@tanstack/react-router'
import { RoomsPage } from '@/features/rooms/rooms-page'

export const Route = createFileRoute('/_auth/manajemen/ruang')({ component: RoomsPage })
