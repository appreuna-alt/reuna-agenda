import {createCipheriv,createDecipheriv,createHmac,hkdfSync,randomBytes,timingSafeEqual} from 'node:crypto'
import {interpret,talk} from './conversa.mjs'

const hour=3600000
const digits=s=>/^\d{5,25}$/.test(s||'')
const stop=/^(sair|stop|parar|descadastrar)$/i
// A Meta pode informar celulares do Brasil sem o nono dígito.
export const mobile=p=>/^55\d\d[6-9]\d{7}$/.test(p)?p.slice(0,4)+'9'+p.slice(4):p
export function brazil(value){
 const d=String(value||'').replace(/\D/g,'')
 const n=d.length<=11?'55'+d:d
 return /^55[1-9]\d[2-9]\d{7,8}$/.test(n)?n:''
}
export function whatsapp(deps,env=process.env,request=fetch){
 const {db,one,all,run,tx,check,digest,clock,recurring}=deps
 db.exec(`CREATE TABLE IF NOT EXISTS wa_welcome(company INTEGER PRIMARY KEY REFERENCES pedidos(company),phone TEXT,consent_at INTEGER,stage TEXT DEFAULT 'aguardando',mid TEXT,updated INTEGER);
CREATE TABLE IF NOT EXISTS wa_brief(company INTEGER PRIMARY KEY REFERENCES pedidos(company),phone TEXT,token TEXT,stage TEXT,mid TEXT,updated INTEGER);
 CREATE TABLE IF NOT EXISTS wa_channels(company INTEGER PRIMARY KEY REFERENCES companies,id TEXT UNIQUE NOT NULL,waba TEXT NOT NULL,phone TEXT UNIQUE NOT NULL,secret TEXT NOT NULL,expires INTEGER,at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS wa_stop(phone TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS wa_links(uid INTEGER PRIMARY KEY,company INTEGER,hash TEXT UNIQUE,expires INTEGER);
 CREATE TABLE IF NOT EXISTS wa_people(company INTEGER,sender TEXT,uid INTEGER,state TEXT,until_ms INTEGER,mode TEXT,PRIMARY KEY(company,sender),UNIQUE(company,uid));
 CREATE TABLE IF NOT EXISTS wa_events(id TEXT PRIMARY KEY,channel TEXT,company INTEGER,sender TEXT,name TEXT,body TEXT,ts INTEGER,stage TEXT,reply TEXT,mid TEXT);
 CREATE INDEX IF NOT EXISTS wa_queue ON wa_events(stage,ts);
 CREATE INDEX IF NOT EXISTS wa_contact ON wa_events(company,sender,ts);`)
 const channels=new Map(),bySlug=new Map()
 let central
 const ready=env.WA_APP_SECRET?.length>=16&&env.WA_VERIFY_TOKEN?.length>=24&&/^v\d+\.\d+$/.test(env.WA_VERSION||'')
 try{
  for(const c of JSON.parse(env.WA_CHANNELS||'[]')){
   if([...channels.values()].some(x=>x.phone===c.phone)||!digits(c.id)||!digits(c.waba)||typeof c.id!=='string'||typeof c.waba!=='string'||!c.slug||!env[c.tokenEnv]||!/^WA_TOKEN_[A-Z0-9_]+$/.test(c.tokenEnv)||channels.has(c.id)||bySlug.has(c.slug)||!/^\d{8,15}$/.test(c.phone))throw Error()
   channels.set(c.id,c);bySlug.set(c.slug,c)
  }
  central=bySlug.get('@reuna')
 }catch{channels.clear();bySlug.clear();console.error('Confira WA_CHANNELS')}
 // Números conectados pela própria empresa. A chave de acesso fica cifrada no banco e nas cópias.
 const key=()=>Buffer.from(hkdfSync('sha256',env.WA_APP_SECRET,'','reuna-canais-whatsapp',32))
 function seal(text){
  const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv),body=Buffer.concat([c.update(text,'utf8'),c.final()])
  return Buffer.concat([iv,c.getAuthTag(),body]).toString('base64')
 }
 function unseal(text){
  const b=Buffer.from(text,'base64'),d=createDecipheriv('aes-256-gcm',key(),b.subarray(0,12))
  d.setAuthTag(b.subarray(12,28))
  return d.update(b.subarray(28),undefined,'utf8')+d.final('utf8')
 }
 const token=ch=>ch.tokenEnv?env[ch.tokenEnv]:unseal(ch.secret)
 const attach=ch=>{channels.set(ch.id,ch);bySlug.set(ch.slug,ch)}
 const detach=ch=>{channels.delete(ch.id);bySlug.delete(ch.slug)}
 if(ready)for(const r of all('SELECT w.*,c.slug FROM wa_channels w JOIN companies c ON c.id=w.company'))if(!channels.has(r.id)&&!bySlug.has(r.slug))attach({...r})
 const channel=slug=>ready&&bySlug.get(slug)
 const canSignup=!!(ready&&digits(env.WA_APP_ID)&&digits(env.WA_CONFIG_ID))
 const briefing=!!(ready&&central&&env.WA_TEMPLATE_BRIEFING)
 const summary=cid=>{
  const slug=one('SELECT slug FROM companies WHERE id=?',cid)?.slug
  const ch=channel(slug)
  return {owner:one('SELECT owner FROM pedidos WHERE company=?',cid)?.owner?.split(/\s+/)[0]||'',phone:ch?.phone||'',ai:!!(ch&&env.OPENAI_API_KEY&&env.REUNA_WA_MODEL),welcome:one('SELECT stage FROM wa_welcome WHERE company=?',cid)?.stage||'sem autorização',
   brief:one('SELECT stage FROM wa_brief WHERE company=?',cid)?.stage||'sem autorização',connect:canSignup,own:!!ch?.secret,expires:ch?.expires||null,
   central:!!(ready&&central&&env.WA_TEMPLATE_TEXT),human:all("SELECT sender FROM wa_people WHERE company=? AND mode='human'",cid).map(r=>r.sender),
   errors:one("SELECT count(*) n FROM wa_events WHERE company=? AND stage IN ('falha','incerto','failed')",cid).n}
 }
 function link(cid,uid){
  const {phone}=summary(cid);check(phone,'WhatsApp indisponível.',409)
  const code=randomBytes(16).toString('hex')
  run('INSERT OR REPLACE INTO wa_links VALUES(?,?,?,?)',uid,cid,digest(code),Date.now()+600000)
  return {url:'https://wa.me/'+phone+'?text=Vincular%20'+code}
 }
 function consent(cid,number,preview=''){
  const phone=brazil(number);check(phone,'Confira o WhatsApp com DDD para receber a ativação.',400)
  run('INSERT INTO wa_welcome(company,phone,consent_at) VALUES(?,?,?)',cid,phone,Date.now())
  // O formulário é aberto: um aviso por número ao dia e um teto diário evitam uso para incomodar terceiros.
  const now=Date.now(),day=all("SELECT phone FROM wa_brief WHERE updated>? AND stage NOT IN ('desconectado','suprimido')",now-24*hour)
  const stage=!briefing||!preview?'desconectado':day.length>=50||day.some(r=>mobile(r.phone)===mobile(phone))?'suprimido':'fila'
  run('INSERT INTO wa_brief VALUES(?,?,?,?,NULL,?)',cid,phone,preview,stage,now)
 }
 function activate(cid){
  if(one('SELECT active FROM companies WHERE id=?',cid)?.active&&recurring.view(cid).status==='Em dia')
   run("UPDATE wa_welcome SET stage=?,updated=? WHERE company=? AND stage='aguardando'",ready&&central&&env.WA_TEMPLATE_TEXT?'fila':'desconectado',Date.now(),cid)
 }
 async function graph(ch,path,body){
  const media=body instanceof FormData
  const response=await request('https://graph.facebook.com/'+env.WA_VERSION+'/'+ch.id+'/'+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+token(ch),...media?{}:{'Content-Type':'application/json'}},body:media?body:JSON.stringify(body)})
  if(!response.ok)throw Object.assign(Error('Meta'),{confirmed:true})
  return response.json()
 }
 async function send(ch,to,content){
  const body=await graph(ch,'messages',{messaging_product:'whatsapp',recipient_type:'individual',to,...content})
  const id=body.messages?.[0]?.id
  if(!id)throw Error('Sem recibo')
  return id
 }
 const stopped=phone=>!!one('SELECT 1 FROM wa_stop WHERE phone IN (?,?)',phone,mobile(phone))
 const greeting=()=>{const h=clock();return h<720?'Bom dia':h<1080?'Boa tarde':'Boa noite'}
 const texts=list=>list.map(v=>({type:'text',text:v.replace(/\s+/g,' ')}))
 // Primeira mensagem da assistente, logo depois do briefing e só com autorização.
 async function introduce(w){
  if(!run("UPDATE wa_brief SET stage='incerto' WHERE company=? AND stage='fila'",w.company).changes)return
  if(stopped(w.phone)||Date.now()-w.updated>24*hour){run("UPDATE wa_brief SET stage='suprimido' WHERE company=?",w.company);return}
  try{
   const mid=await send(central,w.phone,{type:'template',template:{name:env.WA_TEMPLATE_BRIEFING,language:{code:'pt_BR'},components:[
    {type:'body',parameters:texts([greeting(),w.owner.trim().split(/\s+/)[0],w.name])},
    {type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:w.token}]}]}})
   run("UPDATE wa_brief SET stage='aceito',mid=? WHERE company=?",mid,w.company)
  }catch(e){if(e.confirmed)run("UPDATE wa_brief SET stage='falha' WHERE company=?",w.company)}
 }
 // Assistente da Reúna: responde só sobre o pedido ligado ao número que enviou a mensagem.
 function advise(from,text){
  const full=mobile(from),short=/^55\d\d9[6-9]\d{7}$/.test(full)?full.slice(0,4)+full.slice(5):full
  const order=one('SELECT company FROM wa_brief WHERE phone IN (?,?) ORDER BY company DESC LIMIT 1',full,short)
  const team='Para falar com a equipe, use Suporte no painel ou escreva para appreuna@gmail.com.'
  if(!order)return 'Sou a assistente virtual da Reúna. Acesse https://reuna-central.onrender.com/empresa com o e-mail do briefing. '+team+' Digite SAIR para parar.'
  const g=deps.guide(order.company),q=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),back='\nDigite MENU para ver as opções.'
  if(q==='1'||/previa|site|layout/.test(q))return (g.preview?'Prévia do site de '+g.name+':\n'+g.preview+'\nSó quem tem este link vê. Depois da ativação, você ajusta e publica em Meu site.':'A prévia está em Meu site, dentro do painel.')+back
  if(q==='2'||/pag|pix|cartao|boleto/.test(q))return (g.trial?'Você tem 15 dias grátis. Para continuar depois, pague a implantação uma vez e a mensalidade do plano no painel.':g.active?'Sua agenda está ativa. Veja a mensalidade no painel.':g.checkout?'Pagamento da implantação, pela Kiwify:\n'+g.checkout:'Seu pagamento está em conferência. O aviso de ativação chega por e-mail.')+back
  if(q==='3'||/painel|entrar|senha|acess/.test(q))return 'Entre com o e-mail e a senha criados no briefing:\nhttps://reuna-central.onrender.com/empresa'+(g.active?'':'\nA agenda abre depois da confirmação do pagamento.')+back
  if(q==='4'||/equipe|pessoa|humano|atendente|suporte|ajuda/.test(q))return team+back
  return 'Sou a assistente virtual da Reúna e acompanho o pedido de '+g.name+'. Como posso ajudar?\n1 Ver a prévia do site\n2 Pagamento\n3 Entrar no painel\n4 Falar com a equipe\n\nDigite SAIR para parar.'
 }
 async function meta(path,secret,method='GET'){
  const response=await request('https://graph.facebook.com/'+env.WA_VERSION+'/'+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:secret?{Authorization:'Bearer '+secret}:{}})
  if(!response.ok)throw Error('Meta')
  return response.json()
 }
 const slugOf=cid=>one('SELECT slug FROM companies WHERE id=? AND active=1',cid)?.slug
 const signup=cid=>{const s=summary(cid);return {ready:canSignup,app:canSignup?env.WA_APP_ID:'',config:canSignup?env.WA_CONFIG_ID:'',version:env.WA_VERSION||'',phone:s.phone,own:s.own,expires:s.expires}}
 async function connect(cid,b){
  check(canSignup,'A conexão pelo celular ainda não foi liberada pela Meta para a Reúna.',409)
  check(typeof b.code==='string'&&b.code.length>9&&b.code.length<3000&&digits(b.waba)&&(!b.number||digits(b.number)),'A Meta não concluiu a conexão. Tente de novo.',400)
  const slug=slugOf(cid)
  check(slug,'Ative a empresa antes de conectar.',409)
  check(!bySlug.has(slug),'Esta empresa já tem um número conectado.',409)
  let secret,expires=null,n
  try{
   const t=await meta('oauth/access_token?'+new URLSearchParams({client_id:env.WA_APP_ID,client_secret:env.WA_APP_SECRET,code:b.code}))
   secret=t.access_token
   if(!secret)throw Error('Meta')
   if(t.expires_in>0)expires=Date.now()+t.expires_in*1000
   // A lista vem da Meta com a chave da empresa: o número informado pelo navegador nunca basta.
   const list=(await meta(b.waba+'/phone_numbers?fields=id,display_phone_number,is_on_biz_app',secret)).data||[],able=list.filter(x=>x.is_on_biz_app===true)
   n=b.number?able.find(x=>x.id===b.number):able.length===1?able[0]:null
  }catch{check(false,'A Meta não confirmou a conexão. Tente de novo em alguns minutos.',409)}
  // Só aceita número que continua no celular. O registro comum tiraria o WhatsApp do aparelho.
  check(n,'Não encontrei um número ativo no WhatsApp Business do celular. Confira o aplicativo e tente de novo.',409)
  const phone=String(n.display_phone_number||'').replace(/\D/g,''),ch={company:cid,id:String(n.id),waba:b.waba,phone,slug,expires}
  check(/^\d{8,15}$/.test(phone)&&digits(ch.id),'A Meta não informou o número. Tente de novo.',409)
  const free=()=>check(!bySlug.has(slug)&&!channels.has(ch.id)&&![...channels.values()].some(x=>mobile(x.phone)===mobile(phone)),'Este número já está conectado a uma empresa.',409)
  free()
  try{if(!(await meta(b.waba+'/subscribed_apps',secret,'POST')).success)throw Error('Meta')}catch{check(false,'A Meta não liberou o recebimento de mensagens. Tente de novo.',409)}
  ch.secret=seal(secret)
  tx(()=>{check(slugOf(cid)===slug,'Ative a empresa antes de conectar.',409);free();run('INSERT INTO wa_channels VALUES(?,?,?,?,?,?,?)',cid,ch.id,ch.waba,phone,ch.secret,expires,Date.now())})
  attach(ch)
  return {phone}
 }
 function forget(ch){
  run('DELETE FROM wa_channels WHERE company=?',ch.company)
  run("UPDATE wa_events SET stage='encerrado',body=NULL,name=NULL,reply=NULL WHERE channel=? AND stage IN ('nova','resposta')",ch.id)
  detach(ch)
 }
 async function disconnect(cid){
  const ch=[...channels.values()].find(x=>x.company===cid&&x.secret)
  check(ch,'Nenhum número conectado por aqui.',409)
  const alone=![...channels.values()].some(x=>x!==ch&&x.waba===ch.waba)
  tx(()=>forget(ch))
  // O robô já parou aqui. Avisar a Meta é um complemento.
  if(alone)try{await meta(ch.waba+'/subscribed_apps',unseal(ch.secret),'DELETE')}catch{console.error('Reúna: a Meta não confirmou a desconexão')}
 }
 const allowed=w=>one("SELECT 1 FROM wa_welcome w JOIN companies c ON c.id=w.company WHERE w.company=? AND c.active=1 AND w.stage='incerto'",w.company)&&!one('SELECT 1 FROM wa_stop WHERE phone IN (?,?)',w.phone,mobile(w.phone))&&recurring.view(w.company).status==='Em dia'
 async function welcome(w){
  if(!run("UPDATE wa_welcome SET stage='incerto' WHERE company=? AND stage='fila'",w.company).changes)return
  try{
   if(!allowed(w)||Date.now()-w.updated>24*hour){run("UPDATE wa_welcome SET stage='suprimido' WHERE company=?",w.company);return}
   const c=JSON.parse(w.cfg),components=[]
   let template=env.WA_TEMPLATE_TEXT
   if(c.logo&&env.WA_TEMPLATE_IMAGE){
    const [head,data]=c.logo.split(','),png=head.includes('png'),type=png?'image/png':'image/jpeg'
    const form=new FormData()
    form.set('messaging_product','whatsapp');form.set('type',type)
    form.set('file',new Blob([Buffer.from(data,'base64')],{type}),png?'logo.png':'logo.jpg')
    try{
     const image=await graph(central,'media',form)
     if(image.id){components.push({type:'header',parameters:[{type:'image',image:{id:image.id}}]});template=env.WA_TEMPLATE_IMAGE}
    }catch{/* O texto aprovado funciona sem mídia. */}
   }
   components.push({type:'body',parameters:texts([greeting(),w.owner.trim().split(/\s+/)[0],c.name])})
   if(!allowed(w)){run("UPDATE wa_welcome SET stage='suprimido' WHERE company=?",w.company);return}
   const mid=await send(central,w.phone,{type:'template',template:{name:template,language:{code:'pt_BR'},components}})
   run("UPDATE wa_welcome SET stage='aceito',mid=? WHERE company=?",mid,w.company)
  }catch(e){if(e.confirmed)run("UPDATE wa_welcome SET stage='falha' WHERE company=?",w.company)}
 }
 function ingest(body){
  if(body.object!=='whatsapp_business_account')return
  for(const entry of body.entry||[])for(const change of entry.changes||[]){
   const gone=change.value
   if(change.field==='account_update'&&['PARTNER_REMOVED','ACCOUNT_DELETED','ACCOUNT_OFFBOARDED'].includes(gone?.event)){
    // A empresa desfez a conexão pelo celular ou pela Meta.
    const waba=String(gone.waba_info?.waba_id||entry.id)
    for(const x of [...channels.values()])if(x.secret&&x.waba===waba)forget(x)
    continue
   }
   const v=change.value,ch=channels.get(v?.metadata?.phone_number_id)
   if(!['messages','smb_message_echoes'].includes(change.field)||!ch||ch.waba!==entry.id)continue
   const co=ch===central?{id:0}:one('SELECT id FROM companies WHERE active=1 AND slug=?',ch.slug)
   if(!co)continue
   if(change.field==='smb_message_echoes'){
    // Alguém respondeu pelo WhatsApp Business do celular. O robô espera 12 horas.
    for(const m of v.message_echoes||[]){
     const to=String(m.to||'').replace(/\D/g,''),ts=Number(m.timestamp)*1000
     if(!/^\d{8,15}$/.test(to)||['revoke','edit','reaction'].includes(m.type)||!(ts>Date.now()-hour))continue
     run("INSERT INTO wa_people VALUES(?,?,NULL,'{}',?,'phone') ON CONFLICT(company,sender) DO UPDATE SET state='{}',until_ms=excluded.until_ms,mode='phone' WHERE mode IN ('auto','phone')",co.id,to,Date.now()+12*hour)
     run("UPDATE wa_events SET stage='encerrado',body=NULL,name=NULL,reply=NULL WHERE company=? AND sender=? AND stage IN ('nova','resposta')",co.id,to)
    }
    continue
   }
   for(const st of v.statuses||[]){
    if(!['sent','delivered','read','failed'].includes(st.status)||!st.id)continue
    for(const table of ch===central?['wa_welcome','wa_brief','wa_events']:['wa_events'])run("UPDATE "+table+" SET stage=? WHERE mid=? AND (stage='aceito' OR stage='sent' OR (stage='delivered' AND ?='read'))"+(table==='wa_events'?' AND company=?':''),st.status,st.id,st.status,...table==='wa_events'?[co.id]:[])
   }
   for(const m of v.messages||[]){
    const ts=Number(m.timestamp)*1000
    if(['reaction','system','unsupported'].includes(m.type))continue
    if(!/^\d{8,15}$/.test(m.from)||typeof m.id!=='string'||!m.id||!Number.isSafeInteger(ts)||ts<Date.now()-23*hour||ts>Date.now()+300000)continue
    const text=String(m.text?.body||'').trim().slice(0,600)
    const name=String(v.contacts?.find(a=>a.wa_id===m.from)?.profile?.name||'').trim().slice(0,65)
    run("INSERT OR IGNORE INTO wa_events VALUES(?,?,?,?,?,?,?,'nova',NULL,NULL)",m.id,ch.id,co.id,m.from,name,text,ts)
   }
  }
 }
 async function processEvent(e){
  const ch=channels.get(e.channel)
  // Equiparar formatos apenas para silenciar respostas. Nunca compartilhar login, histórico ou ações.
  const full=mobile(e.sender)
  const short=/^55\d\d9[6-9]\d{7}$/.test(full)?full.slice(0,4)+full.slice(5):full
  const paused=()=>!!one("SELECT 1 FROM wa_people WHERE company=? AND sender IN (?,?) AND mode='phone' AND until_ms>?",e.company,full,short,Date.now())
  const resume=ch!==central&&/^(menu|voltar|reativar)$/i.test(e.body)
  const command=resume||stop.test(e.body)||/^voltar$/i.test(e.body)
  const company=()=>one('SELECT cfg FROM companies WHERE id=? AND active=1 AND slug=?',e.company,ch?.slug||'')
  const valid=()=>ch&&Date.now()-e.ts<23*hour&&(ch===central?!e.company:company())
  const finish=stage=>run('UPDATE wa_events SET stage=?,body=NULL,name=NULL,reply=NULL WHERE id=?',stage,e.id)
  if(!valid())return finish('expirado')
  if(!command&&paused())return finish('encerrado')
  let reply=e.reply
  if(e.stage==='nova'){
   let action={acao:'menu'}
   const person=one('SELECT * FROM wa_people WHERE company=? AND sender=?',e.company,e.sender)
   const limited=one('SELECT count(*) n FROM wa_events WHERE company=? AND sender=? AND ts>?',e.company,e.sender,Date.now()-60000).n>25
   if(limited&&!stop.test(e.body))return finish('limite')
   if(ch!==central&&(!person||person.mode==='auto'&&(!JSON.parse(person.state).step||person.until_ms<Date.now()))&&e.body&&!/^(\d+|menu|vincular |confirmar |sair|parar|stop|voltar|descadastrar)/i.test(e.body))
    action=await interpret(e.body,JSON.parse(company().cfg),env,request,deps.today())
   if(!valid())return finish('expirado')
   if(!command&&paused())return finish('encerrado')
   const record=answer=>{
    run("UPDATE wa_events SET stage=?,body=NULL,name=NULL,reply=? WHERE id=?",answer?'resposta':'encerrado',answer||null,e.id)
    return answer
   }
   try{
    reply=tx(()=>{
     if(ch===central){
      if(stop.test(e.body)){run('INSERT OR IGNORE INTO wa_stop VALUES(?)',mobile(e.sender));return record('Avisos da Reúna desativados. Envie VOLTAR para permitir novos avisos.')}
      if(/^voltar$/i.test(e.body))run('DELETE FROM wa_stop WHERE phone IN (?,?)',e.sender,mobile(e.sender))
      if(one('SELECT 1 FROM wa_stop WHERE phone IN (?,?)',e.sender,mobile(e.sender))||person?.mode==='phone')return record('')
      return record(advise(e.sender,e.body))
     }
     const answer=talk(deps,{cid:e.company,c:JSON.parse(company().cfg),from:e.sender,text:e.body,action:action.acao,hint:action,name:e.name})
     if(resume&&answer)run("UPDATE wa_people SET mode='auto' WHERE company=? AND sender IN (?,?) AND mode='phone'",e.company,full,short)
     return record(answer)
    })
   }catch(err){
    if(![400,404,409].includes(err.code))throw err
    reply=tx(()=>{run("UPDATE wa_people SET state='{}' WHERE company=? AND sender=?",e.company,e.sender);return record(err.message+' Envie MENU para recomeçar.')})
   }
  }
  if(!reply||!valid())return
  finish('incerto')
  try{
   const mid=await send(ch,e.sender,{type:'text',text:{body:reply.slice(0,4096),preview_url:false}})
   run("UPDATE wa_events SET stage='aceito',mid=? WHERE id=?",mid,e.id)
  }catch(err){if(err.confirmed)finish('falha')}
 }
 let busy=false
 async function drain(){
  if(busy)return
  busy=true
  try{
   run('DELETE FROM wa_events WHERE ts<?',Date.now()-7*24*hour)
   run('DELETE FROM wa_links WHERE expires<?',Date.now())
   run("UPDATE wa_people SET state='{}' WHERE until_ms<? AND state<>'{}'",Date.now())
   run("UPDATE wa_people SET mode='auto' WHERE mode='phone' AND until_ms<?",Date.now())
   if(!ready)return
   if(briefing)for(const w of all("SELECT b.*,p.owner,json_extract(c.cfg,'$.name') name FROM wa_brief b JOIN pedidos p USING(company) JOIN companies c ON c.id=b.company WHERE b.stage='fila' LIMIT 5"))await introduce(w)
   if(central&&env.WA_TEMPLATE_TEXT)for(const w of all("SELECT w.*,p.owner,c.cfg FROM wa_welcome w JOIN pedidos p USING(company) JOIN companies c ON c.id=w.company WHERE w.stage='fila' LIMIT 5"))await welcome(w)
   for(const e of all("SELECT * FROM wa_events WHERE stage IN ('nova','resposta') ORDER BY rowid LIMIT 25")){
    try{await processEvent(e)}catch{run("UPDATE wa_events SET stage='falha',body=NULL,name=NULL,reply=NULL WHERE id=?",e.id)}
   }
  }catch{console.error('Falha na fila WhatsApp')}finally{busy=false}
 }
 async function handle(req,res){
  const end=code=>res.writeHead(code).end()
  if(req.method==='GET'){
   if(!(env.WA_VERIFY_TOKEN?.length>=24))return end(503)
   const q=new URL(req.url,'https://localhost').searchParams
   if(q.get('hub.mode')!=='subscribe'||q.get('hub.verify_token')!==env.WA_VERIFY_TOKEN||!/^\d+$/.test(q.get('hub.challenge')||''))return end(403)
   return res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end(q.get('hub.challenge'))
  }
  if(!ready||!channels.size)return end(503)
  if(req.method!=='POST')return end(405)
  const sig=req.headers['x-hub-signature-256']
  if(!/^sha256=[a-f0-9]{64}$/.test(sig||''))return end(401)
  let size=0,parts=[]
  for await(const chunk of req){size+=chunk.length;if(size>1048576)return end(413);parts.push(chunk)}
  const raw=Buffer.concat(parts)
  if(!timingSafeEqual(createHmac('sha256',env.WA_APP_SECRET).update(raw).digest(),Buffer.from(sig.slice(7),'hex')))return end(401)
  try{tx(()=>ingest(JSON.parse(raw)))}catch{return end(503)}
  end(200);setImmediate(drain)
 }
 return {handle,drain,activate,link,consent,summary,signup,connect,disconnect,configured:briefing||!!(ready&&central&&env.WA_TEMPLATE_TEXT)}
}
