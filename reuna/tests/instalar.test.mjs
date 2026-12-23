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
import {matrix} from '../qr.mjs'

test('QR cresce com o texto e recusa o que não cabe',()=>{
 assert.equal(matrix('oi').length,21);assert.equal(matrix('x'.repeat(106)).length,41)
 assert.throws(()=>matrix('x'.repeat(107)))
})
test('Cada empresa tem página, manifesto e ícone próprios para instalar',async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'reuna-app-')),listen=http.Server.prototype.listen
 let server
 http.Server.prototype.listen=function(...a){server=this;return listen.apply(this,a)}
 Object.assign(process.env,{PORT:'0',REUNA_DATA:tmp,REUNA_INITIAL_HASH:'a'.repeat(32)+'$'+'b'.repeat(128)})
 for(const k of ['RENDER','RENDER_EXTERNAL_HOSTNAME','REUNA_GMAIL_APP_PASSWORD'])delete process.env[k]
 await import('../servidor.mjs')
 if(!server.listening)await once(server,'listening')
 const db=new DatabaseSync(tmp+'/reuna.sqlite')
 t.after(()=>{db.close();server.close();http.Server.prototype.listen=listen;fs.rmSync(tmp,{recursive:true,force:true})})
 const add=(q,...v)=>Number(db.prepare(q).run(...v).lastInsertRowid)
 const make=(slug,name)=>{
  const id=add('INSERT INTO companies(slug,cfg) VALUES(?,?)',slug,JSON.stringify({...examples[0],name,slug,photos:[]}))
  add("INSERT INTO contracts(company,day,status,fee,reason) VALUES(?,'2026-01-01','Ativa',12990,'')",id)
  const session=role=>{const u=add('INSERT INTO users(company,role,name,email,hash) VALUES(?,?,?,?,?)',id,role,slug,randomUUID()+'@example.invalid','x$y'),s=randomUUID();add('INSERT INTO sessions VALUES(?,?,?)',createHash('sha256').update(s).digest('hex'),u,Date.now()+9e6);return s}
  return {id,owner:session('empresa'),client:session('cliente')}
 }
 const a=make('sol','Sol <b>& Cia'),b=make('lua','Lua')
 const ask=(method,url,cookie='',body)=>new Promise((ok,no)=>{
  const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:url,method,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0','content-type':'application/json',cookie}},r=>{const s=[];r.on('data',x=>s.push(x));r.on('end',()=>ok({status:r.statusCode,headers:r.headers,raw:Buffer.concat(s),text:Buffer.concat(s).toString()}))})
  req.on('error',no);req.end(body&&JSON.stringify(body))
 })
 const icon=(role,token,body)=>ask('POST','/api/'+role+'/appicon','reuna_'+role+'='+token,body)
 const page=await ask('GET','/app/sol/instalar')
 assert.equal(page.status,200);assert.match(page.text,/Sol &lt;b&gt;&amp; Cia/);assert.doesNotMatch(page.text,/Sol <b>/)
 assert.equal((await ask('GET','/app/sol')).headers.location,'/app/sol/')
 assert.match((await ask('GET','/app/sol/')).text,/app\.js/)
 for(const p of ['/app/nada/instalar','/app/nada/','/app/sol/outra'])assert.equal((await ask('GET',p)).status,404,p)
 const [m,n]=await Promise.all(['sol','lua'].map(async s=>JSON.parse((await ask('GET','/cliente.webmanifest?empresa='+s)).text)))
 assert.equal(m.start_url,'/app/sol/');assert.equal(m.scope,'/app/sol/');assert.notEqual(m.id,n.id);assert.equal(n.name,'Lua')
 assert.match((await ask('GET','/app/sol/qr.svg')).text,/^<svg/)
 const standard=(await ask('GET','/app/sol/icone.png')).raw
 const good=fs.readFileSync(new URL('../publico/Icone-512.png',import.meta.url)),mine=Buffer.concat([good,Buffer.from('sol')]),key='0123456789abcdef',url=x=>'data:image/png;base64,'+x.toString('base64')
 assert.deepEqual(standard,good)
 assert.equal((await icon('empresa',a.owner,{key,png:url(mine)})).status,200)
 assert.deepEqual((await ask('GET','/app/sol/icone.png')).raw,mine)
 assert.deepEqual((await ask('GET','/app/lua/icone.png')).raw,good,'O ícone de uma empresa não aparece em outra')
 assert.equal(JSON.parse((await ask('POST','/api/empresa/state','reuna_empresa='+a.owner,{})).text).appIcon,key)
 for(const body of [{key,png:'data:image/svg+xml;base64,AAAA'},{key:'x',png:url(good)},{key,png:url(fs.readFileSync(new URL('../publico/Icone-192.png',import.meta.url)))}])assert.notEqual((await icon('empresa',b.owner,body)).status,200)
 assert.notEqual((await icon('cliente',b.client,{key,png:url(good)})).status,200)
 db.prepare('UPDATE companies SET active=0 WHERE id=?').run(a.id)
 assert.equal((await ask('GET','/app/sol/instalar')).status,404)
})
