import { Badge } from '@/components/ui/badge'
import type { CourseRef, Employee } from '@/lib/employee-form'
import { ROLE_LABELS } from '@/lib/roles'

export const RoleBadges = ({ roles }: { roles: Employee['roles'] }) => (
  <div className="flex flex-wrap gap-1">
    {roles.map((r) => (
      <Badge key={r} variant="secondary">
        {ROLE_LABELS[r]}
      </Badge>
    ))}
  </div>
)

export const StatusBadge = ({ active }: { active: boolean }) => <Badge variant={active ? 'secondary' : 'outline'}>{active ? 'Aktif' : 'Nonaktif'}</Badge>

export const CourseCodes = ({ courses }: { courses: CourseRef[] }) => (
  <div className="flex flex-wrap gap-1">
    {courses.map((c) => (
      <Badge key={c.id} variant="secondary" className="font-mono" title={c.name}>
        {c.code}
      </Badge>
    ))}
  </div>
)
