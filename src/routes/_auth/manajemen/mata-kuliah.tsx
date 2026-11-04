import { createFileRoute } from '@tanstack/react-router'

// Placeholder until the screen lands.
export const Route = createFileRoute('/_auth/manajemen/mata-kuliah')({
  component: () => <h1 className="text-xl font-semibold">Mata Kuliah</h1>,
})
