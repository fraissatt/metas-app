'use client'

import { useEffect } from 'react'
import { authClient } from '@/lib/auth-client'

const MIN_INTERVAL_MS = 3600_000

/**
 * Renews the session through the auth Route Handler, the only place that can
 * write the cookie together with the database row (page renders read the
 * session with disableRefresh). Runs when the app opens and when it comes back
 * to the foreground, since an installed PWA can stay open for days without a
 * reload. Better Auth only writes when a day has passed since the last renewal.
 */
export function SessionKeepAlive() {
  useEffect(() => {
    let lastRun = 0
    const renew = () => {
      if (Date.now() - lastRun < MIN_INTERVAL_MS) return
      lastRun = Date.now()
      authClient.getSession().catch(() => {})
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') renew()
    }

    renew()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  return null
}
