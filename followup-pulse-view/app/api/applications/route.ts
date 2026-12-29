import { NextResponse } from 'next/server'
import { apiError, readJson } from '@/lib/api'
import { createApplication, getSnapshot } from '@/lib/store'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET() {
  try {
    const snapshot = await getSnapshot()
    return NextResponse.json({ snapshot }, { headers: NO_STORE })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  const body = await readJson(request)
  if (body === undefined) {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 })
  }
  try {
    const result = await createApplication(body)
    return NextResponse.json(result, { status: 201, headers: NO_STORE })
  } catch (error) {
    return apiError(error)
  }
}
