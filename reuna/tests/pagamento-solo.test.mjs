import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createHash,createHmac,randomUUID} from 'node:crypto'
import {Readable} from 'node:stream'
import {payments} from '../pagamentos.mjs'

test('Desconto Solo é exclusivo, expira e não duplica o acesso', async()=>{
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE pedidos(company INTEGER PRIMARY KEY,contact TEXT,plan INTEGER,ref TEXT);CREATE TABLE companies(id INTEGER PRIMARY KEY, active INTEGER)')
 const ref='a'.repeat(32), other='b'.repeat(32), email='teste@example.org'
 const one=(sql,...args)=>db.prepare(sql).get(...args),run=(sql,...args)=>db.prepare(sql).run(...args)
 for(const [i,key] of [[1,ref],[2,other]]){
  run('INSERT INTO pedidos VALUES(?,?,0,?)',i,email,key)
  run('INSERT INTO companies VALUES(?,0)',i)
 }
 const token=randomUUID(),sent=[]
 const config={db,one,run,tx:f=>f(),latest:()=>({status:'Pausada',reason:'Em análise'}),subscribe:()=>{},price:[149,299],monthly:[69.9,129.9],token,mail:{welcome:i=>sent.push(i),drain(){}}}
 const fingerprint=createHash('sha256').update(ref+'|'+email).digest('hex')
 const handler=expires=>payments({...config,trial:{fingerprint,expires}})
 const live=handler(Date.now()+60000)
 async function pay({api=live,key=ref,contact=email,amount=745,currency='BRL',id=randomUUID()}={}){
  const raw=Buffer.from(JSON.stringify({order_id:id,webhook_event_type:'order_approved',order_status:'paid',Product:{product_id:'6d9e1fb0-fd01-11f1-848b-51a5152e16dd'},Customer:{email:contact},TrackingParameters:{sck:key},Commissions:{charge_amount:amount,currency}}))
  const req=Readable.from([raw])
  req.url='/kiwify?signature='+createHmac('sha1',token).update(raw).digest('hex')
  await api.handle(req,{writeHead(code){assert.equal(code,200);return this},end(){}})
  return one('SELECT result FROM setup_paid WHERE order_id=?',id).result
 }
 for(const args of [{api:handler(1)},{api:payments(config)},{key:other},{amount:744},{currency:'USD'}])assert.equal(await pay(args),'Verificar valor')
 assert.equal(await pay({contact:'outro@example.org'}),'E-mail divergente')
 run('UPDATE pedidos SET plan=1 WHERE company=1')
 assert.equal(await pay(),'Verificar valor')
 run('UPDATE pedidos SET plan=0 WHERE company=1')
 assert.deepEqual(sent,[])
 const id=randomUUID()
 assert.equal(await pay({id}),'ativada')
 await pay({id})
 await pay()
 assert.deepEqual(sent,[1])
 assert.equal(await pay({key:other,amount:14900}),'ativada')
 assert.deepEqual(sent,[1,2])
 db.close()
})
