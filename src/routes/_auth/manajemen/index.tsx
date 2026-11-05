import { createFileRoute } from '@tanstack/react-router'
import { StaffDashboard } from '@/features/dashboard/staff-dashboard'

export const Route = createFileRoute('/_auth/manajemen/')({ component: StaffDashboard })
