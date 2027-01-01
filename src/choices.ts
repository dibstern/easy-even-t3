import type { ModelOption, Selection, ServerConfig } from './t3/serverConfig'
import type { ProjectShell } from './t3/types'
import { RUNTIME_MODES, type NewThreadSettings, type RuntimeMode } from './settings'

export interface Pick {
  instanceId: string
  model: string
  effort: string
}
export interface Profile extends Pick {
  projectId: string
  machineId: string
  runtimeMode: RuntimeMode
}
export const blank: Pick = { instanceId: '', model: '', effort: '' }
export function profile(s: NewThreadSettings, machineId: string): Profile {
  const { projectId, instanceId, model, effort, runtimeMode } = s
  return { machineId, projectId, instanceId, model, effort, runtimeMode }
}
export function forProject(s: NewThreadSettings, machineId: string, projectId: string): Profile {
  return (
    s.profiles.find((p) => p.machineId === machineId && p.projectId === projectId) ?? {
      machineId,
      projectId,
      ...blank,
      runtimeMode: 'approval-required',
    }
  )
}
export function saveChoice(s: NewThreadSettings, p: Profile) {
  const { machineId, ...choice } = p
  const profiles = [p, ...s.profiles.filter((x) => x.machineId !== machineId || x.projectId !== p.projectId)]
  return { ...choice, profiles, choiceMachine: machineId }
}
export const sameChoice = (a: Profile, b: Profile) =>
  a.machineId === b.machineId &&
  a.projectId === b.projectId &&
  a.instanceId === b.instanceId &&
  a.model === b.model &&
  a.effort === b.effort &&
  a.runtimeMode === b.runtimeMode
export function modelFor(s: Pick, config: ServerConfig | null) {
  const key = s.model ? s : config?.defaultModel
  return config?.models.find((m) => m.instanceId === key?.instanceId && m.slug === key.model)
}
export function selectModel(m: ModelOption): Pick {
  return { instanceId: m.instanceId, model: m.slug, effort: '' }
}
export function fromSelection(sel: Selection, c: ServerConfig): Pick {
  const p = { instanceId: sel.instanceId, model: sel.model, effort: '' }
  const id = modelFor(p, c)?.effort?.id
  const effort = sel.options?.find((o) => o.id === id)?.value
  return { ...p, effort: typeof effort === 'string' ? effort : '' }
}
export function selection(s: Pick, c: ServerConfig | null, previous?: Selection): Selection {
  const base = s.model ? s : c?.defaultModel
  if (!base?.instanceId || !base.model) throw Error('Choose a model in Voice.')
  const m = modelFor(s, c)
  if (c && s.model && !m) throw Error('Model unavailable. Refresh models.')
  if (c?.providers?.find((p) => p.id === base.instanceId)?.status.startsWith('Sign in required'))
    throw Error('Sign in to the provider on T3.')
  const prior = previous ?? (!s.model ? c?.defaultModel : null)
  const options =
    prior?.instanceId === base.instanceId && prior.model === base.model
      ? (prior.options ?? []).filter((o) => o.id !== m?.effort?.id || (!s.model && !s.effort))
      : []
  if (s.effort) {
    if (!m?.effort?.options.some((o) => o.id === s.effort)) throw Error('Effort unavailable for this model.')
    options.push({ id: m.effort.id, value: s.effort })
  }
  return { instanceId: base.instanceId, model: base.model, ...(options.length ? { options } : {}) }
}
export function preferred(models: ModelOption[], c: ServerConfig) {
  return (
    models.find((m) => m.instanceId === c.defaultModel?.instanceId && m.slug === c.defaultModel.model) ??
    models.find((m) => m.preferred) ??
    (models.length === 1 ? models[0] : undefined)
  )
}
export type Field = { label: string; value: string; options: { label: string; pick: Profile; active: boolean }[] }
export function fields(
  p: Profile,
  c: ServerConfig,
  projects: ProjectShell[],
  settings: NewThreadSettings,
  existing = false,
): Field[] {
  const rows: Field[] = []
  const m = modelFor(p, c)
  const defaultModel = modelFor(blank, c)
  const ids = [...new Set(c.models.map((x) => x.instanceId))]
  const providerLabel = (x: ModelOption) =>
    c.models.some((y) => y.provider === x.provider && x.instanceId !== y.instanceId)
      ? x.provider + ' · ' + x.instanceId
      : x.provider
  const option = (label: string, patch: Partial<Profile>, active: boolean) => ({
    label,
    pick: { ...p, ...patch },
    active,
  })
  if (!existing)
    rows.push({
      label: 'Project',
      value:
        p.projectId === 'scratch'
          ? 'No project'
          : (projects.find((x) => x.id === p.projectId)?.title ?? 'Unavailable'),
      options: [{ id: 'scratch', title: 'No project' }, ...projects].map((x) =>
        option(x.title, forProject(settings, p.machineId, x.id), p.projectId === x.id),
      ),
    })
  rows.push({
    label: 'Provider',
    value: m ? providerLabel(m) : p.instanceId || 'T3 default',
    options: [
      ...(!existing
        ? [option(defaultModel ? 'Default · ' + providerLabel(defaultModel) : 'T3 default', blank, !p.model)]
        : []),
      ...ids.map((id) => {
        const group = c.models.filter((x) => x.instanceId === id)
        const chosen = preferred(group, c) ?? group[0]
        return option(providerLabel(chosen), p.instanceId === id ? p : selectModel(chosen), p.instanceId === id)
      }),
    ],
  })
  rows.push({
    label: 'Model',
    value: (p.model ? '' : 'Default · ') + (m?.name || p.model || c.defaultModel?.model || 'Choose provider'),
    options: c.models
      .filter((x) => x.instanceId === (p.instanceId || m?.instanceId))
      .map((x) => option(x.name, p.model === x.slug ? p : selectModel(x), x.slug === p.model)),
  })
  const effort = m?.effort
  rows.push({
    label: 'Effort',
    value: effort ? effort.options.find((x) => x.id === p.effort)?.label || p.effort || 'Default' : 'Not offered',
    options: !effort
      ? []
      : [
          option('Default', { effort: '' }, !p.effort),
          ...effort.options.map((x) => option(x.label, { effort: x.id }, x.id === p.effort)),
        ],
  })
  if (!existing)
    rows.push({
      label: 'Permissions',
      value: RUNTIME_MODES.find((x) => x.value === p.runtimeMode)!.label,
      options: RUNTIME_MODES.map((x) => option(x.label, { runtimeMode: x.value }, x.value === p.runtimeMode)),
    })
  return rows
}
export function describe(p: Profile, projects: ProjectShell[], c: ServerConfig) {
  const project =
    p.projectId === 'scratch'
      ? 'No project'
      : (projects.find((x) => x.id === p.projectId)?.title ?? 'Missing project')
  return [project, modelFor(p, c)?.name || p.model || 'Default', p.effort].filter(Boolean).join(' · ')
}
