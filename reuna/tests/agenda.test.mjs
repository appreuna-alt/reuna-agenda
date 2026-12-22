import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createHash,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import {examples} from '../config.mjs'

test('Dono marca, encaixa, muda, bloqueia e cadastra cliente sem abrir brecha para outra empresa',async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'reuna-agenda-')),listen=http.Server.prototype.listen
 let server
 http.Server.prototype.listen=function(...a){server=this;return listen.apply(this,a)}
 Object.assign(process.env,{PORT:'0',REUNA_DATA:tmp,REUNA_INITIAL_HASH:'a'.repeat(32)+'$'+'b'.repeat(128)})
 for(const k of ['RENDER','RENDER_EXTERNAL_HOSTNAME','REUNA_GMAIL_APP_PASSWORD'])delete process.env[k]
 await import('../servidor.mjs')
 if(!server.listening)await once(server,'listening')
 const db=new DatabaseSync(tmp+'/reuna.sqlite')
 t.after(()=>{db.close();server.close();http.Server.prototype.listen=listen;fs.rmSync(tmp,{recursive:true,force:true})})
 const add=(q,...v)=>Number(db.prepare(q).run(...v).lastInsertRowid)
 const base=examples.find(c=>c.team.length>2)
 const cfg={...base,week:[0,1,2,3,4,5,6],open:540,end:1080,team:['Ana','Leo'],services:[{title:'Corte',price:60,minutes:60,repeat:30},{title:'Barba',price:40,minutes:30,repeat:15}],people:[{role:'Cabelo',svcs:[0,1]},{role:'Barba',svcs:[1]}]}
 const session=(uid)=>{const s=randomUUID();add('INSERT INTO sessions VALUES(?,?,?)',createHash('sha256').update(s).digest('hex'),uid,Date.now()+9e6);return s}
 const make=slug=>{
  const id=add('INSERT INTO companies(slug,cfg) VALUES(?,?)',slug,JSON.stringify({...cfg,slug}))
  add("INSERT INTO contracts(company,day,status,fee,reason) VALUES(?,'2026-01-01','Ativa',12990,'')",id)
  const user=(role,name)=>add('INSERT INTO users(company,role,name,email,hash) VALUES(?,?,?,?,?)',id,role,name,randomUUID()+'@example.invalid','x$y')
  const owner=user('empresa',slug),maria=user('cliente','Maria')
  return {id,maria,owner:session(owner),client:session(maria)}
 }
 const a=make('casa-a'),b=make('casa-b')
 const call=(role,token,op,body={})=>new Promise((ok,no)=>{
  const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/'+role+'/'+op,method:'POST',headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0','content-type':'application/json',cookie:'reuna_'+role+'='+token}},r=>{let s='';r.on('data',x=>s+=x);r.on('end',()=>ok({status:r.statusCode,...JSON.parse(s)}))})
  req.on('error',no);req.end(JSON.stringify(body))
 })
 const own=(op,body)=>call('empresa',a.owner,op,body)
 const day=(n=>{const d=new Date(Date.now()+n*864e5);return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(d)})(3)
 const mark=x=>own('schedule',{svc:0,staff:0,day,start:600,minutes:60,client:a.maria,...x})
 const free=async(svc=1,staff=0)=>(await call('cliente',a.client,'slots',{svc,staff,day})).options

 const first=await mark({minutes:90,note:'Prefere tesoura'})
 assert.equal(first.status,200,first.error)
 assert.equal(db.prepare('SELECT cents FROM prices WHERE booking=?').get(first.id).cents,6000)
 assert.equal((await free()).includes(675),false,'A duração maior ocupa a agenda da cliente')
 assert.equal((await free()).includes(690),true)

 // Cliente novo, com celular único na empresa e sem login.
 const novo={client:null,name:'João',phone:'(27) 99999-0001'}
 const hit=await mark({...novo,start:630})
 assert.equal(hit.status,409);assert.match(hit.error,/Maria está com Ana das 10:00 às 11:30.*Encaixe/)
 assert.equal(db.prepare("SELECT count(*) n FROM users WHERE name='João'").get().n,0,'Falha ao marcar não deixa cadastro pela metade')
 const fit=await mark({...novo,start:630,fit:true})
 assert.equal(fit.status,200,fit.error)
 assert.match((await own('client',{name:'Outro',phone:'5527999990001'})).error,/cadastro de João/)
 assert.equal((await own('client',{name:'Outro',phone:'123'})).status,400)
 assert.equal((await own('client',{name:' '})).status,400)
 const joao=db.prepare("SELECT * FROM users WHERE name='João'").get()
 assert.equal((await call('cliente','x','login',{slug:'casa-a',email:joao.email,pass:'qualquer-senha-123'})).status,401)

 // Regras da agenda.
 assert.match((await mark({start:900})).error,/já tem Corte/)
 assert.equal((await mark({client:joao.id,svc:0,staff:1})).status,400,'Leo não corta')
 const late={client:joao.id,svc:1,staff:1,start:1070,minutes:30}
 assert.match((await mark(late)).error,/Fora do expediente/)
 assert.equal((await mark({...late,fit:true})).status,200)
 assert.equal((await mark({...late,start:1430,fit:true})).status,400,'Não passa da meia-noite')
 assert.equal((await mark({day:'2020-01-01'})).status,400)
 for(const minutes of [0,-30,1.5,'60'])assert.equal((await mark({minutes})).status,400)
 const same={open:540,end:1080,week:cfg.week,policy:cfg.policy,club:false}
 assert.equal((await own('settings',same)).status,200,'Encaixe fora do expediente não trava a configuração')

 // Bloqueio some da agenda da cliente e volta ao liberar.
 assert.match((await own('block',{day,staff:0,start:600,end:660})).error,/Maria tem horário/)
 const block=await own('block',{day,staff:null,start:780,end:840,note:'Almoço'})
 assert.equal(block.status,200,block.error)
 for(const staff of [0,1])assert.equal((await free(1,staff)).includes(780),false)
 assert.equal((await call('cliente',a.client,'book',{svc:1,staff:1,day,start:780})).status,409)
 assert.match((await mark({id:first.id,start:780})).error,/bloqueado/)
 assert.equal((await call('empresa',b.owner,'unblock',{id:block.id})).status,404)
 assert.equal((await own('unblock',{id:block.id})).status,200)
 assert.equal((await free()).includes(780),true)

 // Mudança pelo dono e, depois, pela cliente, que mantém a duração combinada.
 assert.equal((await mark({id:first.id,start:720,minutes:90,note:'Prefere tesoura'})).status,200)
 assert.equal((await call('cliente',a.client,'book',{id:first.id,svc:0,staff:0,day,start:840})).status,200)
 const moved=db.prepare('SELECT start,end FROM bookings WHERE id=?').get(first.id)
 assert.deepEqual([moved.start,moved.end],[840,930])

 // Isolamento entre empresas e observação só para o dono.
 assert.equal((await call('empresa',b.owner,'schedule',{id:first.id,staff:0,day,start:600,minutes:60})).status,404)
 assert.equal((await call('empresa',b.owner,'schedule',{svc:0,staff:0,day,start:600,minutes:60,client:a.maria})).status,400)
 assert.equal((await call('cliente',a.client,'schedule',{svc:1,staff:0,day,start:600,minutes:30,client:a.maria})).status,403)
 assert.equal((await call('cliente',a.client,'block',{day,staff:null,start:0,end:1440})).status,403)
 const mine=await own('state')
 assert.equal(mine.extras[first.id].note,'Prefere tesoura');assert.equal(mine.extras[fit.id].fit,1)
 assert.doesNotMatch(JSON.stringify(await call('cliente',a.client,'state')),/tesoura/)
 assert.doesNotMatch(JSON.stringify(await call('empresa',b.owner,'state')),/João|tesoura/)
})
