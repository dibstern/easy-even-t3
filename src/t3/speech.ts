import { assertAudible } from '../audio/wav'
import type { Net } from '../net'
import type { Session } from './session'
import { AuthError } from './http'

// T3's speech wire format uses bit 31 for signed little-endian PCM16.
export async function transcribe(net: Net, session: Session, wav: Uint8Array) {
  assertAudible(wav)
  if (wav.length % 2) throw new Error('Incomplete microphone sample.')
  const options = new TextEncoder().encode(JSON.stringify({
    speechLanguage: 'auto', speechTranslateToEnglish: false, speechCustomWords: [],
    speechRemoveFillerWords: true, speechSilenceFiltering: true,
  }))
  const body = new Uint8Array(4 + options.length + wav.length - 44)
  new DataView(body.buffer).setUint32(0, 0x80000000 + options.length, true)
  body.set(options, 4)
  body.set(wav.subarray(44), 4 + options.length)
  const response = await net.fetch(session.origin + '/api/voice/transcribe', {
    method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(90000),
    headers: {authorization: 'Bearer ' + session.accessToken, 'content-type': 'application/octet-stream'},
  })
  if (response.status === 401) throw new AuthError()
  if (response.status === 403) throw new Error('Pair with orchestration:operate for voice.')
  if (!response.ok) throw new Error('Check the local speech model in T3 (' + response.status + ').')
  const result = await response.json()
  if (typeof result?.text !== 'string' || !result.text.trim()) throw new Error('No speech recognised. Try again.')
  return result.text.trim()
}
