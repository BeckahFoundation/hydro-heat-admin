'use client'

import type { UsageFeature } from '@/lib/usage'

// Anonymous usage counts kept in this browser only (localStorage, no cookie, no id).
// One ping per browser per day, sent when the page is hidden (fetch keepalive, no cookies); any extra opens that day
// go once more as a "late" part on a later day. Unsent days are kept for 30 days.
const KEY = 'hh_usage_v1'
type Day = { c: Record<string, number>; s?: Record<string, number>; late?: boolean }
type Store = Record<string, Day>

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function load(): Store {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') as Store } catch { return {} }
}
function save(s: Store) {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: count nothing */ }
}
function prune(s: Store) {
  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)
  for (const d of Object.keys(s)) if (d < cutoff) delete s[d]
}

// Resolves true when the server accepted (2xx) or rejected for good (400/403: never retry).
// 429/5xx/network errors resolve false, so the day stays unsent and is retried next time.
function post(payload: object): Promise<boolean> {
  return fetch('/api/usage', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: { 'Content-Type': 'text/plain' },
    keepalive: true,
    credentials: 'omit',
  }).then(r => r.ok || r.status === 400 || r.status === 403).catch(() => false)
}

export function track(feature: UsageFeature) {
  const s = load()
  const d = (s[today()] ??= { c: {} })
  d.c[feature] = (d.c[feature] ?? 0) + 1
  save(s)
}

let inFlight = false

// Send today's first ping (once), and one late part for any earlier day that grew after its ping.
// A day is marked sent only after the server accepts it; failures are retried on a later flush.
export function flush(includeToday = false) {
  if (inFlight) return
  const s = load()
  prune(s)
  save(s)
  const t = today()
  const jobs: Promise<void>[] = []
  for (const [day, d] of Object.entries(s)) {
    if (!d.s) {
      if (day > t || (day === t && !includeToday)) continue
      const snap = { ...d.c }
      jobs.push(post({ day, features: snap }).then(ok => {
        if (!ok) return
        const cur = load(); if (cur[day]) { cur[day].s = snap; save(cur) }
      }))
    } else if (day < t && !d.late) {
      const sent = d.s
      const extra: Record<string, number> = {}
      const fresh: string[] = []
      for (const [k, v] of Object.entries(d.c)) {
        const diff = v - (sent[k] ?? 0)
        if (diff > 0) { extra[k] = diff; if (!sent[k]) fresh.push(k) }
      }
      const markLate = () => { const cur = load(); if (cur[day]) { cur[day].late = true; save(cur) } }
      if (!Object.keys(extra).length) { markLate(); continue }
      jobs.push(post({ day, features: extra, newFeatures: fresh, late: true }).then(ok => { if (ok) markLate() }))
    }
  }
  if (!jobs.length) return
  inFlight = true
  Promise.all(jobs).finally(() => { inFlight = false })
}
