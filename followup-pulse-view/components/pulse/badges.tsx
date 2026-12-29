import type { Sla } from '@/lib/sla'
import { STAGE_META } from '@/lib/stages'
import type { Stage } from '@/lib/types'
import { cn } from '@/lib/utils'

export function StagePill({ stage }: { stage: Stage }) {
  const meta = STAGE_META[stage]
  return (
    <span
      className={cn(
        'inline-flex items-center border-2 border-ink px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase leading-none',
        meta.pill,
      )}
    >
      {meta.label}
    </span>
  )
}

export function SlaTag({ sla }: { sla: Sla }) {
  if (sla.urgency === 'closed') return null

  const tone =
    sla.urgency === 'overdue'
      ? 'bg-red text-surface'
      : sla.urgency === 'today'
        ? 'bg-amber text-ink'
        : sla.urgency === 'upcoming'
          ? 'bg-surface text-ink'
          : 'bg-chrome text-muted-ink'

  return (
    <span
      className={cn(
        'inline-flex items-center border-2 border-ink px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase leading-none',
        tone,
      )}
    >
      {sla.label}
    </span>
  )
}

export function railClass(sla: Sla): string {
  switch (sla.urgency) {
    case 'overdue':
      return 'bg-red'
    case 'today':
      return 'bg-amber'
    case 'upcoming':
      return 'bg-cobalt'
    default:
      return 'bg-concrete'
  }
}
