import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { api, ApiError, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

type Course = components['schemas']['Course']

// Every mata kuliah, so the picker lists them all before anything is typed.
// shortcut: pages through 100 at a time and filters in the browser, upgrade when the catalogue outgrows a few hundred.
async function loadAllCourses() {
  const items: Course[] = []
  for (let page = 1; ; page++) {
    const r = unwrap(await api.GET('/api/courses', { params: { query: { page, pageSize: 100 } } }))
    items.push(...r.items)
    if (items.length >= r.total || r.items.length === 0) return items
  }
}

const schema = z.object({
  code: z.string().trim().min(1, 'Kode mata kuliah wajib diisi'),
  name: z.string().trim().min(1, 'Nama bahasa Inggris wajib diisi'),
  nameIndonesian: z.string().trim().min(1, 'Nama bahasa Indonesia wajib diisi'),
  sks: z.coerce.number().int('SKS harus bilangan bulat').min(1, 'SKS harus angka 1 sampai 20').max(20, 'SKS harus angka 1 sampai 20'),
})
type Values = z.input<typeof schema>

type Props = {
  semester: number
  disabled?: boolean
  // Where a course already sits, e.g. "sekarang di Semester 3"; empty when nowhere
  whereIs: (courseId: string) => string
  inColumn: (courseId: string) => boolean
  // Adds the course to this column; rejects with the API's message
  onAdd: (course: { id: string; code: string; name: string; sks: number }) => Promise<void>
}

export function AddCoursePopover({ semester, disabled, whereIs, inColumn, onAdd }: Props) {
  const qc = useQueryClient()
  const [notice, setNotice] = useState('')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const q = query.trim().toLowerCase()
  const { data } = useQuery({ queryKey: ['courses', 'all'], queryFn: loadAllCourses, enabled: open })
  // Same fields as the API's search: code, English name, Indonesian name
  const matches = data?.filter((c) => !inColumn(c.id) && [c.code, c.name, c.nameIndonesian].some((f) => f?.toLowerCase().includes(q))) ?? []

  const form = useForm<Values, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { code: '', name: '', nameIndonesian: '', sks: 2 } })
  const create = form.handleSubmit(async (v) => {
    let course
    try {
      // No weights: the API's defaults apply
      course = unwrap(await api.POST('/api/courses', { body: v }))
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Terjadi kesalahan. Coba lagi.'
      form.setError(e instanceof ApiError && e.code === 'COURSE_CODE_TAKEN' ? 'code' : 'root', { message })
      return
    }
    qc.invalidateQueries({ queryKey: ['courses'] })
    try {
      await onAdd(course)
      close(false)
    } catch {
      // onAdd toasted the failure; the course exists now, so go back to search with it listed
      setNotice(`Mata kuliah ${course.code} sudah dibuat, tapi belum masuk ke semester ini. Pilih dari daftar untuk menambahkannya.`)
      setQuery(course.code)
      setCreating(false)
      form.reset()
    }
  })

  function close(next: boolean) {
    setOpen(next)
    if (!next) {
      setQuery('')
      setNotice('')
      setCreating(false)
      form.reset()
    }
  }
  const add = async (course: Course) => {
    try {
      await onAdd(course)
      close(false)
    } catch {
      // onAdd already toasted the failure
    }
  }

  return (
    <Popover open={open} onOpenChange={close}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="w-full border-dashed" disabled={disabled}>
          <Plus /> Tambah mata kuliah
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-2" align="start">
        <p className="px-2 pb-1 text-sm font-medium">Tambah ke Semester {semester}</p>
        {notice && <p className="px-2 pb-1 text-xs text-muted-foreground">{notice}</p>}
        {creating ? (
          <form onSubmit={create} noValidate className="flex flex-col gap-3 p-2">
            <FieldGroup>
              {(['code', 'name', 'nameIndonesian', 'sks'] as const).map((name) => (
                <Controller
                  key={name}
                  name={name}
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={`new-${name}`}>{{ code: 'Kode mata kuliah', name: 'Nama (bahasa Inggris)', nameIndonesian: 'Nama (bahasa Indonesia)', sks: 'SKS' }[name]}</FieldLabel>
                      <Input {...field} value={field.value as string | number} id={`new-${name}`} type={name === 'sks' ? 'number' : 'text'} aria-invalid={fieldState.invalid} />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
              ))}
            </FieldGroup>
            {form.formState.errors.root && <p className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
            <p className="text-xs text-muted-foreground">Bobot nilai pakai standar (bisa diubah nanti di Mata kuliah).</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreating(false)}>
                Kembali
              </Button>
              <Button type="submit" size="sm" disabled={form.formState.isSubmitting}>
                Buat dan tambahkan
              </Button>
            </div>
          </form>
        ) : (
          <Command shouldFilter={false}>
            <CommandInput placeholder="Cari nama atau kode" value={query} onValueChange={setQuery} />
            <CommandList>
              {data && matches.length === 0 && <CommandEmpty>Mata kuliah tidak ditemukan.</CommandEmpty>}
              <CommandGroup>
                {matches.map((c) => (
                  <CommandItem key={c.id} value={c.id} onSelect={() => add(c)} className="flex-col items-start gap-0">
                    <span>{c.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {[c.code, `${c.sks} SKS`, whereIs(c.id)].filter(Boolean).join(' · ')}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
              {query.trim() && (
                <CommandGroup heading="Tidak ada di daftar?">
                  <CommandItem
                    value="__create"
                    onSelect={() => {
                      form.setValue('name', query.trim())
                      setCreating(true)
                    }}
                  >
                    Buat mata kuliah baru "{query.trim()}"
                  </CommandItem>
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  )
}
