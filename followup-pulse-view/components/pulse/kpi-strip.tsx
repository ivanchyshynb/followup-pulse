'use client'

import type { FilterKey, SortKey } from '@/lib/types'
import { cn } from '@/lib/utils'
import { btnSecondary } from './ui'

interface KpiStripProps {
  counts: { due: number; active: number; offers: number }
  filter: FilterKey
  sort: SortKey
  onFilter: (filter: FilterKey) => void
  onToggleSort: () => void
}

const FILTER_LABEL: Record<FilterKey, string> = {
  due: 'DUE',
  active: 'ACTIVE',
  offers: 'OFFERS',
  all: 'ALL',
}

const TABS: FilterKey[] = ['due', 'active', 'all']

const KPIS: { key: 'due' | 'active' | 'offers'; label: string }[] = [
  { key: 'due', label: 'Due' },
  { key: 'active', label: 'Active' },
  { key: 'offers', label: 'Offers' },
]

export function KpiStrip({ counts, filter, sort, onFilter, onToggleSort }: KpiStripProps) {
  return (
    <section
      aria-label="Counts, filter and sort"
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-2 border-ink bg-chrome px-3 py-3 shadow-hard sm:px-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        {KPIS.map(({ key, label }) => {
          const active = filter === key
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter(key)}
              className={cn(
                'inline-flex items-center gap-2 border-2 border-ink px-2.5 py-2 shadow-hard transition-[transform,box-shadow,background-color] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none',
                active ? 'bg-ink text-canvas' : 'bg-surface text-ink hover:bg-canvas',
              )}
            >
              <span className="text-[11px] font-bold uppercase leading-none tracking-wide">
                {label}
              </span>
              <span
                className={cn(
                  'font-mono text-sm font-bold leading-none',
                  active ? 'text-lime' : 'text-ink',
                )}
              >
                [{String(counts[key]).padStart(2, '0')}]
              </span>
            </button>
          )
        })}
      </div>

      <div
        className="flex items-center border-2 border-ink bg-surface shadow-hard"
        role="group"
        aria-label="View filter"
      >
        {TABS.map((tab, index) => {
          const active = filter === tab
          return (
            <button
              key={tab}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter(tab)}
              className={cn(
                'px-3 py-2 text-[11px] font-bold uppercase leading-none tracking-wide transition-colors',
                index > 0 && 'border-l-2 border-ink',
                active ? 'bg-cobalt text-surface' : 'bg-surface text-ink hover:bg-chrome',
              )}
            >
              {FILTER_LABEL[tab]}
            </button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={onToggleSort}
        aria-label={`Sort order: ${sort === 'urgency' ? 'urgency' : 'last updated'}. Click to toggle.`}
        className={btnSecondary}
      >
        Sort: {sort === 'urgency' ? 'Urgency' : 'Updated'}
      </button>

      <p className="ml-auto font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-ink">
        Export matches: <span className="text-ink">{FILTER_LABEL[filter]}</span>
      </p>
    </section>
  )
}
