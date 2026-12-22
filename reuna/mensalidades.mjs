import {createHash} from 'node:crypto'
const product='74c10f00-fd01-11f1-bf84-75c5589e4715'
const types={
 order_approved:'Em dia',compra_aprovada:'Em dia',subscription_renewed:'Em dia',
 subscription_late:'Em atraso',subscription_canceled:'Cancelada',
 order_refunded:'Reembolsada',compra_reembolsada:'Reembolsada',chargeback:'Contestada',order_chargeback:'Contestada'
}
const valid=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(x)
function stamp(s,local=false){
 if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(s))return null
 const t=Date.parse(s.replace(' ','T')+(/(Z|[+-]\d\d:?\d\d)$/i.test(s)?'':local?'-03:00':'Z'))
 return Number.isFinite(t)?t:null
}
export function billing({db,one,all,run,tx,monthly,trial,onChange=()=>{},now=Date.now}){
 db.exec(`CREATE TABLE IF NOT EXISTS recurring(
 sid TEXT PRIMARY KEY,company INTEGER NOT NULL REFERENCES pedidos(company),status TEXT NOT NULL,
 paid INTEGER,until_ms INTEGER,amount INTEGER,changed INTEGER NOT NULL,oid TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS billing_company ON recurring(company);
 CREATE TABLE IF NOT EXISTS recurring_events(
 key TEXT PRIMARY KEY,company INTEGER,oid TEXT,kind TEXT,result TEXT,at INTEGER,review INTEGER);
 CREATE INDEX IF NOT EXISTS billing_review ON recurring_events(review,at);`)
 const current=id=>one('SELECT * FROM recurring WHERE company=? ORDER BY rowid DESC LIMIT 1',id)
 function view(id){
  const x=current(id)
  if(!x)return {status:'Sem assinatura'}
  const status=x.status==='Em dia'&&x.until_ms<=now()?'A confirmar':x.status
  return {status,lastPaid:x.paid,until:x.until_ms,amount:x.amount}
 }
 function accept(e){
  if(e?.Product?.product_id!==product)return
  const kind=e.webhook_event_type
  if(!Object.hasOwn(types,kind))return
  const sub=e.Subscription||{},sid=e.subscription_id||sub.id,oid=e.order_id
  const ref=e.TrackingParameters?.sck,amount=e.Commissions?.charge_amount
  const changed=stamp(e.updated_at,true)||stamp(e.approved_date,true)||stamp(e.created_at,true)
  const end=stamp(sub.customer_access?.access_until)||stamp(sub.next_payment)
  const key=createHash('sha256').update(JSON.stringify([sid,oid,kind,changed,end,e.order_status])).digest('hex')
  tx(()=>{
   if(one('SELECT 1 FROM recurring_events WHERE key=?',key))return
   const prior=valid(sid)&&one('SELECT * FROM recurring WHERE sid=?',sid)
   const p=prior?one('SELECT * FROM pedidos WHERE company=?',prior.company):valid(ref)&&one('SELECT * FROM pedidos WHERE ref=?',ref)
   const record=(result,review=1)=>run('INSERT INTO recurring_events VALUES(?,?,?,?,?,?,?)',key,p?.company??null,valid(oid)?oid:null,kind,result,now(),review)
   if(!valid(sid)||!valid(oid)||sub.id&&sub.id!==sid||!p||ref&&ref!==p.ref)return record('Conferir vínculo')
   const email=typeof e.Customer?.email==='string'?e.Customer.email.trim().toLowerCase():''
   if((!prior||email)&&email!==p.contact)return record('E-mail divergente')
   if(!prior&&!one("SELECT 1 FROM setup_paid WHERE company=? AND result IN ('ativada','Implantação reembolsada','Implantação contestada')",p.company))return record('Conferir implantação')
   if(sub.plan?.frequency&&sub.plan.frequency!=='monthly')return record('Conferir frequência')
   const prev=current(p.company)
   let status=types[kind]
   if(prior&&prev.sid!==sid)return record('Assinatura anterior',0)
   if(!prior&&prev&&(!['Cancelada','Reembolsada','Contestada'].includes(prev.status)||status!=='Em dia'||!changed||changed<=prev.changed))return record('Conferir outra assinatura')
   const t=changed||now()
   if(status==='Em dia'){
    if(e.order_status!=='paid'||sub.status&&sub.status!=='active'||sub.customer_access?.has_access===false||!end)return record('Conferir período pago')
    // A segunda notificação da mesma cobrança não constitui uma renovação.
    if(prior?.oid===oid && prior.amount===559 && amount===559 && prior.paid)return record('Cobrança já registrada',0)
    const firstDiscount=amount===559 && p.plan===0 && !prior &&
     (trial?.reactivation ? prev?.status==='Reembolsada' && prev.amount===559 &&
      one('SELECT count(*) n FROM recurring WHERE company=?',p.company).n===1 : !prev) &&
     ['order_approved','compra_aprovada'].includes(kind) && e.Commissions.currency==='BRL' &&
     now()<trial?.expires &&
     (!Array.isArray(sub.charges?.completed)||sub.charges.completed.length<=1) &&
     createHash('sha256').update(ref+'|'+p.contact).digest('hex')===trial.fingerprint
    if((!firstDiscount&&amount!==Math.round(monthly[p.plan]*100))||e.Commissions?.currency&&e.Commissions.currency!=='BRL')return record('Conferir valor')
   }
   if(e.order_status==='refunded')status='Reembolsada'
   if(status==='Reembolsada'&&['pending_refund','refund_requested'].includes(e.order_status))return record('Estorno pendente',0)
   if(status==='Em dia'&&end<=now())return record('Período encerrado',0)
   if(status==='Em dia'&&one("SELECT 1 FROM recurring_events WHERE company=? AND oid=? AND result='Em dia'",p.company,oid))return record('Pagamento já processado',0)
   if(prior){
    const recovered=status==='Em dia'&&kind==='subscription_renewed'&&sub.status==='active'&&
     oid!==prior.oid&&changed>prior.changed&&end>prior.until_ms
    if(!recovered&&(['Reembolsada','Contestada'].includes(prior.status)||prior.status==='Cancelada'&&['Em dia','Em atraso'].includes(status)))return record('Assinatura encerrada',0)
    if(prior.oid===oid&&prior.paid&&status==='Em dia'&&prior.status==='Em dia')return record('Cobrança já registrada',0)
    if(status==='Em atraso'&&prior.status==='Em dia'&&prior.oid===oid)return record('Cobrança paga',0)
    if((['Em dia','Em atraso'].includes(status)&&changed&&t<prior.changed)||(status==='Em dia'&&prior.until_ms&&end<=prior.until_ms)||(status==='Cancelada'&&prior.oid!==oid&&changed&&t<prior.changed))return record('Evento anterior',0)
    if(['Reembolsada','Contestada'].includes(status)&&oid!==prior.oid)return record('Conferir estorno anterior')
   }
   const paid=status==='Em dia'
   // O atraso ou cancelamento não concede dias adicionais nem encurta o período pago.
   const until=paid?end:['Reembolsada','Contestada'].includes(status)?now():
    prior?.until_ms??stamp(sub.customer_access?.access_until)??now()
   run(`INSERT INTO recurring VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(sid) DO UPDATE SET
    status=excluded.status,paid=excluded.paid,until_ms=excluded.until_ms,amount=excluded.amount,changed=excluded.changed,oid=excluded.oid`,
    sid,p.company,status,paid?stamp(e.approved_date,true)||t:prior?.paid??null,
    until,
    paid?amount:prior?.amount??null,t,oid)
   record(status,0)
   onChange(p.company)
  })
 }
 const alerts=()=>all('SELECT company,oid,result,at FROM recurring_events WHERE review=1 ORDER BY at DESC LIMIT 30')
 return {accept,view,alerts}
}
