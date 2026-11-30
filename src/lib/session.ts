import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSessionCookie } from 'better-auth/cookies'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'

export type CurrentUser = { id: string; name: string; email: string; isAnonymous: boolean }

const LAST_SEEN_THROTTLE_MS = 3600_000

// cache(): the layout, the header and every data function ask for the user
// in the same request; this keeps it to one session lookup.
//
// disableRefresh: a page render cannot write cookies. Renewing here pushed the
// expiry forward in the database while the cookie kept the Max-Age it got at
// sign-in, so the browser dropped it and the person was signed out.
// SessionKeepAlive renews through /api/auth/get-session instead.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers(), query: { disableRefresh: true } })
  if (!session) return null

  const user = session.user as typeof session.user & { isAnonymous?: boolean | null; lastSeenAt?: Date | string | null }
  const isAnonymous = Boolean(user.isAnonymous)

  if (isAnonymous) {
    const lastSeen = user.lastSeenAt ? new Date(user.lastSeenAt).getTime() : 0
    if (Date.now() - lastSeen > LAST_SEEN_THROTTLE_MS) {
      // Housekeeping only: a failed bump must never take the page down.
      try {
        await prisma.user.updateMany({ where: { id: user.id }, data: { lastSeenAt: new Date() } })
      } catch (error) {
        console.error('Guest lastSeenAt bump failed', error)
      }
    }
  }

  return { id: user.id, name: user.name, email: user.email, isAnonymous }
})

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (user) return user
  // A cookie without a valid session means the session was deleted, which
  // for guests means cleanup removed the account.
  const hadCookie = Boolean(getSessionCookie(await headers()))
  redirect(hadCookie ? '/entrar?expirado=1' : '/entrar')
}
