// The model of reading a score box, for the oracles that need it (nilai.oracle.ts, grader.oracle.ts). Test code only: no
// production code imports it, and it imports none.

const isDigits = (s: string) => [...s].every((ch) => ch >= '0' && ch <= '9')

/** Reading a box, in whole hundredths: blank is null, digits with one separator and 1 or 2 decimals up to 100 are the score */
export function readBox(text: string): number | null | 'invalid' {
  const t = text.trim()
  if (t === '') return null
  const separators = [...t].filter((ch) => ch === ',' || ch === '.').length
  if (separators > 1) return 'invalid'
  const [whole = '', frac = ''] = t.split(/[,.]/)
  if (whole === '' || !isDigits(whole) || !isDigits(frac)) return 'invalid'
  if (separators === 1 && (frac.length < 1 || frac.length > 2)) return 'invalid'
  const significant = whole.replace(/^0+(?=.)/, '')
  if (significant.length > 3) return 'invalid'
  const hundredths = Number(significant) * 100 + Number(frac.padEnd(2, '0'))
  return hundredths > 10_000 ? 'invalid' : hundredths / 100
}
