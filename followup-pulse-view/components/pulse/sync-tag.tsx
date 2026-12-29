import { cn } from '@/lib/utils'
import type { SyncState } from './types'

const TONE: Record<SyncState['state'], string> = {
  saving: 'bg-cobalt text-surface',
  outbox: 'bg-amber text-ink',
  synced: 'bg-lime text-ink',
  conflict: 'bg-red text-surface',
  invalid: 'bg-red text-surface',
}

const LABEL: Record<SyncState['state'], string> = {
  saving: 'SAVING',
  outbox: 'OUTBOX',
  synced: 'SYNCED',
  conflict: 'CONFLICT',
  invalid: 'REJECTED',
}

interface SyncTagProps {
  sync?: SyncState
  onReload?: () => void
}

export function SyncTag({ sync, onReload }: SyncTagProps) {
  if (!sync) return null

  const label = sync.state === 'invalid' && sync.message ? sync.message : LABEL[sync.state]

  return (
    <span className="inline-flex items-center gap-1.5" role="status">
      <span
        className={cn(
          'inline-flex items-center border-2 border-ink px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase leading-none',
          TONE[sync.state],
        )}
      >
        {label}
      </span>
      {sync.state === 'conflict' && onReload ? (
        <button
          type="button"
          onClick={onReload}
          className="inline-flex items-center border-2 border-ink bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase leading-none text-ink shadow-[2px_2px_0_#0A0A0A] transition-transform hover:bg-chrome active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
        >
          Reload
        </button>
      ) : null}
    </span>
  )
}
