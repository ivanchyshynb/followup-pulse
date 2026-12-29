import { NextResponse } from 'next/server'
import { StoreError } from './errors'

export function apiError(error: unknown): NextResponse {
  if (error instanceof StoreError) {
    return NextResponse.json(
      { error: error.code, ...(error.details ? { details: error.details } : {}) },
      { status: error.status },
    )
  }
  console.error('[v0] Unexpected API error', error)
  return NextResponse.json({ error: 'INTERNAL' }, { status: 500 })
}

export async function readJson(request: Request): Promise<unknown | undefined> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}
