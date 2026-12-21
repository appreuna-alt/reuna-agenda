import {time} from './config.mjs'
const plans=['Solo','Equipe','Negócio']
const site='https://reuna-central.onrender.com'
export function envelope(p){
 const ref=p.ref.slice(0,10),plan=plans[p.plan]
 const msg={
 Pedido:ref,Plano:plan,Pagamento:'Verificar na Kiwify antes de ativar',Painel:site+'/admin'}
 const c=JSON.parse(p.original)
 Object.assign(msg,{Empresa:c.name,Responsável:p.owner,Contato:p.contact,WhatsApp:c.whatsapp,Telefone:c.phone,Segmento:c.sector,
 Link:c.slug,Endereço:c.address,Mapa:c.maps,Equipe:c.team.join(', '),Dias:c.week.map(d=>['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][d]).join(', '),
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
 return async message=>{
  const receipt=await client.sendMail({...message,from:{name:'Reúna',address},to:address})
  if(!receipt.accepted?.includes(address))throw Error('Gmail recusou o envio')
 }
}
export function queue(db,send){
 db.exec('CREATE TABLE IF NOT EXISTS briefing_mail(company INTEGER PRIMARY KEY REFERENCES pedidos(company), attempts INTEGER DEFAULT 0, due INTEGER DEFAULT 0, accepted INTEGER)')
 const insert=db.prepare('INSERT INTO briefing_mail(company) VALUES(?)')
 const next=db.prepare('SELECT p.*,m.attempts FROM briefing_mail m JOIN pedidos p ON m.company=p.company WHERE m.accepted IS NULL AND m.due<=? ORDER BY m.due,m.company LIMIT 1')
 let busy=false
 async function drain(){
  if(busy||!send)return
  busy=true
  try{
   for(let n=0;n<5;n++){
    const p=next.get(Date.now())
    if(!p)break
    db.prepare('UPDATE briefing_mail SET attempts=attempts+1,due=? WHERE company=?').run(Date.now()+Math.min(21600000,60000*2**Math.min(p.attempts,9)),p.company)
    try{await send(envelope(p))}
    catch{console.warn('Reúna: aviso pendente. Nova tentativa agendada.');continue}
    db.prepare('UPDATE briefing_mail SET accepted=? WHERE company=?').run(Date.now(),p.company)
   }
  }catch{console.error('Reúna: não foi possível atualizar a fila de e-mails.')}
  finally{busy=false}
 }
 return {add:id=>insert.run(id),drain}
}
