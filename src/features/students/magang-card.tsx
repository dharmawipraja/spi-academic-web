import { Empty } from '@/components/detail-sections'
import { type CardProps, Rows, Shell } from './section-card'

// Read-only: Tempat OJT and pembimbing change through the magang steps on the Magang page
export function MagangCard({ student: s }: CardProps) {
  return (
    <Shell title="Magang">
      <Rows
        rows={[
          { label: 'Tempat OJT', value: s.ojtPartner?.name ?? <Empty /> },
          { label: 'Dosen pembimbing', value: s.supervisor?.name ?? <Empty /> },
        ]}
      />
    </Shell>
  )
}
