import {it,expect} from 'vitest'
import {AuthError,fetchShell} from './http'
const session={origin:'https://mac.tail.ts.net', accessToken:'test',scope:'',expiresAt:Infinity}
const request = (status:number)=>fetchShell({WebSocket,inEven:false,fetch:async()=>new Response(null,{status})},session)
it('keeps credentials for permission and availability errors',async()=>{
  for (const code of [403,502,503]) await expect(request(code)).rejects.not.toBeInstanceOf(AuthError)
})
it('recognises an invalid session',async()=>{
  await expect(request(401)).rejects.toBeInstanceOf(AuthError)
})
