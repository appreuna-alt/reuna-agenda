import {createHmac,randomUUID} from 'node:crypto'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {examples} from '../config.mjs'
import {gmail,queue} from '../correio.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import nodemailer from 'nodemailer'
import {once} from 'node:events'
test('Não perde pedidos se o Gmail falhar e retoma sem repetir os aceitos',async()=>{
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE pedidos(company INTEGER PRIMARY KEY,original TEXT,ref TEXT,plan INTEGER)')
 db.prepare('INSERT INTO pedidos VALUES(1,?,?,0)').run(JSON.stringify({...examples[0],photos:[]}),'demo')
 const q=queue(db,async()=>{throw Error('offline')})
 q.add(1)
 await q.drain()
 assert.equal(db.prepare('select attempts from briefing_mail where accepted IS NULL').get().attempts,1)
 db.exec('UPDATE briefing_mail SET due=0')
 let sent=0
 const q2=queue(db,async()=>{sent++})
 await Promise.all([q2.drain(),q2.drain()])
 await q2.drain()
 assert.equal(sent,1)
 db.close()
})
test('Formulário salva três planos, redireciona sem aguardar o SMTP e não envia senha',async t=>{
 const token=randomUUID(),orders=[]
 process.env.KIWIFY_WEBHOOK_TOKEN=token
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'reuna-'))
 const old=nodemailer.createTransport,listen=http.Server.prototype.listen
 let server,release
 const pause=new Promise(ok=>{release=ok}),messages=[]
 nodemailer.createTransport=opt=>({sendMail:async m=>{messages.push(m);await pause;return {accepted:[m.to]}}})
 http.Server.prototype.listen=function(...args){server=this;return listen.apply(this,args)}
 Object.assign(process.env,{PORT:'0',REUNA_DATA:tmp,REUNA_INITIAL_HASH:'a'.repeat(32)+'$'+'b'.repeat(128),REUNA_GMAIL_APP_PASSWORD:'testtesttesttest'})
 delete process.env.RENDER;delete process.env.RENDER_EXTERNAL_HOSTNAME
 t.after(()=>{release();server?.close();http.Server.prototype.listen=listen;nodemailer.createTransport=old;fs.rmSync(tmp,{recursive:true,force:true})})
 await import('../servidor.mjs')
 if(!server.listening)await once(server,'listening')
 const submit=async b=>new Promise((ok,no)=>{
   const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/empresa/pedido',method:'POST',headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0','content-type':'application/json'},signal:AbortSignal.timeout(4500)},r=>{
     let b='';r.on('data',c=>b+=c);r.on('end',()=>ok({status:r.statusCode,...JSON.parse(b)}))
   })
   req.on('error',no);req.end(JSON.stringify(b))
 })
 for(const [i,id] of ['ARzNoAX','Uvilj9J','9zcRuRJ'].entries()){
  const cfg={...examples[i],team:Array.from({length:[1,2,5][i]},(_,n)=>'Demo '+n)}
  const body={cfg,owner:'Exemplo',email:'teste'+i+'@example.invalid',pass:'somente-teste-123',consent:true}
  const result=await submit(body)
  orders.push({result,body})
  assert.equal(result.status,200,result.error)
  assert.equal(result.checkout,'https://pay.kiwify.com.br/'+id+'?sck='+result.ref)
  if(!i){assert.equal((await submit(body)).status,409);release()}
 }
 for(let i=0;i<20&&messages.length<3;i++)await new Promise(r=>setTimeout(r,20))
 assert.equal(messages.length,3)
 for(const m of messages){
   assert.equal(m.to,'appreuna@gmail.com')
   assert.doesNotMatch(JSON.stringify(m),/somente-teste-123|testtesttesttest/)
   assert.ok(JSON.parse(m.attachments[0].content).agenda.services.length)
 }
 assert.equal(gmail({},()=>{}),null)
 const notify=(event,key=token)=>new Promise((resolve,reject)=>{
  const raw=JSON.stringify(event,null,2)
  const sig=createHmac('sha1',key).update(raw).digest('hex')
  const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/kiwify?signature='+sig,method:'POST',headers:{host:'127.0.0.1:0','content-type':'application/json'}},r=>{r.resume();r.on('end',()=>resolve(r.statusCode))})
  req.on('error',reject);req.end(raw)
 })
 const read=new DatabaseSync(path.join(tmp,'reuna.sqlite'),{readOnly:true})
 t.after(()=>read.close())
 const count=()=>read.prepare('SELECT count(*) n FROM companies WHERE active=1').get().n
 for(const [i,{body,result}] of orders.entries()){
  const approved={webhook_event_type:'order_approved',order_status:'paid',order_id:randomUUID(),TrackingParameters:{sck:result.ref},Customer:{email:body.email},Product:{product_id:'6d9e1fb0-fd01-11f1-848b-51a5152e16dd'},Commissions:{charge_amount:[14900,29900,49900][i],currency:'BRL'}}
  assert.equal(await notify(approved,randomUUID()),401)
  for(const override of [{order_status:'waiting_payment'},{webhook_event_type:'order_rejected'},{Customer:{email:'outra@example.invalid'}},{Product:{}},{TrackingParameters:{}},{Commissions:{charge_amount:1}},{Subscription:{}}]){
   assert.equal(await notify({...approved,...override,order_id:randomUUID()}),200)
   assert.equal(count(),i)
  }
  const responses=await Promise.all([notify(approved),notify(approved)])
  assert.deepEqual(responses,[200,200])
  assert.equal(count(),i+1)
  assert.equal(read.prepare("SELECT count(*) n FROM contracts WHERE status='Ativa'").get().n,i+1)
  const welcome=messages.filter(m=>m.to===body.email)
  assert.equal(welcome.length,1)
  assert.ok(welcome[0].text.includes('/cliente?empresa='+body.cfg.slug))
  assert.ok(!JSON.stringify(welcome).includes(body.pass))
 }
 assert.equal(read.prepare('SELECT count(*) n FROM welcome_mail WHERE accepted IS NOT NULL').get().n,3)
})
