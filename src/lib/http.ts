import 'server-only'
import { NextResponse } from 'next/server'
import type { z } from 'zod'

export function jsonError(status: number, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, ...extra }, { status })
}

export function zodMessage(err: z.ZodError) {
  return err.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ')
}

export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text()
  if (text.length > 400_000) throw new Error('payload too large')
  return text ? JSON.parse(text) : {}
}

export const PUBLIC_CACHE = { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600' }
export const NO_STORE = { 'Cache-Control': 'no-store' }
