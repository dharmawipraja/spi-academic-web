import { Fragment, type ReactNode } from 'react'
import { FieldSeparator } from '@/components/ui/field'

export type DetailSection = { title: string; rows: { label: string; value: ReactNode }[] }

export const Empty = () => <span className="text-muted-foreground">—</span>

// A record read-only, in the same sections and labels as its form, so Ubah keeps every field where it was.
export function DetailSections({ sections }: { sections: DetailSection[] }) {
  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
      {sections.map((sec, i) => (
        <Fragment key={sec.title}>
          {i > 0 && <FieldSeparator />}
          <section className="flex flex-col gap-3" aria-labelledby={`detail-${i}`}>
            <h3 id={`detail-${i}`} className="text-base font-medium">
              {sec.title}
            </h3>
            <dl className="grid grid-cols-[9rem_1fr] gap-x-4 gap-y-2.5 text-sm">
              {sec.rows.map(({ label, value }) => (
                <Fragment key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 wrap-break-word">{value}</dd>
                </Fragment>
              ))}
            </dl>
          </section>
        </Fragment>
      ))}
    </div>
  )
}
