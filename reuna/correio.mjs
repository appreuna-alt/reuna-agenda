import {time,crew} from './config.mjs'
const plans=['Solo','Equipe','Negócio']
const site='https://reuna-central.onrender.com'
export function envelope(p){
 const ref=p.ref.slice(0,10),plan=plans[p.plan]
 const msg={
 Pedido:ref,Plano:plan,Pagamento:'Consulte a situação atual no painel da Reúna',Painel:site+'/admin'}
 const c=JSON.parse(p.original)
 Object.assign(msg,{Empresa:c.name,Responsável:p.owner,Contato:p.contact,WhatsApp:c.whatsapp,Telefone:c.phone,Segmento:c.sector,
 Link:c.slug,Endereço:c.address,Mapa:c.maps,Equipe:crew(c).join(' • '),Dias:c.week.map(d=>['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][d]).join(', '),
 Horários:time(c.open)+' – '+time(c.end),Fidelidade:c.club?'Sim':'Não',Remarcação:c.policy,Cor:c.color,Identidade:c.identity,Referências:c.references,
 Observações:c.notes,Arquivos:(c.logo?'Logo e ':'')+c.photos.length+' foto(s) disponíveis no painel'})
 c.services.forEach((s,i)=>{msg['Serviço '+(i+1)]=s.title+' · '+s.price.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+' · '+s.minutes+' min · '+(s.repeat?'retorno em '+s.repeat+' dias':'sem retorno programado')})
 return {
  subject:'Reúna · Briefing '+ref+' · '+plan,
  text:Object.entries(msg).filter(([,v])=>v).map(([k,v])=>k+' — '+String(v).replace(/[\r\n]+/g,' ')).join('\n'),
  attachments:[{filename:'briefing-'+ref+'.json',content:JSON.stringify({pedido:ref,plano:plan,responsavel:p.owner,email:p.contact,agenda:c},null,2),contentType:'application/json'}]
 }
}
const address='appreuna@gmail.com'
export function gmail(env,create){
 const pass=env.REUNA_GMAIL_APP_PASSWORD?.replace(/\s/g,'')
 if(!/^[a-z0-9]{16}$/i.test(pass||''))return null
 const client=create({host:'smtp.gmail.com',port:465,secure:true,auth:{user:address,pass},
  connectionTimeout:8000,greetingTimeout:8000,socketTimeout:30000,disableFileAccess:true,disableUrlAccess:true})
 const send=async message=>{
  const to=message.to||address
  const receipt=await client.sendMail({...message,from:{name:'Reúna',address},to})
  if(!receipt.accepted?.includes(to))throw Error('Gmail recusou o envio')
 }
 send.verify=()=>client.verify()
 return send
}
export function queue(db,send){
 db.exec('CREATE TABLE IF NOT EXISTS briefing_mail(company INTEGER PRIMARY KEY REFERENCES pedidos(company), attempts INTEGER DEFAULT 0, due INTEGER DEFAULT 0, accepted INTEGER)')
 const insert=db.prepare('INSERT INTO briefing_mail(company) VALUES(?)')
 db.exec('CREATE TABLE IF NOT EXISTS welcome_mail(company INTEGER PRIMARY KEY REFERENCES pedidos(company), attempts INTEGER DEFAULT 0, due INTEGER DEFAULT 0, accepted INTEGER)')
 const welcome=id=>db.prepare('INSERT OR IGNORE INTO welcome_mail(company) VALUES(?)').run(id)
 const jobs=['welcome_mail','briefing_mail'].map(table=>({
  table,
  next:db.prepare('SELECT p.*,m.attempts FROM '+table+' m JOIN pedidos p ON m.company=p.company WHERE m.accepted IS NULL AND m.due<=? ORDER BY m.due,m.company LIMIT 1'),
  claim:db.prepare('UPDATE '+table+' SET attempts=attempts+1,due=? WHERE company=?'),
  done:db.prepare('UPDATE '+table+' SET accepted=? WHERE company=?')
 }))
 let busy=false,status=send?'Aguardando validação':'Credencial ausente'
 async function validate(){
  if(!send?.verify)return
  try{await send.verify();status='Conectado'}catch{status='Falha na conexão ou autenticação'}
 }
 async function drain(){
  if(busy||!send)return
  busy=true
  try{
   for(let n=0;n<5;n++){
    let job,p
    for(job of jobs){p=job.next.get(Date.now());if(p)break}
    if(!p)break
    job.claim.run(Date.now()+Math.min(21600000,60000*2**Math.min(p.attempts,9)),p.company)
    try{
     if(job.table==='briefing_mail')await send(envelope(p))
     else {
      const company=db.prepare('SELECT active,slug FROM companies WHERE id=?').get(p.company)
      const first=!company?.active&&db.prepare("SELECT 1 FROM auto_hold WHERE company=? AND reason='Primeira mensalidade'").get(p.company)
      if(!company?.active&&!first){job.claim.run(Date.now()+3600000,p.company);continue}
      await send({to:p.contact,subject:'Reúna · Implantação confirmada · Acesse o painel',text:[
       'Recebemos o pagamento da implantação do plano '+plans[p.plan]+'.',
       'Entre com o e-mail e a senha que cadastrou no briefing.',
       'Painel da empresa → '+site+'/empresa',
       'Confira serviços, equipe, valores e horários antes de compartilhar.',
       'Link para suas clientes → '+site+'/cliente?empresa='+encodeURIComponent(company.slug),
       first?'Para abrir a agenda, assine a mensalidade no painel. Se já assinou, não pague de novo.':'Confira sua assinatura no painel.',
       'Em caso de dúvida, responda a este e-mail. Pedido '+p.ref.slice(0,10)
      ].join('\n\n')})
     }
    }catch{status='Envio pendente · nova tentativa agendada';continue}
    job.done.run(Date.now(),p.company);status='Conectado'
   }
  }catch{console.error('Reúna: não foi possível atualizar a fila de e-mails.')}
  finally{busy=false}
 }
 return {add:id=>insert.run(id),welcome,drain,validate,status:()=>status}
}
