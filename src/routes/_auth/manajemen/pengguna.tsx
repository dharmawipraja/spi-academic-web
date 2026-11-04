import { createFileRoute } from '@tanstack/react-router'
import { UsersPage } from '@/features/users/users-page'

export const Route = createFileRoute('/_auth/manajemen/pengguna')({ component: UsersPage })
