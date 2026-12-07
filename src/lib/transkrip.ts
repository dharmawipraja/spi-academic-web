export const numberText = (n: number) => String(n).replace('.', ',')

export const ipkText = (ipk: number | null) => (ipk === null ? '-' : ipk.toFixed(2).replace('.', ','))

export const missingText = (missing: number) => (missing > 0 ? `${missing} nilai belum ada, belum dihitung.` : null)
