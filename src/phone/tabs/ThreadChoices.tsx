import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from 'even-toolkit/web/button'
import type { Fleet, FleetState } from '../../fleet'
import { describe, fields, fromSelection, profile, sameChoice, type Field, type Profile } from '../../choices'
import type { Machine } from '../../t3/machine'
import type { Selection, ServerConfig } from '../../t3/serverConfig'
import { Row, Section } from '../ui'

function Selector({ field, change }: { field: Field; change: (p: Profile) => void }) {
  const active = field.options.findIndex((o) => o.active)
  return (
    <Row label={field.label}>
      <select
        aria-label={field.label}
        disabled={!field.options.length}
        className="min-w-0 w-full text-right text-[15px] bg-surface-light p-2"
        value={active}
        onChange={(e) => change(field.options[Number(e.target.value)].pick)}
      >
        {active < 0 && (
          <option disabled value="-1">
            {field.value}
          </option>
        )}
        {field.options.map((o, i) => (
          <option key={i} value={i}>
            {o.label}
          </option>
        ))}
      </select>
    </Row>
  )
}

function Existing({ machine, state, config }: { machine: Machine; state: FleetState; config: ServerConfig }) {
  const [draft, setDraft] = useState<{ id: string; original: Selection; pick: Profile } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const threads = [...state.threads, ...state.others].filter((t) => t.machineId === machine.id)
  const select = (id: string) => {
    setMessage('')
    const original = machine.threadSelection(id)
    if (!original && id) setMessage('Model unavailable for this thread. Refresh or open it in T3.')
    setDraft(
      original
        ? { id, original, pick: { ...profile(state.settings, machine.id), ...fromSelection(original, config) } }
        : null,
    )
  }
  const apply = async () => {
    if (!draft || busy) return
    setBusy(true)
    try {
      await machine.changeModel(draft.id, draft.pick, draft.original)
      setDraft(null)
      setMessage('Model settings applied.')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not apply changes.')
    } finally {
      setBusy(false)
    }
  }
  const switching = draft && draft.original.instanceId !== draft.pick.instanceId
  return (
    <Section label="Existing thread" note="Choose an idle chat. Changes apply to that thread only.">
      <Row label="Chat">
        <select
          aria-label="Chat"
          className="min-w-0 w-full bg-surface-light text-[15px] p-2"
          value={draft?.id ?? ''}
          disabled={busy}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Choose a thread</option>
          {threads.map((t) => (
            <option key={t.id} value={t.id}>
              {t.project && t.project + ' / '}
              {t.title}
            </option>
          ))}
        </select>
      </Row>
      {draft && (
        <fieldset disabled={busy}>
          {fields(draft.pick, config, [], state.settings, true).map((f) => (
            <Selector key={f.label} field={f} change={(pick) => setDraft({ ...draft, pick })} />
          ))}
          <div className="bg-surface px-4 py-3">
            {switching && (
              <p className="text-[13px] mb-2">
                Switching providers can share thread history with the new provider.
              </p>
            )}
            <Button size="sm" onClick={() => void apply()}>
              {busy ? 'Applying…' : switching ? 'Switch provider' : 'Apply to thread'}
            </Button>
          </div>
        </fieldset>
      )}
      {message && (
        <p role="status" className="bg-surface px-4 py-3 text-[14px]">
          {message}
        </p>
      )}
    </Section>
  )
}

export function ThreadChoices({ fleet, machine, state }: { fleet: Fleet; machine: Machine; state: FleetState }) {
  const s = state.settings
  const pick = profile(s, machine.id)
  const [config, setConfig] = useState<ServerConfig | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)
  const refresh = useCallback(
    async (mode: 'check' | 'discover' | 'cached') => {
      const n = ++seq.current
      setBusy(true)
      try {
        const next = await machine.config(mode)
        if (seq.current === n) {
          setConfig(next)
          setError('')
        }
      } catch (e) {
        if (seq.current === n) setError(e instanceof Error ? e.message : 'Unable to load models.')
      } finally {
        if (seq.current === n) setBusy(false)
      }
    },
    [machine],
  )
  useEffect(() => {
    let active = true
    const check = () => {
      if (active && !document.hidden) void refresh('check')
    }
    void refresh('cached').then(check)
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 45000)
    return () => {
      active = false
      seq.current++
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [refresh])
  const projects = machine.projects()
  const saved = s.favourites.filter((x) => x.machineId === machine.id)
  const starred = saved.some((x) => sameChoice(x, pick))
  const readonly = !state.machines.find((m) => m.id === machine.id)?.canOperate
  return (
    <>
      <Section
        label="New threads from the glasses"
        note="Choices are saved per machine and project. A new project starts with approvals on."
      >
        {state.machines.length > 1 && (
          <Row label="Machine">
            <select
              aria-label="Machine"
              className="min-w-0 w-full p-2 bg-surface-light"
              value={machine.id}
              onChange={(e) => void fleet.setDefaultMachine(e.target.value)}
            >
              {state.machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </Row>
        )}
        {config &&
          fields(pick, config, projects, s).map((f) => (
            <Selector key={f.label} field={f} change={(p) => void fleet.choose(p)} />
          ))}
        {config && (
          <div className="bg-surface px-4 py-3">
            <Button size="sm" variant="secondary" onClick={() => void fleet.toggleFavourite(pick)}>
              {starred ? 'Remove favourite' : '★ Save as favourite'}
            </Button>
          </div>
        )}
        {readonly && <p className="bg-surface p-3 text-negative">Read-only. Pair with operate access to send.</p>}
      </Section>
      {config && !!saved.length && (
        <Section label="Favourites" note="Tap to use these defaults on the glasses.">
          {saved.map((p, i) => (
            <div key={i} className="flex items-center gap-2 bg-surface px-4 py-3 border-b border-border">
              <button
                className="flex-1 min-w-0 text-left text-[15px] break-words"
                onClick={() => void fleet.choose(p)}
              >
                {sameChoice(p, pick) ? '✓ ' : ''}
                {describe(p, projects, config)}
                <span className="block text-[13px] text-text-dim">
                  {p.instanceId || 'T3 default'} · {p.runtimeMode}
                </span>
              </button>
              <button
                aria-label="Remove favourite"
                className="p-2 text-xl"
                onClick={() => void fleet.toggleFavourite(p)}
              >
                ×
              </button>
            </div>
          ))}
        </Section>
      )}
      <Section
        label="Provider logins"
        note="Checks automatically while this tab is open. Sign in on the Mac in T3 → Settings → Providers."
      >
        {config?.providers?.map((p) => (
          <Row key={p.id} label={p.name} hint={p.id + ' · ' + p.count + ' models'}>
            <span className="text-[14px]">{p.status}</span>
          </Row>
        ))}
        <div className="bg-surface px-4 py-3">
          {error && (
            <p role="alert" className="text-negative text-[13px] mb-2">
              {error}
            </p>
          )}
          <Button disabled={busy} size="sm" onClick={() => void refresh('discover')}>
            {busy ? 'Checking…' : 'Refresh models'}
          </Button>
        </div>
      </Section>
      {config && !readonly && <Existing machine={machine} state={state} config={config} />}
      <Section label="Voice setup">
        <div className="bg-surface p-4 space-y-2 text-[14px]">
          <p>
            Hold on New thread and say “New thread in Pact using Codex with high effort”. Review the settings, then
            hold to dictate your task.
          </p>
          <p>
            Add “task” followed by your instructions to review both together. Tap to launch or double tap to
            cancel.
          </p>
        </div>
      </Section>
    </>
  )
}
