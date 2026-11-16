import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { showing } from '@/lib/list-search'

// `unit` names what the list counts ("Menampilkan 1–50 dari 141 data program"); without it the line stays "141 data".
export function Pager({ page, pageSize, total, onPage, unit }: { page: number; pageSize: number; total: number; onPage: (p: number) => void; unit?: string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  // A bulk change can empty the page being looked at; go to the last page that still has rows
  useEffect(() => {
    if (page > pages) onPage(pages)
  }, [page, pages, onPage])
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span>{unit ? showing(page, pageSize, total, unit) : `${total} data`}</span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Sebelumnya
        </Button>
        <span>
          {page} / {pages}
        </span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Berikutnya
        </Button>
      </div>
    </div>
  )
}
