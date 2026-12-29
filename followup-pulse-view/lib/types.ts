export const STAGES = ['applied', 'screen', 'interview', 'offer', 'closed'] as const
export type Stage = (typeof STAGES)[number]

export const FILTER_KEYS = ['due', 'active', 'offers', 'all'] as const
export type FilterKey = (typeof FILTER_KEYS)[number]

export const SORT_KEYS = ['urgency', 'updated'] as const
export type SortKey = (typeof SORT_KEYS)[number]

export interface NotesJson {
  recruiter: string
  link: string
  comp: string
  notes: string
}

export type EventType =
  | 'created'
  | 'stage_changed'
  | 'followup_scheduled'
  | 'followup_done'
  | 'notes_updated'

export interface ApplicationEvent {
  id: string
  event_id: string
  application_id: string
  occurred_at: string
  from_stage: Stage | null
  to_stage: Stage
  type: EventType
}

export interface Application {
  id: string
  company: string
  role: string
  stage: Stage
  next_follow_up_at: string | null
  notes_json: NotesJson
  version: number
  created_at: string
  updated_at: string
  events: ApplicationEvent[]
}

export interface BusStatus {
  kafka: 'OK' | 'DOWN'
  outbox: number
  dlt: number
}

export interface Snapshot {
  applications: Application[]
  bus: BusStatus
  today: string
  generatedAt: string
}

export const EMPTY_NOTES: NotesJson = { recruiter: '', link: '', comp: '', notes: '' }
