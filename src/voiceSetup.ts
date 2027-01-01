import { forProject, modelFor, preferred, selectModel, selection, type Profile } from './choices'
import type { NewThreadSettings } from './settings'
import type { ServerConfig } from './t3/serverConfig'
import type { ProjectShell } from './t3/types'

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const level = (s: string) => key(s).replace(/^extrahigh$/, 'xhigh')
function unique<T>(values: T[], label: string): T {
  if (values.length !== 1)
    throw Error(
      values.length ? 'Ambiguous ' + label + '. Choose on screen.' : 'Unknown ' + label + '. Choose on screen.',
    )
  return values[0]
}

// Reserve an explicit setup prefix. Ordinary coding prompts pass through unchanged.
// "task" separates an optional first message. Never infer permission changes from speech.
export function voiceSetup(
  text: string,
  current: Profile,
  s: NewThreadSettings,
  c: ServerConfig,
  projects: ProjectShell[],
) {
  const prefix = /^(?:(?:start|create|open)\s+(?:a\s+)?)?new thread\b[,:.\s-]*/i
  if (!prefix.test(text.trim())) return null
  const rest = text.trim().replace(prefix, '')
  const marker = /(?:^|[.,;:\s]+)(?:task\b|and say\b|and ask\b)[.,;:\s-]*/i.exec(rest)
  const task = marker ? rest.slice(marker.index + marker[0].length).trim() : ''
  const args = (marker ? rest.slice(0, marker.index) : rest).trim().replace(/[.,!?]+$/, '')
  const parsed =
    /^(?:in (?:project )?(.+?))?(?:[ ,]*(?:using|with model|on) (.+?))?(?:[ ,]*(?:with |at )?([\w-]+(?: [\w-]+)?) (?:reasoning|effort)(?: effort)?)?$/i.exec(
      args,
    )
  if (!parsed) throw Error('Say: New thread in [project] using [model].')
  const [, project, target, effort] = parsed
  let p = current
  if (project) {
    const id =
      key(project) === 'noproject'
        ? 'scratch'
        : unique(
            projects.filter((x) => key(x.title) === key(project)),
            'project',
          ).id
    if (id !== p.projectId) p = forProject(s, p.machineId, id)
  }
  if (target) {
    const id = key(target)
    const matches = c.models.filter((m) =>
      [m.slug, m.name, ...(m.aliases ?? []), m.provider + ' ' + m.name, m.provider + ' ' + m.slug].some(
        (v) => key(v) === id,
      ),
    )
    const group = c.models.filter((m) => [m.provider, m.instanceId, m.driver ?? ''].some((v) => key(v) === id))
    const currentModel = modelFor(p, c)
    const chosen = matches.length
      ? unique(matches, 'model')
      : currentModel && group.includes(currentModel)
        ? currentModel
        : (preferred(group, c) ?? unique(group, 'model'))
    if (chosen !== currentModel) p = { ...p, ...selectModel(chosen) }
  }
  if (effort) {
    const opts = modelFor(p, c)?.effort?.options ?? []
    const choice = unique(
      opts.filter((x) => [x.label, x.id].some((v) => level(v) === level(effort))),
      'effort',
    )
    p = { ...p, effort: choice.id }
  }
  selection(p, c)
  return { pick: p, task }
}
