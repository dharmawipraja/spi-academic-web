import type { ComponentType } from 'react'
import type { MagangAct } from '@/lib/entry-actions'
import { LuluskanDialog } from './luluskan-dialog'
import type { MagangDialogProps } from './magang-dialog'
import { MoveDialog } from './move-dialog'
import { ReturnDialog } from './return-dialog'
import { StartDialog } from './start-dialog'
import { SupervisorDialog } from './supervisor-dialog'

// The magang steps that share MagangDialog, for the Magang page's rows and a student's Magang card alike; the laporan,
// Isi nilai and tugas akhir dialogs are opened by each on its own
export const MAGANG_DIALOGS: Record<Exclude<MagangAct, 'upload' | 'nilai' | 'upload_tugas_akhir' | 'undo_tugas_akhir'>, ComponentType<MagangDialogProps>> = {
  start: StartDialog, finish: ReturnDialog, move: MoveDialog, supervisor: SupervisorDialog, luluskan: LuluskanDialog,
}
