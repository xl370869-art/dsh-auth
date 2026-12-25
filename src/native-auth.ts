/** Explicit single-operator integration with DSH's connection authentication providers. */
import type { ConnectionTrustRequest, HostConnectionHandle } from '@deepseek-ai/dsh-client-connection'

/** Bridge only installations whose authenticated users may act as the native operator. */
export function installNativeAuthBridge(
  connection: HostConnectionHandle,
  authenticated: (cookie: string | undefined) => boolean,
): () => Promise<void> {
  const peer = connection.createPeer({ principal: { kind: 'owner' } })
  const unregister = connection.authentication.register({
    authenticate(request) {
      return authenticated(cookieFrom(request.headers)) ? peer : undefined
    },
  })
  return async () => {
    try {
      await unregister()
    } finally {
      await peer.dispose()
    }
  }
}

function cookieFrom(headers: ConnectionTrustRequest['headers']): string | undefined {
  const value = headers instanceof Headers ? headers.get('cookie') : Object.entries(headers).find(([key]) => key.toLowerCase() === 'cookie')?.[1]
  return typeof value === 'string' ? value : undefined
}
