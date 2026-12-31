import { transcribe } from './speech'
import type { Net } from '../net'
import { canOperate, ReadOnlyError } from './launch'
import { rpc } from './rpc'
import type { Session } from './session'
import type { ThreadStatus } from './types'

const uuid = () => crypto.randomUUID()

interface Target { id: string; status: ThreadStatus }

/**
 * Messages from the glasses always steer: the server folds them into the running turn if there is one,
 * and starts a turn otherwise. They are never queued behind the current run.
 */
function dispatchMessage(net: Net, session: Session, thread: Target, text: string, attachments: unknown[]) {
  void thread.status
  return rpc(net, session, 'orchestration.dispatchCommand', {
    type: 'message.dispatch',
    commandId: uuid(),
    createdBy: 'user',
    creationSource: 'mobile',
    threadId: thread.id,
    messageId: uuid(),
    text,
    attachments,
    deliveryIntent: 'steer',
    dispatchMode: { type: 'start_immediately' },
  })
}

export async function sendVoiceMessage(net: Net, session: Session, thread: Target, wav: Uint8Array, prompt: string) {
  if (!canOperate(session)) throw new ReadOnlyError()
  const text = await transcribe(net, session, wav)
  await dispatchMessage(net, session, thread, text + '\n\n' + prompt, [])
}

export async function sendTextMessage(net: Net, session: Session, thread: Target, text: string) {
  if (!canOperate(session)) throw new ReadOnlyError()
  await dispatchMessage(net, session, thread, text, [])
}

export type RequestResponse =
  | { decision: string }
  | { answers: Record<string, string | string[]>; voiceByQuestionId?: Record<string, Uint8Array> }

/**
 * Spoken answers are transcribed before submitting the response.
 */
export async function respondToRequest(net: Net, session: Session, threadId: string, requestId: string | number, response: RequestResponse) {
  if (!canOperate(session)) throw new ReadOnlyError()
  // The server's commands take the request id as a string, though its snapshots may carry a number.
  requestId = String(requestId)
  if ('decision' in response) {
    await rpc(net, session, 'orchestration.dispatchCommand', {
      type: 'runtime-request.respond', commandId: uuid(), threadId, requestId, decision: response.decision,
    })
    return
  }
  const answers = { ...response.answers }
  for (const [id, wav] of Object.entries(response.voiceByQuestionId ?? {})) {
    if (!canOperate(session)) throw new ReadOnlyError()
    answers[id] = await transcribe(net, session, wav)
  }
  await rpc(net, session, 'orchestration.dispatchCommand', {
    type: 'runtime-request.respond', commandId: uuid(), threadId, requestId, answers,
  })
}

export const VOICE_ANSWER = 'Voice answer'
