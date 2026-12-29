import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createHash,createHmac,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import {examples} from '../config.mjs'
import {whatsapp} from '../whatsapp.mjs'

const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const wait=ms=>new Promise(r=>setTimeout(r,ms))

test('Briefing monta o layout e chama a pessoa; cada empresa conecta o próprio número',async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'reuna-conexao-')),secret=randomUUID(),listen=http.Server.prototype.listen,oldFetch=global.fetch
 let server
 http.Server.prototype.listen=function(...a){server=this;return listen.apply(this,a)}
 const env={PORT:'0',REUNA_DATA:tmp,REUNA_INITIAL_HASH:'a'.repeat(32)+'$'+'b'.repeat(128),WA_APP_SECRET:secret,WA_VERIFY_TOKEN:randomUUID(),WA_VERSION:'v25.0',WA_TEMPLATE_BRIEFING:'reuna_briefing_v1',WA_APP_ID:'123456',WA_CONFIG_ID:'654321',
  WA_CHANNELS:JSON.stringify([{slug:'@reuna',phone:'5527999990009',id:'99999',tokenEnv:'WA_TOKEN_TEST',waba:'12345'}]),WA_TOKEN_TEST:'central',OPENAI_API_KEY:'teste',REUNA_WA_MODEL:'modelo'}
 Object.assign(process.env,env);for(const k of ['RENDER','RENDER_EXTERNAL_HOSTNAME','REUNA_SITE_MODEL','REUNA_GMAIL_APP_PASSWORD','WA_TEMPLATE_TEXT'])delete process.env[k]
 const sent=[],graph=[];let numbers=[],intent={acao:'menu'}
 global.fetch=async(url,o={})=>{
  const u=new URL(url),bearer=o.headers?.Authorization
  if(u.pathname.endsWith('/responses'))return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(intent)}]}]})
  graph.push([o.method,u.pathname,bearer])
  if(u.pathname.endsWith('/access_token'))return u.searchParams.get('code')==='codigo-valido'&&u.searchParams.get('client_secret')===secret?Response.json({access_token:'chave-da-empresa',expires_in:5184000}):Response.json({},{status:400})
  if(u.pathname.endsWith('/phone_numbers'))return Response.json({data:numbers})
  if(u.pathname.endsWith('/subscribed_apps'))return Response.json({success:true})
  sent.push({...JSON.parse(o.body),bearer,path:u.pathname});return Response.json({messages:[{id:'wamid.'+sent.length}]})
 }
 await import('../servidor.mjs')
 if(!server.listening)await once(server,'listening')
 const db=new DatabaseSync(path.join(tmp,'reuna.sqlite'))
 t.after(()=>{db.close();server.close();http.Server.prototype.listen=listen;global.fetch=oldFetch;fs.rmSync(tmp,{recursive:true,force:true})})
 const ask=(method,url,{cookie='',body,headers={},ip='10.0.0.1'}={})=>new Promise((ok,no)=>{
  const q=http.request({hostname:'127.0.0.1',port:server.address().port,path:url,method,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0','content-type':'application/json','x-forwarded-for':ip,cookie,...headers}},r=>{let s='';r.on('data',x=>s+=x);r.on('end',()=>ok({status:r.statusCode,headers:r.headers,text:s,json:()=>JSON.parse(s)}))})
  q.on('error',no);q.end(body)
 })
 let n=0
 const brief=async(slug,whatsappNumber,waConsent=true)=>{
  const cfg={...examples[0],slug,name:'Casa '+slug,team:['Ana'],whatsapp:whatsappNumber,address:'Rua Um, 10, Centro, Vitória - ES',logo:pixel,photos:[{src:pixel,svc:0,caption:'@capa'}],notes:'observação interna'}
  const r=await ask('POST','/api/empresa/pedido',{ip:'10.0.1.'+ ++n,body:JSON.stringify({cfg,owner:'Lia Teste',email:slug+'@example.com',pass:'somente-teste-123',plan:0,consent:true,waConsent})})
  assert.equal(r.status,200,r.text);await wait(60);return r.json()
 }

 const a=await brief('casa-a','27999991001')
 assert.match(a.preview,/^\/previa\/[a-f0-9]{36}$/)
 const cid=db.prepare("SELECT id FROM companies WHERE slug='casa-a'").get().id
 assert.equal(db.prepare('SELECT source FROM sites WHERE company=?').get(cid).source,'regras')
 const draft=await ask('GET',a.preview)
 assert.equal(draft.status,200);assert.match(draft.text,/Casa casa-a/);assert.match(draft.text,/15 dias grátis/);assert.match(draft.headers['x-robots-tag'],/noindex/)
 assert.doesNotMatch(draft.text,/observação interna|href="\/cliente|src="\/e\//)
 assert.equal((await ask('GET',a.preview+'/foto/0')).headers['content-type'],'image/png');assert.equal((await ask('GET',a.preview+'/foto/5')).status,404)
 assert.equal((await ask('GET','/previa/'+'0'.repeat(36))).status,404);assert.equal((await ask('GET','/e/casa-a')).status,302,'Durante o teste, o link abre a agenda enquanto o site é rascunho')

 assert.equal(sent.length,1);assert.equal(sent[0].to,'5527999991001');assert.equal(sent[0].template.name,'reuna_briefing_v1')
 assert.deepEqual(sent[0].template.components[0].parameters.slice(1).map(x=>x.text),['Lia','Casa casa-a'])
 assert.equal('/previa/'+sent[0].template.components[1].parameters[0].text,a.preview)
 await brief('casa-b','27999991001');assert.equal(sent.length,1,'Um aviso por número ao dia')
 await brief('casa-c','27999991003',false);assert.equal(sent.length,1,'Sem autorização não envia')

 const hook=async(field,value,waba='12345')=>{
  const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{id:waba,changes:[{field,value}]}]})
  assert.equal((await ask('POST','/whatsapp',{body:raw,headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',secret).update(raw).digest('hex')}})).status,200);await wait(60)
 }
 const say=async(text,id,from,waba)=>{const before=sent.length;await hook('messages',{metadata:{phone_number_id:id},messages:[{from,id:randomUUID(),timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:text}}]},waba);return sent[before]}
 assert.match((await say('oi','99999','552799991003')).text.body,/e-mail do briefing/,'Sem autorização, resposta genérica')
 db.prepare("DELETE FROM wa_brief WHERE company<>?").run(cid)
 assert.match((await say('oi','99999','552799991001')).text.body,/pedido de Casa casa-a[\s\S]*1 Ver a prévia/)
 assert.ok((await say('1','99999','552799991001')).text.body.includes(a.preview))
 assert.ok((await say('2','99999','552799991001')).text.body.includes('15 dias grátis'))
 assert.doesNotMatch((await say('1','99999','5511988887777')).text.body,/previa|Casa/)

 // Conexão pela empresa
 db.prepare('UPDATE companies SET active=1').run()
 for(const id of [cid,db.prepare("SELECT id FROM companies WHERE slug='casa-b'").get().id])db.prepare("INSERT INTO contracts(company,day,status,fee,reason) VALUES(?,'2026-01-01','Ativa',6990,'')").run(id)
 const session=(slug)=>{const s=randomUUID(),u=db.prepare("SELECT u.id FROM users u JOIN companies c ON c.id=u.company WHERE c.slug=? AND role='empresa'").get(slug).id;db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(createHash('sha256').update(s).digest('hex'),u,Date.now()+9e6);return 'reuna_empresa='+s}
 const own=session('casa-a'),other=session('casa-b')
 const call=async(cookie,op,b={})=>{const r=await ask('POST','/api/empresa/'+op,{cookie,ip:'10.0.2.'+ ++n,body:JSON.stringify(b)});return {status:r.status,...r.json()}}
 const conf=await call(own,'waconfig');assert.equal(conf.ready,true);assert.equal(conf.app,'123456');assert.doesNotMatch(JSON.stringify(conf),new RegExp(secret))
 assert.notEqual((await call('','waconnect',{code:'codigo-valido',waba:'77777'})).status,200)
 numbers=[{id:'55510',display_phone_number:'+55 27 3333-1001',is_on_biz_app:false}]
 assert.equal((await call(own,'waconnect',{code:'codigo-valido',waba:'77777'})).status,409,'Número fora do WhatsApp Business do celular')
 numbers[0].is_on_biz_app=true
 assert.equal((await call(own,'waconnect',{code:'codigo-errado',waba:'77777'})).status,409)
 assert.equal((await call(own,'waconnect',{code:'codigo-valido',waba:'77777',number:'55590'})).status,409,'Número informado precisa existir na conta')
 const linked=await call(own,'waconnect',{code:'codigo-valido',waba:'77777'});assert.equal(linked.phone,'552733331001',linked.error)
 assert.ok(!graph.some(g=>g[1].endsWith('/register')),'Nunca registra o número de novo')
 assert.equal((await call(other,'waconnect',{code:'codigo-valido',waba:'77777'})).status,409,'Número de outra empresa')
 const stored=db.prepare('SELECT * FROM wa_channels').get();assert.doesNotMatch(JSON.stringify(stored),/chave-da-empresa/)
 const panel=(await call(own,'state')).whatsapp;assert.equal(panel.phone,'552733331001');assert.equal(panel.own,true)

 // IA simulada adianta serviço, profissional e dia; a vaga vem da agenda
 const {week,services}=examples[0],day=Array.from({length:8},(_,i)=>new Date(Date.now()+(i+2)*864e5).toISOString().slice(0,10)).find(d=>week.includes(new Date(d+'T12:00Z').getUTCDay()))
 intent={acao:'agendar',servico:0,profissional:0,dia:day}
 const reply=await say('quero marcar com a Ana','55510','5527988887777','77777')
 assert.equal(reply.bearer,'Bearer chave-da-empresa');assert.match(reply.text.body,/Vagas em .* com Ana/)
 const hour=reply.text.body.match(/\d\d:\d\d/)[0];assert.match((await say(hour,'55510','5527988887777','77777')).text.body,new RegExp('AGENDAR '+services[0].title.slice(0,5)))
 await say('menu','55510','5527988887777','77777')
 intent={acao:'agendar',servico:99,profissional:-1,dia:'2020-01-01'};assert.match((await say('quero marcar','55510','5527988887777','77777')).text.body,/Escolha o serviço/)
 await say('menu','55510','5527988887777','77777')
 intent={acao:'horarios'};assert.match((await say('abrem sábado?','55510','5527988887777','77777')).text.body,/Atendemos/)

 // Reinício do servidor recupera a conexão cifrada
 const deps={db,one:(q,...v)=>db.prepare(q).get(...v),all:(q,...v)=>db.prepare(q).all(...v)}
 assert.equal(whatsapp(deps,env).summary(cid).phone,'552733331001')

 await hook('account_update',{event:'PARTNER_REMOVED',waba_info:{waba_id:'77777'}},'77777')
 assert.equal((await call(own,'state')).whatsapp.phone,'');assert.equal(await say('oi','55510','5527988887777','77777'),undefined)
 assert.equal((await call(own,'waconnect',{code:'codigo-valido',waba:'77777'})).status,200)
 assert.equal((await call(other,'wadisconnect')).status,409)
 assert.equal((await call(own,'wadisconnect')).status,200);assert.equal(db.prepare('SELECT count(*) n FROM wa_channels').get().n,0)
 assert.deepEqual(graph.at(-1),['DELETE','/v25.0/77777/subscribed_apps','Bearer chave-da-empresa'])
 const link=await ask('GET','/conectar');assert.match(link.headers['content-security-policy'],/connect\.facebook\.net/);assert.doesNotMatch((await ask('GET','/empresa')).headers['content-security-policy'],/facebook/)
})
