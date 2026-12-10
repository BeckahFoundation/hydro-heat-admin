'use client'

import { useEffect } from 'react'
import { track, flush } from './usage'
import type { UsageFeature } from '@/lib/usage'

// Counts one open of a public page (numbers only) and sends the day's ping when the tab is hidden.
export default function UsageCounter({ feature }: { feature: UsageFeature }) {
  useEffect(() => {
    track('visit')
    track(feature)
    flush()  // earlier days' pings/late parts only; today's goes when the tab is hidden
    const onPageHide = () => flush(true)
    const onHide = () => { if (document.visibilityState === 'hidden') flush(true) }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [feature])
  return null
}
