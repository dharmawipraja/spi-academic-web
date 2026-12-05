import { useQuery } from '@tanstack/react-query'
import { ChevronsUpDownIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'
import type { components } from '@/lib/api/schema'
import { useDebounced } from '@/lib/use-debounced'

type Lecturer = components['schemas']['ClassOffering']['lecturers'][number] & { teaches?: boolean }

/**
 * Multi-select of dosen: the button shows the first name and "+N" for the rest; a pick or removal calls onChange at once.
 * Dosen with the mata kuliah (courseId) on their list come first, marked.
 */
export function DosenPicker({ courseId, value, onChange, disabled, label }: { courseId: string; value: Lecturer[]; onChange: (ids: string[], next: Lecturer[]) => void; disabled?: boolean; label?: string }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const search = useDebounced(input.trim())
  // Same query as the per-class LecturersEditor, so both share the cache
  const { data } = useQuery({
    queryKey: ['lecturers', 'search', courseId, search],
    enabled: open,
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/lecturers', { params: { query: { search: search || undefined, courseId, page, pageSize: 100 } } }))),
  })
  const chosen = new Set(value.map((l) => l.id))
  // Chosen dosen first, so one can always be unticked, then the search hits
  const options = [...value, ...(data?.items.filter((l) => !chosen.has(l.id)) ?? [])]
  const toggle = (l: Lecturer) => {
    const next = chosen.has(l.id) ? value.filter((c) => c.id !== l.id) : [...value, { id: l.id, name: l.name }]
    onChange(next.map((c) => c.id), next)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) setInput('')
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props -- PopoverTrigger adds aria-controls while the list is open
          role="combobox"
          aria-expanded={open}
          aria-label={label && `${label}: ${value.length === 0 ? 'belum dipilih' : value.map((l) => l.name).join(', ')}`}
          disabled={disabled}
          className={`w-full justify-between font-normal ${value.length === 0 ? 'border-amber-500/60 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300' : ''}`}
        >
          <span className="min-w-0 truncate">
            {value.length === 0 ? 'Pilih dosen' : value[0].name}
            {value.length > 1 && <span className="ml-1 text-muted-foreground">+{value.length - 1}</span>}
          </span>
          <ChevronsUpDownIcon className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        {/* The server filters, so cmdk's own filter is off */}
        <Command shouldFilter={false}>
          <CommandInput placeholder="Cari dosen" value={input} onValueChange={setInput} />
          <CommandList>
            <CommandEmpty>Dosen tidak ditemukan.</CommandEmpty>
            <CommandGroup>
              {options.map((l) => (
                <CommandItem key={l.id} value={l.id} keywords={[l.name]} data-checked={chosen.has(l.id)} onSelect={() => toggle(l)}>
                  <span className="flex-1">{l.name}</span>
                  {l.teaches && <span className="text-xs text-muted-foreground">mengajar MK ini</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
