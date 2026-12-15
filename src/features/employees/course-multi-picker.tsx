import { useQuery } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'
import type { components } from '@/lib/api/schema'
import { useDebounced } from '@/hooks/use-debounced'

export type CourseRef = components['schemas']['EmployeeSummary']['courses'][number]

// The mata kuliah a dosen teaches: chips to remove, and a search to add more
export function CourseMultiPicker({ id, value, onChange, disabled }: { id?: string; value: CourseRef[]; onChange: (next: CourseRef[]) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const q = useDebounced(query.trim())
  const { data } = useQuery({
    queryKey: ['courses', 'picker', q],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/courses', { params: { query: { search: q || undefined, page, pageSize: 100 } } }))),
    enabled: open,
  })
  const matches = data?.items.filter((c) => !value.some((v) => v.id === c.id)) ?? []

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {value.map((c) => (
            <Badge key={c.id} variant="secondary" className="gap-1 pr-1" title={c.name}>
              <span className="font-mono">{c.code}</span>
              <button
                type="button"
                className="grid size-5 place-items-center rounded-full hover:bg-muted"
                disabled={disabled}
                aria-label={`Hapus ${c.code}`}
                onClick={() => onChange(value.filter((v) => v.id !== c.id))}
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setQuery('')
        }}
      >
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" size="sm" className="w-fit" disabled={disabled}>
            <Plus /> Tambah mata kuliah
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-2" align="start">
          <Command shouldFilter={false}>
            <CommandInput placeholder="Cari nama atau kode" value={query} onValueChange={setQuery} />
            <CommandList>
              {data && matches.length === 0 && <CommandEmpty>Mata kuliah tidak ditemukan.</CommandEmpty>}
              <CommandGroup>
                {matches.map((c) => (
                  <CommandItem key={c.id} value={c.id} onSelect={() => onChange([...value, { id: c.id, code: c.code, name: c.name }].sort((a, b) => a.code.localeCompare(b.code)))} className="flex-col items-start gap-0">
                    <span>{c.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{c.code}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}
