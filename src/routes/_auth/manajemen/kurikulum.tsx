import { createFileRoute } from '@tanstack/react-router'

// Placeholder until the screen lands.
export const Route = createFileRoute('/_auth/manajemen/kurikulum')({
  component: () => <h1 className="text-xl font-semibold">Kurikulum</h1>,
})
