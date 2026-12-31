import {it,expect,vi} from 'vitest'
import { transcribe } from './speech'
import { pcm16ToWav } from '../audio/wav'
import { sendVoiceMessage } from './send'
const session = {origin:'https://mac.tail.ts.net',scope:'orchestration:operate',accessToken:'test',expiresAt:Infinity}
const pcm = new Uint8Array(32000).fill(5)
const wav = pcm16ToWav(pcm)
it('uses T3 PCM16 framing and bearer',async()=>{
 const net = {inEven:true,WebSocket,fetch:async(url:RequestInfo|URL,init?:RequestInit)=>{
  expect(url).toBe(session.origin+'/api/voice/transcribe')
  expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test')
  const bytes = init?.body as Uint8Array
  const length = new DataView(bytes.buffer).getUint32(0,true)-0x80000000
  expect(JSON.parse(new TextDecoder().decode(bytes.slice(4,4+length))).speechLanguage).toBe('auto')
  expect(bytes.slice(4+length)).toEqual(pcm)
  return Response.json({text:' run tests '})
 }}
 expect(await transcribe(net,session,wav)).toBe('run tests')
})
it('blocks silence, read-only sends and empty transcripts',async()=>{
 const net={inEven:true, WebSocket,fetch:vi.fn(async()=>Response.json({text:' '}))}
 await expect(transcribe(net,session,pcm16ToWav(new Uint8Array(32000)))).rejects.toThrow()
 await expect(sendVoiceMessage(net,{...session,scope:''},{id:'x',status:'idle'},wav,'')).rejects.toThrow()
 expect(net.fetch).not.toHaveBeenCalled()
 await expect(transcribe(net,session,wav)).rejects.toThrow(/No speech/)
})
