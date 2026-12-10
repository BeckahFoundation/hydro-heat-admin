'use client'

import type { UsageFeature } from '@/lib/usage'

// Anonymous usage counts kept in this browser only (localStorage, no cookie, no id).
// One ping per browser per day, sent when the page is hidden; any extra opens that day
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

function post(payload: object): Promise<boolean> {
  const body = JSON.stringify(payload)
  if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
    return Promise.resolve(navigator.sendBeacon('/api/usage', new Blob([body], { type: 'text/plain' })))
  }
  return fetch('/api/usage', { method: 'POST', body, keepalive: true }).then(r => r.ok).catch(() => false)
}

export function track(feature: UsageFeature) {
  const s = load()
  const d = (s[today()] ??= { c: {} })
  d.c[feature] = (d.c[feature] ?? 0) + 1
  save(s)
}

// Send today's first ping (once), and one late part for any earlier day that grew after its ping.
export function flush(includeToday = false) {
  const s = load()
  prune(s)
  const t = today()
  for (const [day, d] of Object.entries(s)) {
    if (!d.s) {
      if (day > t || (day === t && !includeToday)) continue
      d.s = { ...d.c }
      post({ day, features: d.c })
    } else if (day < t && !d.late) {
      const extra: Record<string, number> = {}
      const fresh: string[] = []
      for (const [k, v] of Object.entries(d.c)) {
        const diff = v - (d.s[k] ?? 0)
        if (diff > 0) { extra[k] = diff; if (!d.s[k]) fresh.push(k) }
      }
      d.late = true
      if (Object.keys(extra).length) post({ day, features: extra, newFeatures: fresh, late: true })
    }
  }
  save(s)
}
