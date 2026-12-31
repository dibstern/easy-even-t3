import { previewControls } from './clipboard.mjs'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, cpSync, rmSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { tailnetOrigin } from '../src/t3/pairing.ts'

const cli = './node_modules/.bin/evenhub'
const port = Number(process.env.T3_PORT || 443)
const qrPort = Number(process.env.QR_PORT || 8443)
if (![port,qrPort].every(n=>Number.isInteger(n)&&n>0&&n<=65535) || port===qrPort) throw Error('Choose distinct T3_PORT and QR_PORT values.')
console.log('Enabling Tailscale Serve for T3 on port',port)
const pair = spawnSync('t3',['pair','--tailscale','--tailscale-serve-port',String(port),'--scope','orchestration:read','--scope','orchestration:operate'],{encoding:'utf8',stdio:['ignore','pipe','inherit'],env:{...process.env,NO_COLOR:'1'}})
if (pair.status !== 0) throw Error('Open T3 Code and check Tailscale HTTPS, then try again.')
const url = pair.stdout.match(/^Pairing URL:\s*(\S+)/m)?.[1]
if (!url) throw Error('Missing Pairing URL. Update the T3 CLI or use the generic package.')
const origin = tailnetOrigin(url)
const token = new URLSearchParams(new URL(url).hash.slice(1)).get('token')
if (!token) throw Error('No token in the T3 link.')
const root = 'build/personal'
rmSync(root,{recursive:true,force:true})
cpSync('dist',root,{recursive:true})
const html = readFileSync(root+'/index.html','utf8')
const marker = 'name="tailtalk-server" content=""'
if (!html.includes(marker)) throw Error('Rebuild with npm run build.')
writeFileSync(root+'/index.html',html.replace(marker,'name="tailtalk-server" content="'+origin+'"'))
const manifest = JSON.parse(readFileSync('app.json','utf8'))
manifest.permissions.find(p=>p.name==='network').whitelist.push(origin,origin.replace(/^https/,'wss'))
writeFileSync('build/personal.json',JSON.stringify(manifest,null,2))
execFileSync(cli,['pack','build/personal.json',root,'-o','Tailtalk-Personal.ehpk','--sdk-ver','0.0.16'],{stdio:'inherit'})
console.log('Machine:',origin,'\nPrivate pairing code:',token,'\nKeep this code private. Run Setup.command again to renew it.')
if (process.argv.includes('--pack-only')) process.exit(0)

// Only serve the prebuilt interface. No filesystem paths, credentials or T3 proxy routes.
const files = new Map([['/',readFileSync(root+'/index.html')],['/index.html',readFileSync(root+'/index.html')]])
for (const file of readdirSync(root+'/assets')) files.set('/assets/'+file,readFileSync(root+'/assets/'+file))
const types = {'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml'}
const server = createServer((req,res)=>{
  const path = req.url.split('?')[0]
  if (!files.has(path) || !['GET','HEAD'].includes(req.method)) {res.writeHead(404).end();return}
  res.writeHead(200,{'content-type':types[extname(path)]||'text/html','cache-control':'no-store'})
  res.end(files.get(path))
})
const qr = new URL(origin)
qr.port = String(qrPort)
const ts = process.env.TAILSCALE_BIN || 'tailscale'
const status = spawnSync(ts,['serve','status','--json'],{encoding:'utf8'})
if (status.status !== 0 || JSON.parse(status.stdout || '{}')?.TCP?.[qrPort]) {
  console.error('Cannot start QR preview. Check Tailscale CLI and choose a free QR_PORT. Personal package is ready.')
  process.exit(1)
}
server.listen(0,'127.0.0.1',()=>{
  const child = spawn(ts,['serve','--https='+qrPort,'http://127.0.0.1:'+server.address().port],{stdio:'inherit'})
  let terminal
  child.on('exit',code=>{terminal?.close();server.close();process.exitCode=code??0})
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>child.kill('SIGINT'))
  console.log('Scan this development QR in the Even app after Serve starts. Keep this window open for preview. Ctrl-C stops preview.')
  spawnSync(cli,['qr','--url',qr.href],{stdio:'inherit'})
  terminal = previewControls(qr.href,token,url)
})
