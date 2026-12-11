import { defaultParseSearch, defaultStringifySearch } from '@tanstack/react-router'

// How the router reads and writes a page's URL search (createRouter in main.tsx)
export const stringifySearch = defaultStringifySearch

// The default reader takes each value as JSON when it can, so a list search typed or pasted plain (?q=2024001, ?q=true)
// would arrive as a number or a boolean and the list would drop it. The app writes such text quoted (?q=%222024001%22),
// which reads back as text either way; a q that isn't text keeps what was written.
export function parseSearch(searchStr: string): Record<string, unknown> {
  const search: Record<string, unknown> = defaultParseSearch(searchStr)
  if (search.q === undefined || typeof search.q === 'string') return search
  return { ...search, q: new URLSearchParams(searchStr).get('q') ?? '' }
}
