import { useRouteContext } from '@tanstack/react-router'
import { canEditStudents } from '@/lib/portals'

// Whether the signed-in user changes students (Staf Akademik) or only reads them (Pimpinan)
export const useCanEditStudents = (): boolean => canEditStudents(useRouteContext({ from: '/_auth' }).me.roles)
