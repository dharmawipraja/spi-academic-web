import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/manajemen/pengguna')({ component: () => <h1 className="text-xl font-semibold">Pengguna</h1> })
