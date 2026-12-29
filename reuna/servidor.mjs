import {recoveryMail,resetMinutes} from './email-recuperacao.mjs'
import {whatsapp} from './whatsapp.mjs'
import {snapshots} from './backup.mjs'
import {access} from './acesso.mjs'
import {billing} from './mensalidades.mjs'
import {payments,setupStatus} from './pagamentos.mjs'
import {gestao} from './gestao.mjs'
import {queue,gmail} from './correio.mjs'
import nodemailer from 'nodemailer'
import http from 'node:http'
import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,createHash,timingSafeEqual,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
import {formatAddress,editTeam,staffFor,examples,validate,time,emailError,addressError} from './config.mjs'
import {fileURLToPath} from 'node:url'
import {agenda} from './agenda.mjs'
import {sites,page,modelOf} from './site.mjs'
import {installer} from './instalar.mjs'
process.umask(0o077)
process.env.TZ='America/Sao_Paulo'
const root=fileURLToPath(new URL('.',import.meta.url)),dir=process.env.REUNA_DATA||root+'privado'
if(process.env.RENDER&&!process.env.REUNA_DATA)throw Error('Disco obrigatório')
fs.mkdirSync(dir,{recursive:true,mode:0o700})
const db=new DatabaseSync(dir+'/reuna.sqlite')
db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS companies(id INTEGER PRIMARY KEY,slug TEXT UNIQUE NOT NULL,cfg TEXT NOT NULL,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,company INTEGER REFERENCES companies,role TEXT NOT NULL CHECK(role IN ('admin','empresa','cliente')),name TEXT NOT NULL,email TEXT NOT NULL,hash TEXT NOT NULL, UNIQUE(company,id),CHECK((role='admin')=(company IS NULL)));
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER REFERENCES users,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY,company INTEGER NOT NULL,client INTEGER NOT NULL,svc INTEGER,staff INTEGER,day TEXT,start INTEGER,end INTEGER,status TEXT DEFAULT 'marcado',consent INTEGER,created INTEGER,FOREIGN KEY(company,client) REFERENCES users(company,id));
CREATE INDEX IF NOT EXISTS agenda ON bookings(company,day,status);
CREATE UNIQUE INDEX IF NOT EXISTS single_active ON bookings(company,client,svc) WHERE status='marcado';
CREATE TABLE IF NOT EXISTS visits(booking INTEGER PRIMARY KEY REFERENCES bookings,done TEXT,stamp INTEGER,due TEXT,notice INTEGER);
CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,company INTEGER REFERENCES companies,body TEXT,closed INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,action TEXT,ref INTEGER,at INTEGER);`)
const run=(q,...v)=>db.prepare(q).run(...v),all=(q,...v)=>db.prepare(q).all(...v),one=(q,...v)=>db.prepare(q).get(...v)
function tx(fn){db.exec('BEGIN IMMEDIATE');try{let r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
function check(x,message='Acesso negado.',code=403){if(!x)throw Object.assign(new Error(message),{code})}
const rand=()=>randomBytes(24).toString('base64url'),digest=t=>createHash('sha256').update(t).digest('hex')
let busyHashes=0
async function hash(p,salt=rand()){
 check(typeof p==='string'&&p.length>=8&&p.length<=128,'Use uma senha de 8 a 128 caracteres.',400)
 check(busyHashes<4,'Tente novamente em alguns segundos.',429)
 busyHashes++
 let v
 try{v=await promisify(scrypt)(p,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})}finally{busyHashes--}
 return salt+'$'+v.toString('hex')
}
const date=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
function plus(day,n){let d=new Date(day+'T12:00:00');d.setDate(d.getDate()+n);return date(d)}
const today=()=>date(),clock=()=>new Date().getHours()*60+new Date().getMinutes()
function addUser(cid,role,name,email,h){
 check(typeof name==='string'&&name.trim()&&name.length<=70&&typeof email==='string'&&email.length<=150&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Nome ou e-mail inválido.',400)
 email=email.trim().toLowerCase()
 check(!one('SELECT 1 FROM users WHERE role=? AND email=? AND (role!=? OR company=?)',role,email,'cliente',cid),'E-mail indisponível neste ambiente.',409)
 return run('INSERT INTO users(company,role,name,email,hash) VALUES(?,?,?,?,?)',cid,role,name.trim(),email,h).lastInsertRowid
}
function createCompany(c,email,h){
 try{validate(c)}catch{check(false,'Formato inválido. Revise o arquivo do briefing.',400)}
 check(!one('SELECT id FROM companies WHERE slug=?',c.slug),'Link já utilizado.',409)
 let id=run('INSERT INTO companies(slug,cfg) VALUES(?,?)',c.slug,JSON.stringify(c)).lastInsertRowid
 addUser(id,'empresa',c.name,email,h)
 return id
}
if(!one("SELECT 1 FROM users WHERE role='admin'")){
 const h=process.env.REUNA_INITIAL_HASH
 if(!/^[A-Za-z0-9_-]{32}\$[a-f0-9]{128}$/.test(h||''))throw Error('Configure o acesso inicial')
 addUser(null,'admin','Gestão Reúna','appreuna@gmail.com',h)
}
db.exec(`CREATE TABLE IF NOT EXISTS contracts(id INTEGER PRIMARY KEY,company INTEGER REFERENCES companies,day TEXT,status TEXT,fee INTEGER,reason TEXT);
CREATE TABLE IF NOT EXISTS profiles(uid INTEGER PRIMARY KEY REFERENCES users,info TEXT);
CREATE TABLE IF NOT EXISTS prices(booking INTEGER PRIMARY KEY REFERENCES bookings,cents INTEGER);
CREATE TABLE IF NOT EXISTS messages(uid INTEGER REFERENCES users,tag TEXT,day TEXT,body TEXT,PRIMARY KEY(uid,tag));`)
const textValue=(s,n=180)=>typeof s==='string'?s.trim().slice(0,n):''
function media(b,n){
 const logo=b.logo||'',photos=b.photos||[]
 check(Array.isArray(photos)&&photos.length<=31,'Máximo de 31 imagens.',400)
 for(let img of [logo,...photos.map(p=>p.src)])check(typeof img==='string'&&(!img||(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(img)||/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(img))&&img.length<1350000),'Use imagens JPEG, PNG ou WebP pelo formulário.',400)
 return {logo,photos:photos.map(p=>{check(p.src&&Number.isInteger(p.svc)&&p.svc>=0&&p.svc<n,'Vincule cada foto a um serviço.',400);return {src:p.src,svc:p.svc,caption:textValue(p.caption,90)}})}
}
function locationFields(b){
 const addressParts=b.addressParts?Object.fromEntries(['street','number','district','city','state','country','zip'].map(k=>[k,textValue(b.addressParts[k],100)])):null
 let address=textValue(b.address,300)
 if(addressParts)try{address=formatAddress(addressParts)}catch(e){check(false,e.message,400)}
 let maps=addressParts?'':textValue(b.maps,2000)
 if(maps){let url=new URL(maps);check(url.protocol==='https:'&&/^(maps\.app\.goo\.gl|goo\.gl|(?:www\.|maps\.)?google\.com(?:\.br)?)$/.test(url.hostname)&&!url.username&&!url.password,'Cole um link HTTPS do Google Maps.',400)}
 if(!maps&&address)maps='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address)
 const instagram=textValue(b.instagram,32).replace(/^@/,'')
 check(!instagram||/^[a-zA-Z0-9._]{1,30}$/.test(instagram),'Confira o @ do Instagram.',400)
 return {maps,address,addressParts,instagram,whatsapp:textValue(b.whatsapp,25),phone:textValue(b.phone,25)}
}
const profile=uid=>JSON.parse(one('SELECT info FROM profiles WHERE uid=?',uid)?.info||'{}')
const latest=id=>one('SELECT * FROM contracts WHERE company=? ORDER BY id DESC LIMIT 1',id)
function subscribe(id,status,fee,reason=''){
 run('INSERT INTO contracts(company,day,status,fee,reason) VALUES(?,?,?,?,?)',id,today(),status,fee,reason)
}
const tariff=c=>c.team.length>4||c.services.length>20?24990:c.team.length>1||c.services.length>10?12990:6990
tx(()=>{
 for(let x of all('SELECT * FROM companies'))if(!latest(x.id))subscribe(x.id,x.active?'Ativa':'Pausada',tariff(JSON.parse(x.cfg)))
 db.exec("INSERT OR IGNORE INTO prices SELECT b.id,round(json_extract(c.cfg,'$.services['||b.svc||'].price')*100) FROM bookings b JOIN companies c ON b.company=c.id")
})
function inbox(u,c,day=today()){
 const p=profile(u.id),md=day.slice(5),dow=new Date(day+'T12:00:00').getDay()
 const add=(tag,msg)=>run('INSERT OR IGNORE INTO messages VALUES(?,?,?,?)',u.id,tag,day,msg)
 if(p.greeting&&p.birthday===md)add('aniversario-'+day.slice(0,4),'Feliz aniversário, '+u.name+'! A equipe '+c.name+' deseja um dia especial para você.')
 if(p.tips&&c.frequency&&(dow===2||dow===5&&c.frequency===2)){
 let tip=dow===2?c.tip:c.tip2
 if(tip)add('dica-'+day,c.name+' · '+tip)
 }
 const msgs=all("SELECT * FROM messages WHERE uid=? AND day>=? ORDER BY day DESC",u.id,plus(day,-30)).filter(x=>x.tag.startsWith('dica')?p.tips:p.greeting)
 for(let x of all("SELECT b.id,b.svc,v.due FROM visits v JOIN bookings b ON b.id=v.booking WHERE b.company=? AND b.client=? AND v.notice=1 AND v.due<=?",u.company,u.id,plus(day,1))){
 msgs.unshift({tag:'retorno-'+x.id,day:plus(x.due,-1),svc:x.svc,body:c.name+' · '+c.services[x.svc].title+' com retorno sugerido para '+x.due.split('-').reverse().join('/')+'. Escolha seu horário.'})
 }
 return msgs
}
function schedule(){
 for(let u of all("SELECT u.id,u.name,u.company,c.cfg FROM users u JOIN companies c ON c.id=u.company JOIN profiles p ON p.uid=u.id WHERE c.active=1 AND role='cliente'"))inbox(u,JSON.parse(u.cfg))
}


const desk=agenda({db,all,one,run,check,today,plus,addUser})
// Agenda única. O chamador deve abrir uma transação antes de gravar.
function reservation(cid,uid,c,op,b){
 let id=Number.isSafeInteger(b.id)?b.id:0
 const j=id?one('SELECT * FROM bookings WHERE id=? AND company=? AND client=?',id,cid,uid):null
 if(id)check(j,'Reserva não encontrada.',404)
 if(op!=='cancel'){
 check(!j||(j.status==='marcado'&&j.svc===b.svc),'Reserva encerrada.',409)
 let options=slots(cid,uid,c,b.svc,b.staff,b.day,id)
 if(op==='slots')return {options}
 if(!j&&b.quote!==undefined)check(b.quote===c.services[b.svc].price,'O preço mudou. Atualize a página e confira antes de reservar.',409)
 check(options.includes(b.start),'Horário indisponível. Atualize a lista.',409)
 check(!one("SELECT 1 FROM bookings WHERE company=? AND client=? AND svc=? AND status='marcado' AND id!=?",cid,uid,b.svc,id),'Você já tem uma reserva desse serviço.',409)
 let end=b.start+(j?j.end-j.start:c.services[b.svc].minutes),consent=Number(b.consent===true)
 if(j)run('UPDATE bookings SET staff=?,day=?,start=?,end=?,consent=? WHERE id=?',b.staff,b.day,b.start,end,consent,id)
 else id=run('INSERT INTO bookings(company,client,svc,staff,day,start,end,consent,created) VALUES(?,?,?,?,?,?,?,?,?)',cid,uid,b.svc,b.staff,b.day,b.start,end,consent,Date.now()).lastInsertRowid
 if(j)run('UPDATE extras SET fit=0 WHERE booking=?',id)
 run('INSERT OR IGNORE INTO prices VALUES(?,?)',id,Math.round(c.services[b.svc].price*100))
 run('UPDATE visits SET notice=0,due=NULL WHERE booking IN (SELECT id FROM bookings WHERE company=? AND client=? AND svc=?)',cid,uid,b.svc)
 }else{
  check(j?.status==='marcado','Reserva encerrada.',409)
  run("UPDATE bookings SET status='cancelado',consent=0 WHERE id=?",id)
 }
 return {id}
}
const attempts=new Map()
function limit(ip){
 const now=Date.now(),recent=(attempts.get(ip)||[]).filter(t=>t>now-60000)
 check(recent.length<30,'Muitas tentativas. Aguarde um minuto.',429)
 attempts.set(ip,[...recent,now])
}
const publicCfg=c=>({model:modelOf(c.model),name:c.name,color:c.color,slug:c.slug,team:c.team,...(c.people?{people:c.people.map(({role,svcs,off})=>({role,svcs,...(off?{off}:{})}))}:{}),sector:c.sector,services:c.services.map(({title,price,minutes,repeat})=>({title,price,minutes,repeat})),week:c.week,end:c.end,open:c.open,club:c.club,policy:c.policy})
function slots(cid,uid,c,svc,staff,day,except=0){
 check(Number.isInteger(svc)&&c.services[svc]&&Number.isInteger(staff)&&c.team[staff]&&typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&day>=today()&&day<=plus(today(),366)&&day===plus(day,0),'Data ou serviço inválido.',400)
 check(staffFor(c,svc).includes(staff),'Essa pessoa não faz esse serviço. Escolha outra.',400)
 if(!c.week.includes(new Date(day+'T12:00:00').getDay()))return []
 let busy=all("SELECT start,end FROM bookings WHERE company=? AND day=? AND status='marcado' AND (client=? OR staff=?) AND id!=?",cid,day,uid,staff,except).concat(desk.blocked(cid,staff,day))
 // Ao remarcar, vale a duração combinada na reserva.
 const kept=except?one('SELECT end-start n FROM bookings WHERE id=? AND company=?',except,cid):null
 let len=kept?.n||c.services[svc].minutes,r=[]
 for(let t=c.open;t+len<=c.end;t+=15)if((day>today()||t>clock())&&!busy.some(x=>x.start<t+len&&x.end>t))r.push(t)
 return r
}
db.exec(`CREATE TABLE IF NOT EXISTS pedidos(
 company INTEGER PRIMARY KEY REFERENCES companies, created TEXT NOT NULL, owner TEXT, contact TEXT, original TEXT, plan INTEGER NOT NULL, consent TEXT NOT NULL, ref TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS offers(plan INTEGER,kind TEXT,url TEXT,PRIMARY KEY(plan,kind));
CREATE UNIQUE INDEX IF NOT EXISTS separate_emails ON users(role,ifnull(company,0),email);
CREATE UNIQUE INDEX IF NOT EXISTS company_email ON users(email) WHERE role='empresa';`)
const sendMail=gmail(process.env,options=>nodemailer.createTransport(options))
const outbox=queue(db,sendMail)
if(sendMail){
 setImmediate(outbox.validate)
 setInterval(outbox.drain,30000).unref()
 setImmediate(outbox.drain)
}else console.warn('Reúna: e-mail aguardando configuração. Briefings serão enfileirados.')
const price=[149,299,499],monthly=[69.9,129.9,249.9]

const site=sites({db,one,run,tx,check,today})
const install=installer({db,one,run,check,site,root})
const onChange=(id,initial=false)=>{gate.sync(id,initial);wa.activate(id);setImmediate(wa.drain);setImmediate(()=>site.wake(id))}
// O que a assistente da Reúna pode informar a quem enviou o briefing.
function guide(cid){
 const p=one('SELECT p.plan,p.ref,c.active,json_extract(c.cfg,\'$.name\') name FROM pedidos p JOIN companies c ON c.id=p.company WHERE p.company=?',cid),token=site.invited(cid)
 return {trial:gate.trial(cid)>Date.now()&&!gate.internal(cid),name:p.name,active:!!p.active,preview:token?origin+'/previa/'+token:'',checkout:!p.active&&['Em análise','Implantação após teste'].includes(latest(cid)?.reason)?checkoutURL(p.plan,'implantacao',p.ref):''}
}
const recurring=billing({db,one,all,run,tx,monthly,onChange})
const paid=payments({db,one,run,tx,latest,subscribe,price,monthly,awaitingFirst:id=>!!one('SELECT 1 FROM requires_monthly WHERE company=?',id)&&recurring.view(id).status==='Sem assinatura',token:process.env.KIWIFY_WEBHOOK_TOKEN,mail:outbox,recurring,onChange})
const gate=access({db,one,all,run,tx,latest,subscribe,recurring,monthly})
const wa=whatsapp({db,one,all,run,tx,check,digest,clock,recurring,today,plus,slots,reservation,addUser,guide})
setInterval(wa.drain,15000).unref()
setImmediate(wa.drain)
gate.sweep(true)
setInterval(()=>{try{gate.sweep()}catch{console.error('Falha ao conferir vencimentos')}},15000).unref()
schedule();setInterval(()=>{try{gate.sweep();schedule()}catch{console.error('Falha ao atualizar avisos')}},60000).unref()
const kiwifyLinks=[
 ['https://pay.kiwify.com.br/ARzNoAX','https://pay.kiwify.com.br/AdBIQSq'],
 ['https://pay.kiwify.com.br/Uvilj9J','https://pay.kiwify.com.br/QufsN7m'],
 ['https://pay.kiwify.com.br/9zcRuRJ','https://pay.kiwify.com.br/9gdkOY2']
]
for(const [plan,links] of kiwifyLinks.entries()){
 for(const [i,url] of links.entries())run('INSERT OR IGNORE INTO offers(plan,kind,url) VALUES(?,?,?)',plan,i?'mensalidade':'implantacao',url)
}

db.exec('CREATE TABLE IF NOT EXISTS price_updates(version TEXT PRIMARY KEY)')
tx(()=>{
 if(run("INSERT OR IGNORE INTO price_updates VALUES('lancamento-v1')").changes){
 for(const [i,links] of kiwifyLinks.entries())run("INSERT OR REPLACE INTO offers VALUES(?,'mensalidade',?)",i,links[1])
 }
})
const planFor=c=>Math.max(c.team.length>4?2:c.team.length>1?1:0,c.services.length>20?2:c.services.length>10?1:0)
const working=c=>c.team.filter((_,i)=>!c.people?.[i]?.off).length
// Quem já está na agenda nunca é bloqueado, mesmo acima do limite do plano.
// teamMax guarda esse tamanho, para a pessoa retirada poder voltar.
function teamLimit(cid,c){
 const order=one('SELECT plan FROM pedidos WHERE company=?',cid),fee=latest(cid)?.fee||0
 return Math.max(working(c),c.teamMax||0,[1,4,10][order?order.plan:fee>=24990?2:fee>=12990?1:0])
}
function checkoutURL(plan,kind,ref){
 const url=one('SELECT url FROM offers WHERE plan=? AND kind=?',plan,kind)?.url
 if(!url)return ''
 const a=new URL(url)
 a.searchParams.set('sck',ref)
 return a.href
}
async function onboard(b,req){
 throttle(req,'pedido',5)
 check(b.consent===true,'Confirme que leu o aviso de privacidade e tem autorização sobre as imagens.',400)
 const owner=textValue(b.owner,40),email=textValue(b.email,140).toLowerCase()
 check(owner,'Informe o responsável.',400)
 check(!emailError(email),emailError(email),400)
 const x=b.cfg
 try{validate(x)}catch{check(false,'Revise as informações do briefing.',400)}
 check(!x.people?.some(p=>p.off),'Revise a equipe.',400)
 check(!addressError(x.address),addressError(x.address),400)
 const cfg={...publicCfg(x),...media(x,x.services.length),...locationFields(x),frequency:0,notes:textValue(x.notes,1200),identity:textValue(x.identity,150),references:textValue(x.references,650),palette:(Array.isArray(x.palette)?x.palette:[]).filter(v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v)).slice(0,5)}
 const plan=Math.max(planFor(cfg),[0,1,2].includes(b.plan)?b.plan:0)
 const stored=JSON.stringify(cfg)
 check(Buffer.byteLength(stored)<11000000,'Use imagens menores.',413)
 const h=await hash(b.pass)
 return tx(()=>{
 const prev=one('SELECT users.hash,pedidos.* FROM users JOIN pedidos ON users.company=pedidos.company WHERE role=? AND email=?','empresa',email)
 check(!prev,'Já existe uma solicitação com esse e-mail. Entre na área da empresa.',409)
 check(fs.statfsSync(dir).bavail*fs.statfsSync(dir).bsize>70000000,'Espaço insuficiente. Contate a Reúna.',503)
 const cid=createCompany(cfg,email,h),ref=rand()
 const trialUntil=Date.now()+15*86400000
 subscribe(cid,'Ativa',0,'Teste de 15 dias')
 run('INSERT INTO pedidos VALUES(?,?,?,?,?,?,?,?)',cid,new Date().toISOString(),owner,email,stored,plan,'privacidade-v2',ref)
 run('INSERT INTO requires_monthly VALUES(?)',cid)
 run('INSERT INTO trial_access VALUES(?,?)',cid,trialUntil)
 const token=site.invite(cid)
 if(b.waConsent===true)wa.consent(cid,cfg.whatsapp,token)

 outbox.add(cid)
 setImmediate(outbox.drain);setImmediate(wa.drain)
 return {plan,ref,setup:price[plan],monthly:monthly[plan],checkout:'',trialUntil,preview:token?'/previa/'+token:''}
 })
}
function throttle(req,scope,n){
 const ip=req.headers['cf-connecting-ip']||String(req.headers['x-forwarded-for']||'').split(',').at(-1).trim()||req.socket.remoteAddress
 const k=scope+'-'+ip
 const now=Date.now(),arr=(attempts.get(k)||[]).filter(t=>t>now-60000)
 check(arr.length<n,'Muitas tentativas. Tente de novo em um minuto.',429)
 attempts.set(k,[...arr,now])
}
setInterval(()=>{for(const [k,a] of attempts)if(a.at(-1)<Date.now()-60000)attempts.delete(k)},60000).unref()
const crm=gestao({db,dir,all,one,run,check,today,plus,clock,tx,inbox})
const copies=snapshots(db,dir)
if(process.env.RENDER){
 const save=()=>copies.save().catch(()=>console.error('Falha na cópia do banco da Reúna'))
 setImmediate(save)
 setInterval(save,900000).unref()
}
const port=Number(process.env.PORT||18845),base=process.env.RENDER_EXTERNAL_HOSTNAME||'127.0.0.1:'+port
const origin=(process.env.RENDER_EXTERNAL_HOSTNAME?'https://':'http://')+base
db.exec(`CREATE TABLE IF NOT EXISTS password_links(
 uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 token TEXT UNIQUE NOT NULL, stamp TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL);
 CREATE TRIGGER IF NOT EXISTS drop_password_link AFTER UPDATE OF hash,email ON users
 WHEN NEW.hash!=OLD.hash OR NEW.email!=OLD.email
 BEGIN DELETE FROM password_links WHERE uid=OLD.id; END;`)
const resetStamp=u=>digest(JSON.stringify([u.role,u.company,u.hash,u.email]))
function requestLink(role,b){
 const email=textValue(b.email,151).toLowerCase()
 if(email.length>150||!/^[^\s@,;:<>"]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))return
 const u=one(`SELECT u.*,c.slug FROM users u LEFT JOIN companies c ON c.id=u.company
 WHERE u.role=? AND u.email=? AND (u.role!='cliente' OR c.slug=?)`,role,email,textValue(b.slug,40))
 const now=Date.now()
 run('DELETE FROM password_links WHERE expires<=?',now)
 if(!u||one('SELECT 1 FROM password_links WHERE uid=? AND created>?',u.id,now-60000))return
 const key=rand(),token=digest(key)
 run('INSERT OR REPLACE INTO password_links VALUES(?,?,?,?,?)',u.id,token,resetStamp(u),now,now+resetMinutes*60000)
 const link=origin+'/'+role+(role==='cliente'?'?empresa='+encodeURIComponent(u.slug):'')+'#redefinir='+key
 sendMail(recoveryMail({email,role,link,now})).catch(()=>{
  run('DELETE FROM password_links WHERE token=?',token)
  console.error('Reúna: falha ao enviar link de recuperação.')
 })
}
async function resetPassword(role,b){
 const token=digest(textValue(b.key,64))
 function validUser(){
  const u=one(`SELECT u.*,p.stamp FROM password_links p JOIN users u ON u.id=p.uid
   LEFT JOIN companies c ON c.id=u.company WHERE p.token=? AND p.expires>? AND u.role=?
   AND (u.role!='cliente' OR c.slug=?)`,token,Date.now(),role,textValue(b.tenant,40))
  check(u&&u.stamp===resetStamp(u),'Link inválido ou expirado. Solicite outro link.',400)
  return u
 }
 validUser()
 const next=await hash(b.pass)
 return tx(()=>{
  const u=validUser()
  run('DELETE FROM password_links WHERE uid=?',u.id)
  run('UPDATE users SET hash=? WHERE id=?',next,u.id)
  run('DELETE FROM sessions WHERE uid=?',u.id)
  run('INSERT INTO audit(uid,action,ref,at) VALUES(?,?,?,?)',u.id,'reset',u.id,Date.now())
  return {ok:true}
 })
}
async function api(req,res,role,op,b){
 gate.sweep()
 const cookie='reuna_'+role,token=digest((req.headers.cookie||'').split('; ').find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)||'')
 function setCookie(t){res.setHeader('Set-Cookie',cookie+'='+t+'; HttpOnly; SameSite=Strict; Path=/api/'+role+'/; Max-Age='+(t?28800:0)+(origin.startsWith('https')?'; Secure':''))}
 function session(){return one('SELECT u.id,u.role,u.name,u.email,u.company,c.active,c.cfg FROM sessions s JOIN users u ON s.uid=u.id LEFT JOIN companies c ON u.company=c.id WHERE s.token=? AND s.expires>? AND u.role=?',token,Date.now(),role)}
 function login(uid){let t=rand();run('DELETE FROM sessions WHERE token=? OR expires<=?',token,Date.now());run('INSERT INTO sessions VALUES(?,?,?)',digest(t),uid,Date.now()+28800000);setCookie(t);return {ok:true}}
 if(op==='logout'){run('DELETE FROM sessions WHERE token=?',token);setCookie('');return {}}
 if(op==='forgot'){
  throttle(req,'forgot',5)
  check(sendMail,'Recuperação por e-mail indisponível. Entre em contato com o suporte.',400)
  requestLink(role,b)
  return {ok:true}
 }
 if(op==='reset'){
  throttle(req,'reset',10)
  return resetPassword(role,b)
 }
 if(op==='login'||op==='register'){
 throttle(req,'auth',18)
 if(op==='register'){
 check(role==='cliente'&&typeof b.slug==='string')
 let h=await hash(b.pass)
 return tx(()=>{let co=one('SELECT id FROM companies WHERE slug=? AND active=1',b.slug);check(co,'Empresa indisponível.',404);return login(addUser(co.id,role,b.name,b.email,h))})
 }
 let email=String(b.email).trim().toLowerCase(),row=role==='cliente'?one("SELECT u.* FROM users u JOIN companies c ON u.company=c.id WHERE role='cliente' AND email=? AND c.slug=?",email,String(b.slug||'')):one('SELECT * FROM users WHERE role=? AND email=?',role,email)
 let h=await hash(b.pass,row?.hash.split('$')[0])
 check(row&&timingSafeEqual(Buffer.from(h),Buffer.from(row.hash))&&one('SELECT 1 FROM users WHERE id=? AND hash=?',row.id,row.hash),'Confira e-mail, senha e área de acesso.',401)
 check(role==='empresa'||!row.company||one('SELECT active FROM companies WHERE id=?',row.company).active,'Empresa pausada.',403)
 return login(row.id)
 }
 let u=session();check(u,'Entre para continuar.',401);check(!u.company||u.active||role==='empresa','Empresa pausada.')
 if(op==='availability'&&role==='empresa')return {active:!!u.active,hold:one('SELECT reason FROM auto_hold WHERE company=?',u.company)?.reason}
 if(role==='empresa'&&!u.active&&op!=='password'){
 check(op==='state','Empresa em análise ou pausada.')
 const order=one('SELECT plan,ref,created,contact FROM pedidos WHERE company=?',u.company)
 const hold=one('SELECT reason FROM auto_hold WHERE company=?',u.company)
 if(order&&hold){
  const setup=hold.reason.startsWith('Implantação')
  const billing=recurring.view(u.company)
  const first=hold.reason==='Primeira mensalidade'
  const review=first&&!!one('SELECT 1 FROM recurring_events WHERE company=? AND review=1',u.company)
  const restart=(first&&!review)||['Cancelada','Reembolsada','Contestada'].includes(billing.status)
  return {pending:true,name:u.name,order,hold:hold.reason,billing,first,review,
   checkout:setup?checkoutURL(order.plan,'implantacao',order.ref):restart?checkoutURL(order.plan,'mensalidade',order.ref):'',setup}
 }
 return {pending:true,name:u.name,email:u.email,order,checkout:order&&latest(u.company)?.reason==='Em análise'?checkoutURL(order.plan,'implantacao',order.ref):''}
 }
 let cid=u.company,uid=u.id,c=cid?JSON.parse(u.cfg):null,customer=role==='cliente',manager=role==='empresa'
 if(customer&&b.tenant)check(b.tenant===c.slug,'Entre na conta deste estabelecimento.',401)
 const audit=(a,id)=>run('INSERT INTO audit(uid,action,ref,at) VALUES(?,?,?,?)',uid,a,id,Date.now())
 if((customer||manager)&&op==='testpush'){
  throttle(req,'push',4)
  return crm.testDevice(cid,uid,String(b.endpoint))
 }
 if(op==='password'){
 throttle(req,'auth',18)
 let current=one('SELECT hash FROM users WHERE id=?',uid).hash
 check(timingSafeEqual(Buffer.from(current),Buffer.from(await hash(b.old,current.split('$')[0]))),'Senha atual inválida.')
 let h=await hash(b.pass)
 return tx(()=>{check(session());run('UPDATE users SET hash=? WHERE id=?',h,uid);run('DELETE FROM sessions WHERE uid=?',uid);audit(op,uid);return login(uid)})
 }
 if(customer&&op==='walink'){throttle(req,'walink',10);return wa.link(cid,uid)}
 if(manager&&op==='waconfig')return {name:c.name,...wa.signup(cid)}
 if(manager&&op==='waconnect'){
  throttle(req,'waconnect',5)
  const r=await wa.connect(cid,b);audit(op,cid);return r
 }
 if(manager&&op==='wadisconnect'){await wa.disconnect(cid);audit(op,cid);return {ok:true}}
 if(manager&&op==='waresume'){
  check(typeof b.sender==='string'&&run("UPDATE wa_people SET mode='auto',state='{}' WHERE company=? AND sender=? AND mode='human'",cid,b.sender).changes)
  audit(op,cid);return {ok:true}
 }
 if(customer&&op==='messages')return inbox(u,c)
 if(customer&&op==='rates')return c.services.map(x=>x.price)
 if(role==='admin'&&op==='briefing'){
 const p=one('SELECT * FROM pedidos WHERE company=?',Number(b.id))
 check(p,'Pedido não localizado.',404)
 return {...p,original:JSON.parse(p.original)}
 }
 if(role==='admin'&&op==='offers'){
 check(Array.isArray(b.values)&&b.values.length===6)
 return tx(()=>{
 for(const [i,v] of b.values.entries()){
 const url=String(v).trim()
 if(url){let a=new URL(url);check(a.origin==='https://pay.kiwify.com.br'&&!a.username&&!a.password&&a.pathname.length>1&&url.length<400,'Informe um checkout da Kiwify válido.',400)}
 run('INSERT OR REPLACE INTO offers VALUES(?,?,?)',Math.floor(i/2),i%2?'mensalidade':'implantacao',url)
 }
 audit(op,0);return {ok:true}
 })
 }
 if(op==='state'){
 let r={profile:profile(uid),name:u.name,email:u.email,role,today:today(),now:clock()}
 if(!customer)r.tickets=all('SELECT t.*,c.slug FROM tickets t JOIN companies c ON c.id=t.company '+(manager?'WHERE company=? ':'')+'ORDER BY t.id DESC',...(manager?[cid]:[]))
 if(role==='admin'){
 r.orders=all("SELECT p.company,p.owner,p.contact,p.created,p.plan,p.ref,c.slug,json_extract(c.cfg,'$.name') name,c.active FROM pedidos p JOIN companies c ON c.id=p.company ORDER BY p.created DESC")
 r.integrations={backup:copies.status(),email:outbox.status(),signed:paid.configured,received:paid.last(),unlinked:all("SELECT order_id FROM setup_paid WHERE company IS NULL ORDER BY at DESC LIMIT 10").map(x=>x.order_id)}
 r.billingAlerts=recurring.alerts()
 for(const p of r.orders){
  p.waWelcome=wa.summary(p.company).welcome;p.waBrief=wa.summary(p.company).brief
  p.internal=gate.internal(p.company)
  p.billing=recurring.view(p.company)
  p.payment=setupStatus(one,p.company)
  if(!p.internal&&gate.trial(p.company)>Date.now())p.payment='15 dias grátis'
  for(const kind of ['briefing','welcome']){
   const m=one('SELECT attempts,accepted FROM '+kind+'_mail WHERE company=?',p.company)
   p[kind]=!m?'—':m.accepted?'Aceito pelo Gmail':m.attempts?'Aguardando nova tentativa':'Na fila'
  }
 }
 r.offers=all('SELECT * FROM offers')
 r.events=all("SELECT * FROM contracts ORDER BY id");r.companies=all(`SELECT c.id,c.slug,c.active,c.cfg,u.email,(SELECT COUNT(*) FROM users WHERE company=c.id AND role='cliente') clients,(SELECT COUNT(*) FROM bookings WHERE company=c.id AND status='marcado') bookings FROM companies c JOIN users u ON c.id=u.company AND u.role='empresa' ORDER BY c.id DESC`).map(x=>({...x,contract:latest(x.id),internal:gate.internal(x.id),profile:profile(one("SELECT id FROM users WHERE company=? AND role='empresa'",x.id).id),cfg:{...JSON.parse(x.cfg),photos:[],logo:''}}))
 }else{
 if(manager){r.appIcon=install.key(cid);r.whatsapp=wa.summary(cid);r.teamLimit=teamLimit(cid,c)}
 if(customer)r.waEnabled=!!wa.summary(cid).phone
 if(manager){const p=one('SELECT plan,ref FROM pedidos WHERE company=?',cid);if(p){
  if(gate.internal(cid))r.billing={internal:true,status:'Acesso interno',price:0}
  else{
  r.billing=recurring.view(cid)
  if(gate.trial(cid)>Date.now())r.billing={status:'15 dias grátis',trialUntil:gate.trial(cid),setup:price[p.plan]}
  r.billing.price=monthly[p.plan]
  r.billing.contact=one('SELECT contact FROM pedidos WHERE company=?',cid).contact
  if(r.billing.status==='Sem assinatura'&&one("SELECT 1 FROM setup_paid WHERE company=? AND result='ativada'",cid)&&!one('SELECT 1 FROM recurring_events WHERE company=? AND review=1',cid)) r.monthly=checkoutURL(p.plan,'mensalidade',p.ref)
 }}}
 r.cfg=customer?{...publicCfg(c),...media(c,c.services.length),...locationFields(c)}:c; if(customer){r.messages=inbox(u,c);r.pushKey=crm.pushKey}
 r.jobs=all(`SELECT b.*,pr.cents,u.name,v.done,v.stamp,v.due,v.notice FROM bookings b LEFT JOIN prices pr ON pr.booking=b.id JOIN users u ON b.client=u.id LEFT JOIN visits v ON v.booking=b.id WHERE b.company=? ${customer?'AND b.client=?':''} ORDER BY day DESC,start DESC`,...(customer?[cid,uid]:[cid]))
 if(manager)Object.assign(r,crm.state(cid),desk.state(cid))
 if(manager)r.clients=all("SELECT id,name,email FROM users WHERE role='cliente' AND company=?",cid).map(x=>({...x,...profile(x.id)}))
 }
 return r
 }
 if(role==='admin'&&op==='create'){
 let h=await hash(b.pass)
 return tx(()=>{check(session());let cfg=b.cfg;check(Array.isArray(cfg?.services)&&typeof cfg.slug==='string'&&typeof cfg.color==='string');cfg={...cfg,...media(cfg,cfg.services.length),...locationFields(cfg),frequency:0};let id=createCompany(cfg,b.email,h);subscribe(id,'Ativa',tariff(cfg));audit(op,id);return {id}})
 }
 if((manager||role==='admin')&&['site','sitebuild','siteedit','sitepublish','sitehide'].includes(op)){
  const target=manager?cid:Number(b.id)
  // A lista da gestão não traz imagens. A prévia precisa delas.
  const show=v=>manager?v:{...v,files:site.files(target)}
  if(op==='site')return show(site.view(target))
  if(op==='sitebuild'){throttle(req,'site',6);const result=await site.build(target,textValue(b.ask,300));audit(op,target);return show(result)}
  tx(()=>{if(op==='siteedit')site.edit(target,b);else if(op==='sitepublish')site.publish(target);else site.hide(target);audit(op,target)})
  return show(site.view(target))
 }
 return tx(()=>{
 let id=Number.isSafeInteger(b.id)?b.id:0
 if((manager&&['entry','voidentry','device'].includes(op))||(customer&&op==='device')){const result=crm.change(cid,uid,c,op,b);audit(op,id);return result}
 if(manager&&desk.ops.includes(op)){id=desk.change(cid,c,op,b);audit(op,id);return {id}}
 if(op==='profile'){
 let name=textValue(b.name,70),email=textValue(b.email,150).toLowerCase()
 check(name&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!one('SELECT 1 FROM users WHERE email=? AND role=? AND id!=? AND (role!=? OR company=?)',email,role,uid,'cliente',cid),'Confira o nome e o e-mail, que deve ser único.',400)
 const info={phone:textValue(b.phone,25),whatsapp:textValue(b.whatsapp,25)}
 if(customer){
 info.birthday=textValue(b.birthday,5);info.greeting=b.greeting===true;info.tips=b.tips===true
 check((!info.birthday&&!info.greeting)||(/^\d\d-\d\d$/.test(info.birthday)&&plus('2000-'+info.birthday,0)==='2000-'+info.birthday),'Confira o dia e o mês do aniversário.',400)
 }else info.address=textValue(b.address,300)
 run('UPDATE users SET name=?,email=? WHERE id=?',name,email,uid)
 run('INSERT OR REPLACE INTO profiles VALUES(?,?)',uid,JSON.stringify(info))
 audit(op,uid);return {ok:true}
 }
 if(role==='admin'&&op==='internal'){
  const account=one(`SELECT p.ref,c.slug,u.email FROM pedidos p JOIN companies c ON c.id=p.company
   JOIN users u ON u.company=c.id AND u.role='empresa' WHERE c.id=?`,id)
  check(account&&account.slug===b.slug&&account.ref===b.ref&&account.email===b.email,'Confira a empresa e o pedido.',409)
  if(gate.internal(id))return {ok:true,internal:true}
  check(setupStatus(one,id)==='Implantação reembolsada'&&recurring.view(id).status==='Reembolsada','Confira o histórico de reembolso.',409)
  run('INSERT INTO internal_access(company,granted_at,granted_by) VALUES(?,?,?)',id,Date.now(),uid)
  run('DELETE FROM auto_hold WHERE company=?',id)
  subscribe(id,'Ativa',0,'Acesso interno permanente')
  run('UPDATE companies SET active=1 WHERE id=?',id)
  audit(op,id)
  setImmediate(()=>site.wake(id))
  return {ok:true,internal:true}
 }
 if(role==='admin'&&op==='contract'){
 if(gate.internal(id))check(b.fee===0,'Acesso interno sem mensalidade.',409)
 if(b.status==='Ativa')check(!gate.reason(id),'Aguardando regularização pela Kiwify.',409)
 run('DELETE FROM auto_hold WHERE company=?',id)
 let old=latest(id);check(old&&['Ativa','Pausada','Cancelada'].includes(b.status)&&Number.isSafeInteger(b.fee)&&b.fee>=0&&b.fee<=100000000,'Confira o valor da assinatura.',400)
 let reason=b.status==='Cancelada'?textValue(b.reason,500):''
 if(old.status===b.status&&old.status==='Cancelada')run('UPDATE contracts SET reason=?,fee=? WHERE id=?',reason,b.fee,old.id)
 else subscribe(id,b.status,b.fee,reason)
 run('UPDATE companies SET active=? WHERE id=?',Number(b.status==='Ativa'),id)
 if(b.status==='Ativa')setImmediate(()=>site.wake(id))
 if(b.status!=='Ativa')run('DELETE FROM sessions WHERE uid IN (SELECT id FROM users WHERE company=?)',id)
 audit(op,id);return {ok:true}
 }
 if(role==='admin'&&op==='follow'){
 check(typeof b.reason==='string'&&b.reason.trim(),'Registre o feedback recebido.',400)
 run("UPDATE contracts SET reason=? WHERE id=? AND status='Cancelada'",textValue(b.reason,500),id)
 audit(op,id);return {ok:true}
 }
 if(manager&&op==='team'){
 check(b.seen===JSON.stringify([c.team,c.people||null]),'A equipe mudou em outra tela. Atualize a página antes de salvar.',409)
 check(Array.isArray(b.rows)&&b.rows.length,'A agenda precisa de ao menos uma pessoa.',400)
 const max=teamLimit(cid,c)
 check(b.rows.length<=max,'Seu plano atende até '+max+(max===1?' pessoa':' pessoas')+'. Para aumentar, fale com a Reúna.',409)
 let next
 try{next=editTeam(c,b.rows)}catch{check(false,'Confira os nomes, que não podem se repetir. Cada pessoa precisa de um serviço, e cada serviço precisa de alguém.',400)}
 next.teamMax=max
 const held=all("SELECT svc,staff,day,start FROM bookings WHERE company=? AND status='marcado' AND day>=? ORDER BY day,start",cid,today()).filter(x=>!staffFor(next,x.svc).includes(x.staff))
 if(held.length){const x=held[0];check(false,c.team[x.staff]+' ainda tem '+c.services[x.svc].title+' marcado para '+x.day.split('-').reverse().join('/')+' às '+time(x.start)+(held.length>1?' e mais '+(held.length-1)+' reserva(s) afetada(s)':'')+'. Conclua, cancele ou peça à cliente para remarcar antes.',409)}
 run('UPDATE companies SET cfg=? WHERE id=?',JSON.stringify(next),cid);audit(op,cid);return {ok:true}
 }
 if(manager&&op==='catalog'){
 check(Array.isArray(b.values)&&b.values.length===c.services.length&&b.values.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=9999900),'Confira os preços.',400)
 c.services.forEach((s,i)=>s.price=b.values[i]/100)
 run('UPDATE companies SET cfg=? WHERE id=?',JSON.stringify(c),cid);audit(op,cid);return {ok:true}
 }
 if(manager&&op==='appicon'){throttle(req,'appicon',20);return install.save(cid,b)}
 if(manager&&op==='brand'){
 let next={...c,...media(b,c.services.length),...locationFields(b)}
 check(/^#[a-f0-9]{6}$/i.test(b.color)&&typeof b.color==='string','Confira a cor.',400)
 next.color=b.color
 run('UPDATE companies SET cfg=? WHERE id=?',JSON.stringify(next),cid);audit(op,cid);return {ok:true}
 }
 if(manager&&op==='tips'){
 check([0,1,2].includes(b.frequency));c.frequency=b.frequency;c.tip=textValue(b.tip,220);c.tip2=textValue(b.tip2,220)
 check(!c.frequency||c.tip&&(c.frequency===1||c.tip2),'Preencha as dicas escolhidas.',400)
 run('UPDATE companies SET cfg=? WHERE id=?',JSON.stringify(c),cid);audit(op,cid);return {ok:true}
 }
 if(manager&&op==='return'){
 let visit=one('SELECT v.* FROM visits v JOIN bookings b ON b.id=v.booking WHERE b.company=? AND b.id=?',cid,id)
 check(visit?.due&&typeof b.day==='string'&&b.day>=today()&&b.day<=plus(today(),365)&&plus(b.day,0)===b.day,'Confira a nova data de retorno.',400)
 run('UPDATE visits SET due=? WHERE booking=?',b.day,id);audit(op,id);return {ok:true}
 }

 if(role==='admin'){
 if(op==='toggle'){
 check(!gate.reason(id),'Aguardando regularização pela Kiwify.',409)
 check(one('SELECT id FROM companies WHERE id=?',id))
 run('UPDATE companies SET active=1-active WHERE id=?',id);subscribe(id,one('SELECT active FROM companies WHERE id=?',id).active?'Ativa':'Pausada',latest(id).fee)
 run('DELETE FROM sessions WHERE uid IN (SELECT id FROM users WHERE company=?)',id)
 }else if(op==='resolve')run('UPDATE tickets SET closed=1-closed WHERE id=?',id)
 else check(false)
 }else if(manager&&op==='ticket'){
 check(typeof b.text==='string'&&b.text.trim()&&b.text.length<=500,'Digite uma mensagem curta.',400)
 id=run('INSERT INTO tickets(company,body) VALUES(?,?)',cid,b.text.trim()).lastInsertRowid
 }else if(manager&&op==='settings'){
 let next={...c,open:b.open,end:b.end,week:b.week,policy:b.policy,club:b.club===true}
 try{validate(next)}catch{check(false,'Confira os dias, duração e expediente.',400)}
 check(!all("SELECT day,start,end FROM bookings WHERE company=? AND status='marcado' AND day>=? AND id NOT IN (SELECT booking FROM extras WHERE fit=1)",cid,today()).some(x=>x.start<next.open||x.end>next.end||!next.week.includes(new Date(x.day+'T12:00:00').getDay())),'Há reservas fora do novo expediente. Remarque antes de alterar.',409)
 run('UPDATE companies SET cfg=? WHERE id=?',JSON.stringify(next),cid);id=cid
 }else{
 let j=id?one('SELECT * FROM bookings WHERE id=? AND company=?',id,cid):null
 if(id)check(j&&(!customer||j.client===uid),'Reserva não encontrada.',404)
 if(customer&&['slots','book','cancel'].includes(op)){
  const result=reservation(cid,uid,c,op,b)
  if(op==='slots')return result
  id=result.id
 }else if(customer&&op==='off'&&j){
 run('UPDATE visits SET notice=0 WHERE booking=?',id);run('UPDATE bookings SET consent=0 WHERE id=?',id)
 }else if(op==='cancel'&&j&&j.status==='marcado'){
 run("UPDATE bookings SET status='cancelado',consent=0 WHERE id=?",id)
 }else if(manager&&op==='finish'&&j){
 check(j.status==='marcado'&&(j.day<today()||j.day===today()&&j.start<=clock()),'Atendimento futuro ou já encerrado.',409)
 check(Number.isInteger(b.days)&&b.days>=0&&b.days<=365,'Use 0 a 365 dias.',400)
 run("UPDATE bookings SET status='concluído' WHERE id=?",id)
 run('INSERT INTO visits VALUES(?,?,?,?,?)',id,today(),Number(c.club),b.days?plus(today(),b.days):null,Number(!!b.days&&!!j.consent))
 }else check(false)
 }
 audit(op,id);return {ok:true}
 })
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
 try{
 if(req.url==='/health'&&req.method==='GET'){one('SELECT 1');return res.end('ok')}
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Frame-Options','DENY')
 check(req.headers.host===base)
 let path=new URL(req.url,origin).pathname
 if(path==='/whatsapp')return await wa.handle(req,res)
 if(['/kiwify','/kiwify/mensalidade'].includes(path)&&req.method==='POST')return await paid.handle(req,res)
 if(req.method==='GET'){
 const icons=[192,512].map(n=>({src:'/publico/Icone-'+n+'.png',sizes:n+'x'+n,type:'image/png'}))
 if(['/avisos.js','/gestao.js','/agenda.js','/vitrine.js','/conectar.js','/instalar.js','/aplicativo.js'].includes(path)){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(root+path.slice(1)))}
 const app=path.match(/^\/app\/([a-z0-9-]{1,40})(?:\/(instalar|icone\.png|qr\.svg|))?$/)
 if(app&&install.serve(res,app[1],app[2],origin))return
 const own=path.match(/^\/e\/([a-z0-9-]{1,40})(?:\/(logo|foto\/([0-9]|[12][0-9]|30)))?$/)
 if(own){
  if(own[2]){
   const [,type,data]=/^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(site.image(own[1],own[3]===undefined?-1:Number(own[3]))||'')||[]
   check(data,'Imagem não encontrada',404)
   res.setHeader('Content-Type',type);res.setHeader('Cache-Control','public, max-age='+(own[3]===undefined?300:86400));return res.end(Buffer.from(data,'base64'))
  }
  const x=site.open(own[1])
  check(x,'Página não encontrada',404)
  if(!x.d){res.writeHead(302,{Location:'/cliente?empresa='+own[1]});return res.end()}
  res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(page(x.c,x.d,origin))
 }
 const draft=path.match(/^\/previa\/([a-f0-9]{36})(?:\/(logo|foto\/([0-9]|[12][0-9]|30)))?$/)
 if(draft){
  res.setHeader('X-Robots-Tag','noindex, nofollow')
  if(draft[2]){
   const [,type,data]=/^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(site.preview(draft[1],draft[3]===undefined?-1:Number(draft[3]))||'')||[]
   check(data,'Imagem não encontrada',404)
   res.setHeader('Content-Type',type);return res.end(Buffer.from(data,'base64'))
  }
  const x=site.preview(draft[1]);check(x,'Prévia não encontrada ou vencida. Entre na área da empresa.',404)
  const {checkout:pay,trial}=guide(x.company)
  const bar=`<div style="position:sticky;top:0;z-index:9;background:#1D2132;color:#fff;padding:12px 5%;display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;justify-content:space-between;font:16px/1.4 'Helvetica Neue',Arial,sans-serif"><span>${trial?'15 dias grátis. Se continuar, você paga a implantação uma vez e a mensalidade do plano.':'Prévia do seu site. Só quem tem este link vê.'}</span><a style="background:#4455DE;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:600" href="${pay?pay.replaceAll('&','&amp;'):'/empresa'}">${pay?'Continuar para o pagamento':'Entrar no painel'}</a></div>`
  res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(x.html.replace(/<body[^>]*>/,m=>m+bar))
 }
 if(path==='/conectar'){
  // Única página que carrega código da Meta, para a empresa conectar o próprio número.
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://connect.facebook.net; connect-src 'self' https://*.facebook.com; frame-src https://*.facebook.com; img-src 'self' data: https://*.facebook.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin')
  res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(fs.readFileSync(root+'conectar.html'))
 }
 if(path==='/cliente.webmanifest'){
 const slug=new URL(req.url,origin).searchParams.get('empresa')||''
 res.setHeader('Content-Type','application/manifest+json')
 return res.end(JSON.stringify(install.manifest(slug)||{name:'Reúna Agenda',short_name:'Agenda',start_url:'/cliente?empresa='+encodeURIComponent(slug),scope:'/cliente',display:'standalone',theme_color:'#4455de',icons}))
 }
 if(path==='/empresa.webmanifest'){res.setHeader('Content-Type','application/manifest+json');return res.end(JSON.stringify({name:'Reúna Empresa',short_name:'Reúna',start_url:'/empresa',scope:'/',display:'standalone',theme_color:'#4455de',icons}))}
 if(path==='/briefing'){res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(fs.readFileSync(root+'Briefing.html','utf8').replace(/<label><input type=checkbox id=waConsent>[^<]+<\/label>/,wa.configured?'$&':'<small>Você receberá a confirmação de acesso por e-mail.</small>'))}
 const landingAssets={'/publico/senhas.js':['senhas.js','text/javascript'],'/publico/modelos.mjs':['modelos.mjs','text/javascript'],'/publico/site.css':['site.css','text/css'],'/publico/inicio.css':['inicio.css','text/css'],'/publico/inicio.js':['inicio.js','text/javascript'],'/publico/Favicon.svg':['Favicon.svg','image/svg+xml'],...Object.fromEntries([180,192,512].map(n=>['/publico/Icone-'+n+'.png',['Icone-'+n+'.png','image/png']])),'/publico/Reuna-branco.svg':['Reuna-branco.svg','image/svg+xml'],...Object.fromEntries(['unhas','Cereja','cabelo2','sobrancelhas1','barbearia1','massagem1','fisio1'].map(n=>['/publico/'+n+'.jpg',[n+'.jpg','image/jpeg']]))}
 if(landingAssets[path]){let [name,mime]=landingAssets[path];res.setHeader('Content-Type',mime);return res.end(fs.readFileSync(root+'publico/'+name))}
 if(path==='/publico/Reuna.svg'){res.setHeader('Content-Type','image/svg+xml');return res.end(fs.readFileSync(root+'Reuna.svg'))}
 let file=({'/privacidade':'privacidade.html','/app.js':'app.js','/app.css':'app.css'})[path]||(path==='/'?'index.html':app||['/admin','/empresa','/cliente'].includes(path)?'app.html':null)
 check(file,'Página não encontrada',404)
 res.setHeader('Content-Type',({'privacidade.html':'text/html','index.html':'text/html','app.html':'text/html','app.css':'text/css','app.js':'text/javascript'})[file]+';charset=utf-8');return res.end(app||path==='/cliente'?site.dress(fs.readFileSync(root+file,'utf8'),app?app[1]:new URL(req.url,origin).searchParams.get('empresa')):fs.readFileSync(root+file))
 }
 let match=path.match(/^\/api\/(admin|empresa|cliente)\/([a-z]+)$/)
 check(match&&req.method==='POST'&&req.headers.origin===origin&&req.headers['content-type']==='application/json')
 throttle(req,'api',300);let buf=[],len=0
 for await(let chunk of req){len+=chunk.length;check(len<(['create','pedido','brand'].includes(match[2])?12500000:match[2]==='appicon'?2100000:60000),'Arquivo grande.',413);buf.push(chunk)}
 let data=JSON.parse(Buffer.concat(buf).toString());check(data&&typeof data==='object')
 let result=path==='/api/empresa/pedido'?await onboard(data,req):await api(req,res,match[1],match[2],data)
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result))
 }catch(e){let known=Number.isInteger(e.code)&&e.code>=400&&e.code<=499;res.writeHead(known?e.code:400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:known?e.message:'Não foi possível processar a solicitação.'}))}
})
server.listen(port,process.env.RENDER?'0.0.0.0':'127.0.0.1',()=>console.log('Reúna online'))
