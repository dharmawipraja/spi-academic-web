import { Dashboard } from '@/components/portal-layout'
import { WisudaCard } from '@/features/graduation/wisuda-card'

// The student portal's home: the welcome, then the Wisuda card once a laporan is uploaded
export function StudentHome() {
  return (
    <>
      <Dashboard />
      <div className="mt-4 max-w-md">
        <WisudaCard />
      </div>
    </>
  )
}
