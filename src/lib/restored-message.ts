// Pulihkan takes off any dosen switched off while the mata kuliah was cancelled; the toast names them.
// Takes the cancel-or-restore result, so only a restore carries droppedLecturers.
export const restoredMessage = (r: object) => {
  const dropped = 'droppedLecturers' in r && Array.isArray(r.droppedLecturers) ? (r.droppedLecturers as string[]) : []
  return dropped.length ? `Kelas kuliah dipulihkan. ${dropped.join(', ')} dilepas karena sudah tidak aktif; pilih dosen lain.` : 'Kelas kuliah dipulihkan'
}
