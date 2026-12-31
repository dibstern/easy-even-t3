import { expect, it } from 'vitest'
import { parsePairing } from './pairing'
const origin = 'https://mac.tail.ts.net:9443'
const link = origin + '/pair#token=abc%2B123'
const target = {origin,credential:'abc+123'}
it('pairs with just the token in a personal build',()=>expect(parsePairing(origin,' abc+123 ')).toEqual(target))
it('reads a direct, hosted or app link in the same field',()=>{
  for (const value of [link, 'https://app.t3.codes/pair?host='+encodeURIComponent(origin)+'#token=abc%2B123','t3code://pair?pairingUrl='+encodeURIComponent(link)])
    expect(parsePairing('',value)).toEqual(target)
})
it('does not guess where to send secrets',()=>{
  expect(()=>parsePairing('','abc')).toThrow()
  for (const url of ['http://mac.tail.ts.net','https://mac.tail.ts.net.evil.org','https://x@y.tail.ts.net','https://ts.net','https://100.64.0.1'])
    expect(()=>parsePairing('',url+'#token=x')).toThrow()
  expect(()=>parsePairing('',origin)).toThrow()
})
