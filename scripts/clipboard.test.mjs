import test from 'node:test'
import assert from 'node:assert/strict'
import { copy } from './clipboard.mjs'
test('passes exact text through stdin without a shell or argv secret', () => {
  const secret = 'token+&=?'
  assert.equal(copy(secret, (cmd,args,opts) => {
    assert.equal(cmd,'pbcopy')
    assert.deepEqual(args,[])
    assert.equal(opts.input,secret)
    assert.equal(opts.shell,undefined)
    return {status:0}
  }),true)
})
test('pbcopy unavailable',()=>assert.equal(copy('url',()=>({status:null})),false))
