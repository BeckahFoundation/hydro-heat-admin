import { createPublicClient } from '@/lib/supabase/public'
import { USAGE_FEATURES } from '@/lib/usage'

// Anonymous daily usage ping. Numbers only: nothing personal is read, logged or stored
// (no cookie, id, IP or email). Body ≤ 2 KB. Answers 204; never retried on 400.
// Only our own pages may send counts (blocks drive-by inflation from other sites/scripts).
function allowedOrigin(origin: string | null) {
  if (!origin) return false
  try {
    const h = new URL(origin).hostname
    return h === 'hydroheatco.com' || h === 'www.hydroheatco.com' || h === 'localhost' ||
      (h.startsWith('rayyanco-admin-') && h.endsWith('.vercel.app'))
  } catch { return false }
}

export async function POST(req: Request) {
  if (!allowedOrigin(req.headers.get('origin'))) return new Response(null, { status: 403 })
  const raw = await req.text()
  if (raw.length > 2048) return new Response(null, { status: 400 })
  let body: { day?: unknown; features?: unknown; newFeatures?: unknown; late?: unknown }
  try { body = JSON.parse(raw) } catch { return new Response(null, { status: 400 }) }

  const day = typeof body.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : null
  if (!day || !body.features || typeof body.features !== 'object') return new Response(null, { status: 400 })

  const features: Record<string, number> = {}
  for (const [k, v] of Object.entries(body.features as Record<string, unknown>)) {
    if ((USAGE_FEATURES as readonly string[]).includes(k) && typeof v === 'number' && Number.isFinite(v)) {
      features[k] = Math.min(500, Math.max(0, Math.floor(v)))
    }
  }
  const late = body.late === true
  const newFeatures = Array.isArray(body.newFeatures)
    ? body.newFeatures.filter((f): f is string => typeof f === 'string' && (USAGE_FEATURES as readonly string[]).includes(f))
    : []

  const { error } = await createPublicClient().rpc('usage_ping', {
    p_day: day, p_features: features, p_new: newFeatures, p_late: late,
  })
  return new Response(null, { status: error ? 503 : 204 })
}
