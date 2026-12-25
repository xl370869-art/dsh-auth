import { describe, expect, it, vi } from 'vitest'
import type { AuthenticationProvider, HostConnectionHandle, PeerScope } from '@deepseek-ai/dsh-client-connection'
import { installNativeAuthBridge } from '../src/native-auth.js'

function fixture(valid = true) {
  const disposePeer = vi.fn(() => Promise.resolve())
  const peer = {
    id: 'auth',
    principal: { kind: 'owner' },
    signal: new AbortController().signal,
    dispose: disposePeer,
  } as unknown as PeerScope
  const createPeer = vi.fn(() => peer)
  let registered: AuthenticationProvider | undefined
  const unregister = vi.fn(() => Promise.resolve())
  const register = vi.fn((provider: AuthenticationProvider) => {
    registered = provider
    return unregister
  })
  const connection = {
    createPeer,
    authentication: { register },
  } as unknown as HostConnectionHandle
  const authenticated = vi.fn(() => valid)
  const dispose = installNativeAuthBridge(connection, authenticated)
  if (registered === undefined) throw new Error('native auth provider was not registered')
  return { connection, createPeer, peer, disposePeer, register, unregister, provider: registered, authenticated, dispose }
}

describe('explicit native operator bridge', () => {
  it('registers an owner peer provider for verified external sessions and disposes both', async () => {
    const f = fixture()
    expect(f.createPeer).toHaveBeenCalledWith({ principal: { kind: 'owner' } })
    expect(f.register).toHaveBeenCalledOnce()
    expect(f.provider.authenticate({ headers: { cookie: 'signed-session' } })).toBe(f.peer)
    expect(f.authenticated).toHaveBeenCalledWith('signed-session')
    await f.dispose()
    expect(f.unregister).toHaveBeenCalledOnce()
    expect(f.disposePeer).toHaveBeenCalledOnce()
  })
  it('leaves revoked and unauthenticated sessions for later providers', () => {
    const denied = fixture(false)
    expect(denied.provider.authenticate({ headers: { cookie: 'revoked' } })).toBeUndefined()
    expect(denied.authenticated).toHaveBeenCalledWith('revoked')
    const missing = fixture(false)
    expect(missing.provider.authenticate({ headers: {} })).toBeUndefined()
    expect(missing.authenticated).toHaveBeenCalledWith(undefined)
  })
  it.each([{ cookie: 'signed-session' }, new Headers({ Cookie: 'signed-session' })])('accepts a verified session with Node or Fetch headers', headers => {
    const f = fixture()
    expect(f.provider.authenticate({ headers })).toBe(f.peer)
    expect(f.authenticated).toHaveBeenCalledWith('signed-session')
  })
  it('still disposes the peer when unregistering fails', async () => {
    const f = fixture()
    f.unregister.mockRejectedValueOnce(new Error('unregister failed'))
    await expect(f.dispose()).rejects.toThrow('unregister failed')
    expect(f.disposePeer).toHaveBeenCalledOnce()
  })
})
