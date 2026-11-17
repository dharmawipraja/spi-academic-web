import { useState, type ReactNode } from 'react'
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export type PickerOption = { value: string; label: string; hint?: string }

export function SearchPicker({
  id,
  value,
  options,
  placeholder,
  emptyText,
  onChange,
  onSearch,
  footer,
  disabled,
  selectedLabel,
}: {
  id: string
  value: string | null
  options: PickerOption[]
  placeholder: string
  emptyText: string
  onChange: (value: string) => void
  onSearch?: (text: string) => void
  footer?: ReactNode
  disabled?: boolean
  // For a current value the caller knows but options (e.g. a server search result) may not hold.
  selectedLabel?: string
}) {
  const [open, setOpen] = useState(false)
  // Remember the last pick: a server search can replace options so it no longer holds the value.
  const [picked, setPicked] = useState<PickerOption | null>(null)
  const label =
    options.find((o) => o.value === value)?.label ??
    (picked && picked.value === value ? picked.label : undefined) ??
    selectedLabel
  // Every close goes through here: Radix skips onOpenChange for our own setOpen(false).
  // Closing unmounts the input, so the parent's search is cleared too.
  const setOpenAndReset = (next: boolean) => {
    setOpen(next)
    if (!next) onSearch?.('')
  }
  return (
    // Modal: inside a Dialog, the dialog's scroll lock would otherwise block the wheel on this portaled list
    <Popover modal open={open} onOpenChange={setOpenAndReset}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className="w-full justify-between font-normal"
        >
          <span className={`min-w-0 truncate ${label ? '' : 'text-muted-foreground'}`}>
            {label ?? placeholder}
          </span>
          <ChevronsUpDownIcon className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        {/* With onSearch the server filters, so cmdk's own filter is off. */}
        <Command shouldFilter={!onSearch}>
          <CommandInput placeholder={placeholder} onValueChange={onSearch} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.value}
                  value={o.value}
                  keywords={[o.label, o.hint ?? '']}
                  onSelect={() => {
                    setPicked(o)
                    onChange(o.value)
                    setOpenAndReset(false)
                  }}
                >
                  {o.label}
                  {o.hint && <span className="ml-auto text-xs text-muted-foreground">{o.hint}</span>}
                  {o.value === value && <CheckIcon />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {footer}
        </Command>
      </PopoverContent>
    </Popover>
  )
}
