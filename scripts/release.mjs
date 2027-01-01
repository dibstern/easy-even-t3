import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const read = file => JSON.parse(readFileSync(file, 'utf8'))
const cli = './node_modules/.bin/evenhub'

export function metadata() {
  const { version, package_id: id } = read('app.json')
  if (id !== 'com.dibstern.tailtalk' || !/^\d+\.\d+\.\d+$/.test(version) || version !== read('package.json').version)
    throw Error('Check the Tailtalk package ID and matching app.json and package.json versions.')
  const notes = read('release-notes.json')[version]
  if (typeof notes !== 'string' || !notes.trim() || notes.trim().length > 500)
    throw Error(`Add a description of 1–500 characters for ${version} in release-notes.json.`)
  return { version, id, notes: notes.trim(), file: `Tailtalk-Studio-${version}.ehpk` }
}

function execute(cmd, args, capture = false) {
  const result = spawnSync(cmd, args, { encoding: 'utf8', stdio: capture ? ['ignore','pipe','inherit'] : 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0 && !capture) throw Error(`${cmd} ${args.join(' ')} failed (${result.signal || result.status}).`)
  return result
}

function hub(args, allowDuplicate = false) {
  const { status, stdout } = execute(cli, [...args, '--json'], true)
  let data
  try { data = JSON.parse(stdout) } catch { throw Error(`Invalid response from evenhub ${args[0]}.`) }
  if (status === 0 && data.ok === true) return data
  if (allowDuplicate && status === 4 && data.exit === 4) return null
  throw Error([data.message || 'Even Hub command failed.', data.hint].filter(Boolean).join(' '))
}

function lookup({ id, version }) {
  const data = hub(['ls', id])
  if (data.package_id !== id || !Array.isArray(data.versions) ||
      !data.versions.every(v => typeof v.version === 'string' && Array.isArray(v.channels)))
    throw Error('Could not verify the Even Hub version list.')
  const beta = data.versions.find(v => v.channels.includes('beta'))
  if (beta && beta.version.localeCompare(version, 'en', {numeric:true}) > 0)
    throw Error(`Beta ${beta.version} is newer than ${version}. Refusing to roll back.`)
  return data.versions.find(v => v.version === version)
}

export function upload(meta, path = meta.file) {
  const result = hub(['upload', path, '--package-id', meta.id, '-m', meta.notes], true)
  if (result && (result.version !== meta.version || result.package_id !== meta.id))
    throw Error('Unexpected upload version or package ID. Check beta:status before promoting.')
  if (!result && !lookup(meta)) throw Error('Upload conflict. The expected version was not found.')
  console.log(result ? `Uploaded ${meta.version}.` : `${meta.version} already exists. Keeping the uploaded build.`)
}

function release() {
  const meta = metadata()
  console.log(`Tailtalk ${meta.version} — ${meta.notes}`)
  let remote = lookup(meta)
  if (!remote) {
    execute('npm', ['run', 'beta:pack'])
    upload(meta)
    remote = lookup(meta)
    if (!remote) throw Error('Upload could not be confirmed. Retry beta:release.')
  } else console.log('Using the existing Even Hub build. Skipping build and upload.')
  if (remote.changelog?.trim() !== meta.notes)
    console.warn('Existing Even Hub description differs or is missing. This run cannot replace it.')
  if (!remote.channels.includes('beta')) {
    hub(['promote', meta.version, '--to', 'beta', '--package-id', meta.id])
    if (!lookup(meta)?.channels.includes('beta')) throw Error('Beta promotion could not be verified. Retry beta:release.')
  }
  console.log(`Confirmed Tailtalk ${meta.version} on beta.`)
  execute('npm', ['run', 'beta:status'])
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { release() } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
