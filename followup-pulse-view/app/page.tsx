import { PulseApp } from '@/components/pulse/pulse-app'
import { getSnapshot } from '@/lib/store'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const snapshot = await getSnapshot()
  return <PulseApp initialSnapshot={snapshot} />
}
