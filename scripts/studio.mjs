// Personal packaging is independent of T3 pairing. Never invoke t3 pair or embed a token.
import { metadata, upload } from './release.mjs'
import { execFileSync } from 'node:child_process'
import { cpSync, readFileSync, writeFileSync, rmSync, mkdirSync, existsSync } from 'node:fs'
import { tailnetOrigin } from '../src/t3/pairing.ts'

const app = JSON.parse(readFileSync('app.json', 'utf8'))
const file = 'Tailtalk-Studio-' + app.version + '.ehpk'
const cli = './node_modules/.bin/evenhub'
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' })
if (process.argv[2] === 'upload') {
  const path = process.argv[3] || file
  try {
    if (!existsSync(path)) throw Error('Missing package. Run npm run beta:pack or pass a file after --.')
    upload(metadata(), path)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
} else {
  const port = Number(process.env.T3_PORT || 9443)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid T3_PORT')
  const ts = process.env.TAILSCALE_BIN || 'tailscale'
  const host =
    process.env.T3_HOST ||
    JSON.parse(execFileSync(ts, ['status', '--json'], { encoding: 'utf8', maxBuffer: 8e6 })).Self.DNSName
  if (!/^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net\.?$/i.test(host))
    throw Error('Set T3_HOST to your Mac MagicDNS hostname only.')
  const origin = tailnetOrigin('https://' + host.replace(/\.$/, '') + ':' + port)
  const dir = 'build/studio'
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  cpSync('dist', dir, { recursive: true })
  const html = readFileSync(dir + '/index.html', 'utf8')
  const marker = 'name="tailtalk-server" content=""'
  if (!html.includes(marker)) throw Error('Missing personal server field.')
  writeFileSync(dir + '/index.html', html.replace(marker, 'name="tailtalk-server" content="' + origin + '"'))
  app.permissions.find((p) => p.name === 'network').whitelist.push(origin, origin.replace(/^https/, 'wss'))
  writeFileSync('build/studio.json', JSON.stringify(app, null, 2))
  run('node', ['scripts/check-urls.mjs', 'build/studio.json', dir])
  run(cli, ['pack', 'build/studio.json', dir, '-o', file, '--sdk-ver', app.min_sdk_version])
}
