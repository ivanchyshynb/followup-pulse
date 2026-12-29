'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ExternalLink, X } from 'lucide-react'
import {
  addDaysToKey,
  formatEventStamp,
  relativeUpdated,
  slaFor,
} from '@/lib/sla'
import { STAGE_META } from '@/lib/stages'
import { STAGES, type Application, type NotesJson, type Stage } from '@/lib/types'
import { cn } from '@/lib/utils'
import { SlaTag, StagePill } from './badges'
import { trapTabKey } from './focus'
import { SyncTag } from './sync-tag'
import type { SyncState } from './types'
import { btnMini, btnPrimarySm, field, iconButton, labelMicro, sectionTitle } from './ui'

interface DetailDrawerProps {
  application: Application
  today: string
  sync?: SyncState
  onClose: () => void
  onStage: (stage: Stage) => void
  onFollowUp: (dateKey: string | null) => void
  onNotes: (notes: NotesJson) => void
  onReload: () => void
}

function notesEqual(a: NotesJson, b: NotesJson): boolean {
  return a.recruiter === b.recruiter && a.link === b.link && a.comp === b.comp && a.notes === b.notes
}

const EVENT_LABEL: Record<Application['events'][number]['type'], string> = {
  created: 'CREATED',
  stage_changed: '',
  followup_scheduled: 'FOLLOW-UP SET',
  followup_done: 'FOLLOW-UP DONE',
  notes_updated: 'NOTES UPDATED',
}

export function DetailDrawer({
  application: app,
  today,
  sync,
  onClose,
  onStage,
  onFollowUp,
  onNotes,
  onReload,
}: DetailDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const [draft, setDraft] = useState<NotesJson>(app.notes_json)
  const serverNotesRef = useRef(app.notes_json)

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  useEffect(() => {
    if (serverNotesRef.current === app.notes_json) return
    const wasDirty = !notesEqual(draft, serverNotesRef.current)
    if (!wasDirty) setDraft(app.notes_json)
    serverNotesRef.current = app.notes_json
  }, [app.notes_json, draft])

  const dirty = !notesEqual(draft, app.notes_json)
  const sla = slaFor(app, today)
  const link = app.notes_json.link

  function updateDraft<K extends keyof NotesJson>(key: K, value: NotesJson[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  function saveNotes() {
    const trimmed: NotesJson = {
      recruiter: draft.recruiter.trim(),
      link: draft.link.trim(),
      comp: draft.comp.trim(),
      notes: draft.notes.trim(),
    }
    setDraft(trimmed)
    onNotes(trimmed)
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close details"
        onClick={onClose}
        className="anim-fade-in absolute inset-0 cursor-default bg-ink/40"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        onKeyDown={trapTabKey}
        className="anim-drawer-in relative flex h-full w-full flex-col border-l-[3px] border-ink bg-surface shadow-[-6px_6px_0_#0A0A0A] min-[900px]:w-[420px]"
      >
        <header className="flex shrink-0 items-start gap-3 border-b-[3px] border-ink bg-chrome px-4 py-3">
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className={iconButton}
          >
            <X aria-hidden size={16} strokeWidth={3} />
          </button>
          <div className="min-w-0 flex-1">
            <h2
              id="drawer-title"
              className="break-words text-pretty text-[15px] font-bold uppercase leading-tight tracking-tight text-ink"
            >
              {app.company} <span aria-hidden className="text-cobalt">//</span>{' '}
              <span className="font-semibold normal-case">{app.role}</span>
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <StagePill stage={app.stage} />
              <span className="inline-flex items-center border-2 border-ink bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-ink">
                v{app.version}
              </span>
              <SlaTag sla={sla} />
              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border-2 border-ink bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase leading-none text-ink shadow-[2px_2px_0_#0A0A0A] transition-transform hover:bg-chrome active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                >
                  Link <ExternalLink aria-hidden size={11} strokeWidth={3} />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              ) : null}
            </div>
          </div>
        </header>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-4 py-4">
          <section aria-labelledby="drawer-stage-heading" className="flex flex-col gap-3">
            <h3 id="drawer-stage-heading" className={sectionTitle}>
              Stage &amp; follow-up
            </h3>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="drawer-stage" className={labelMicro}>
                Stage
              </label>
              <div className="relative">
                <select
                  id="drawer-stage"
                  value={app.stage}
                  onChange={(event) => onStage(event.target.value as Stage)}
                  className={cn(
                    field,
                    'appearance-none pr-9 font-mono text-xs font-bold uppercase',
                  )}
                >
                  {STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {STAGE_META[stage].label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden
                  size={16}
                  strokeWidth={3}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-cobalt"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="drawer-followup" className={labelMicro}>
                Next follow-up
              </label>
              <input
                id="drawer-followup"
                type="date"
                value={app.next_follow_up_at ?? ''}
                onChange={(event) => onFollowUp(event.target.value || null)}
                className={field}
              />
              <div className="flex flex-wrap gap-1.5">
                {[1, 3, 5].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => onFollowUp(addDaysToKey(today, days))}
                    className={btnMini}
                  >
                    +{days}D
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onFollowUp(null)}
                  disabled={!app.next_follow_up_at}
                  className={btnMini}
                >
                  Clear
                </button>
              </div>
            </div>
          </section>

          <section aria-labelledby="drawer-notes-heading" className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="drawer-notes-heading" className={sectionTitle}>
                Notes_json
              </h3>
              {dirty ? (
                <span className="font-mono text-[10px] font-bold uppercase tracking-wide text-cobalt">
                  Unsaved changes
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="drawer-recruiter" className={labelMicro}>
                  Recruiter
                </label>
                <input
                  id="drawer-recruiter"
                  value={draft.recruiter}
                  onChange={(event) => updateDraft('recruiter', event.target.value)}
                  maxLength={120}
                  placeholder="Name"
                  className={field}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="drawer-comp" className={labelMicro}>
                  Comp
                </label>
                <input
                  id="drawer-comp"
                  value={draft.comp}
                  onChange={(event) => updateDraft('comp', event.target.value)}
                  maxLength={80}
                  placeholder="$150k–170k"
                  className={field}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="drawer-link" className={labelMicro}>
                Link
              </label>
              <input
                id="drawer-link"
                type="url"
                value={draft.link}
                onChange={(event) => updateDraft('link', event.target.value)}
                maxLength={500}
                placeholder="https://..."
                className={field}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="drawer-notes" className={labelMicro}>
                Notes
              </label>
              <textarea
                id="drawer-notes"
                rows={4}
                value={draft.notes}
                onChange={(event) => updateDraft('notes', event.target.value)}
                maxLength={2000}
                placeholder="Who replied, what changed, what to send next."
                className={cn(field, 'resize-y leading-relaxed')}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase text-muted-ink">
                notes_json · {draft.notes.length}/2000
              </span>
              <button
                type="button"
                onClick={saveNotes}
                disabled={!dirty}
                className={btnPrimarySm}
              >
                Save notes
              </button>
            </div>
          </section>

          <section aria-labelledby="drawer-history-heading" className="flex flex-col gap-2.5">
            <h3 id="drawer-history-heading" className={sectionTitle}>
              Recent history
            </h3>
            {app.events.length === 0 ? (
              <p className="font-mono text-[11px] uppercase text-muted-ink">No events yet</p>
            ) : (
              <ol className="divide-y-2 divide-ink border-2 border-ink bg-canvas">
                {app.events.slice(0, 5).map((event) => (
                  <li key={event.id} className="flex flex-col gap-1 px-2.5 py-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="font-mono text-[11px] font-bold uppercase leading-none text-ink">
                        {event.from_stage ? STAGE_META[event.from_stage].label : 'NEW'}
                        <span aria-hidden className="mx-1 text-cobalt">
                          {'->'}
                        </span>
                        <span className="sr-only">to</span>
                        {STAGE_META[event.to_stage].label}
                        {EVENT_LABEL[event.type] ? (
                          <span className="ml-1.5 font-medium text-muted-ink">
                            · {EVENT_LABEL[event.type]}
                          </span>
                        ) : null}
                      </span>
                      <time
                        dateTime={event.occurred_at}
                        className="font-mono text-[11px] uppercase text-muted-ink"
                      >
                        {formatEventStamp(event.occurred_at)}
                      </time>
                    </div>
                    <span
                      className="truncate font-mono text-[10px] uppercase text-muted-ink"
                      title={event.event_id}
                    >
                      {event.event_id.slice(0, 10)}…
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-ink pt-3">
            <SyncTag sync={sync} onReload={onReload} />
            <span className="font-mono text-[11px] font-bold uppercase text-muted-ink">
              Updated {relativeUpdated(app.updated_at, today)}
            </span>
          </div>
        </div>
      </aside>
    </div>
  )
}
