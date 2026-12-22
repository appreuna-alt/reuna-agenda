import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createHash,createHmac,randomUUID} from 'node:crypto'
import {Readable} from 'node:stream'
import {billing} from '../mensalidades.mjs'
import {access} from '../acesso.mjs'
import {payments,setupStatus} from '../pagamentos.mjs'

test('Reativação Solo com dois estornos exige as duas aprovações e não permite repetir o benefício',async t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec(`CREATE TABLE pedidos(company INTEGER PRIMARY KEY,ref TEXT,contact TEXT,plan INTEGER);
 CREATE TABLE companies(id INTEGER PRIMARY KEY,active INTEGER);
 CREATE TABLE contracts(id INTEGER PRIMARY KEY,company INTEGER,status TEXT,fee INTEGER,reason TEXT);
 CREATE TABLE users(id INTEGER,company INTEGER,role TEXT);
 CREATE TABLE sessions(uid INTEGER);
 INSERT INTO companies VALUES(1,1);
 INSERT INTO contracts VALUES(1,1,'Ativa',6990,'');`)
 const one=(q,...a)=>db.prepare(q).get(...a),all=(q,...a)=>db.prepare(q).all(...a),run=(q,...a)=>db.prepare(q).run(...a)
 const ref='x'.repeat(32),email='teste@example.invalid',token=randomUUID()
 run('INSERT INTO pedidos VALUES(1,?,?,0)',ref,email)
 const trial={fingerprint:createHash('sha256').update(ref+'|'+email).digest('hex'),expires:Date.now()+60000,reactivation:true}
 const opts={db,one,all,run,tx:f=>f(),monthly:[69.9],trial,onChange:id=>gate.sync(id),
 latest:id=>one('SELECT * FROM contracts WHERE company=? ORDER BY id DESC LIMIT 1',id),
 subscribe:(...a)=>run('INSERT INTO contracts(company,status,fee,reason) VALUES(?,?,?,?)',...a)}
 const recurring=billing(opts)
 const api=payments({...opts,recurring,token,price:[149],mail:{welcome(){},drain(){}}})
 const gate=access({...opts,recurring})
 const active=()=>one('SELECT active FROM companies WHERE id=1').active
 run("INSERT INTO setup_paid VALUES('previous',1,'Implantação reembolsada',0)")
 run("INSERT INTO recurring VALUES('old',1,'Reembolsada',1,2,559,2,'old-order')")
 gate.sweep(true)
 const send=async (monthly,id,refund=false)=>{
  const data={order_id:id,order_status:refund?'refunded':'paid',webhook_event_type:refund?'order_refunded':'order_approved',
   Customer:{email},TrackingParameters:{sck:ref},Commissions:{charge_amount:monthly?559:745,currency:'BRL'},
   Product:{product_id:monthly?'74c10f00-fd01-11f1-bf84-75c5589e4715':'6d9e1fb0-fd01-11f1-848b-51a5152e16dd'},approved_date:new Date(Date.now()+5000).toISOString()}
  if(monthly)Object.assign(data,{subscription_id:id,Subscription:{id,status:'active',plan:{frequency:'monthly'},customer_access:{access_until:new Date(Date.now()+86400000).toISOString()}}})
  const raw=Buffer.from(JSON.stringify(data)),req=Readable.from([raw])
  req.url=(monthly?'/kiwify/mensalidade':'/kiwify')+'?signature='+createHmac('sha1',token).update(raw).digest('hex')
  await api.handle(req,{writeHead(n){assert.equal(n,200);return this},end(){}})
 }
 assert.equal(active(),0)
 await send(false,'setup')
 assert.equal(active(),0)
 assert.equal(gate.reason(1),'Mensalidade · Reembolsada')
 await send(true,'subscription')
 assert.equal(active(),1)
 assert.equal(recurring.view(1).amount,559)
 // A tentativa adicional chega antes do estorno da venda que ativou a empresa.
 await send(false,'extra')
 assert.equal(one("SELECT result FROM setup_paid WHERE order_id='extra'").result,'Verificar valor')
 assert.equal(setupStatus(one,1),'ativada')
 await send(true,'subscription',true)
 await send(false,'setup',true)
 assert.equal(setupStatus(one,1),'Implantação reembolsada')
 assert.equal(gate.reason(1),setupStatus(one,1))
 assert.equal(active(),0)
 await send(false,'setup',true)
 await send(false,'extra',true)
 assert.equal(one("SELECT result FROM setup_paid WHERE order_id='extra'").result,'Pagamento sem ativação reembolsado')
 await send(false,'setup2')
 assert.equal(setupStatus(one,1),'Implantação reembolsada')
 await send(true,'subscription2')
 assert.equal(active(),0)
 assert.equal(one("SELECT result FROM setup_paid WHERE order_id='setup2'").result,'Verificar valor')
 assert.equal(recurring.view(1).status,'Reembolsada')
})
