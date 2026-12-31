export interface PairingTarget { origin: string; credential: string }

export function tailnetOrigin(raw: string) {
  let url: URL
  try { url = new URL(raw) } catch { throw new Error('Invalid Tailscale address.') }
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/i.test(url.hostname)
      || url.username || url.password) throw new Error('Use your HTTPS Tailscale pairing link.')
  return url.origin
}

// Both the personal installer and T3's own link provide the destination. No network discovery.
export function parsePairing(host: string, code = ''): PairingTarget {
  const value = code.trim()
  const source = value || host.trim()
  if (!source) throw new Error('Enter a pairing code.')
  if (!source.includes('://')) {
    if (!host || !value) throw new Error('Paste the Pairing URL from T3 once, or use the personal build for a bare code.')
    if (/\s/.test(value)) throw new Error('Paste just the token or the Pairing URL.')
    return {origin: tailnetOrigin(host), credential: value}
  }
  let url: URL
  try {
    url = new URL(source)
    if (url.protocol === 't3code:' && url.hostname === 'pair') url = new URL(url.searchParams.get('pairingUrl') ?? '')
  } catch { throw new Error('Invalid pairing link.') }
  const destination = url.protocol === 'https:' && url.host === 'app.t3.codes' ? url.searchParams.get('host') : url.href
  const origin = tailnetOrigin(destination ?? '')
  const credential = (new URLSearchParams(url.hash.slice(1)).get('token') ?? url.searchParams.get('token') ?? '').trim()
  if (!credential) throw new Error('Missing token. Copy the complete Pairing URL.')
  return {origin, credential}
}
