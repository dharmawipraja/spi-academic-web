import { createFileRoute } from '@tanstack/react-router'

// Placeholder until the screen lands.
export const Route = createFileRoute('/_auth/manajemen/pegawai')({
  component: () => <h1 className="text-xl font-semibold">Pegawai</h1>,
})
