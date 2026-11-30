// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { betterAuth } from 'better-auth/minimal'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { prisma } from '@/lib/db'
import { sessionOptions } from '@/lib/auth'

const BASE = 'http://localhost:3000'
const DAY_MS = 86_400_000

const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  baseURL: BASE,
  secret: 'test-secret-test-secret-test-secret-0123',
  emailAndPassword: { enabled: true },
  session: sessionOptions,
})

/** Signs up and returns the cookie header, with the session last renewed `daysAgo` days ago. */
async function signedInDaysAgo(daysAgo: number) {
  const response = await auth.handler(
    new Request(`${BASE}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: BASE },
      body: JSON.stringify({ name: 'Ana', email: `ana${daysAgo}@example.com`, password: 'senha-de-teste-123' }),
    }),
  )
  const token = response.headers.getSetCookie().find((c) => c.startsWith('better-auth.session_token='))!
  const session = await prisma.session.findFirstOrThrow()
  const renewedAt = Date.now() - daysAgo * DAY_MS
  await prisma.session.update({
    where: { id: session.id },
    data: { updatedAt: new Date(renewedAt), expiresAt: new Date(renewedAt + sessionOptions.expiresIn * 1000) },
  })
  return { cookie: token.split(';')[0], expiresAt: new Date(renewedAt + sessionOptions.expiresIn * 1000) }
}

describe('session renewal', () => {
  it('lasts 30 days and is renewed at most once a day', () => {
    expect(sessionOptions.expiresIn).toBe(30 * 24 * 3600)
    expect(sessionOptions.updateAge).toBe(24 * 3600)
  })

  it('get-session (what the keep-alive calls) renews the database row and the cookie together', async () => {
    const { cookie, expiresAt } = await signedInDaysAgo(2)

    const response = await auth.handler(new Request(`${BASE}/api/auth/get-session`, { headers: { cookie } }))

    const renewed = response.headers.getSetCookie().find((c) => c.startsWith('better-auth.session_token='))
    expect(renewed).toMatch(new RegExp(`Max-Age=${sessionOptions.expiresIn}`))
    const row = await prisma.session.findFirstOrThrow()
    expect(row.expiresAt.getTime()).toBeGreaterThan(expiresAt.getTime() + DAY_MS)
  })

  it('a read with disableRefresh (what page rendering does) leaves the session alone', async () => {
    const { cookie, expiresAt } = await signedInDaysAgo(2)

    const session = await auth.api.getSession({ headers: new Headers({ cookie }), query: { disableRefresh: true } })

    expect(session?.user.email).toBe('ana2@example.com')
    const row = await prisma.session.findFirstOrThrow()
    expect(row.expiresAt.getTime()).toBe(expiresAt.getTime())
  })
})
