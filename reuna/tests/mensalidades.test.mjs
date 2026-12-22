import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID,createHmac,createHash} from 'node:crypto'
import {Readable} from 'node:stream'
import {billing} from '../mensalidades.mjs'
import {payments} from '../pagamentos.mjs'
function fixture(trial){
 const db=new DatabaseSync(':memory:')
 db.exec("CREATE TABLE pedidos(company INTEGER PRIMARY KEY,ref TEXT,contact TEXT,plan INTEGER);INSERT INTO pedidos VALUES(1,'ref1','a@example.org',0),(2,'ref2','b@example.org',1)")
 const one=(q,...a)=>db.prepare(q).get(...a),all=(q,...a)=>db.prepare(q).all(...a),run=(q,...a)=>db.prepare(q).run(...a)
 let time=Date.parse('2026-01-01T12:00Z')
 const options={trial,db,one,all,run,tx:f=>f(),monthly:[69.9,129.9,249.9],now:()=>time}
 const recurring=billing(options),token=randomUUID(),api=payments({...options,token,recurring})
 run("INSERT INTO setup_paid VALUES('setup',1,'ativada',0)")
 const send=async(data,bad=false)=>{
  const raw=Buffer.from(JSON.stringify(data)),req=Readable.from([raw])
  req.url='/kiwify/mensalidade?signature='+createHmac('sha1',bad?'wrong':token).update(raw).digest('hex')
  await api.handle(req,{writeHead(code){assert.equal(code,bad?401:200);return this},end(){}})
 }
 const sub={id:'s1',status:'active',plan:{frequency:'monthly'},customer_access:{has_access:true,access_until:'2026-02-01T12:00:00Z'}}
 const event={webhook_event_type:'order_approved',Product:{product_id:'74c10f00-fd01-11f1-bf84-75c5589e4715'},order_id:'ord1',order_status:'paid',subscription_id:'s1',Subscription:sub,Commissions:{currency:'BRL',charge_amount:6990},Customer:{email:'a@example.org'},TrackingParameters:{sck:'ref1'},approved_date:'2026-01-01 09:00'}
 return {send,event,sub,recurring,advance:t=>time=Date.parse(t),view:()=>recurring.view(1).status}
}
test('Primeira mensalidade, atraso, recuperação, cancelamento e reenvios fora de ordem',async()=>{
 const {send,event,sub,recurring,view,advance}=fixture()
 await send(event,true);assert.equal(view(),'Sem assinatura')
 await send(event);await send(event)
 assert.equal(view(),'Em dia');assert.equal(recurring.view(2).status,'Sem assinatura')
 const late={...event,TrackingParameters:null,webhook_event_type:'subscription_late',order_id:'ord2',order_status:'refused',updated_at:'2026-02-01 10:00',Subscription:{...sub,status:'waiting_payment'}}
 advance('2026-02-01T13:00Z');assert.equal(view(),'A confirmar')
 await send(late);assert.equal(view(),'Em atraso')
 const renewal={...event,TrackingParameters:null,webhook_event_type:'subscription_renewed',order_id:'ord3',approved_date:'2026-02-02 10:00',Subscription:{...sub,customer_access:{access_until:'2026-03-02T13:00Z'}}}
 await send(renewal);await send({...renewal,webhook_event_type:'order_approved'})
 await send({...late,order_id:'older'});assert.equal(view(),'Em dia')
 await send({...renewal,webhook_event_type:'subscription_canceled',Subscription:{...renewal.Subscription,status:'canceled'}})
 await send({...renewal,order_id:'delayed'})
 assert.equal(view(),'Cancelada');assert.equal(recurring.view(1).until,Date.parse('2026-03-02T13:00Z'))
})
test('Rejeita referência, valor, e-mail, frequência, produto ou implantação incompatíveis',async()=>{
 const {send,event,view,sub,recurring}=fixture()
 for(const patch of [{TrackingParameters:null},{Commissions:{charge_amount:745}},{Customer:{email:'b@example.org'}},{Subscription:{...sub,plan:{frequency:'weekly'}}},{Product:{}},{TrackingParameters:{sck:'ref2'},Customer:{email:'b@example.org'}}]){
  await send({...event,...patch,order_id:randomUUID()});assert.equal(view(),'Sem assinatura')
 }
 assert.equal(recurring.view(2).status,'Sem assinatura');assert.equal(recurring.alerts().length,5)
})
test('Reembolso e contestação não são mensalidade paga nem alteram outra conta',async()=>{
 for(const [type,status] of [['order_refunded','Reembolsada'],['chargeback','Contestada']]){
  const {send,event,view,recurring}=fixture()
  await send(event)
  await send({...event,webhook_event_type:type,order_status:type==='chargeback'?'chargeback':'refunded'})
  assert.equal(view(),status)
  assert.equal(recurring.view(2).status,'Sem assinatura')
 }
})
test('Solo de teste aceita R$ 5,59 uma vez, sem descontar renovações',async()=>{
 const trial={fingerprint:createHash('sha256').update('ref1|a@example.org').digest('hex'),expires:Date.parse('2026-01-02T12:00Z')}
 const promo={Commissions:{currency:'BRL',charge_amount:559}}
 for(const bad of [undefined,{...trial,expires:1},{...trial,fingerprint:'outro'}]){
  const {send,event,view}=fixture(bad)
  await send({...event,...promo});assert.equal(view(),'Sem assinatura')
 }
 const {send,event,sub,recurring,view}=fixture(trial)
 await send({...event,...promo,webhook_event_type:'subscription_renewed',order_id:'renew'})
 assert.equal(view(),'Sem assinatura')
 await send({...event,...promo});assert.equal(recurring.view(1).amount,559)
 await send({...event,...promo,webhook_event_type:'subscription_renewed'})
 const renewal={...event,approved_date:'2026-02-01 09:00',Subscription:{...sub,customer_access:{access_until:'2026-03-01T12:00:00Z'}}}
 await send({...renewal,...promo,order_id:'discount-again'})
 assert.equal(recurring.view(1).until,Date.parse('2026-02-01T12:00Z'))
 await send({...renewal,order_id:'full'})
 assert.equal(recurring.view(1).amount,6990)
})
