import { GlassesController } from './glasses/controller'
import { describe, expect, it, vi } from 'vitest'
import { fields, forProject, profile, saveChoice, selection, sameChoice } from './choices'
import { DEFAULT_SETTINGS, normalizeSettings } from './settings'
import { parseServerConfig } from './t3/serverConfig'
import { voiceSetup } from './voiceSetup'
import { Picker } from './glasses/picker'
import { Machine } from './t3/machine'
import { rpc } from './t3/rpc'
import type { ThreadShell } from './t3/types'
vi.mock('./t3/rpc', () => ({ rpc: vi.fn() }))
const options = [
  { id: 'low', label: 'Low' },
  { id: 'xhigh', label: 'Extra high' },
]
const raw = {
  providers: [
    {
      instanceId: 'c',
      displayName: 'Claude',
      auth: { status: 'authenticated' },
      models: [
        {
          slug: 'opus',
          name: 'Opus 5.5',
          capabilities: { optionDescriptors: [{ id: 'effort', type: 'select', options }] },
        },
        { slug: 'mini', name: 'Small' },
      ],
    },
    {
      instanceId: 'o',
      driver: 'codex',
      displayName: 'Work',
      models: [
        { slug: 'gpt', name: 'GPT', isDefault: true, capabilities: { optionProfileId: 'reason' } },
        { slug: 'fast', name: 'Fast' },
      ],
    },
    { instanceId: 'missing', installed: false, models: [{ slug: 'no' }] },
    { instanceId: 'off', enabled: false },
    { instanceId: 'locked', auth: { status: 'unauthenticated' }, models: [{ slug: 'locked' }] },
  ],
  modelCapabilityProfiles: { reason: [{ type: 'select', role: 'reasoning', id: 'reasoningEffort', options }] },
  settings: { defaultModelSelection: { instanceId: 'c', model: 'opus', options: [{ id: 'fast', value: true }] } },
}
const c = parseServerConfig(raw)
const projects = [
  { id: 'p', title: 'Pact' },
  { id: 'w', title: 'Wayline' },
]
const s = DEFAULT_SETTINGS
const p = profile(s, 'studio')
const custom = { ...p, projectId: 'p', instanceId: 'o', model: 'gpt', effort: 'xhigh' }
const voice = (text: string) => voiceSetup(text, p, s, c, projects)
describe('catalogue and preferences', () => {
  it('keeps providers separate and reports auth without storing account info', () => {
    expect(c.providers?.map((x) => x.status)).toEqual([
      'Signed in',
      'Login unknown',
      'Not installed',
      'Disabled',
      'Sign in required',
    ])
    expect(c.models.some((x) => x.slug === 'no')).toBe(false)
    expect(() => selection({ ...p, instanceId: 'locked', model: 'locked' }, c)).toThrow(/Sign in/)
  })
  it('uses real effort ids from profiles and inline capabilities', () => {
    expect(selection(custom, c).options).toEqual([{ id: 'reasoningEffort', value: 'xhigh' }])
    expect(selection({ ...p, effort: 'low' }, c).options).toEqual([
      { id: 'fast', value: true },
      { id: 'effort', value: 'low' },
    ])
    expect(() => selection({ ...custom, model: 'fast' }, c)).toThrow(/Effort/)
    expect(() => selection({ ...custom, model: 'unknown' }, c)).toThrow(/Model/)
  })
  it('preserves other options when editing the same model and drops them on a switch', () => {
    expect(
      selection({ ...p, instanceId: 'c', model: 'opus', effort: 'low' }, c, c.defaultModel!).options,
    ).toHaveLength(2)
    expect(selection(custom, c, c.defaultModel!).options).toHaveLength(1)
  })
  it('keeps profiles per machine and project, and saves favourites through reload', () => {
    const saved = normalizeSettings({ ...s, ...saveChoice(s, custom), favourites: [custom] })
    expect(forProject(saved, 'studio', 'p')).toEqual(custom)
    expect(forProject(saved, 'other', 'p').model).toBe('')
    expect(sameChoice(saved.favourites[0], custom)).toBe(true)
    expect(forProject(saved, 'studio', 'w').runtimeMode).toBe('approval-required')
    expect(fields(custom, c, projects, s)[1].options.find((x) => x.label === 'Claude')?.pick.effort).toBe('')
  })
})
describe('voice setup', () => {
  it('leaves regular prompts alone', () => expect(voice('Implement project support using Codex')).toBeNull())
  it('handles the full spoken example', () => {
    expect(voice('Start a new thread in Pact using Codex with extra-high reasoning.')).toEqual({
      pick: custom,
      task: '',
    })
  })
  it('splits setup from task without losing punctuation', () => {
    expect(voice('New thread in Pact, using GPT, with extra high effort. Task: Check tests, then stop.')).toEqual({
      pick: custom,
      task: 'Check tests, then stop.',
    })
  })
  it('rejects unknown project, ambiguous model and unsupported effort', () => {
    expect(() => voice('New thread in mystery')).toThrow(/project/)
    expect(() => voice('New thread using Fast with maximum effort')).toThrow(/effort/)
    expect(() =>
      voiceSetup(
        'New thread using Codex',
        p,
        s,
        { ...c, models: c.models.map((x) => ({ ...x, preferred: false })) },
        projects,
      ),
    ).toThrow(/Ambiguous/)
  })
  it('restores a remembered project without provider hints', () => {
    expect(voiceSetup('New thread in Pact', p, { ...s, profiles: [custom] }, c, projects)?.pick).toEqual(custom)
  })
})
describe('glasses', () => {
  it('navigates provider and effort choices, backs out without changes', () => {
    const picker = new Picker(c, p)
    picker.move(1, s, projects)
    picker.tap(s, projects)
    picker.move(2, s, projects)
    expect(picker.tap(s, projects)).toBe('choose')
    expect(picker.pick.model).toBe('gpt')
    picker.move(2, s, projects)
    picker.tap(s, projects)
    picker.move(2, s, projects)
    picker.tap(s, projects)
    expect(picker.pick.effort).toBe('xhigh')
    picker.tap(s, projects)
    picker.move(-1, s, projects)
    picker.back()
    expect(picker.pick.effort).toBe('xhigh')
  })
  it('requires review for permission changes', () => {
    const picker = new Picker(c, p)
    picker.move(4, s, projects)
    picker.tap(s, projects)
    picker.move(3, s, projects)
    expect(picker.tap(s, projects)).toBe('review')
    expect(picker.pick.runtimeMode).toBe('approval-required')
    expect(picker.review?.pick.runtimeMode).toBe('full-access')
  })
})
const session = {
  origin: 'https://mac.tail.ts.net',
  accessToken: 'fake',
  scope: 'orchestration:operate',
  expiresAt: Infinity,
}
const original = { instanceId: 'c', model: 'opus' }
function machine() {
  const m = new Machine(
    { WebSocket, inEven: false, fetch: vi.fn() },
    { session, id: 'studio', label: 'Mac' },
    () => {},
    () => {},
  )
  m.shell.threads.set('t', {
    id: 't',
    modelSelection: original,
    status: 'completed',
    pendingRuntimeRequest: null,
  } as ThreadShell)
  vi.spyOn(m, 'poll').mockResolvedValue()
  vi.mocked(rpc).mockReset().mockResolvedValue(raw)
  return m
}
describe('live RPC', () => {
  it('changes effort on an idle thread, switches providers explicitly', async () => {
    const m = machine()
    await m.changeModel('t', { ...original, effort: 'low' }, original)
    expect(vi.mocked(rpc).mock.calls.at(-1)?.[3]).toMatchObject({
      type: 'thread.model-selection.set',
      threadId: 't',
      modelSelection: { options: [{ id: 'effort', value: 'low' }] },
    })
    await m.changeModel('t', custom, original)
    expect(vi.mocked(rpc).mock.calls.at(-1)?.[3]).toMatchObject({
      type: 'provider.switch',
      modelSelection: { instanceId: 'o' },
    })
  })
  it('blocks stale edits, busy threads and read-only sessions', async () => {
    const m = machine()
    await expect(m.changeModel('t', custom, { ...original, model: 'other' })).rejects.toThrow(/changed/)
    m.shell.threads.get('t')!.status = 'running'
    await expect(m.changeModel('t', custom, original)).rejects.toThrow(/finish/)
    m.record.session = { ...session, scope: 'orchestration:read' }
    await expect(m.changeModel('t', custom, original)).rejects.toThrow(/read-only/)
    expect(vi.mocked(rpc).mock.calls.some((x) => x[2] === 'orchestration.dispatchCommand')).toBe(false)
  })
  it('refreshes sign-in state, only bypassing provider caches explicitly', async () => {
    const m = machine()
    await m.config()
    await m.config()
    expect(rpc).toHaveBeenCalledTimes(1)
    await m.config('check')
    expect(vi.mocked(rpc).mock.calls[1].slice(2)).toEqual(['server.refreshProviders', {}])
    await m.config('discover')
    expect(vi.mocked(rpc).mock.calls[3].slice(2)).toEqual([
      'server.refreshProviders',
      { fresh: true, refreshModels: true },
    ])
  })
})

it('holds a spoken task for confirmation and sends only the task using the reviewed profile', async () => {
  const picker = new Picker(c, p)
  const launch = vi.fn(async () => 'id')
  const transcribe = vi.fn(
    async () => 'New thread in Pact using Codex with extra-high reasoning. Task: Run the tests.',
  )
  const state = { settings: { ...s } }
  const machine = {
    id: 'studio',
    record: { label: 'Mac' },
    projects: () => projects,
    transcribe,
    launch,
    thread: () => undefined,
  }
  const fleet = {
    state,
    defaultMachine: machine,
    choose: async (choice: typeof p) => Object.assign(state.settings, saveChoice(state.settings, choice)),
  }
  const controller = new GlassesController({} as never, {} as never, fleet as never, {} as never)
  Object.assign(controller, {
    picker,
    screen: 'compose',
    renderCompose: vi.fn(),
    refresh: vi.fn(),
    open: vi.fn(),
    showNotice: (e: unknown) => {
      throw e
    },
  })
  const controls = controller as unknown as {
    sendNewThread(wav: Uint8Array): Promise<void>
    tapCompose(): Promise<void>
  }
  await controls.sendNewThread(new Uint8Array(10))
  expect(launch).not.toHaveBeenCalled()
  expect(picker.review?.pick).toEqual(custom)
  await controls.tapCompose()
  expect(transcribe).toHaveBeenCalledTimes(1)
  expect(launch).toHaveBeenCalledTimes(1)
  expect(launch).toHaveBeenCalledWith(
    expect.objectContaining({
      settings: expect.objectContaining({ model: 'gpt', projectId: 'p', effort: 'xhigh' }),
      text: expect.stringMatching(/^Run the tests\./),
    }),
  )
})
