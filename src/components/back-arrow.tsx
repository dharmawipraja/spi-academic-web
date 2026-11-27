import { ArrowLeft } from 'lucide-react'

// The arrow every link or button back to a previous page starts with, so "back" reads the same everywhere. Put it inside the
// link with `inline-flex items-center gap-1` on the link (a Button lays its icon out itself).
export function BackArrow() {
  return <ArrowLeft aria-hidden className="size-4 shrink-0" />
}
