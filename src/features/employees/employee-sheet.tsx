import { type ReactNode, useState } from 'react'
import { DiscardDialog } from '@/components/unsaved-changes'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'

/**
 * The side panel of the pegawai list, for Tambah and for one record. Non-modal: no blurring backdrop, so the list stays
 * readable and another row can be clicked straight away. Escape, the close button and any SheetClose inside ask first
 * while `dirty`.
 */
export function EmployeeSheet({
  title,
  description,
  dirty,
  confirming = false,
  focusPanel = false,
  onClose,
  children,
}: {
  title: string
  description?: ReactNode
  dirty: boolean
  // A confirm dialog of the panel's own is open
  confirming?: boolean
  // Opens with focus on the panel itself, not in its first field
  focusPanel?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const [asking, setAsking] = useState(false)
  return (
    <Sheet open modal={false} onOpenChange={(open) => !open && (dirty ? setAsking(true) : onClose())}>
      <SheetContent
        className="gap-0 sm:max-w-md"
        // A click outside would drop unsaved changes without a word; the page asks when that click opens another row
        // A confirm dialog takes focus outside the panel, which would otherwise close it (and the dialog with it)
        onInteractOutside={(e) => (dirty || confirming) && e.preventDefault()}
        // Only a click closes it, never focus moving out: the page's own question hands focus back to the list as it closes,
        // which would shut the panel it just opened
        onFocusOutside={(e) => e.preventDefault()}
        // Without a description the explicit undefined tells Radix that's intended
        {...(description ? {} : { 'aria-describedby': undefined })}
        onOpenAutoFocus={(e) => {
          if (!focusPanel) return
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{title}</SheetTitle>
          {description && <SheetDescription className="flex items-center gap-2">{description}</SheetDescription>}
        </SheetHeader>
        {children}
      </SheetContent>
      {asking && <DiscardDialog onConfirm={onClose} onClose={() => setAsking(false)} />}
    </Sheet>
  )
}
