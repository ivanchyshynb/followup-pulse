import ExcelJS from 'exceljs'
import { getExportBundle } from '@/lib/store'
import { FILTER_KEYS, type FilterKey } from '@/lib/types'
import { formatLocalStamp, matchesFilter, slaFor, sortApplications, type Urgency } from '@/lib/sla'
import { STAGE_META } from '@/lib/stages'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const INK = 'FF0A0A0A'
const PAPER = 'FFF6F4EC'
const COBALT = 'FF2B59FF'

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: INK } },
  left: { style: 'thin', color: { argb: INK } },
  bottom: { style: 'thin', color: { argb: INK } },
  right: { style: 'thin', color: { argb: INK } },
}

const SLA_FILLS: Record<Urgency, { fill: string; ink: string } | null> = {
  overdue: { fill: 'FFFF3B30', ink: 'FFFFFFFF' },
  today: { fill: 'FFFFB800', ink: 'FF0A0A0A' },
  upcoming: null,
  none: null,
  closed: null,
}

function styleHeaderRow(sheet: ExcelJS.Worksheet, columnCount: number): void {
  const row = sheet.getRow(1)
  row.height = 22
  for (let column = 1; column <= columnCount; column += 1) {
    const cell = row.getCell(column)
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: PAPER } }
    cell.alignment = { vertical: 'middle', horizontal: 'left' }
    cell.border = THIN_BORDER
  }
}

function resolveFilter(value: string | null): FilterKey {
  return value !== null && (FILTER_KEYS as readonly string[]).includes(value)
    ? (value as FilterKey)
    : 'all'
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const filter = resolveFilter(searchParams.get('filter'))
  const includeHistory = searchParams.get('includeHistory') === 'true'

  const { snapshot, events } = await getExportBundle()
  const today = snapshot.today
  const applications = sortApplications(
    snapshot.applications.filter((app) => matchesFilter(app, filter, today)),
    'urgency',
    today,
  )

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'FollowUpPulse'
  workbook.created = new Date()

  const sheet = workbook.addWorksheet('Applications', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  sheet.columns = [
    { header: 'COMPANY', key: 'company', width: 24 },
    { header: 'ROLE', key: 'role', width: 30 },
    { header: 'STAGE', key: 'stage', width: 14 },
    { header: 'NEXT FOLLOW-UP', key: 'follow_up', width: 16 },
    { header: 'SLA', key: 'sla', width: 12 },
    { header: 'RECRUITER', key: 'recruiter', width: 20 },
    { header: 'LINK', key: 'link', width: 42 },
    { header: 'COMP', key: 'comp', width: 20 },
    { header: 'NOTES', key: 'notes', width: 52 },
    { header: 'VERSION', key: 'version', width: 11 },
    { header: 'UPDATED', key: 'updated', width: 18 },
    { header: 'CREATED', key: 'created', width: 18 },
  ]
  styleHeaderRow(sheet, sheet.columns.length)
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columns.length } }

  for (const app of applications) {
    const sla = slaFor(app, today)
    const meta = STAGE_META[app.stage]
    const link = app.notes_json.link

    const row = sheet.addRow({
      company: app.company,
      role: app.role,
      stage: meta.label,
      follow_up: app.next_follow_up_at ?? '—',
      sla: sla.urgency === 'closed' ? '—' : sla.label,
      recruiter: app.notes_json.recruiter || '—',
      link: link ? { text: link, hyperlink: link } : '—',
      comp: app.notes_json.comp || '—',
      notes: app.notes_json.notes || '—',
      version: `v${app.version}`,
      updated: formatLocalStamp(app.updated_at),
      created: formatLocalStamp(app.created_at),
    })

    for (let column = 1; column <= sheet.columns.length; column += 1) {
      const cell = row.getCell(column)
      cell.border = THIN_BORDER
      cell.font = { name: 'Arial', size: 10, color: { argb: INK } }
      cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: column === 9 }
    }

    const stageCell = row.getCell('stage')
    stageCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: meta.fill } }
    stageCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: meta.ink } }
    stageCell.alignment = { vertical: 'top', horizontal: 'center' }

    const slaCell = row.getCell('sla')
    slaCell.alignment = { vertical: 'top', horizontal: 'center' }
    const slaFill = SLA_FILLS[sla.urgency]
    if (slaFill) {
      slaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: slaFill.fill } }
      slaCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: slaFill.ink } }
    }

    if (link) {
      const linkCell = row.getCell('link')
      linkCell.font = { name: 'Arial', size: 10, color: { argb: COBALT }, underline: true }
    }

    for (const key of ['follow_up', 'version', 'updated', 'created']) {
      row.getCell(key).alignment = { vertical: 'top', horizontal: 'center' }
    }
    row.getCell('version').font = { name: 'Consolas', size: 10, color: { argb: INK } }
  }

  if (includeHistory) {
    const exportedIds = new Set(applications.map((app) => app.id))
    const appLabels = new Map(
      applications.map((app) => [app.id, `${app.company} // ${app.role}`]),
    )
    const auditEvents = events
      .filter((event) => exportedIds.has(event.application_id))
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))

    const audit = workbook.addWorksheet('Audit Log', {
      views: [{ state: 'frozen', ySplit: 1 }],
    })
    audit.columns = [
      { header: 'APPLICATION', key: 'application', width: 36 },
      { header: 'EVENT ID', key: 'event_id', width: 18 },
      { header: 'OCCURRED AT', key: 'occurred_at', width: 20 },
      { header: 'FROM', key: 'from_stage', width: 14 },
      { header: 'TO', key: 'to_stage', width: 14 },
      { header: 'TYPE', key: 'type', width: 22 },
    ]
    styleHeaderRow(audit, audit.columns.length)
    audit.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: audit.columns.length } }

    for (const event of auditEvents) {
      const row = audit.addRow({
        application: appLabels.get(event.application_id) ?? event.application_id,
        event_id: event.event_id,
        occurred_at: formatLocalStamp(event.occurred_at),
        from_stage: event.from_stage ? STAGE_META[event.from_stage].label : '—',
        to_stage: STAGE_META[event.to_stage].label,
        type: event.type.replaceAll('_', ' ').toUpperCase(),
      })
      for (let column = 1; column <= audit.columns.length; column += 1) {
        const cell = row.getCell(column)
        cell.border = THIN_BORDER
        cell.font = { name: 'Arial', size: 10, color: { argb: INK } }
        cell.alignment = { vertical: 'top', horizontal: 'left' }
      }
      row.getCell('event_id').font = { name: 'Consolas', size: 9, color: { argb: INK } }
    }
  }

  const buffer = await workbook.xlsx.writeBuffer()
  const filename = `followup-pulse-${filter}-${today}.xlsx`

  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}
