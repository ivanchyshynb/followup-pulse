'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import {
  addDaysToKey,
  computeCounts,
  formatTodayStamp,
  localTodayKey,
  matchesFilter,
  sortApplications,
} from '@/lib/sla'
import type { Application, FilterKey, NotesJson, Snapshot, SortKey, Stage } from '@/lib/types'
import { ApplicationRow } from './application-row'
import { DetailDrawer } from './detail-drawer'
import { EmptyState } from './empty-state'
import { KpiStrip } from './kpi-strip'
import { QuickAddModal } from './quick-add-modal'
import { TopBar } from './top-bar'
import type { ExportPhase, SyncState } from './types'

interface ApiPayload {
  snapshot: Snapshot
}

class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string) {
    super(code)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

async function fetchSnapshot(url: string): Promise<ApiPayload> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new ApiError(response.status, 'LOAD_FAILED')
  return (await response.json()) as ApiPayload
}

function withOptimistic(base: Snapshot, id: string, patch: Partial<Application>): Snapshot {
  return {
    ...base,
    applications: base.applications.map((app) => (app.id === id ? { ...app, ...patch } : app)),
  }
}

const SHORTCUTS: [string, string][] = [
  ['N', 'Quick add'],
  ['J/K', 'Move'],
  ['Enter', 'Open'],
  ['S', 'Snooze +3D'],
  ['E', 'Export'],
  ['Esc', 'Close'],
]

export function PulseApp({ initialSnapshot }: { initialSnapshot: Snapshot }) {
  const { data, mutate } = useSWR<ApiPayload>('/api/applications', fetchSnapshot, {
    fallbackData: { snapshot: initialSnapshot },
    revalidateOnFocus: true,
  })

  const snapshot = data?.snapshot ?? initialSnapshot
  const applications = snapshot.applications

  const [today, setToday] = useState(initialSnapshot.today)
  const [filter, setFilter] = useState<FilterKey>('due')
  const [sort, setSort] = useState<SortKey>('urgency')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drawerId, setDrawerId] = useState<string | null>(null)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [includeHistory, setIncludeHistory] = useState(false)
  const [exportPhase, setExportPhase] = useState<ExportPhase>('idle')
  const [syncMap, setSyncMap] = useState<Record<string, SyncState>>({})

  const counts = useMemo(() => computeCounts(applications, today), [applications, today])
  const visible = useMemo(
    () =>
      sortApplications(
        applications.filter((app) => matchesFilter(app, filter, today)),
        sort,
        today,
      ),
    [applications, filter, sort, today],
  )
  const visibleIds = useMemo(() => visible.map((app) => app.id), [visible])
  const drawerApp = drawerId ? (applications.find((app) => app.id === drawerId) ?? null) : null

  const timersRef = useRef<Map<string, number[]>>(new Map())
  const exportTimerRef = useRef<number | null>(null)
  const snapshotRef = useRef(snapshot)
  snapshotRef.current = snapshot
  const syncRef = useRef(syncMap)
  syncRef.current = syncMap

  useEffect(() => {
    const syncToday = () => {
      const local = localTodayKey()
      setToday((prev) => (prev === local ? prev : local))
    }
    syncToday()
    const interval = window.setInterval(syncToday, 60_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (selectedId && !visibleIds.includes(selectedId)) setSelectedId(null)
  }, [selectedId, visibleIds])

  useEffect(() => {
    if (!drawerApp && !quickAddOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [drawerApp, quickAddOpen])

  useEffect(
    () => () => {
      timersRef.current.forEach((timers) => timers.forEach((timer) => window.clearTimeout(timer)))
      if (exportTimerRef.current) window.clearTimeout(exportTimerRef.current)
    },
    [],
  )

  const clearTimers = useCallback((id: string) => {
    const timers = timersRef.current.get(id)
    if (timers) timers.forEach((timer) => window.clearTimeout(timer))
    timersRef.current.delete(id)
  }, [])

  const schedule = useCallback((id: string, callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay)
    const existing = timersRef.current.get(id) ?? []
    timersRef.current.set(id, [...existing, timer])
  }, [])

  const setSync = useCallback(
    (id: string, next: SyncState | null, onlyIf?: SyncState['state']) => {
      setSyncMap((prev) => {
        if (onlyIf && prev[id]?.state !== onlyIf) return prev
        const copy = { ...prev }
        if (next) copy[id] = next
        else delete copy[id]
        return copy
      })
    },
    [],
  )

  const commit = useCallback(
    async (
      app: Application,
      patch: Record<string, unknown>,
      optimistic: Partial<Application>,
    ): Promise<void> => {
      if (syncRef.current[app.id]?.state === 'saving') return
      clearTimers(app.id)
      setSync(app.id, { state: 'saving' })

      const optimisticData: ApiPayload = {
        snapshot: withOptimistic(snapshotRef.current, app.id, optimistic),
      }

      try {
        await mutate(
          async () => {
            const response = await fetch(`/api/applications/${app.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...patch, version: app.version }),
            })
            const payload = await response.json().catch(() => null)
            if (!response.ok) {
              throw new ApiError(
                response.status,
                String(payload?.error ?? 'REQUEST_FAILED'),
              )
            }
            return payload as ApiPayload
          },
          {
            optimisticData,
            rollbackOnError: true,
            populateCache: true,
            revalidate: false,
          },
        )

        setSync(app.id, { state: 'outbox' })
        schedule(app.id, () => setSync(app.id, { state: 'synced' }), 240)
        schedule(app.id, () => setSync(app.id, null, 'synced'), 1900)
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 0
        const code = error instanceof ApiError ? error.code : 'REQUEST_FAILED'
        if (status === 409) {
          setSync(app.id, { state: 'conflict' })
        } else {
          setSync(app.id, { state: 'invalid', message: code.replaceAll('_', ' ') })
          schedule(app.id, () => setSync(app.id, null, 'invalid'), 4000)
        }
      }
    },
    [clearTimers, mutate, schedule, setSync],
  )

  const reloadRow = useCallback(
    (id: string) => {
      void mutate().then(() => setSync(id, null))
    },
    [mutate, setSync],
  )

  const patchStage = useCallback(
    (app: Application, stage: Stage) => {
      if (stage === app.stage) return
      void commit(app, { stage }, { stage })
    },
    [commit],
  )

  const patchFollowUp = useCallback(
    (app: Application, dateKey: string | null) => {
      if (dateKey === app.next_follow_up_at) return
      void commit(app, { next_follow_up_at: dateKey }, { next_follow_up_at: dateKey })
    },
    [commit],
  )

  const patchDone = useCallback(
    (app: Application) => {
      if (!app.next_follow_up_at) return
      void commit(app, { mark_done: true }, { next_follow_up_at: null })
    },
    [commit],
  )

  const patchNotes = useCallback(
    (app: Application, notes: NotesJson) => {
      void commit(app, { notes_json: notes }, { notes_json: notes })
    },
    [commit],
  )

  const snooze = useCallback(
    (app: Application) => {
      if (app.stage === 'closed') return
      patchFollowUp(app, addDaysToKey(today, 3))
    },
    [patchFollowUp, today],
  )

  const runExport = useCallback(async () => {
    if (exportPhase === 'exporting') return
    setExportPhase('exporting')
    try {
      const params = new URLSearchParams({
        filter,
        includeHistory: String(includeHistory),
      })
      const response = await fetch(`/api/applications/export.xlsx?${params.toString()}`)
      if (!response.ok) throw new Error('Export failed')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `followup-pulse-${filter}-${today}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)

      setExportPhase('saved')
      if (exportTimerRef.current) window.clearTimeout(exportTimerRef.current)
      exportTimerRef.current = window.setTimeout(() => setExportPhase('idle'), 1800)
    } catch {
      setExportPhase('failed')
      if (exportTimerRef.current) window.clearTimeout(exportTimerRef.current)
      exportTimerRef.current = window.setTimeout(() => setExportPhase('idle'), 2500)
    }
  }, [exportPhase, filter, includeHistory, today])

  const openDrawer = (id: string) => {
    setSelectedId(id)
    setDrawerId(id)
  }

  const closeDrawer = () => {
    const id = drawerId
    setDrawerId(null)
    if (id) {
      window.setTimeout(() => {
        document.getElementById(`open-${id}`)?.focus({ preventScroll: true })
      }, 0)
    }
  }

  const closeQuickAdd = () => {
    setQuickAddOpen(false)
    window.setTimeout(() => {
      document.getElementById('quick-add-trigger')?.focus({ preventScroll: true })
    }, 0)
  }

  const handleCreated = (application: Application, nextSnapshot: Snapshot) => {
    void mutate({ snapshot: nextSnapshot }, { revalidate: false })
    setQuickAddOpen(false)
    if (!matchesFilter(application, filter, today)) setFilter('all')
    setSelectedId(application.id)
    window.setTimeout(() => {
      document.getElementById(`row-${application.id}`)?.scrollIntoView({ block: 'nearest' })
    }, 60)
  }

  const moveSelection = (direction: 1 | -1) => {
    if (visibleIds.length === 0) return
    const currentIndex = selectedId ? visibleIds.indexOf(selectedId) : -1
    const nextIndex =
      currentIndex === -1
        ? direction === 1
          ? 0
          : visibleIds.length - 1
        : Math.min(Math.max(currentIndex + direction, 0), visibleIds.length - 1)
    const nextId = visibleIds[nextIndex]
    setSelectedId(nextId)
    window.requestAnimationFrame(() => {
      document.getElementById(`row-${nextId}`)?.scrollIntoView({ block: 'nearest' })
    })
  }

  const actionsRef = useRef({ handleKey: (_event: KeyboardEvent) => {} })
  actionsRef.current.handleKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return

    if (event.key === 'Escape') {
      if (quickAddOpen) closeQuickAdd()
      else if (drawerId) closeDrawer()
      return
    }
    if (quickAddOpen || drawerId) return
    if (event.metaKey || event.ctrlKey || event.altKey) return

    const target = event.target as HTMLElement | null
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return
    }

    const key = event.key.toLowerCase()
    if (key === 'n') {
      event.preventDefault()
      setQuickAddOpen(true)
      return
    }
    if (key === 'j') {
      event.preventDefault()
      moveSelection(1)
      return
    }
    if (key === 'k') {
      event.preventDefault()
      moveSelection(-1)
      return
    }
    if (key === 'e') {
      event.preventDefault()
      void runExport()
      return
    }

    const selected = selectedId
      ? applications.find((app) => app.id === selectedId)
      : undefined
    if (key === 'enter' && selected) {
      event.preventDefault()
      openDrawer(selected.id)
      return
    }
    if (key === 's' && selected) {
      event.preventDefault()
      snooze(selected)
    }
  }

  useEffect(() => {
    const listener = (event: KeyboardEvent) => actionsRef.current.handleKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-canvas font-sans text-ink">
      <TopBar
        bus={snapshot.bus}
        exportPhase={exportPhase}
        includeHistory={includeHistory}
        onToggleHistory={setIncludeHistory}
        onExport={() => void runExport()}
        onQuickAdd={() => setQuickAddOpen(true)}
      />

      <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col px-4 pb-14 pt-5 sm:px-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <h1 className="text-[26px] font-bold uppercase leading-none tracking-[-0.02em] text-ink sm:text-[30px]">
            Follow-Up Triage
          </h1>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-muted-ink">
            {formatTodayStamp(today)}
          </p>
        </div>

        <KpiStrip
          counts={counts}
          filter={filter}
          sort={sort}
          onFilter={setFilter}
          onToggleSort={() =>
            setSort((prev) => (prev === 'urgency' ? 'updated' : 'urgency'))
          }
        />

        {visible.length === 0 ? (
          <EmptyState
            filter={filter}
            onViewActive={() => setFilter('active')}
            onViewAll={() => setFilter('all')}
            onExport={() => void runExport()}
          />
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Applications">
            {visible.map((app) => (
              <ApplicationRow
                key={app.id}
                application={app}
                today={today}
                selected={selectedId === app.id}
                sync={syncMap[app.id]}
                onSelect={() => setSelectedId(app.id)}
                onOpen={() => openDrawer(app.id)}
                onSnooze={() => snooze(app)}
                onDone={() => patchDone(app)}
                onStage={(stage) => patchStage(app, stage)}
                onReload={() => reloadRow(app.id)}
              />
            ))}
          </ul>
        )}

        <footer className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t-2 border-ink/20 pt-4 font-mono text-[10px] font-bold uppercase tracking-wide text-muted-ink">
          {SHORTCUTS.map(([keys, label]) => (
            <span key={keys} className="inline-flex items-center gap-1.5">
              <kbd className="border-2 border-ink bg-surface px-1.5 py-0.5 font-mono text-[10px] leading-none text-ink shadow-[2px_2px_0_#0A0A0A]">
                {keys}
              </kbd>
              {label}
            </span>
          ))}
        </footer>
      </main>

      {drawerApp ? (
        <DetailDrawer
          application={drawerApp}
          today={today}
          sync={syncMap[drawerApp.id]}
          onClose={closeDrawer}
          onStage={(stage) => patchStage(drawerApp, stage)}
          onFollowUp={(dateKey) => patchFollowUp(drawerApp, dateKey)}
          onNotes={(notes) => patchNotes(drawerApp, notes)}
          onReload={() => reloadRow(drawerApp.id)}
        />
      ) : null}

      {quickAddOpen ? (
        <QuickAddModal today={today} onClose={closeQuickAdd} onCreated={handleCreated} />
      ) : null}
    </div>
  )
}
