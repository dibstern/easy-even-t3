import { useEffect, useState } from 'react'
import { Button } from 'even-toolkit/web/button'
import { ListItem } from 'even-toolkit/web/list-item'
import { StatusDot } from 'even-toolkit/web/status-dot'
import { CANDIDATE_ORIGINS, DEFAULT_SERVER } from '../../config'
import type { Fleet, FleetState, FoundMachine } from '../../fleet'
import type { DiagStep } from '../../t3/diagnose'
import { Diagnostics, PairForm, Section } from '../ui'

const port = DEFAULT_SERVER && new URL(DEFAULT_SERVER).port
export const PAIR_COMMAND = 't3 pair --tailscale' + (port ? ' --tailscale-serve-port ' + port : '') + ' --scope orchestration:read --scope orchestration:operate'

function PreviewLink() {
  const [state, setState] = useState('Copy URL')
  const url = new URL(location.href)
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.ts.net')) return null
  const preview = url.origin + '/'
  async function copy() {
    try {
      await navigator.clipboard.writeText(preview)
      setState('Copied')
      setTimeout(() => setState('Copy URL'), 2000)
    } catch {
      setState('Select link below')
    }
  }
  return <Section label="Even Hub preview">
    <div className="bg-surface p-4 space-y-2">
      <Button size="sm" onClick={copy}>{state}</Button>
      <p className="text-[13px] break-all select-all">{preview}</p>
    </div>
  </Section>
}

/** Paired machines, ones found nearby, and adding more. */
export function MachinesTab({ fleet, state }: { fleet: Fleet; state: FleetState }) {
  const [found, setFound] = useState<FoundMachine[]>([])
  useEffect(() => {
    if (!CANDIDATE_ORIGINS.length) return
    let live = true
    const scan = () => fleet.discover(CANDIDATE_ORIGINS).then(f => live && setFound(f))
    void scan()
    const timer = setInterval(scan, 20_000)
    return () => { live = false; clearInterval(timer) }
  }, [fleet, state.machines.length])

  const [diag, setDiag] = useState<Record<string, DiagStep[] | 'running'>>({})
  const test = (id: string) => {
    setDiag(d => ({ ...d, [id]: 'running' }))
    void fleet.diagnose(id).then(steps => setDiag(d => ({ ...d, [id]: steps })))
  }
  const [addOpen, setAddOpen] = useState(false)

  return (
    <>
      <Section
        label="Machines"
        note={state.machines.length ? 'Swipe left to disconnect a machine.' : undefined}
      >
        {state.machines.map(m => (
          <div key={m.id}>
            <ListItem
              title={m.label}
              subtitle={[m.host, m.link === 'live' ? 'Connected' : m.link === 'retrying' ? 'Reconnecting' : 'Connecting', m.canOperate ? '' : 'Read-only'].filter(Boolean).join(' · ')}
              leading={<StatusDot connected={m.link === 'live'} />}
              trailing={<Button size="sm" variant="secondary" onClick={() => test(m.id)}>Test</Button>}
              onDelete={() => { if (confirm(`Disconnect ${m.label}?`)) return fleet.remove(m.id) }}
            />
            {diag[m.id] && <Diagnostics steps={diag[m.id]} />}
          </div>
        ))}
        {found.map(f => <PairForm key={f.origin} fleet={fleet} origin={f.origin} label={`${f.label} found nearby`} />)}
        {(addOpen || (!state.machines.length && !found.length))
          ? <PairForm fleet={fleet} />
          : <ListItem title="Pair another machine" onPress={() => setAddOpen(true)} />}
        {!fleet.demoActive && <ListItem title="Try the demo" subtitle="Sample threads, no server needed" onPress={() => void fleet.startDemo()} />}
      </Section>
      <PreviewLink />
      <Section label="Set up your Mac">
        <div className="bg-surface p-4 text-[15px] space-y-3">
          <p>1. Connect both devices to the same tailnet. For background access, run bash Background.command once in the easy-even-t3 folder on your Mac.</p>
          <p>2. Use the Token it prints. Only run the command below if you need a new code.</p>
          <code className="block bg-bg p-3 text-[13px] select-all break-words">{PAIR_COMMAND}</code>
          <p>3. Pair above, then open a thread. Hold the G2 touchpad to speak and release to send.</p>
          <p className="text-[13px] text-text-dim">Select a local speech model in T3 first. Only the transcript and your voice instructions enter the chat.</p>
        </div>
      </Section>
    </>
  )
}
