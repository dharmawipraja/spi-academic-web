import { useQuery } from '@tanstack/react-query'
import { loadAllPackages } from '@/features/curriculum/all-packages'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import type { ClashClass } from '@/lib/schedule'
import { classPrograms } from '@/lib/semester-setup'
import type { KelasEntry } from './kelas-timetable'

type Offering = components['schemas']['ClassOffering']

// Every class of a term, for the calendar and the clash warnings, which need the whole term at once
export function useTermOfferings(termId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['class-offerings', termId, 'all'],
    enabled: !!termId && enabled,
    queryFn: async () => {
      // shortcut: pages of 100 one after another; fine for a few hundred classes, add an unpaged endpoint if a term nears 1000
      const items: Offering[] = []
      for (let p = 1; ; p++) {
        const r = unwrap(await api.GET('/api/class-offerings', { params: { query: { termId: termId as string, page: p, pageSize: 100 } } }))
        items.push(...r.items)
        if (!r.items.length || items.length >= r.total) return items
      }
    },
  })
}

export const toClashClass = (o: Pick<Offering, 'id' | 'course' | 'cohort' | 'lecturers' | 'slots'>): ClashClass => ({
  id: o.id,
  title: `${o.course.code} ${o.course.name}`,
  kelas: o.cohort,
  lecturers: o.lecturers,
  slots: o.slots,
})

// The term's class plan (Buat kelas kuliah's rows, one per kelas)
export const usePlan = (termId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: ['class-offerings', 'plan', termId],
    enabled: enabled && !!termId,
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/plan', { params: { query: { termId: termId! } } })),
  })

// toClashClass with the kelas programs each class is for (Staf Akademik screens), so two classes of one mixed kelas that
// share no student are no kelas clash; until the plan and kurikulum load (and for anyone who can't read them), no kelas
// clash is claimed
export function useClashClass(termId: string | undefined, enabled = true) {
  const plan = usePlan(termId, enabled)
  const packages = useQuery({ queryKey: ['curriculum-packages', 'all'], enabled, queryFn: loadAllPackages })
  return (o: Parameters<typeof toClashClass>[0] & { semester: number }): ClashClass => ({
    ...toClashClass(o),
    programs: plan.data && packages.data ? classPrograms(packages.data, plan.data.items, o) : undefined,
  })
}

// The meetings (pertemuan) of every mata kuliah in the term between two dates, for the Kalender and a meeting's clash check.
// Under ['class-offerings'], so any class or meeting write refreshes it.
export const useMeetingsBetween = (termId: string | undefined, from: string, to: string, enabled = true) =>
  useQuery({
    queryKey: ['class-offerings', 'meetings', termId, from, to],
    enabled: !!termId && !!from && !!to && enabled,
    queryFn: async () => unwrap(await api.GET('/api/class-meetings', { params: { query: { termId: termId as string, from, to } } })),
  })

// The weekly jadwal (the usual week, not dates) as timetable entries: the kelas page shows its pattern this way
export const slotEntries = (offerings: Offering[]): KelasEntry[] =>
  offerings.flatMap((o) => o.slots.map((s) => ({
    key: `${o.id}${s.day}${s.startsAt}`, cohortId: o.cohort.id, day: s.day, startsAt: s.startsAt, endsAt: s.endsAt, room: s.room,
    title: `${o.course.code} ${o.course.name}`, subtitle: o.lecturers.map((l) => l.name).join(', '), offeringId: o.id,
  }))).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
