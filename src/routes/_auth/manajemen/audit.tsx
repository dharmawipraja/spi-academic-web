import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/manajemen/audit')({ component: () => <h1 className="text-xl font-semibold">Log Audit</h1> })
