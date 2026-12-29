import { NextResponse } from 'next/server'
import { apiError, readJson } from '@/lib/api'
import { updateApplication } from '@/lib/store'

export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params
  const body = await readJson(request)
  if (body === undefined) {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 })
  }
  try {
    const result = await updateApplication(id, body)
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return apiError(error)
  }
}
