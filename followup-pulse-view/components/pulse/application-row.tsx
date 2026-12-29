'use client'

import { ChevronDown } from 'lucide-react'
import { relativeUpdated, slaFor } from '@/lib/sla'
import { STAGE_META } from '@/lib/stages'
import { STAGES, type Application, type Stage } from '@/lib/types'
import { cn } from '@/lib/utils'
import { SlaTag, StagePill, railClass } from './badges'
import { SyncTag } from './sync-tag'
import type { SyncState } from './types'
import { btnMini } from './ui'

interface ApplicationRowProps {
  application: Application
  today: string
  selected: boolean
  sync?: SyncState
  onSelect: () => void
  onOpen: () => void
  onSnooze: () => void
  onDone: () => void
  onStage: (stage: Stage) => void
  onReload: () => void
}

function metaPreview(app: Application): string {
  const parts = [app.notes_json.recruiter, app.notes_json.notes].filter((part) => part.length > 0)
  if (parts.length > 0) return parts.join(' · ')
  if (app.notes_json.link) return app.notes_json.link
  return 'No notes yet'
}

export function ApplicationRow({
  application: app,
  today,
  selected,
  sync,
  onSelect,
  onOpen,
  onSnooze,
  onDone,
  onStage,
  onReload,
}: ApplicationRowProps) {
  const sla = slaFor(app, today)
  const preview = metaPreview(app)
  const updated = relativeUpdated(app.updated_at, today)
  const locked = app.stage === 'closed'
  const saving = sync?.state === 'saving'

  return (
    <li
      id={`row-${app.id}`}
      data-selected={selected || undefined}
      className={cn(
        'flex items-stretch border-2 border-ink bg-surface shadow-hard transition-shadow',
        selected && 'outline-[3px] outline-offset-2 outline-cobalt',
      )}
    >
      <span aria-hidden className={cn('w-[6px] shrink-0 border-r-2 border-ink', railClass(sla))} />

      <div className="flex min-w-0 flex-1 flex-col gap-2.5 px-3 py-3 min-[900px]:flex-row min-[900px]:items-center min-[900px]:gap-4 min-[900px]:px-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <button
              id={`open-${app.id}`}
              type="button"
              onClick={() => {
                onSelect()
                onOpen()
              }}
              aria-label={`Open details for ${app.company}, ${app.role}`}
              className="group flex min-w-0 max-w-full flex-wrap items-baseline gap-x-1.5 text-left"
            >
              <span className="break-words text-[15px] font-bold uppercase leading-tight tracking-tight text-ink group-hover:underline group-hover:decoration-[3px] group-hover:underline-offset-[4px]">
                {app.company}
              </span>
              <span aria-hidden className="shrink-0 text-[15px] font-bold leading-tight text-cobalt">
                //
              </span>
              <span className="break-words text-[15px] font-medium leading-tight text-ink">
                {app.role}
              </span>
            </button>
            <StagePill stage={app.stage} />
            <SlaTag sla={sla} />
            <SyncTag sync={sync} onReload={onReload} />
          </div>

          <p className="truncate text-[13px] leading-snug text-muted-ink" title={preview}>
            {preview}
            <span aria-hidden className="mx-1.5 font-bold">
              ·
            </span>
            <span className="font-mono text-[11px] font-bold uppercase tracking-wide text-muted-ink">
              {updated}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 min-[900px]:shrink-0 min-[900px]:flex-nowrap min-[900px]:justify-end">
          <button
            type="button"
            onClick={() => {
              onSelect()
              onSnooze()
            }}
            disabled={locked || saving}
            title="Snooze follow-up by 3 days"
            className={cn(btnMini, 'shrink-0')}
          >
            Snooze +3D
          </button>
          <button
            type="button"
            onClick={() => {
              onSelect()
              onDone()
            }}
            disabled={locked || !app.next_follow_up_at || saving}
            title="Mark follow-up done and clear the date"
            className={cn(btnMini, 'shrink-0')}
          >
            Done
          </button>
          <div className="relative shrink-0">
            <label htmlFor={`stage-${app.id}`} className="sr-only">
              Stage for {app.company}
            </label>
            <select
              id={`stage-${app.id}`}
              value={app.stage}
              onChange={(event) => {
                onSelect()
                onStage(event.target.value as Stage)
              }}
              disabled={saving}
              className="min-w-[156px] appearance-none border-2 border-ink bg-surface py-1.5 pl-2 pr-7 text-[11px] font-bold uppercase leading-none tracking-wide text-ink shadow-hard transition-[transform,box-shadow] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
            >
              {STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  Stage: {STAGE_META[stage].label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              size={14}
              strokeWidth={3}
              className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-cobalt"
            />
          </div>
        </div>
      </div>
    </li>
  )
}
