import {expect,it,vi} from 'vitest'
import {pcm16ToWav} from '../audio/wav'
import {rpc} from './rpc'
import {sendVoiceMessage,respondToRequest} from './send'
import {launchThread} from './launch'
import {DEFAULT_SETTINGS} from '../settings'
vi.mock('./rpc',()=>({rpc:vi.fn(async()=>({threadId:'thread'}))}))
const wav = pcm16ToWav(new Uint8Array(18000).fill(12))
const session={origin:'https://mac.tail.ts.net',scope:'orchestration:operate',accessToken:'mock',expiresAt:Infinity}
const net={WebSocket,inEven:true,fetch:async()=>Response.json({text:'Check the build'})}
it('steers a thread with the transcript and no audio file',async()=>{
 await sendVoiceMessage(net,session,{id:'a',status:'idle'},wav,'Briefly')
 expect(rpc).toHaveBeenCalledWith(net,session,'orchestration.dispatchCommand',expect.objectContaining({
  text:'Check the build\n\nBriefly',deliveryIntent:'steer',attachments:[],
 }))
})
it('starts a thread with text only',async()=>{
 await launchThread(net,session,{settings:{...DEFAULT_SETTINGS,instanceId:'local',model:'test',projectId:'p'},config:null,title:'New',text:'Briefly',attachment:{bytes:wav,name:'test.wav',mimeType:'audio/wav'}})
 expect(rpc).toHaveBeenCalledWith(net,session,'orchestration.launchThread',expect.objectContaining({
  initialMessage:expect.objectContaining({text:'Check the build\n\nBriefly',attachments:[]}),
 }))
})
it('preserves other answers when dictating',async()=>{
 await respondToRequest(net,session,'a','req',{answers:{a:'yes',b:'Voice answer'},voiceByQuestionId:{b:wav}})
 expect(rpc).toHaveBeenCalledWith(net,session,'orchestration.dispatchCommand',expect.objectContaining({answers:{a:'yes',b:'Check the build'}}))
})
