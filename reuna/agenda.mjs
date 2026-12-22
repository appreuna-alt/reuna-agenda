import {randomBytes} from 'node:crypto'
import {time,staffFor} from './config.mjs'
// Agenda do dono: marcar para o cliente, encaixar, bloquear horário e cadastrar cliente rápido.
// Todas as operações rodam dentro da transação aberta pelo servidor.
export function agenda({db,all,one,run,check,today,plus,addUser}){
 db.exec(`CREATE TABLE IF NOT EXISTS blocks(id INTEGER PRIMARY KEY,company INTEGER NOT NULL REFERENCES companies,staff INTEGER,day TEXT NOT NULL,start INTEGER NOT NULL,end INTEGER NOT NULL,note TEXT);
 CREATE INDEX IF NOT EXISTS block_day ON blocks(company,day);
 CREATE TABLE IF NOT EXISTS extras(booking INTEGER PRIMARY KEY REFERENCES bookings,fit INTEGER NOT NULL DEFAULT 0,note TEXT);`)
 const digits=s=>String(s||'').replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'')
 const text=(s,n)=>typeof s==='string'?s.trim().slice(0,n):''
 // staff nulo no bloqueio vale para toda a equipe.
 const blocked=(cid,staff,day)=>all('SELECT start,end FROM blocks WHERE company=? AND day=? AND (staff IS NULL OR staff=?)',cid,day,staff)
 function period(b){
  check(typeof b.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(b.day)&&plus(b.day,0)===b.day&&b.day>=today()&&b.day<=plus(today(),366),'Escolha uma data de hoje em diante.',400)
  check(Number.isInteger(b.start)&&Number.isInteger(b.end)&&b.start>=0&&b.end>b.start&&b.end<=1440,'Confira o início e o fim. O horário precisa terminar no mesmo dia.',400)
 }
 function newClient(cid,b){
  const name=text(b.name,70),phone=digits(b.phone)
  check(name,'Informe o nome do cliente.',400)
  check(!phone||/^\d{10,11}$/.test(phone),'Confira o celular com DDD. Ex. 27 99999-0000.',400)
  if(phone)for(const x of all("SELECT u.name,p.info FROM users u JOIN profiles p ON p.uid=u.id WHERE u.company=? AND u.role='cliente'",cid)){
   const info=JSON.parse(x.info)
   check(![info.whatsapp,info.phone].some(n=>digits(n)===phone),'Esse celular já está no cadastro de '+x.name+'.',409)
  }
  // Cadastro feito pelo dono não abre login: a senha é aleatória e não é guardada.
  const uid=Number(addUser(cid,'cliente',name,randomBytes(16).toString('hex')+'@cliente.invalid',randomBytes(24).toString('base64url')+'$'+randomBytes(64).toString('hex')))
  run('INSERT INTO profiles VALUES(?,?)',uid,JSON.stringify({phone:'',whatsapp:phone}))
  return uid
 }
 function schedule(cid,c,b){
  const id=Number.isSafeInteger(b.id)?b.id:0,j=id?one('SELECT * FROM bookings WHERE id=? AND company=?',id,cid):null
  if(id)check(j,'Reserva não encontrada.',404)
  check(!j||j.status==='marcado','Reserva encerrada.',409)
  const svc=j?j.svc:b.svc,s=Number.isInteger(svc)&&c.services[svc]
  check(s,'Escolha o serviço.',400)
  check(Number.isInteger(b.staff)&&staffFor(c,svc).includes(b.staff),'Essa pessoa não faz esse serviço. Escolha outra.',400)
  check(Number.isInteger(b.minutes)&&b.minutes>=5&&b.minutes<=720,'A duração vai de 5 minutos a 12 horas.',400)
  const slot={day:b.day,start:b.start,end:b.start+b.minutes},fit=b.fit===true
  period(slot)
  let uid=j?.client
  if(!j){
   uid=b.client===null?newClient(cid,b):b.client
   check(Number.isSafeInteger(uid)&&one("SELECT 1 FROM users WHERE id=? AND company=? AND role='cliente'",uid,cid),'Escolha o cliente.',400)
   const same=one("SELECT day,start FROM bookings WHERE company=? AND client=? AND svc=? AND status='marcado'",cid,uid,svc)
   check(!same,same&&'Esse cliente já tem '+s.title+' em '+same.day.split('-').reverse().join('/')+' às '+time(same.start)+'. Conclua, cancele ou mude essa reserva.',409)
  }
  if(!fit){
   const tip=' Para marcar mesmo assim, ligue Encaixe.'
   check(c.week.includes(new Date(b.day+'T12:00:00').getDay()),'A empresa não abre nesse dia.'+tip,409)
   check(slot.start>=c.open&&slot.end<=c.end,'Fora do expediente, das '+time(c.open)+' às '+time(c.end)+'.'+tip,409)
   check(!blocked(cid,b.staff,b.day).some(x=>x.start<slot.end&&x.end>slot.start),'Esse horário está bloqueado.'+tip,409)
   const hit=one("SELECT b.start,b.end,b.staff,u.name FROM bookings b JOIN users u ON u.id=b.client WHERE b.company=? AND b.day=? AND b.status='marcado' AND (b.staff=? OR b.client=?) AND b.id!=? AND b.start<? AND b.end>? ORDER BY b.start",cid,b.day,b.staff,uid,id,slot.end,slot.start)
   check(!hit,hit&&hit.name+' está com '+c.team[hit.staff]+' das '+time(hit.start)+' às '+time(hit.end)+'.'+tip,409)
  }
  let ref=id
  if(j)run('UPDATE bookings SET staff=?,day=?,start=?,end=? WHERE id=?',b.staff,slot.day,slot.start,slot.end,id)
  // O cliente não autorizou aviso de retorno, então a reserva nasce sem consentimento.
  else ref=Number(run('INSERT INTO bookings(company,client,svc,staff,day,start,end,consent,created) VALUES(?,?,?,?,?,?,?,0,?)',cid,uid,svc,b.staff,slot.day,slot.start,slot.end,Date.now()).lastInsertRowid)
  run('INSERT OR IGNORE INTO prices VALUES(?,?)',ref,Math.round(s.price*100))
  run('INSERT OR REPLACE INTO extras VALUES(?,?,?)',ref,Number(fit),text(b.note,300))
  run('UPDATE visits SET notice=0,due=NULL WHERE booking IN (SELECT id FROM bookings WHERE company=? AND client=? AND svc=?)',cid,uid,svc)
  return ref
 }
 function block(cid,c,b){
  period(b)
  check(b.staff===null||Number.isInteger(b.staff)&&c.team[b.staff]&&!c.people?.[b.staff]?.off,'Escolha quem fica bloqueado.',400)
  const hit=one("SELECT b.start,u.name FROM bookings b JOIN users u ON u.id=b.client WHERE b.company=? AND b.day=? AND b.status='marcado' AND (? IS NULL OR b.staff=?) AND b.start<? AND b.end>? ORDER BY b.start",cid,b.day,b.staff,b.staff,b.end,b.start)
  check(!hit,hit&&hit.name+' tem horário às '+time(hit.start)+'. Mude ou cancele antes de bloquear.',409)
  return Number(run('INSERT INTO blocks(company,staff,day,start,end,note) VALUES(?,?,?,?,?,?)',cid,b.staff,b.day,b.start,b.end,text(b.note,80)).lastInsertRowid)
 }
 return {
  blocked,
  ops:['schedule','block','unblock','client'],
  change(cid,c,op,b){
   if(op==='schedule')return schedule(cid,c,b)
   if(op==='block')return block(cid,c,b)
   if(op==='client')return newClient(cid,b)
   check(run('DELETE FROM blocks WHERE id=? AND company=?',Number(b.id),cid).changes,'Bloqueio não encontrado.',404)
   return Number(b.id)
  },
  state:cid=>({blocks:all('SELECT id,staff,day,start,end,note FROM blocks WHERE company=? AND day>=?',cid,plus(today(),-60)),
   extras:Object.fromEntries(all('SELECT e.* FROM extras e JOIN bookings b ON b.id=e.booking WHERE b.company=?',cid).map(e=>[e.booking,{fit:e.fit,note:e.note}]))})
 }
}
