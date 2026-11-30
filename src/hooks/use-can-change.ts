import { useRouteContext } from '@tanstack/react-router'
import { canChangeData } from '@/lib/portals'

// Whether the signed-in user changes the Manajemen pages' data (Staf Akademik) or only reads them (Pimpinan)
export const useCanChange = (): boolean => canChangeData(useRouteContext({ from: '/_auth' }).me.roles)
