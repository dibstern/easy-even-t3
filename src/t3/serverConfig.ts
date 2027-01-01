export interface ModelOption {
  instanceId: string
  provider: string
  driver?: string
  slug: string
  name: string
  aliases?: string[]
  preferred?: boolean
  effort?: { id: string; options: { id: string; label: string; isDefault?: boolean }[] }
}

export interface Selection {
  instanceId: string
  model: string
  options?: { id: string; value: string | boolean }[]
}
export interface ServerConfig {
  models: ModelOption[]
  defaultModel: Selection | null
  defaultRuntimeMode: string | null
  providers?: { id: string; name: string; status: string; count: number }[]
}
interface Descriptor {
  id: string
  role?: string
  type: string
  options?: NonNullable<ModelOption['effort']>['options']
}
interface RawProvider {
  instanceId: string
  displayName?: string
  driver?: string
  enabled?: boolean
  installed?: boolean
  auth?: { status?: string }
  status?: string
  models?: Array<{
    slug: string
    name?: string
    aliases?: string[]
    isDefault?: boolean
    capabilities?: { optionDescriptors?: Descriptor[]; optionProfileId?: string } | null
  }>
}
interface RawConfig {
  providers?: RawProvider[]
  modelCapabilityProfiles?: Record<string, Descriptor[]>
  settings?: { defaultModelSelection?: Selection; defaultRuntimeMode?: string }
}

export function parseServerConfig(raw: RawConfig): ServerConfig {
  const models: ModelOption[] = []
  const providers: NonNullable<ServerConfig['providers']> = []
  for (const p of raw.providers ?? []) {
    const name = p.displayName || p.instanceId
    const status =
      p.enabled === false
        ? 'Disabled'
        : p.installed === false
          ? 'Not installed'
          : p.auth?.status === 'unauthenticated'
            ? 'Sign in required'
            : p.auth?.status === 'authenticated'
              ? 'Signed in'
              : 'Login unknown'
    providers.push({
      id: p.instanceId,
      name,
      status: status + (p.status === 'error' ? ' · Error' : ''),
      count: p.models?.length ?? 0,
    })
    if (p.enabled === false || p.installed === false) continue
    for (const m of p.models ?? []) {
      const cap = m.capabilities
      const descriptors = cap?.optionDescriptors ?? raw.modelCapabilityProfiles?.[cap?.optionProfileId ?? ''] ?? []
      const d = descriptors.find(
        (o) =>
          o.type === 'select' &&
          o.role !== 'mode' &&
          (o.role === 'reasoning' || ['effort', 'reasoningEffort', 'thinkingLevel'].includes(o.id)),
      )
      models.push({
        instanceId: p.instanceId,
        provider: name,
        driver: p.driver,
        slug: m.slug,
        name: m.name || m.slug,
        preferred: m.isDefault,
        aliases: m.aliases,
        effort: d?.options?.length ? { id: d.id, options: d.options } : undefined,
      })
    }
  }
  return {
    models,
    providers,
    defaultModel: raw.settings?.defaultModelSelection ?? null,
    defaultRuntimeMode: raw.settings?.defaultRuntimeMode ?? null,
  }
}
