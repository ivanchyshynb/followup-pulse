import type { Stage } from './types'

interface StageMeta {
  label: string
  pill: string
  fill: string
  ink: string
}

export const STAGE_META: Record<Stage, StageMeta> = {
  applied: { label: 'APPLIED', pill: 'bg-concrete text-ink', fill: 'FFD8D4C8', ink: 'FF0A0A0A' },
  screen: { label: 'SCREEN', pill: 'bg-amber text-ink', fill: 'FFFFB800', ink: 'FF0A0A0A' },
  interview: { label: 'INTERVIEW', pill: 'bg-cobalt text-surface', fill: 'FF2B59FF', ink: 'FFF6F4EC' },
  offer: { label: 'OFFER', pill: 'bg-lime text-ink', fill: 'FFB8FF2C', ink: 'FF0A0A0A' },
  closed: { label: 'CLOSED', pill: 'bg-concrete text-muted-ink', fill: 'FFD8D4C8', ink: 'FF4A473F' },
}
