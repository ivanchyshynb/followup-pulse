import type { FilterKey } from '@/lib/types'
import { btnPrimarySm, btnSecondary } from './ui'

const COPY: Record<FilterKey, { title: string; hint: string }> = {
  due: {
    title: 'All caught up // no follow-ups due',
    hint: 'Nothing needs a nudge today. Check your active roles or log a new one.',
  },
  active: {
    title: 'No active applications',
    hint: 'Use quick add to log a role and give it a follow-up date.',
  },
  offers: {
    title: 'No offers on the table',
    hint: 'Move a role to Offer from its stage selector when the offer lands.',
  },
  all: {
    title: 'No applications yet',
    hint: 'Press N or hit + Quick Add to log your first role.',
  },
}

interface EmptyStateProps {
  filter: FilterKey
  onViewActive: () => void
  onViewAll: () => void
  onExport: () => void
}

export function EmptyState({ filter, onViewActive, onViewAll, onExport }: EmptyStateProps) {
  const copy = COPY[filter]

  return (
    <div className="flex flex-col items-center gap-4 border-[3px] border-ink bg-surface px-6 py-10 text-center shadow-hard-lg">
      <span className="border-2 border-ink bg-canvas px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-muted-ink">
        Queue empty
      </span>
      <p className="text-balance text-xl font-bold uppercase leading-tight tracking-tight text-ink sm:text-2xl">
        {copy.title}
      </p>
      <p className="max-w-[46ch] text-pretty text-sm leading-relaxed text-muted-ink">{copy.hint}</p>
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        {filter === 'due' || filter === 'offers' ? (
          <button type="button" onClick={onViewActive} className={btnSecondary}>
            View active
          </button>
        ) : null}
        {filter !== 'all' ? (
          <button type="button" onClick={onViewAll} className={btnSecondary}>
            View all
          </button>
        ) : null}
        <button type="button" onClick={onExport} className={btnPrimarySm}>
          Export current list
        </button>
      </div>
    </div>
  )
}
