import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import push from 'web-push'
import fs from 'node:fs'
import os from 'node:os'
import {gestao} from '../gestao.mjs'
test('Avisos separados, horário, reinício, teste individual e desativação',async t=>{
 const db=new DatabaseSync(':memory:'),dir=fs.mkdtempSync(os.tmpdir()+'/reuna-push-')
 const sent=[],old=push.sendNotification
 push.sendNotification=async(d,b)=>sent.push([d.endpoint,JSON.parse(b)])
 t.after(()=>{push.sendNotification=old;db.close();fs.rmSync(dir,{recursive:true})})
 db.exec(`CREATE TABLE companies(id INTEGER PRIMARY KEY,cfg TEXT,active INTEGER,slug TEXT);
 CREATE TABLE users(id INTEGER,role TEXT,name TEXT,company INTEGER);
 INSERT INTO companies VALUES(1,'{"name":"Luz"}',1,'luz');
 INSERT INTO users VALUES(1,'empresa','Dona',1),(2,'cliente','Ana',1);`)
 const one=(q,...a)=>db.prepare(q).get(...a),all=(q,...a)=>db.prepare(q).all(...a),run=(q,...a)=>db.prepare(q).run(...a)
 let min=410,day='2026-12-22',enabled=true
 const opts={db,dir,one,all,run,check:assert.ok,today:()=>day,clock:()=>min,plus:()=> '2026-11-22',inbox:()=>enabled?[{day,tag:'retorno-1'}]:[]}
 const g=gestao(opts)
 run("INSERT INTO morning VALUES(1,?,'Hoje · 2 atendimentos, caixa')",day)
 const sub=i=>({endpoint:'https://fcm.googleapis.com/test'+i,enable:true,keys:{auth:'a'.repeat(22),p256dh:'b'.repeat(87)}})
 for(const i of [1,2])g.change(1,i,{},'device',sub(i))
 await g.morning();assert.equal(sent.length,0)
 min=420;await g.morning();assert.equal(sent.length,1);assert.equal(sent[0][1].url,'/empresa')
 min=540;await g.morning();assert.equal(sent[1][1].url,'/cliente?empresa=luz&avisos=1')
 await gestao(opts).morning();assert.equal(sent.length,2)
 await assert.rejects(g.testDevice(1,1,sub(2).endpoint))
 await g.testDevice(1,2,sub(2).endpoint);assert.equal(sent.length,3)
 g.change(1,1,{},'device',{...sub(1),enable:false})
 day='2026-12-23';enabled=false;run("INSERT INTO morning VALUES(1,?,'Hoje')",day)
 await g.morning();assert.equal(sent.length,3)
 g.change(1,2,{},'device',{...sub(2),enable:false})
 enabled=true;await g.morning();assert.equal(sent.length,3)
 min=0
})
