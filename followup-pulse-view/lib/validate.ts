import { StoreError } from './errors'
import { STAGES, type NotesJson, type Stage } from './types'

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/
const URL_PATTERN = /^https?:\/\/\S+$/i

function invalid(field: string): never {
  throw new StoreError('INVALID_INPUT', 422, { field })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

export function parseStage(value: unknown): Stage {
  if (typeof value === 'string' && (STAGES as readonly string[]).includes(value)) {
    return value as Stage
  }
  throw new StoreError('INVALID_STAGE', 422)
}

export function parseFollowUpDate(value: unknown): string | null {
  if (value === null || value === '') return null
  if (!isValidDateKey(value)) throw new StoreError('INVALID_DATE', 422)
  return value
}

function cleanText(value: unknown, maxLength: number, field: string): string {
  if (typeof value !== 'string') invalid(field)
  const trimmed = value.trim()
  if (trimmed.length > maxLength) invalid(field)
  return trimmed
}

export function parseNotesPatch(value: unknown, base: NotesJson): NotesJson {
  if (!isRecord(value)) invalid('notes_json')
  const next: NotesJson = { ...base }

  if ('recruiter' in value) next.recruiter = cleanText(value.recruiter, 120, 'recruiter')
  if ('comp' in value) next.comp = cleanText(value.comp, 80, 'comp')
  if ('notes' in value) next.notes = cleanText(value.notes, 2000, 'notes')
  if ('link' in value) {
    const link = cleanText(value.link, 500, 'link')
    if (link && !URL_PATTERN.test(link)) invalid('link')
    next.link = link
  }

  return next
}

export interface CreateInput {
  company: string
  role: string
  stage: Stage
  next_follow_up_at: string | null
  notes_json: NotesJson
}

export function parseCreateInput(value: unknown): CreateInput {
  if (!isRecord(value)) invalid('form')

  const company = cleanText(value.company ?? '', 120, 'company')
  if (!company) invalid('company')
  const role = cleanText(value.role ?? '', 120, 'role')
  if (!role) invalid('role')

  return {
    company,
    role,
    stage: value.stage === undefined ? 'applied' : parseStage(value.stage),
    next_follow_up_at:
      value.next_follow_up_at === undefined ? null : parseFollowUpDate(value.next_follow_up_at),
    notes_json:
      value.notes_json === undefined
        ? { recruiter: '', link: '', comp: '', notes: '' }
        : parseNotesPatch(value.notes_json, { recruiter: '', link: '', comp: '', notes: '' }),
  }
}

export interface UpdateInput {
  version: number
  hasStage: boolean
  stage?: Stage
  hasFollowUp: boolean
  next_follow_up_at?: string | null
  hasNotes: boolean
  notes_json?: unknown
  mark_done: boolean
}

export function parseUpdateInput(value: unknown): UpdateInput {
  if (!isRecord(value)) invalid('form')
  if (typeof value.version !== 'number' || !Number.isInteger(value.version)) invalid('version')

  const hasStage = 'stage' in value
  const hasFollowUp = 'next_follow_up_at' in value
  const hasNotes = 'notes_json' in value

  return {
    version: value.version,
    hasStage,
    stage: hasStage ? parseStage(value.stage) : undefined,
    hasFollowUp,
    next_follow_up_at: hasFollowUp ? parseFollowUpDate(value.next_follow_up_at) : undefined,
    hasNotes,
    notes_json: hasNotes ? value.notes_json : undefined,
    mark_done: value.mark_done === true,
  }
}
