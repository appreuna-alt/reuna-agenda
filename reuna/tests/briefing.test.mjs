import {access} from '../acesso.mjs'
import {snapshots,restore} from '../backup.mjs'
import {createHash,createHmac,randomUUID} from 'node:crypto'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {examples,validate,staffFor,crew,emailError,addressError} from '../config.mjs'
import {gmail,queue,envelope} from '../correio.mjs'
import {talk} from '../conversa.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import nodemailer from 'nodemailer'
import {once} from 'node:events'
test('Briefing recusa e-mail e endereço errados e não repete observações',()=>{
 for(const e of ['ana@gmail.xom','ana@gmail.con','ana@gmial.com','ana@gmail.co','ana@salao','ana@salao.com.'])assert.ok(emailError(e),e)
 assert.match(emailError('ana@gmail.xom'),/@gmail\.com\?/)
 for(const e of ['ana@gmail.com','ana@salao.com.br','ana@salao.beauty','ana@salao.co','teste@example.invalid'])assert.equal(emailError(e),'',e)
 for(const a of ['Salão','120','Rua Vitória'])assert.ok(addressError(a),a)
 for(const a of ['','Rua Vitória, 120, Jockey de Itaparica','Avenida Central, s/n, Centro',undefined])assert.equal(addressError(a),'',a)
 const page=fs.readFileSync(new URL('../Briefing.html',import.meta.url),'utf8')
 for(const f of [emailError,addressError])assert.ok(page.includes(f.toString()),'A página e o servidor precisam usar a mesma regra')
 assert.doesNotMatch(page,/c\.notes=\[/)
 assert.doesNotMatch(page,/onclick="[^"]*\bpart=/,'part no onclick altera o botão, não a etapa')
})
test('Ficha da equipe define quem faz cada serviço e preserva empresas antigas',()=>{
 const old=examples.find(c=>c.team.length>1),two=[old.services[0],{title:'Coloração',price:200,minutes:60,repeat:30}]
 const c={...old,team:['Ana','Leo'],services:two,people:[{role:'Cabeleireira',svcs:[0,1]},{role:'Barbeiro',svcs:[0]}]}
 validate(c)
 assert.deepEqual(staffFor(c,0),[0,1]);assert.deepEqual(staffFor(c,1),[0])
 assert.deepEqual(staffFor({...c,people:undefined},1),[0,1])
 for(const people of [[c.people[0]],[c.people[1],c.people[1]],[c.people[0],{role:'x',svcs:[]}],[c.people[0],{role:'x',svcs:[2]}],[c.people[0],{svcs:[0]}],null])assert.throws(()=>validate({...c,people}))
 assert.equal(crew(c)[0],'Ana (Cabeleireira): Corte, Coloração')
 assert.match(envelope({ref:'x',plan:1,owner:'Ana',contact:'ana@example.invalid',original:JSON.stringify({...c,photos:[]})}).text,/Leo \(Barbeiro\): Corte/)
})
test('WhatsApp simulado só oferece quem faz o serviço',()=>{
 const base=examples.find(c=>c.team.length>1),c={...base,team:['Ana','Leo','Rui'],services:[base.services[0],{...base.services[0],title:'Barba'},{...base.services[0],title:'Cor'}],people:[{role:'Cabeleireira',svcs:[0,2]},{role:'Barbeiro',svcs:[0,1]},{role:'Barbeiro',svcs:[1]}]}
 let row
 const say=(text,action='menu')=>talk({one:()=>row,all:()=>[],run:(_,cid,from,uid,state,until_ms,mode)=>{row={uid,state,until_ms,mode}},today:()=>'2030-01-01'},{cid:1,c,from:'x',text,action,name:'T'})
 say('1');const ask=say('2')
 assert.match(ask,/1 · Leo · Barbeiro\n2 · Rui · Barbeiro/);assert.doesNotMatch(ask,/Ana/)
 say('2');assert.equal(JSON.parse(row.state).staff,2)
 row=undefined;say('1');assert.match(say('3'),/Para qual dia/);assert.equal(JSON.parse(row.state).staff,0)
})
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
 const waCalls=[],oldFetch=global.fetch
 const waChannels=['lume','arco','@reuna'].map((slug,i)=>({slug,phone:'552799990000'+i,id:['11111','22222','99999'][i],tokenEnv:'WA_TOKEN_TEST',waba:'12345'}))
 Object.assign(process.env,{WA_APP_SECRET:token,WA_VERIFY_TOKEN:randomUUID(),WA_TEMPLATE_TEXT:'sem_logo',WA_TEMPLATE_IMAGE:'com_logo',WA_CHANNELS:JSON.stringify(waChannels),WA_TOKEN_TEST:token,WA_VERSION:'v23.0',OPENAI_API_KEY:token,REUNA_WA_MODEL:'test'})
 global.fetch=async (url,opts)=>{
  if(url.endsWith('/responses'))return Response.json({output:[{content:[{type:'output_text',text:'{"acao":"agendar"}'}]}]})
  if(url.endsWith('/media'))return Response.json({id:'media-test'})
  const x=JSON.parse(opts.body)
  waCalls.push(x)
  return Response.json({messages:[{id:'wamid.'+waCalls.length}]})
 }
 t.after(()=>{global.fetch=oldFetch})
 await import('../servidor.mjs')
 if(!server.listening)await once(server,'listening')
 const submit=async (b,ip='127.0.0.1')=>new Promise((ok,no)=>{
   const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/empresa/pedido',method:'POST',headers:{'x-forwarded-for':ip,host:'127.0.0.1:0',origin:'http://127.0.0.1:0','content-type':'application/json'},signal:AbortSignal.timeout(4500)},r=>{
     let b='';r.on('data',c=>b+=c);r.on('end',()=>ok({status:r.statusCode,...JSON.parse(b)}))
   })
   req.on('error',no);req.end(JSON.stringify(b))
 })
 const invalid={cfg:{...examples[0],address:'Salão'},owner:'Exemplo',email:'teste@example.invalid',pass:'somente-teste-123',consent:true}
 assert.equal((await submit(invalid,'192.0.2.1')).status,400)
 const short=await submit({...invalid,cfg:examples[0],pass:'1234567'},'192.0.2.2')
 assert.equal(short.status,400);assert.match(short.error,/8 a 128/)
 const typo=await submit({...invalid,cfg:examples[0],email:'teste@gmail.xom'},'192.0.2.1')
 assert.equal(typo.status,400);assert.match(typo.error,/@gmail\.com/)
 for(const [i,id] of ['ARzNoAX','Uvilj9J','9zcRuRJ'].entries()){
  const cfg={...examples[i],team:Array.from({length:[1,2,5][i]},(_,n)=>'Demo '+n)}
  cfg.whatsapp='2799999100'+i
  if(i===1){cfg.services=[cfg.services[0],{...cfg.services[0],title:'Exclusivo'}];cfg.people=[{role:'Designer',svcs:[0,1]},{role:'Assistente',svcs:[0]}]}
  if(i===0)cfg.logo='data:image/png;base64,iVBORw0KGgoAAA=='
  const body={cfg,waConsent:i!==2,owner:'Exemplo',email:'teste'+i+'@example.invalid',pass:i===2?'12345678':'somente-teste-123',consent:true}
  const result=await submit(body)
  orders.push({result,body})
  assert.equal(result.status,200,result.error)
  assert.equal(result.checkout,'')
  assert.ok(Math.abs(result.trialUntil-Date.now()-15*86400000)<10000)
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
 const post=async(role,op,body,cookie='')=>new Promise((ok,no)=>{
  const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/'+role+'/'+op,method:'POST',headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0','content-type':'application/json',cookie}},r=>{
   let v='';r.on('data',d=>v+=d);r.on('end',()=>ok({code:r.statusCode,cookie:r.headers['set-cookie']?.[0].split(';')[0],...JSON.parse(v)}))
  })
  req.on('error',no);req.end(JSON.stringify(body))
 })
 const submitLogin=(data,op='login',cookie='',role='empresa')=>post(role,op,data,cookie)
 const trialDb=new DatabaseSync(path.join(tmp,'reuna.sqlite'))
 t.after(()=>trialDb.close())
 const trialLogin=await submitLogin(orders[0].body)
 const trialState=()=>submitLogin({},'state',trialLogin.cookie)
 assert.equal((await trialState()).billing.trialUntil,orders[0].result.trialUntil)
 trialDb.exec('UPDATE trial_access SET until_ms=0')
 assert.equal((await trialState()).checkout,'https://pay.kiwify.com.br/ARzNoAX?sck='+orders[0].result.ref)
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
  assert.equal(count(),i)
  assert.equal(waCalls.length,i)
  assert.equal(read.prepare('SELECT reason FROM auto_hold JOIN pedidos USING(company) WHERE ref=?').get(result.ref).reason,'Primeira mensalidade')
  if(i===0){
   const login=await submitLogin(body)
   const pending=await submitLogin({},'state',login.cookie)
   assert.equal(pending.first,true)
   assert.equal(pending.checkout,'https://pay.kiwify.com.br/AdBIQSq?sck='+result.ref)
   assert.equal(pending.jobs,undefined)
   assert.equal((await submitLogin({slug:body.cfg.slug,name:'Teste',pass:body.pass,email:'client@example.invalid'},'register','','cliente')).code,404)
  }
  assert.ok(messages.some(m=>m.to===body.email&&m.text.includes('assine a mensalidade no painel')))
  const sid=randomUUID(),sub={id:sid,status:'active',customer_access:{access_until:new Date(Date.now()+86400000).toISOString()}}
  const first={...approved,Product:{product_id:'74c10f00-fd01-11f1-bf84-75c5589e4715'},Commissions:{currency:'BRL',charge_amount:[6990,12990,24990][i]},order_id:randomUUID(),subscription_id:sid,Subscription:sub}
  Object.assign(orders[i],{first,sid,sub})
  assert.equal(await notify(first,token,'/kiwify/mensalidade'),200)
  assert.equal(count(),i+1)
  assert.equal(read.prepare("SELECT count(*) n FROM contracts WHERE status='Ativa' AND fee>0").get().n,i+1)
  const welcome=messages.filter(m=>m.to===body.email)
  assert.equal(welcome.length,1)
  assert.ok(welcome[0].text.includes('/cliente?empresa='+body.cfg.slug))
  assert.ok(!JSON.stringify(welcome).includes(body.pass))
 }
 assert.equal(read.prepare('SELECT count(*) n FROM welcome_mail WHERE accepted IS NOT NULL').get().n,3)
 const {body,result,approved}=orders[0]
 const owner=await post('empresa','login',body)
 const client=await post('cliente','register',{slug:body.cfg.slug,name:'Teste',pass:body.pass,email:'client@example.invalid'})
 const state=()=>post('empresa','state',{},owner.cookie)
 assert.ok(owner.cookie&&client.cookie)
 const bill=async event=>assert.equal(await notify(event,token,'/kiwify/mensalidade'),200)
 const {sid,sub,first}=orders[0]
 await bill(first)
 assert.equal((await state()).billing.status,'Em dia')
 await bill({...first,webhook_event_type:'subscription_canceled',Subscription:{...sub,status:'canceled'}})
 assert.equal(count(),3)
 const writer=new DatabaseSync(path.join(tmp,'reuna.sqlite'))
 t.after(()=>writer.close())
 await t.test('Isolamento, conflito simultâneo, retorno, preço e caixa',async()=>{
  const other=await post('empresa','login',orders[1].body)
  const secondClient=await post('cliente','register',{slug:body.cfg.slug,name:'Outra',pass:body.pass,email:'outra@example.invalid'})
  assert.ok(other.cookie&&secondClient.cookie)
  const ownerCall=(op,data={},session=owner)=>post('empresa',op,data,session.cookie)
  const clientCall=(op,data={},session=client)=>post('cliente',op,data,session.cookie)
  const foreign=()=>ownerCall('state',{},other)
  const initial=await state()
  const shift=n=>new Date(Date.parse(initial.today+'T12:00Z')+n*86400000).toISOString().slice(0,10)
  const day=Array.from({length:7},(_,i)=>shift(i+1)).find(d=>initial.cfg.week.includes(new Date(d+'T12:00Z').getUTCDay()))
  const slot={day,svc:0,staff:0,consent:true}
  const {options}=await clientCall('slots',slot)
  const book={...slot,start:options[0],quote:initial.cfg.services[0].price}
  const pair=[client,secondClient]
  const codes=(await Promise.all(pair.map(s=>clientCall('book',book,s)))).map(r=>r.code)
  assert.deepEqual([...codes].sort(),[200,409])
  const winner=pair[codes.indexOf(200)],loser=pair[codes.indexOf(409)]
  const jobs=(await state()).jobs
  assert.equal(jobs.length,1)
  const id=jobs[0].id
  assert.equal((await clientCall('state',{},loser)).jobs.length,0)
  assert.equal((await foreign()).jobs.length,0)
  assert.equal((await foreign()).clients.length,0)
  assert.equal((await ownerCall('cancel',{id},other)).code,404)
  const payment={booking:id,day:initial.today,method:'Pix',nonce:randomUUID()}
  assert.equal((await ownerCall('entry',payment)).code,409)
  assert.equal((await clientCall('book',{...book,id,start:options[1]},winner)).code,200)
  assert.equal((await state()).jobs[0].start,options[1])
  const values=initial.cfg.services.map(s=>Math.round(s.price*100)+100)
  assert.equal((await ownerCall('catalog',{values})).code,200)
  for(const session of pair)assert.equal((await clientCall('state',{},session)).cfg.services[0].price,book.quote+1)
  assert.equal((await state()).jobs[0].cents,book.quote*100)
  // Avança apenas a reserva sintética para simular um atendimento já realizado.
  writer.prepare('UPDATE bookings SET day=? WHERE id=?').run(shift(-1),id)
  assert.equal((await ownerCall('finish',{id,days:1})).code,200)
  assert.equal((await ownerCall('finish',{id,days:1})).code,409)
  const after=await clientCall('state',{},winner)
  assert.equal(after.jobs[0].stamp,1)
  assert.equal(after.messages.filter(m=>m.tag==='retorno-'+id).length,1)
  assert.equal((await ownerCall('entry',payment)).code,200)
  assert.equal((await ownerCall('entry',{...payment,nonce:randomUUID()})).code,409)
  const ledger=(await state()).ledger
  assert.equal(ledger.length,1)
  assert.equal(ledger[0].cents,book.quote*100)
  assert.equal((await foreign()).ledger.length,0)
  assert.equal((await ownerCall('voidentry',{id:ledger[0].id})).code,200)
  assert.ok((await state()).ledger[0].voided)
  assert.equal((await clientCall('book',{...book,quote:book.quote+1},winner)).code,200)
  const next=await clientCall('state',{},winner)
  assert.equal(next.messages.some(m=>m.tag==='retorno-'+id),false)
  assert.equal((await clientCall('cancel',{id:next.jobs.find(j=>j.status==='marcado').id},winner)).code,200)
  assert.equal((await clientCall('state',{},winner)).messages.some(m=>m.tag==='retorno-'+id),false)
 })
 const db2=f=>{const d=new DatabaseSync(path.join(tmp,'reuna.sqlite'));try{f(d)}finally{d.close()}}
 await t.test('Meta simulada • boas-vindas, logo, entrega e agenda isolada pelo número',async()=>{
  const calls=waCalls.filter(c=>c.type==='template')
  assert.equal(calls.length,2)
  assert.equal(calls[0].template.name,'com_logo')
  assert.equal(calls[0].template.components[0].parameters[0].image.id,'media-test')
  assert.equal(calls[1].template.name,'sem_logo')
  assert.equal(calls[0].template.components[1].parameters[1].text,'Exemplo')
  assert.equal(calls[0].to,'5527999991000')
  const sender='5527999992345'
  async function event(text,id='11111',mid=randomUUID(),key=token,status,extra){
   const value={metadata:{phone_number_id:id},contacts:[{wa_id:sender,profile:{name:'Ana'}}],messages:[{from:sender,id:mid,timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:text}}]}
   if(status){delete value.messages;value.statuses=[status]}
   if(extra)Object.assign(value.messages[0],extra)
   const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{id:'12345',changes:[{field:'messages',value}]}]})
   const sig=createHmac('sha256',key).update(raw).digest('hex')
   const before=waCalls.length
   const code=await new Promise((ok,no)=>{
    const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/whatsapp',method:'POST',headers:{host:'127.0.0.1:0','x-hub-signature-256':'sha256='+sig}},r=>{r.resume();r.on('end',()=>ok(r.statusCode))})
    req.on('error',no);req.end(raw)
   })
   if(key!==token)return code
   assert.equal(code,200)
   for(let i=0;i<30&&read.prepare("SELECT 1 FROM wa_events WHERE id=? AND stage IN ('nova','resposta')").get(mid);i++)await new Promise(r=>setTimeout(r,5))
   return waCalls.slice(before)[0]?.text?.body||''
  }
  async function echo(id,type='text',waba='12345',recipient=sender){
   const value={metadata:{phone_number_id:id},message_echoes:[{from:'5527',to:'+'+recipient,id:randomUUID(),timestamp:String(Math.floor(Date.now()/1000)),type}]}
   const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{id:waba,changes:[{field:'smb_message_echoes',value}]}]})
   const code=await new Promise((ok,no)=>{
    const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/whatsapp',method:'POST',headers:{host:'127.0.0.1:0','x-hub-signature-256':'sha256='+createHmac('sha256',token).update(raw).digest('hex')}},r=>{r.resume();r.on('end',()=>ok(r.statusCode))})
    req.on('error',no);req.end(raw)
   })
   assert.equal(code,200)
  }
  assert.equal(await event('oi','11111',randomUUID(),'wrong'),401)
  await event('','99999',randomUUID(),token,{id:'wamid.1',status:'delivered'})
  assert.equal((await state()).whatsapp.welcome,'delivered')
  assert.equal(await event('oi','44444'),'')
  assert.match(await event('Queria um encaixe'),/Banho de gel/)
  assert.match(await event('1'),/qual dia/)
  const date=n=>new Date(Date.parse(initialDay+'T12:00Z')+n*86400000).toISOString().slice(0,10)
  const initialDay=(await state()).today
  const d=Array.from({length:7},(_,i)=>date(8+i)).find(d=>new Date(d+'T12:00Z').getUTCDay()!==0).split('-').reverse().join('/')
  assert.match(await event(d),/09:00/)
  const pin=async time=>(await event(time)).match(/CONFIRMAR \d{4}/)[0]
  const firstPin=await pin('09:00'),mid=randomUUID()
  assert.match(await event('sim'),/Nada foi alterado/)
  assert.match(await event(firstPin,'11111',mid),/confirmada/)
  assert.equal(await event(firstPin,'11111',mid),'')
  assert.equal((await state()).jobs.filter(j=>j.status==='marcado').length,1)
  assert.match(await event('5','22222'),/Nenhuma/)
  assert.match(await event('2'),/09:00/)
  await event('1');await event(d)
  assert.match(await event(await pin('10:00')),/remarcada/)
  assert.equal((await state()).jobs.find(j=>j.status==='marcado').start,600)
  await event('3')
  assert.match(await event(await pin('1')),/cancelada/)
  assert.equal((await state()).jobs[0].status,'cancelado')
  await event('atendente');assert.deepEqual((await state()).whatsapp.human,[sender])
  assert.equal(await event('oi'),'')
  await event('SAIR');assert.equal(await event('menu'),'')
  await event('VOLTAR')
  // Resposta pelo celular pausa o robô, e reação não abre o menu
  db2(d=>d.exec('UPDATE wa_events SET ts=ts-120000')) // libera o limite de 25 mensagens por minuto
  assert.equal(await event('','11111',randomUUID(),token,null,{type:'reaction',text:undefined}),'')
  await echo('11111','edit');assert.match(await event('oi'),/Escolha o serviço/);await event('menu')
  await echo('11111','text','99999');assert.match(await event('oi'),/Escolha o serviço/);await event('menu')
  await echo('11111');assert.equal(await event('oi'),'');assert.equal(await event('1'),'')
  assert.deepEqual((await state()).whatsapp.human,[])
  assert.equal(await event('oi','11111',randomUUID(),token,null,{from:'552799992345'}),'','Pausa no salão sem nono dígito')
  assert.match(await event('menu'),/assistente virtual/)
  await echo('11111','text','12345','552799992345')
  assert.equal(await event('oi'),'','Pausa quando o eco chega sem o nono dígito')
  assert.match(await event('menu'),/assistente virtual/)
  assert.match(await event('oi'),/Escolha o serviço/);await event('menu')
  await echo('11111')
  assert.match(await event('SAIR'),/desligado/)
  assert.match(await event('VOLTAR'),/assistente virtual/)
  await echo('11111');db2(d=>d.exec("UPDATE wa_people SET until_ms=1 WHERE mode='phone'"))
  assert.match(await event('oi'),/Escolha o serviço/);await event('menu')
  // Número central: mesma pausa, e SAIR vale com ou sem o nono dígito
  const central=JSON.parse(process.env.WA_CHANNELS).find(x=>x.slug==='@reuna').id
  assert.match(await event('oi',central),/assistente virtual da Reúna/)
  await echo(central);assert.equal(await event('oi',central),'')
  assert.equal(await event('oi',central,randomUUID(),token,null,{from:'552799992345'}),'','Pausa do celular com DDD sem nono dígito')
  db2(d=>d.exec("UPDATE wa_people SET until_ms=1 WHERE mode='phone'"))
  assert.match(await event('SAIR',central,randomUUID(),token,null,{from:'552799992345'}),/desativados/)
  assert.equal(await event('oi',central),'')
  assert.notEqual(await event('VOLTAR',central),'')
  assert.equal(read.prepare('SELECT count(*) n FROM wa_stop').get().n,0)
  assert.ok(waCalls.filter(c=>c.type==='template').length===2)
 })
 await t.test('Servidor recusa profissional que não faz o serviço',async()=>{
  const slug=orders[1].body.cfg.slug,guest=await post('cliente','register',{slug,name:'Equipe',pass:body.pass,email:'equipe@example.invalid'})
  const {today,cfg}=await post('cliente','state',{},guest.cookie)
  assert.equal(cfg.people[1].role,'Assistente')
  const day=Array.from({length:7},(_,i)=>new Date(Date.parse(today+'T12:00Z')+(i+1)*86400000).toISOString().slice(0,10)).find(d=>cfg.week.includes(new Date(d+'T12:00Z').getUTCDay()))
  const team=(op,svc,staff,extra={})=>post('cliente',op,{day,svc,staff,...extra},guest.cookie)
  assert.equal((await team('slots',1,1)).code,400)
  assert.equal((await team('slots',0,1)).code,200)
  const {options}=await team('slots',1,0)
  assert.equal((await team('book',1,1,{start:options[0]})).code,400)
  assert.equal((await team('book',1,0,{start:options[0]})).code,200)
  // Edição da equipe pela empresa
  const boss=await post('empresa','login',orders[1].body)
  const st=()=>post('empresa','state',{},boss.cookie)
  const seen=c=>JSON.stringify([c.team,c.people||null])
  let now=(await st()).cfg
  const [ana,leo]=now.team.map((name,i)=>({i,name,...now.people[i]}))
  const save=(rows,mark=seen(now),session=boss)=>post('empresa','team',{rows,seen:mark},session.cookie)
  assert.equal((await st()).teamLimit,4)
  assert.equal((await save([ana,leo],seen(now),guest)).ok,undefined)
  assert.equal((await save([ana,leo],'velho')).code,409)
  assert.equal((await save([])).code,400)
  assert.equal((await save([ana,{...leo,name:ana.name}])).code,400)
  assert.equal((await save([{...ana,svcs:[0]},leo])).code,400)
  assert.equal((await save([ana,leo,...['C','D','E'].map(name=>({name,role:'x',svcs:[0]}))])).code,409)
  const blocked=await save([{...leo,svcs:[0,1]}])
  assert.equal(blocked.code,409);assert.match(blocked.error,/ainda tem Exclusivo marcado/)
  assert.deepEqual((await st()).cfg,now)
  assert.equal((await save([{...ana,name:'Ana Lima'},{name:'Rui',role:'Barbeiro',svcs:[1,0]}])).code,200)
  now=(await st()).cfg
  assert.deepEqual(now.team,['Ana Lima',leo.name,'Rui']);assert.equal(now.people[1].off,true)
  assert.deepEqual(staffFor(now,0),[0,2])
  assert.equal((await team('slots',0,1)).code,400)
  assert.equal((await team('slots',0,2)).code,200)
  assert.equal((await post('cliente','state',{},guest.cookie)).cfg.people[1].off,true)
  assert.equal((await save([{...ana,name:'Ana Lima'},{i:2,name:'Rui',role:'Barbeiro',svcs:[0]},leo])).code,200)
  now=(await st()).cfg
  assert.deepEqual(staffFor(now,0),[0,1,2])
  assert.equal((await st()).jobs[0].staff,0)
  // Empresa acima do limite do plano retira alguém e consegue trazer de volta
  db2(d=>{const cfg=JSON.parse(d.prepare('SELECT cfg FROM companies WHERE slug=?').get(slug).cfg);delete cfg.teamMax;d.prepare('UPDATE companies SET cfg=? WHERE slug=?').run(JSON.stringify(cfg),slug);d.prepare('UPDATE pedidos SET plan=0 WHERE company=(SELECT id FROM companies WHERE slug=?)').run(slug)})
  now=(await st()).cfg
  const rows=now.team.map((name,i)=>({i,name,...now.people[i]}))
  assert.equal((await save(rows.slice(0,2))).code,200)
  now=(await st()).cfg
  assert.equal((await st()).teamLimit,3)
  assert.equal((await save(rows)).code,200)
  now=(await st()).cfg
  assert.equal((await save([...rows,{name:'Quarta',role:'x',svcs:[0]}])).code,409)
 })
 await t.test('Restaura cópia isolada com dados, fotos, caixa, pagamentos e chaves, sem sessões',async()=>{
  const copies=snapshots(writer,tmp)
  await copies.save()
  const source=path.join(tmp,'copias',String(copies.status().last)),target=path.join(tmp,'restaurado')
  await restore(source,target)
  await assert.rejects(restore(source,target))
  const restored=new DatabaseSync(path.join(target,'reuna.sqlite'),{readOnly:true})
  try{
   for(const table of ['companies','bookings','pedidos','setup_paid','recurring','caixa','visits','users'])
    assert.deepEqual(restored.prepare('SELECT * FROM '+table+' ORDER BY rowid').all(),read.prepare('SELECT * FROM '+table+' ORDER BY rowid').all())
   assert.equal(restored.prepare('SELECT count(*) n FROM sessions').get().n,0)
   assert.deepEqual(fs.readFileSync(path.join(target,'push-keys.json')),fs.readFileSync(path.join(tmp,'push-keys.json')))
  }finally{restored.close()}
 })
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

 await t.test('Acesso interno gratuito mantém estornos e não volta a bloquear',async()=>{
  await bill({...renewal,order_id:read.prepare('SELECT oid FROM recurring WHERE sid=?').get(thirdId).oid,updated_at:new Date(Date.now()+15000).toISOString(),webhook_event_type:'order_refunded',order_status:'refunded'})
  await notify({...approved,order_id:read.prepare("SELECT order_id FROM setup_paid WHERE result='ativada' AND company=1 ORDER BY rowid DESC LIMIT 1").get().order_id,webhook_event_type:'order_refunded',order_status:'refunded'})
  const token=randomUUID(),admin=read.prepare("SELECT id FROM users WHERE role='admin'").get()
  writer.prepare('INSERT INTO sessions VALUES(?,?,?)').run(createHash('sha256').update(token).digest('hex'),admin.id,Date.now()+60000)
  const manage=(op,data={})=>post('admin',op,data,'reuna_admin='+token)
  const grant={id:1,ref:result.ref,slug:body.cfg.slug,email:body.email}
  assert.equal((await post('empresa','internal',grant,owner.cookie)).code,403)
  assert.equal((await manage('internal',{...grant,id:2})).code,409)
  assert.equal((await manage('internal',grant)).code,200)
  assert.equal((await manage('internal',grant)).code,200)
  const one=(q,...args)=>writer.prepare(q).get(...args)
  const gate=access({db:writer,one,all:(q,...args)=>writer.prepare(q).all(...args),
   run:(q,...args)=>writer.prepare(q).run(...args),tx:f=>f(),latest:id=>one('SELECT * FROM contracts WHERE company=? ORDER BY id DESC LIMIT 1',id),
   recurring:{view:()=>({status:'Em dia'})},subscribe:()=>assert.fail('Bloqueio indevido')})
  gate.sweep(true)
  assert.equal(gate.reason(1),null)
  assert.equal(gate.internal(2),false)
  const me=await state()
  assert.equal(me.billing.internal,true)
  assert.equal(me.billing.price,0)
  assert.equal(me.monthly,undefined)
  assert.equal((await manage('contract',{id:1,status:'Ativa',fee:6990})).code,409)
  const current=(await manage('state')).orders.find(x=>x.company===1)
  assert.equal(current.active,1)
  assert.equal(current.payment,'Implantação reembolsada')
  assert.equal(current.billing.status,'Reembolsada')
  assert.equal(read.prepare('SELECT count(*) n FROM internal_access').get().n,1)
 })
})
