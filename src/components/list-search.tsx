import { Input } from '@/components/ui/input'

/**
 * A list page's search box, named by what it searches. Focus lands here when a dialog closes and the row it was opened
 * from has left the list with no other row to go to (LIST_SEARCH, use-return-focus.ts). A page has one; a search inside a
 * dialog or an editor is a plain Input.
 */
export function ListSearch({ label, value, onChange, className = 'max-w-xs' }: { label: string; value: string; onChange: (text: string) => void; className?: string }) {
  return <Input data-list-search className={className} aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
}
