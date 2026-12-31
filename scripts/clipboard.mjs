import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'

export function copy(value, run = spawnSync) {
  const result = run('pbcopy', [], { input: value, stdio: ['pipe', 'ignore', 'ignore'] })
  return result.status === 0
}

export function previewControls(preview, token, pairing, input = process.stdin) {
  console.log('\nEven Hub preview URL (no credentials)\n' + preview)
  console.log(copy(preview) ? 'Preview URL copied to the Mac clipboard.' : 'Select the URL above to copy it.')
  console.log('Private pairing code:', token)
  if (!input.isTTY) return
  console.log('Type a letter and press Return to copy. U = preview URL, C = private code, P = private T3 pairing URL.')
  const terminal = createInterface({ input, terminal: false })
  terminal.on('line', line => {
    const key = line.trim().toLowerCase()
    const value = new Map([['u',preview],['c',token],['p',pairing]]).get(key)
    if (!value) return console.log('Use U, C or P, then Return.')
    if (copy(value)) console.log(key === 'u' ? 'Preview URL copied.' : 'Private credential copied. Paste only into Tailtalk.')
    else console.log('Clipboard unavailable. Select and copy this line privately:\n' + value)
  })
  return terminal
}
