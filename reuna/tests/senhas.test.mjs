import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {once} from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import http from 'node:http'
import nodemailer from 'nodemailer'
import {examples} from '../config.mjs'

test('Recuperação por e-mail isolada por empresa, com prazo e uso único',async t=>{
 const tmp=fs.mkdtempSync(os.tmpdir()+'/reuna-reset-'),listen=http.Server.prototype.listen,old=nodemailer.createTransport
 const mail=[]
 let server
 nodemailer.createTransport=()=>({sendMail:async m=>{mail.push(m);return {accepted:[m.to]}}})
 http.Server.prototype.listen=function(...a){server=this;return listen.apply(this,a)}
 Object.assign(process.env,{PORT:'0',REUNA_DATA:tmp,REUNA_INITIAL_HASH:'a'.repeat(32)+'$'+'b'.repeat(128),REUNA_GMAIL_APP_PASSWORD:'testtesttesttest'})
 delete process.env.RENDER;delete process.env.RENDER_EXTERNAL_HOSTNAME
 await import('../servidor.mjs')
 if(!server.listening)await once(server,'listening')
 const db=new DatabaseSync(tmp+'/reuna.sqlite')
 t.after(()=>{db.close();server.close();http.Server.prototype.listen=listen;nodemailer.createTransport=old;fs.rmSync(tmp,{recursive:true,force:true})})
 const post=(op,body,role='cliente',cookie='')=>new Promise((ok,no)=>{
  const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:'/api/'+role+'/'+op,method:'POST',headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0','content-type':'application/json',cookie}},r=>{let s='';r.on('data',x=>s+=x);r.on('end',()=>ok({code:r.statusCode,cookie:r.headers['set-cookie']?.[0].split(';')[0],...JSON.parse(s)}))})
  req.on('error',no);req.end(JSON.stringify(body))
 })
 const data={name:'Teste',email:'teste@example.invalid',slug:'sala',pass:'original'}
 for(const slug of ['sala','outra'])db.prepare('INSERT INTO companies(slug,cfg,active) VALUES(?,?,1)').run(slug,JSON.stringify({...examples[0],slug}))
 const user=await post('register',data)
 assert.ok(user.cookie)
 const missing=await post('forgot',{...data,slug:'outra'})
 assert.equal(mail.length,0)
 assert.deepEqual(await post('forgot',data),missing)
 await post('forgot',data)
 assert.equal(mail.length,1)
 assert.equal(mail[0].to,data.email)
 assert.match(mail[0].text,/cliente\?empresa=sala#redefinir=/)
 assert.match(mail[0].html,/Área do cliente/)
 assert.match(mail[0].html,/15 minutos/)
 assert.ok(mail[0].html.includes('cid:'+mail[0].attachments[0].cid))
 assert.ok(mail[0].attachments[0].content.length>100)
 const link=mail[0].text.split('\n').find(x=>x.startsWith('http'))
 assert.equal(mail[0].html.split('href="'+link+'"').length,3)
 const key=mail[0].text.match(/redefinir=(\S+)/)[1],change={tenant:'sala',key,pass:'alterada'}
 assert.notEqual(db.prepare('SELECT token FROM password_links').get().token,key)
 assert.equal((await post('reset',change,'empresa')).code,400)
 assert.equal((await post('reset',{...change,tenant:'outra'})).code,400)
 assert.equal((await post('reset',{...change,pass:'curta'})).code,400)
 assert.deepEqual((await Promise.all([post('reset',change),post('reset',change)])).map(x=>x.code).sort(),[200,400])
 assert.equal((await post('state',{},'cliente',user.cookie)).code,401)
 assert.equal((await post('login',{...data,pass:change.pass})).code,200)
 await post('forgot',data)
 db.exec('UPDATE password_links SET expires=0')
 assert.equal((await post('reset',{...change,key:mail[1].text.match(/redefinir=(\S+)/)[1]})).code,400)
})
