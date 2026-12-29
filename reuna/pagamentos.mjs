import {createHash,createHmac,timingSafeEqual} from 'node:crypto'
const product='6d9e1fb0-fd01-11f1-848b-51a5152e16dd'
// A ordem de ativação é a de inserção. Estornos atualizam a venda original.
// Uma tentativa adicional nunca substitui a venda que concedeu acesso.
export function effectiveSetup(one,company){
 return one(`SELECT result FROM setup_paid WHERE company=?
  AND result IN ('ativada','Implantação reembolsada','Implantação contestada')
  ORDER BY rowid DESC LIMIT 1`,company)?.result
}
export function setupStatus(one,company){
 return effectiveSetup(one,company)??one('SELECT result FROM setup_paid WHERE company=? ORDER BY rowid DESC LIMIT 1',company)?.result
}
export function payments({db,one,run,tx,latest,subscribe,price,monthly,token,mail,trial,recurring,awaitingFirst=()=>false,onChange=()=>{}}){
 db.exec(`CREATE TABLE IF NOT EXISTS setup_paid(
 order_id TEXT PRIMARY KEY, company INTEGER REFERENCES pedidos(company), result TEXT NOT NULL, at INTEGER NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS one_activation ON setup_paid(company) WHERE result='ativada';`)
 let received=null
 const configured=typeof token==='string'&&token.trim().length>=16
 function accept(e){
  const id=e?.order_id
  if(e?.Product?.product_id===product&&typeof id==='string'&&id.length<=120){
   const refund=['order_refunded','compra_reembolsada'].includes(e.webhook_event_type)&&e.order_status==='refunded'
   const disputed=['chargeback','order_chargeback'].includes(e.webhook_event_type)
   if(refund||disputed)return tx(()=>{
    const previous=one('SELECT company,result FROM setup_paid WHERE order_id=?',id)
    if(!previous){
     // Um estorno recebido antes da aprovação impede ativação pelo evento atrasado.
     run('INSERT INTO setup_paid VALUES(?,NULL,?,?)',id,'Estorno anterior à aprovação',Date.now())
     return
    }
    if(previous.result!=='ativada'){
     if(refund&&['Verificar valor','Conferir pagamento adicional','E-mail divergente','Sem referência'].includes(previous.result))
      run("UPDATE setup_paid SET result='Pagamento sem ativação reembolsado' WHERE order_id=?",id)
     return
    }
    run('UPDATE setup_paid SET result=? WHERE order_id=?',refund?'Implantação reembolsada':'Implantação contestada',id)
    onChange(previous.company)
   })
  }
  if(e?.webhook_event_type!=='order_approved'||e.order_status!=='paid'||e.Product?.product_id!==product||e.Subscription||e.subscription_id)return
  if(typeof id!=='string'||!id.trim()||id.length>120)return
  tx(()=>{
   if(one('SELECT 1 FROM setup_paid WHERE order_id=?',id))return
   const ref=e.TrackingParameters?.sck
   const p=typeof ref==='string'&&ref.length===32?one('SELECT company,contact,plan FROM pedidos WHERE ref=?',ref):null
   const amount=e.Commissions?.charge_amount
   let result='Sem referência'
   if(p){
    const current=latest(p.company)
    const discounted=amount===745 && p.plan===0 && e.Commissions.currency==='BRL' &&
     Date.now()<trial?.expires &&
     (!trial.reactivation || (current?.reason==='Implantação reembolsada' &&
       one("SELECT count(*) n FROM setup_paid WHERE company=? AND result='Implantação reembolsada'",p.company).n===1)) &&
     createHash('sha256').update(ref+'|'+p.contact).digest('hex')===trial.fingerprint &&
     !one("SELECT 1 FROM setup_paid WHERE company=? AND result='ativada'",p.company)
    if(e.Customer?.email?.trim?.().toLowerCase()!==p.contact)result='E-mail divergente'
    else if(!Number.isSafeInteger(amount)||(!discounted&&amount!==price[p.plan]*100)||e.Commissions?.currency&&e.Commissions.currency!=='BRL')result='Verificar valor'
    else if(current?.status!=='Pausada'||!['Em análise','Implantação após teste','Implantação reembolsada','Implantação contestada'].includes(current.reason)||one('SELECT active FROM companies WHERE id=?',p.company).active)result='Conferir pagamento adicional'
    else {
     if(!awaitingFirst(p.company)){
      run('UPDATE companies SET active=1 WHERE id=?',p.company)
      subscribe(p.company,'Ativa',Math.round(monthly[p.plan]*100),'Implantação aprovada na Kiwify')
     }
     mail.welcome(p.company)
     result='ativada'
    }
   }
   run('INSERT INTO setup_paid VALUES(?,?,?,?)',id,p?.company??null,result,Date.now())
   if(result==='ativada')onChange(p.company,true)
  })
  setImmediate(mail.drain)
 }
 async function handle(req,res){
  if(!configured)return res.writeHead(503).end()
  const value=new URL(req.url,'https://localhost').searchParams.get('signature')
  if(!/^[0-9a-f]{40}$/.test(value||''))return res.writeHead(401).end()
  let size=0,parts=[]
  for await(const part of req){size+=part.length;if(size>256000)return res.writeHead(413).end();parts.push(part)}
  const raw=Buffer.concat(parts)
  if(!timingSafeEqual(createHmac('sha1',token).update(raw).digest(),Buffer.from(value,'hex')))return res.writeHead(401).end()
  let event
  try{event=JSON.parse(raw.toString())}catch{return res.writeHead(400).end()}
  try{if(new URL(req.url,"https://localhost").pathname==="/kiwify/mensalidade"&&recurring)recurring.accept(event);else accept(event);received=new Date().toISOString()}catch{return res.writeHead(503).end()}
  res.writeHead(200).end()
 }
 return {configured,handle,last:()=>received}
}
