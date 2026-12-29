export type SyncPhase = 'saving' | 'outbox' | 'synced' | 'conflict' | 'invalid'

export interface SyncState {
  state: SyncPhase
  message?: string
}

export type ExportPhase = 'idle' | 'exporting' | 'saved' | 'failed'
