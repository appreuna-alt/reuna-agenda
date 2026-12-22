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
test('Três planos, envio sem senha e acesso real por sessão após vencimentos, estornos e regularização',async t=>{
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
 const notify=(event,key=token,route="/kiwify")=>new Promise((resolve,reject)=>{
  const raw=JSON.stringify(event,null,2)
  const sig=createHmac('sha1',key).update(raw).digest('hex')
  const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:route+'?signature='+sig,method:'POST',headers:{host:'127.0.0.1:0','content-type':'application/json'}},r=>{r.resume();r.on('end',()=>resolve(r.statusCode))})
  req.on('error',reject);req.end(raw)
 })
 const read=new DatabaseSync(path.join(tmp,'reuna.sqlite'),{readOnly:true})
 t.after(()=>read.close())
 const count=()=>read.prepare('SELECT count(*) n FROM companies WHERE active=1').get().n
 for(const [i,{body,result}] of orders.entries()){
  const approved={webhook_event_type:'order_approved',order_status:'paid',order_id:randomUUID(),TrackingParameters:{sck:result.ref},Customer:{email:body.email},Product:{product_id:'6d9e1fb0-fd01-11f1-848b-51a5152e16dd'},Commissions:{charge_amount:[14900,29900,49900][i],currency:'BRL'}}
  orders[i].approved=approved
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
 const {body,result,approved}=orders[0]
 const post=async(role,op,body,cookie='')=>new Promise((ok,no)=>{
  const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/'+role+'/'+op,method:'POST',headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0','content-type':'application/json',cookie}},r=>{
   let v='';r.on('data',d=>v+=d);r.on('end',()=>ok({code:r.statusCode,cookie:r.headers['set-cookie']?.[0].split(';')[0],...JSON.parse(v)}))
  })
  req.on('error',no);req.end(JSON.stringify(body))
 })
 const owner=await post('empresa','login',body)
 const client=await post('cliente','register',{slug:body.cfg.slug,name:'Teste',pass:body.pass,email:'client@example.invalid'})
 const state=()=>post('empresa','state',{},owner.cookie)
 assert.ok(owner.cookie&&client.cookie)
 const bill=async event=>assert.equal(await notify(event,token,'/kiwify/mensalidade'),200)
 const sid=randomUUID(),sub={id:sid,status:'active',customer_access:{access_until:new Date(Date.now()+86400000).toISOString()}}
 const first={...approved,Product:{product_id:'74c10f00-fd01-11f1-bf84-75c5589e4715'},Commissions:{currency:'BRL',charge_amount:6990},order_id:randomUUID(),subscription_id:sid,Subscription:sub}
 await bill(first)
 assert.equal((await state()).billing.status,'Em dia')
 await bill({...first,webhook_event_type:'subscription_canceled',Subscription:{...sub,status:'canceled'}})
 assert.equal(count(),3)
 const writer=new DatabaseSync(path.join(tmp,'reuna.sqlite'))
 t.after(()=>writer.close())
 writer.prepare('UPDATE recurring SET until_ms=? WHERE sid=?').run(Date.now()-1,sid)
 const blocked=await state()
 assert.equal(blocked.pending,true);assert.equal(blocked.jobs,undefined)
 assert.ok(blocked.checkout.endsWith('AdBIQSq?sck='+result.ref))
 assert.equal(count(),2)
 assert.equal((await post('cliente','state',{},client.cookie)).code,401)
 assert.equal((await post('empresa','ticket',{body:'exemplo'},owner.cookie)).code,403)
 const secondId=randomUUID()
 const second={...first,subscription_id:secondId,Subscription:{...sub,id:secondId},order_id:randomUUID(),approved_date:new Date(Date.now()+1000).toISOString()}
 await bill(second);assert.equal(count(),3)
 await bill({...first,webhook_event_type:'order_refunded',order_status:'refunded'})
 assert.equal(count(),3)
 await bill({...second,webhook_event_type:'order_refunded',order_status:'refund_requested'})
 assert.equal(count(),3)
 await bill({...second,webhook_event_type:'order_refunded',order_status:'refunded'})
 assert.equal(count(),2)
 await notify({...approved,webhook_event_type:'order_refunded',order_status:'refunded'})
 assert.equal((await state()).setup,true)
 await notify({...approved,order_id:randomUUID()})
 assert.equal(count(),2)
 assert.equal((await state()).setup,false)
 const thirdId=randomUUID(),third={...second,order_id:randomUUID(),subscription_id:thirdId,Subscription:{...sub,id:thirdId},approved_date:new Date(Date.now()+3000).toISOString()}
 await bill(third);assert.equal(count(),3)
 writer.prepare('UPDATE recurring SET until_ms=? WHERE sid=?').run(Date.now()-1,thirdId)
 const late={...third,order_id:randomUUID(),order_status:'refused',webhook_event_type:'subscription_late',updated_at:new Date(Date.now()+4000).toISOString()}
 await bill(late);assert.equal(count(),2)
 assert.equal((await state()).checkout,'')
 const renewal={...third,order_id:randomUUID(),webhook_event_type:'subscription_renewed',approved_date:new Date(Date.now()+5000).toISOString()}
 await bill(renewal);assert.equal(count(),3)
 assert.equal((await state()).billing.status,'Em dia')
 writer.exec("UPDATE companies SET active=0 WHERE id=1;INSERT INTO contracts(company,status,reason,fee) VALUES(1,'Pausada','Manual',6990)")
 await bill({...renewal,order_id:randomUUID(),Subscription:{...renewal.Subscription,customer_access:{access_until:new Date(Date.now()+172800000).toISOString()}}})
 assert.equal(count(),2)
})
