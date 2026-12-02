import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

type Pkg = components['schemas']['CurriculumPackage']

// Every package of every jurusan, under the query key ['curriculum-packages', 'all'].
// shortcut: pages through the list 100 at a time, upgrade when the curriculum outgrows a few hundred packages.
export async function loadAllPackages() {
  const items: Pkg[] = []
  for (let page = 1; ; page++) {
    const r = unwrap(await api.GET('/api/curriculum-packages', { params: { query: { page, pageSize: 100 } } }))
    items.push(...r.items)
    if (items.length >= r.total || r.items.length === 0) return items
  }
}
