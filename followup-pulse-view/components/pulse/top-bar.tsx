'use client'

import type { BusStatus } from '@/lib/types'
import { cn } from '@/lib/utils'
import type { ExportPhase } from './types'
import { btnPrimary, btnSecondary } from './ui'

interface TopBarProps {
  bus: BusStatus
  exportPhase: ExportPhase
  includeHistory: boolean
  onToggleHistory: (value: boolean) => void
  onExport: () => void
  onQuickAdd: () => void
}

const EXPORT_LABEL: Record<ExportPhase, string> = {
  idle: 'Export .xlsx',
  exporting: 'Exporting…',
  saved: 'Saved',
  failed: 'Export failed',
}

export function TopBar({
  bus,
  exportPhase,
  includeHistory,
  onToggleHistory,
  onExport,
  onQuickAdd,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 border-b-[3px] border-ink bg-chrome">
      <div className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
        <div className="flex items-baseline gap-1">
          <span className="text-[19px] font-bold uppercase leading-none tracking-[-0.03em] text-ink">
            Follow<span className="text-cobalt">//</span>
          </span>
          <span className="border-2 border-ink bg-lime px-1.5 py-0.5 text-[19px] font-bold uppercase leading-none tracking-[-0.03em] text-ink">
            Pulse
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="status" aria-label="Event bus status">
          <span className="sr-only">Event bus status:</span>
          <BusPill label="Kafka" value={bus.kafka} />
          <BusPill label="Outbox" value={String(bus.outbox)} />
          <BusPill label="DLT" value={String(bus.dlt)} alert={bus.dlt > 0} />
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer select-none items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wide text-ink">
            <input
              type="checkbox"
              checked={includeHistory}
              onChange={(event) => onToggleHistory(event.target.checked)}
              className="size-4 shrink-0 cursor-pointer accent-cobalt"
            />
            Audit log
          </label>
          <button
            type="button"
            onClick={onExport}
            disabled={exportPhase === 'exporting'}
            aria-keyshortcuts="E"
            className={cn(
              btnSecondary,
              exportPhase === 'saved' && 'bg-lime hover:bg-lime',
              exportPhase === 'failed' && 'bg-red text-surface hover:bg-red',
            )}
          >
            {EXPORT_LABEL[exportPhase]}
          </button>
          <button
            id="quick-add-trigger"
            type="button"
            onClick={onQuickAdd}
            aria-keyshortcuts="N"
            className={btnPrimary}
          >
            + Quick add
          </button>
        </div>

        <span role="status" className="sr-only">
          {exportPhase === 'exporting'
            ? 'Exporting spreadsheet'
            : exportPhase === 'saved'
              ? 'Spreadsheet saved'
              : exportPhase === 'failed'
                ? 'Export failed'
                : ''}
        </span>
      </div>
    </header>
  )
}

function BusPill({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center border-2 border-ink px-1.5 py-1 font-mono text-[10px] font-bold uppercase leading-none',
        alert ? 'bg-red text-surface' : 'bg-surface text-ink',
      )}
    >
      {label}:{value}
    </span>
  )
}
