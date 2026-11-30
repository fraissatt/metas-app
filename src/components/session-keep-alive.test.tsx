import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { SessionKeepAlive } from '@/components/session-keep-alive'

const getSession = vi.hoisted(() => vi.fn())
vi.mock('@/lib/auth-client', () => ({ authClient: { getSession } }))

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  getSession.mockReset()
  getSession.mockResolvedValue({ data: null, error: null })
})

afterEach(() => {
  vi.useRealTimers()
  setVisibility('visible')
})

describe('SessionKeepAlive', () => {
  it('asks the auth API for the session when the app opens', () => {
    render(<SessionKeepAlive />)
    expect(getSession).toHaveBeenCalledTimes(1)
  })

  it('asks again when the app comes back after an hour or more', () => {
    render(<SessionKeepAlive />)
    act(() => setVisibility('hidden'))
    vi.setSystemTime(Date.now() + 61 * 60_000)
    act(() => setVisibility('visible'))
    expect(getSession).toHaveBeenCalledTimes(2)
  })

  it('does not ask again when the app comes back within the hour', () => {
    render(<SessionKeepAlive />)
    act(() => setVisibility('hidden'))
    vi.setSystemTime(Date.now() + 5 * 60_000)
    act(() => setVisibility('visible'))
    expect(getSession).toHaveBeenCalledTimes(1)
  })

  it('swallows a failed request', async () => {
    getSession.mockRejectedValue(new Error('offline'))
    render(<SessionKeepAlive />)
    await act(async () => {})
    expect(getSession).toHaveBeenCalledTimes(1)
  })
})
