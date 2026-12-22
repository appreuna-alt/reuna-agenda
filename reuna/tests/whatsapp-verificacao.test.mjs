import test from 'node:test'
import assert from 'node:assert/strict'
import {whatsapp} from '../whatsapp.mjs'
test('Meta pode validar o callback antes do cadastro sem liberar mensagens',async()=>{
 const token='x'.repeat(32)
 const url='/whatsapp?hub.mode=subscribe&hub.challenge=0123&hub.verify_token='+token
 async function request(value,method='GET',path=url){
  const wa=whatsapp({db:{exec(){}}},{WA_VERIFY_TOKEN:value})
  assert.equal(wa.configured,false)
  const res={writeHead(code){this.status=code;return this},end(body){return [this.status,body]}}
  return wa.handle({method,url:path},res)
 }
 assert.deepEqual(await request(token),[200,'0123'])
 for(const value of [undefined,'short'])assert.equal((await request(value))[0],503)
 for(const path of [url+'a',url.replace('0123','abc'),url.replace('subscribe','bad')])assert.equal((await request(token,'GET',path))[0],403)
 assert.equal((await request(token,'POST'))[0],503)
})
