export const numberText = (n: number) => String(n).replace('.', ',')

export const ipkText = (ipk: number | null) => (ipk === null ? '-' : ipk.toFixed(2).replace('.', ','))

export const missingText = (missing: number) => (missing > 0 ? `${missing} nilai belum ada, belum dihitung.` : null)

// A 0 is not passed: the API leaves it out of the rows and the IPK, as a missing nilai
export const failedText = (failed: number) => (failed > 0 ? `${failed} nilai tidak lulus (0), belum dihitung.` : null)
