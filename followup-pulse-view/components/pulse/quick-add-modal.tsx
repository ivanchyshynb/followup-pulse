'use client'

import { useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { addDaysToKey } from '@/lib/sla'
import type { Application, NotesJson, Snapshot } from '@/lib/types'
import { cn } from '@/lib/utils'
import { trapTabKey } from './focus'
import { btnPrimary, field, iconButton, labelMicro } from './ui'

interface QuickAddModalProps {
  today: string
  onClose: () => void
  onCreated: (application: Application, snapshot: Snapshot) => void
}

const PRESETS: { label: string; days: number | null }[] = [
  { label: 'Today', days: 0 },
  { label: '+1D', days: 1 },
  { label: '+3D', days: 3 },
  { label: '+5D', days: 5 },
  { label: '+1W', days: 7 },
  { label: 'None', days: null },
]

const LINK_PATTERN = /^https?:\/\/\S+$/i

export function QuickAddModal({ today, onClose, onCreated }: QuickAddModalProps) {
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [preset, setPreset] = useState<number | null>(3)
  const [expanded, setExpanded] = useState(false)
  const [notes, setNotes] = useState<NotesJson>({ recruiter: '', link: '', comp: '', notes: '' })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function updateNotes<K extends keyof NotesJson>(key: K, value: NotesJson[K]) {
    setNotes((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    if (!company.trim() || !role.trim()) {
      setError('COMPANY AND ROLE ARE REQUIRED.')
      return
    }
    const link = notes.link.trim()
    if (expanded && link && !LINK_PATTERN.test(link)) {
      setError('LINK MUST START WITH HTTP(S)://')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: company.trim(),
          role: role.trim(),
          next_follow_up_at: preset === null ? null : addDaysToKey(today, preset),
          notes_json: expanded ? notes : undefined,
        }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        const code = String(payload?.error ?? 'REQUEST_FAILED')
        const field = payload?.details?.field ? String(payload.details.field) : null
        setError(
          field === 'link'
            ? 'LINK MUST START WITH HTTP(S)://'
            : code === 'INVALID_INPUT'
              ? `CHECK THE ${(field ?? 'form').replaceAll('_', ' ').toUpperCase()} FIELD.`
              : `COULD NOT SAVE (${code.replaceAll('_', ' ')}).`,
        )
        return
      }
      onCreated(payload.application as Application, payload.snapshot as Snapshot)
    } catch {
      setError('NETWORK ERROR — COULD NOT SAVE.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close quick add"
        onClick={onClose}
        className="anim-fade-in absolute inset-0 cursor-default bg-ink/45"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-add-title"
        onKeyDown={trapTabKey}
        className="anim-modal-in relative flex max-h-[92dvh] w-full max-w-[480px] flex-col border-[3px] border-ink bg-surface shadow-hard-lg"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b-[3px] border-ink bg-chrome px-4 py-3">
          <h2
            id="quick-add-title"
            className="text-[17px] font-bold uppercase leading-none tracking-tight text-ink"
          >
            + Quick add
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick add"
            className={iconButton}
          >
            <X aria-hidden size={16} strokeWidth={3} />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="qa-company" className={labelMicro}>
                Company
              </label>
              <input
                id="qa-company"
                autoFocus
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                placeholder="Northwind Labs"
                maxLength={120}
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                className={field}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="qa-role" className={labelMicro}>
                Role
              </label>
              <input
                id="qa-role"
                value={role}
                onChange={(event) => setRole(event.target.value)}
                placeholder="Senior Frontend Engineer"
                maxLength={120}
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                className={field}
              />
            </div>

            <fieldset className="flex flex-col gap-1.5">
              <legend className={labelMicro}>Next follow-up</legend>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((option) => {
                  const active = preset === option.days
                  return (
                    <button
                      key={String(option.days)}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPreset(option.days)}
                      className={cn(
                        'inline-flex items-center border-2 border-ink px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase leading-none shadow-hard transition-[transform,box-shadow,background-color] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none',
                        active ? 'bg-cobalt text-surface' : 'bg-surface text-ink hover:bg-chrome',
                      )}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>
              <p className="font-mono text-[10px] uppercase text-muted-ink">
                {preset === null
                  ? 'No follow-up date — lands under Active only'
                  : `Follow up on ${addDaysToKey(today, preset)}`}
              </p>
            </fieldset>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                aria-controls="qa-extra"
                className="inline-flex w-fit items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-ink underline decoration-2 underline-offset-4 hover:text-cobalt"
              >
                <ChevronDown
                  aria-hidden
                  size={14}
                  strokeWidth={3}
                  className={cn('transition-transform', expanded && 'rotate-180')}
                />
                Notes / URL
              </button>

              {expanded ? (
                <div id="qa-extra" className="flex flex-col gap-3 border-t-2 border-dashed border-ink pt-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="qa-recruiter" className={labelMicro}>
                        Recruiter
                      </label>
                      <input
                        id="qa-recruiter"
                        value={notes.recruiter}
                        onChange={(event) => updateNotes('recruiter', event.target.value)}
                        maxLength={120}
                        autoComplete="off"
                        className={field}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="qa-comp" className={labelMicro}>
                        Comp
                      </label>
                      <input
                        id="qa-comp"
                        value={notes.comp}
                        onChange={(event) => updateNotes('comp', event.target.value)}
                        maxLength={80}
                        autoComplete="off"
                        className={field}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="qa-link" className={labelMicro}>
                      Link
                    </label>
                    <input
                      id="qa-link"
                      type="url"
                      value={notes.link}
                      onChange={(event) => updateNotes('link', event.target.value)}
                      placeholder="https://..."
                      maxLength={500}
                      autoComplete="off"
                      className={field}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="qa-notes" className={labelMicro}>
                      Notes
                    </label>
                    <textarea
                      id="qa-notes"
                      rows={3}
                      value={notes.notes}
                      onChange={(event) => updateNotes('notes', event.target.value)}
                      maxLength={2000}
                      placeholder="Who referred you, what to send next."
                      className={cn(field, 'resize-y leading-relaxed')}
                    />
                  </div>
                </div>
              ) : null}
            </div>

            {error ? (
              <p
                role="alert"
                className="border-2 border-ink bg-red px-2.5 py-2 font-mono text-[11px] font-bold uppercase leading-snug text-surface"
              >
                {error}
              </p>
            ) : null}
          </div>

          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t-2 border-ink bg-chrome px-4 py-3">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wide text-muted-ink">
              {'WRITE -> OUTBOX -> APP.EVENTS'}
            </span>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting ? 'Saving…' : 'Save'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}
