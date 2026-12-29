import type { Application, FilterKey, SortKey } from './types'

const DAY_MS = 86_400_000
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function dateKeyToUtc(key: string): number {
  const [year, month, day] = key.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function localTodayKey(now = new Date()): string {
  return localDateKey(now)
}

export function addDaysToKey(key: string, days: number): string {
  return new Date(dateKeyToUtc(key) + days * DAY_MS).toISOString().slice(0, 10)
}

export function daysFromToday(dateKey: string, todayKey: string): number {
  return Math.round((dateKeyToUtc(dateKey) - dateKeyToUtc(todayKey)) / DAY_MS)
}

export type Urgency = 'overdue' | 'today' | 'upcoming' | 'closed' | 'none'

export interface Sla {
  urgency: Urgency
  label: string
  days: number | null
}

export function slaFor(
  app: Pick<Application, 'stage' | 'next_follow_up_at'>,
  todayKey: string,
): Sla {
  if (app.stage === 'closed') {
    return { urgency: 'closed', label: 'CLOSED', days: null }
  }
  if (!app.next_follow_up_at) {
    return { urgency: 'none', label: 'NO DATE', days: null }
  }
  const days = daysFromToday(app.next_follow_up_at, todayKey)
  if (days < 0) return { urgency: 'overdue', label: `-${Math.abs(days)}D LATE`, days }
  if (days === 0) return { urgency: 'today', label: 'TODAY', days }
  return { urgency: 'upcoming', label: `+${days}D`, days }
}

export function matchesFilter(
  app: Pick<Application, 'stage' | 'next_follow_up_at'>,
  filter: FilterKey,
  todayKey: string,
): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'offers':
      return app.stage === 'offer'
    case 'active':
      return app.stage !== 'closed'
    case 'due':
      return (
        app.stage !== 'closed' &&
        app.next_follow_up_at !== null &&
        daysFromToday(app.next_follow_up_at, todayKey) <= 0
      )
  }
}

const URGENCY_RANK: Record<Urgency, number> = {
  overdue: 0,
  today: 1,
  upcoming: 2,
  none: 3,
  closed: 4,
}

export function compareByUrgency(a: Application, b: Application, todayKey: string): number {
  const slaA = slaFor(a, todayKey)
  const slaB = slaFor(b, todayKey)
  const rankDiff = URGENCY_RANK[slaA.urgency] - URGENCY_RANK[slaB.urgency]
  if (rankDiff !== 0) return rankDiff
  const daysA = slaA.days ?? Number.MAX_SAFE_INTEGER
  const daysB = slaB.days ?? Number.MAX_SAFE_INTEGER
  if (daysA !== daysB) return daysA - daysB
  return b.updated_at.localeCompare(a.updated_at) || a.company.localeCompare(b.company)
}

export function sortApplications(
  applications: Application[],
  sort: SortKey,
  todayKey: string,
): Application[] {
  const copy = [...applications]
  if (sort === 'updated') {
    copy.sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.company.localeCompare(b.company))
  } else {
    copy.sort((a, b) => compareByUrgency(a, b, todayKey))
  }
  return copy
}

export function computeCounts(applications: Application[], todayKey: string) {
  let due = 0
  let active = 0
  let offers = 0
  for (const app of applications) {
    if (app.stage !== 'closed') active += 1
    if (app.stage === 'offer') offers += 1
    if (matchesFilter(app, 'due', todayKey)) due += 1
  }
  return { due, active, offers }
}

export function relativeUpdated(updatedAt: string, todayKey: string): string {
  const updatedDay = updatedAt.slice(0, 10)
  const days = daysFromToday(updatedDay, todayKey)
  if (days <= 0) return 'TODAY'
  return `${days}D AGO`
}

export function formatTodayStamp(todayKey: string): string {
  const date = new Date(dateKeyToUtc(todayKey))
  return `${WEEKDAYS[date.getUTCDay()]} ${pad(date.getUTCDate())} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

export function formatEventStamp(iso: string): string {
  const date = new Date(iso)
  return `${pad(date.getDate())} ${MONTHS[date.getMonth()]} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function formatLocalStamp(iso: string): string {
  const date = new Date(iso)
  return `${localDateKey(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
