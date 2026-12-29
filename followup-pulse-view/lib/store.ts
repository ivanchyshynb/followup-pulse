import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { StoreError } from './errors'
import { addDaysToKey, localTodayKey } from './sla'
import { parseCreateInput, parseNotesPatch, parseUpdateInput } from './validate'
import type {
  Application,
  ApplicationEvent,
  BusStatus,
  EventType,
  NotesJson,
  Snapshot,
  Stage,
} from './types'

interface StoredApplication {
  id: string
  company: string
  role: string
  stage: Stage
  next_follow_up_at: string | null
  notes_json: NotesJson
  version: number
  created_at: string
  updated_at: string
}

interface OutboxMessage {
  id: string
  topic: string
  payload: { event?: ApplicationEvent }
  status: 'pending' | 'processed' | 'dlt'
  created_at: string
  processed_at: string | null
  error?: string
}

interface PulseData {
  schemaVersion: 1
  applications: StoredApplication[]
  events: ApplicationEvent[]
  outbox: OutboxMessage[]
  meta: { kafka: 'OK' | 'DOWN' }
}

const EVENTS_IN_SNAPSHOT = 5
const EVENTS_RETAINED_PER_APP = 50
const PROCESSED_OUTBOX_RETAINED = 10

function shortId(length: number): string {
  return randomUUID().replace(/-/g, '').slice(0, length)
}

function notesEqual(a: NotesJson, b: NotesJson): boolean {
  return a.recruiter === b.recruiter && a.link === b.link && a.comp === b.comp && a.notes === b.notes
}

function dataFile(): string {
  const baseDir = process.env.VERCEL ? '/tmp/followup-pulse' : path.join(process.cwd(), '.data')
  return path.join(baseDir, 'pulse.json')
}

const runtime = globalThis as unknown as { __pulseQueue?: Promise<unknown> }

function withLock<T>(work: () => Promise<T>): Promise<T> {
  const next = (runtime.__pulseQueue ?? Promise.resolve()).then(work, work)
  runtime.__pulseQueue = next.then(
    () => undefined,
    () => undefined,
  )
  return next
}

async function readDataFile(): Promise<PulseData | null> {
  let raw: string
  try {
    raw = await fs.readFile(dataFile(), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  const parsed = JSON.parse(raw) as Partial<PulseData>
  if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.applications)) return null
  return {
    schemaVersion: 1,
    applications: parsed.applications,
    events: parsed.events ?? [],
    outbox: parsed.outbox ?? [],
    meta: parsed.meta ?? { kafka: 'OK' },
  }
}

async function writeDataFile(data: PulseData): Promise<void> {
  const file = dataFile()
  await fs.mkdir(path.dirname(file), { recursive: true })
  const tmpFile = `${file}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), 'utf8')
  await fs.rename(tmpFile, file)
}

async function dataUnderLock(): Promise<PulseData> {
  const existing = await readDataFile()
  if (existing) return existing
  const seeded = seedData(localTodayKey())
  await writeDataFile(seeded)
  return seeded
}

function publishEvent(data: PulseData, event: ApplicationEvent, nowIso: string): void {
  data.outbox.push({
    id: `msg_${shortId(12)}`,
    topic: 'application.events',
    payload: { event },
    status: 'pending',
    created_at: nowIso,
    processed_at: null,
  })
  flushOutbox(data)
}

function flushOutbox(data: PulseData): void {
  for (const message of data.outbox) {
    if (message.status !== 'pending') continue
    try {
      if (message.topic !== 'application.events') {
        throw new Error(`Unknown topic: ${message.topic}`)
      }
      const event = message.payload.event
      if (!event) throw new Error('Missing event payload')
      data.events.push(event)
      message.status = 'processed'
      message.processed_at = new Date().toISOString()
      trimEvents(data, event.application_id)
    } catch (error) {
      message.status = 'dlt'
      message.error = error instanceof Error ? error.message : 'publish failed'
    }
  }

  const processed = data.outbox.filter((message) => message.status === 'processed')
  if (processed.length > PROCESSED_OUTBOX_RETAINED) {
    const drop = new Set(
      processed.slice(0, processed.length - PROCESSED_OUTBOX_RETAINED).map((m) => m.id),
    )
    data.outbox = data.outbox.filter((message) => !drop.has(message.id))
  }
}

function trimEvents(data: PulseData, applicationId: string): void {
  const forApp = data.events.filter((event) => event.application_id === applicationId)
  if (forApp.length <= EVENTS_RETAINED_PER_APP) return
  const drop = new Set(
    forApp
      .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))
      .slice(0, forApp.length - EVENTS_RETAINED_PER_APP)
      .map((event) => event.id),
  )
  data.events = data.events.filter((event) => !drop.has(event.id))
}

function hydrate(data: PulseData, app: StoredApplication): Application {
  const events = data.events
    .filter((event) => event.application_id === app.id)
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    .slice(0, EVENTS_IN_SNAPSHOT)
  return { ...app, events }
}

function busStatus(data: PulseData): BusStatus {
  let outbox = 0
  let dlt = 0
  for (const message of data.outbox) {
    if (message.status === 'pending') outbox += 1
    else if (message.status === 'dlt') dlt += 1
  }
  return { kafka: data.meta.kafka, outbox, dlt }
}

function buildSnapshot(data: PulseData): Snapshot {
  return {
    applications: data.applications.map((app) => hydrate(data, app)),
    bus: busStatus(data),
    today: localTodayKey(),
    generatedAt: new Date().toISOString(),
  }
}

export async function getSnapshot(): Promise<Snapshot> {
  return withLock(async () => buildSnapshot(await dataUnderLock()))
}

export async function getExportBundle(): Promise<{
  snapshot: Snapshot
  events: ApplicationEvent[]
}> {
  return withLock(async () => {
    const data = await dataUnderLock()
    return { snapshot: buildSnapshot(data), events: [...data.events] }
  })
}

export async function createApplication(
  input: unknown,
): Promise<{ application: Application; snapshot: Snapshot }> {
  const parsed = parseCreateInput(input)

  return withLock(async () => {
    const data = await dataUnderLock()
    const nowIso = new Date().toISOString()
    const app: StoredApplication = {
      id: `app_${shortId(10)}`,
      company: parsed.company,
      role: parsed.role,
      stage: parsed.stage,
      next_follow_up_at: parsed.next_follow_up_at,
      notes_json: parsed.notes_json,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
    }
    data.applications.push(app)

    publishEvent(
      data,
      {
        id: `ev_${shortId(8)}`,
        event_id: `evt_${shortId(10)}`,
        application_id: app.id,
        occurred_at: nowIso,
        from_stage: null,
        to_stage: app.stage,
        type: 'created',
      },
      nowIso,
    )

    await writeDataFile(data)
    return { application: hydrate(data, app), snapshot: buildSnapshot(data) }
  })
}

export async function updateApplication(
  id: string,
  input: unknown,
): Promise<{ application: Application; snapshot: Snapshot }> {
  const parsed = parseUpdateInput(input)

  return withLock(async () => {
    const data = await dataUnderLock()
    const app = data.applications.find((item) => item.id === id)
    if (!app) throw new StoreError('NOT_FOUND', 404)
    if (app.version !== parsed.version) {
      throw new StoreError('CONFLICT', 409, { snapshot: buildSnapshot(data) })
    }

    const previousStage = app.stage
    const nextStage = parsed.hasStage && parsed.stage ? parsed.stage : app.stage
    let nextFollowUp = parsed.hasFollowUp ? (parsed.next_follow_up_at ?? null) : app.next_follow_up_at
    if (parsed.mark_done) nextFollowUp = null
    const nextNotes = parsed.hasNotes
      ? parseNotesPatch(parsed.notes_json, app.notes_json)
      : app.notes_json

    const stageChanged = nextStage !== previousStage
    const followUpChanged = nextFollowUp !== app.next_follow_up_at
    const notesChanged = !notesEqual(nextNotes, app.notes_json)

    if (!stageChanged && !followUpChanged && !notesChanged) {
      return { application: hydrate(data, app), snapshot: buildSnapshot(data) }
    }

    const nowIso = new Date().toISOString()
    let eventType: EventType
    if (stageChanged) eventType = 'stage_changed'
    else if (parsed.mark_done && app.next_follow_up_at !== null) eventType = 'followup_done'
    else if (followUpChanged) eventType = 'followup_scheduled'
    else eventType = 'notes_updated'

    app.stage = nextStage
    app.next_follow_up_at = nextFollowUp
    app.notes_json = nextNotes
    app.version += 1
    app.updated_at = nowIso

    publishEvent(
      data,
      {
        id: `ev_${shortId(8)}`,
        event_id: `evt_${shortId(10)}`,
        application_id: app.id,
        occurred_at: nowIso,
        from_stage: stageChanged ? previousStage : app.stage,
        to_stage: app.stage,
        type: eventType,
      },
      nowIso,
    )

    await writeDataFile(data)
    return { application: hydrate(data, app), snapshot: buildSnapshot(data) }
  })
}

interface SeedApplication {
  company: string
  role: string
  followUpOffset: number | null
  notes: NotesJson
  trail: { stage: Stage; daysAgo: number }[]
}

const SEED_APPLICATIONS: SeedApplication[] = [
  {
    company: 'Northwind Labs',
    role: 'Senior Frontend Engineer',
    followUpOffset: -2,
    notes: {
      recruiter: 'Dana Whitfield',
      link: 'https://jobs.northwindlabs.com/senior-frontend-engineer',
      comp: '$165k–185k',
      notes: 'Panel loop went well. Send thank-you note and the case-study link.',
    },
    trail: [
      { stage: 'applied', daysAgo: 21 },
      { stage: 'screen', daysAgo: 14 },
      { stage: 'interview', daysAgo: 6 },
    ],
  },
  {
    company: 'Kestrel Health',
    role: 'Product Engineer',
    followUpOffset: -1,
    notes: {
      recruiter: 'Marcus Lee',
      link: 'https://kestrelhealth.com/careers/product-engineer',
      comp: '$140k–160k',
      notes: 'Recruiter asked for salary range and notice period. Reply today.',
    },
    trail: [
      { stage: 'applied', daysAgo: 10 },
      { stage: 'screen', daysAgo: 4 },
    ],
  },
  {
    company: 'Bramble & Co',
    role: 'Design Engineer',
    followUpOffset: 0,
    notes: {
      recruiter: 'Ines Moreau',
      link: 'https://brambleandco.design/jobs/design-engineer',
      comp: '',
      notes: 'Applied via careers page. No reply yet — nudge the hiring team.',
    },
    trail: [{ stage: 'applied', daysAgo: 3 }],
  },
  {
    company: 'Orbital Freight',
    role: 'Full-Stack Engineer',
    followUpOffset: 1,
    notes: {
      recruiter: 'Priya Raman',
      link: 'https://orbitalfreight.io/careers/full-stack-engineer',
      comp: '$150k–170k',
      notes: 'Take-home reviewed. Next round: system design with the platform team.',
    },
    trail: [
      { stage: 'applied', daysAgo: 19 },
      { stage: 'screen', daysAgo: 12 },
      { stage: 'interview', daysAgo: 5 },
    ],
  },
  {
    company: 'Tidewater Analytics',
    role: 'Platform Engineer',
    followUpOffset: 2,
    notes: {
      recruiter: 'Sam Osei',
      link: 'https://tidewateranalytics.com/jobs/platform-engineer',
      comp: '',
      notes: 'Recruiter screen booked. Confirm timezone overlap before the call.',
    },
    trail: [
      { stage: 'applied', daysAgo: 8 },
      { stage: 'screen', daysAgo: 2 },
    ],
  },
  {
    company: 'Ledgerloop',
    role: 'Frontend Engineer (React)',
    followUpOffset: 3,
    notes: {
      recruiter: '',
      link: '',
      comp: '',
      notes: 'Referred by Tomás. Follow up with the hiring manager directly.',
    },
    trail: [{ stage: 'applied', daysAgo: 4 }],
  },
  {
    company: 'Helio Robotics',
    role: 'UI Engineer',
    followUpOffset: 4,
    notes: {
      recruiter: 'Grace Park',
      link: 'https://heliorobotics.com/careers/ui-engineer',
      comp: '$155k–175k',
      notes: 'Onsite debrief pending. Send the portfolio walkthrough recording.',
    },
    trail: [
      { stage: 'applied', daysAgo: 24 },
      { stage: 'screen', daysAgo: 17 },
      { stage: 'interview', daysAgo: 9 },
    ],
  },
  {
    company: 'Copperline',
    role: 'Software Engineer II',
    followUpOffset: 5,
    notes: {
      recruiter: '',
      link: 'https://copperline.app/careers/software-engineer-ii',
      comp: '',
      notes: 'Applied through the careers page. No recruiter listed on the posting.',
    },
    trail: [{ stage: 'applied', daysAgo: 5 }],
  },
  {
    company: 'Fernway Studio',
    role: 'Design Systems Engineer',
    followUpOffset: 6,
    notes: {
      recruiter: 'Jonah Feld',
      link: 'https://fernway.studio/jobs/design-systems-engineer',
      comp: '$130k–150k',
      notes: 'Portfolio review booked. Prepare the token migration story.',
    },
    trail: [
      { stage: 'applied', daysAgo: 11 },
      { stage: 'screen', daysAgo: 3 },
    ],
  },
  {
    company: 'Atlas & Pine',
    role: 'Senior React Developer',
    followUpOffset: 7,
    notes: {
      recruiter: '',
      link: '',
      comp: '',
      notes: 'Cold applied to the general queue. Find the engineering manager on LinkedIn.',
    },
    trail: [{ stage: 'applied', daysAgo: 2 }],
  },
  {
    company: 'Meridian Pay',
    role: 'Staff Frontend Engineer',
    followUpOffset: 2,
    notes: {
      recruiter: 'Elena Duarte',
      link: 'https://meridianpay.com/careers/staff-frontend-engineer',
      comp: '$190k base + equity',
      notes: 'Offer call Friday. Negotiate base and start date.',
    },
    trail: [
      { stage: 'applied', daysAgo: 28 },
      { stage: 'screen', daysAgo: 20 },
      { stage: 'interview', daysAgo: 12 },
      { stage: 'offer', daysAgo: 3 },
    ],
  },
  {
    company: 'Quarry Systems',
    role: 'Frontend Engineer',
    followUpOffset: null,
    notes: {
      recruiter: '',
      link: '',
      comp: '',
      notes: 'No response after applying. Decide whether to chase or archive.',
    },
    trail: [{ stage: 'applied', daysAgo: 9 }],
  },
  {
    company: 'Vellum Insurance',
    role: 'Web Engineer',
    followUpOffset: null,
    notes: {
      recruiter: 'Noah Berg',
      link: 'https://velluminsurance.com/careers/web-engineer',
      comp: '',
      notes: 'Role closed after the final round. Revisit in Q2.',
    },
    trail: [
      { stage: 'applied', daysAgo: 30 },
      { stage: 'screen', daysAgo: 22 },
      { stage: 'closed', daysAgo: 15 },
    ],
  },
]

function isoDaysAgo(daysAgo: number, minute: number): string {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  date.setHours(12, minute, 0, 0)
  return date.toISOString()
}

function seedData(todayKey: string): PulseData {
  const applications: StoredApplication[] = []
  const events: ApplicationEvent[] = []

  for (const seed of SEED_APPLICATIONS) {
    const id = `app_${shortId(10)}`
    let previousStage: Stage | null = null
    let createdAt = ''
    let updatedAt = ''

    seed.trail.forEach((step, index) => {
      const occurredAt = isoDaysAgo(step.daysAgo, (index * 17 + 6) % 60)
      const event: ApplicationEvent = {
        id: `ev_${shortId(8)}`,
        event_id: `evt_${shortId(10)}`,
        application_id: id,
        occurred_at: occurredAt,
        from_stage: index === 0 ? null : previousStage,
        to_stage: step.stage,
        type: index === 0 ? 'created' : 'stage_changed',
      }
      events.push(event)
      if (index === 0) createdAt = occurredAt
      updatedAt = occurredAt
      previousStage = step.stage
    })

    applications.push({
      id,
      company: seed.company,
      role: seed.role,
      stage: seed.trail[seed.trail.length - 1].stage,
      next_follow_up_at:
        seed.followUpOffset === null ? null : addDaysToKey(todayKey, seed.followUpOffset),
      notes_json: seed.notes,
      version: seed.trail.length,
      created_at: createdAt,
      updated_at: updatedAt,
    })
  }

  return {
    schemaVersion: 1,
    applications,
    events,
    outbox: [],
    meta: { kafka: 'OK' },
  }
}
