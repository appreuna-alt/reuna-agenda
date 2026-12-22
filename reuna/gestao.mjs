import push from 'web-push'
import fs from 'node:fs'
export function gestao({db,dir,all,one,run,check,today,plus,clock,tx,inbox}){
 db.exec(`CREATE TABLE IF NOT EXISTS caixa(id INTEGER PRIMARY KEY,company INTEGER NOT NULL REFERENCES companies,day TEXT,kind TEXT,cents INTEGER,method TEXT,label TEXT,client INTEGER,booking INTEGER,voided INTEGER,nonce TEXT,UNIQUE(company,nonce));
 CREATE UNIQUE INDEX IF NOT EXISTS pagamento ON caixa(booking) WHERE voided IS NULL;
 CREATE INDEX IF NOT EXISTS extrato ON caixa(company,day);
 CREATE TABLE IF NOT EXISTS devices(endpoint TEXT PRIMARY KEY,company INTEGER,uid INTEGER,sub TEXT);
 CREATE TABLE IF NOT EXISTS morning(company INTEGER,day TEXT,body TEXT,PRIMARY KEY(company,day));
 CREATE TABLE IF NOT EXISTS deliveries(endpoint TEXT,day TEXT,status TEXT, PRIMARY KEY(endpoint,day));`)
 const file=dir+'/push-keys.json'
 if(!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify(push.generateVAPIDKeys()),{flag:'wx',mode:0o600})
 const keys=JSON.parse(fs.readFileSync(file))
 push.setVapidDetails('mailto:appreuna@gmail.com',keys.publicKey,keys.privateKey)
 const methods=['Pix','Dinheiro','Débito','Crédito','Transferência','Outro']
 const brl=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
 function summary(cid,day){
 const before=plus(day,-1)
 const cash=one("SELECT coalesce(sum(case when kind='entrada' then cents else -cents end),0) net FROM caixa WHERE company=? AND day=? AND voided IS NULL",cid,before)
 const agenda=one("SELECT count(*) n,coalesce(sum(p.cents),0) total FROM bookings b JOIN prices p ON p.booking=b.id WHERE company=? AND day=? AND status!='cancelado'",cid,day)
 const late=one("SELECT count(distinct b.client) n FROM visits v JOIN bookings b ON b.id=v.booking WHERE b.company=? AND v.due<? AND NOT EXISTS(SELECT 1 FROM bookings s WHERE s.company=b.company AND s.client=b.client AND s.svc=b.svc AND s.status='marcado' AND s.day>=?)",cid,day,day)
 const pending=one("SELECT count(*) n FROM bookings b JOIN prices p ON p.booking=b.id WHERE company=? AND status='concluído' AND p.cents>0 AND NOT EXISTS(SELECT 1 FROM caixa WHERE booking=b.id AND voided IS NULL)",cid)
 let body='Hoje · '+agenda.n+' atendimento(s) na agenda, '+brl(agenda.total)+' em serviços. Saldo de ontem · '+brl(cash.net)+'. '+late.n+' cliente(s) com retorno atrasado. '+pending.n+' atendimento(s) sem baixa.'
 // Regressão por vizinhos próximos, somente dias anteriores desta empresa.
 const dow=d=>new Date(d+'T12:00Z').getUTCDay()
 const history=all("SELECT day,count(*) n,sum(status='concluído') done FROM bookings WHERE company=? AND day>=? AND day<? AND status!='cancelado' GROUP BY day",cid,plus(day,-120),day)
 if(history.length>=14&&agenda.n){
 const neighbors=history.map(x=>({...x,distance:Math.abs(x.n-agenda.n)+(dow(x.day)===dow(day)?0:2)})).sort((a,b)=>a.distance-b.distance).slice(0,7)
 const prediction=neighbors.reduce((s,x)=>s+x.done,0)/neighbors.length
 body+=' Estimativa para hoje · '+prediction.toFixed(1).replace('.',',')+' atendimentos concluídos, com base em 7 dias semelhantes.'
 }
 return body
 }
 const destination=d=>d.role==='cliente'?'/cliente?empresa='+encodeURIComponent(d.slug)+'&avisos=1':'/empresa'
 async function deliver(d,key,payload){
  if(!run("INSERT OR IGNORE INTO deliveries VALUES(?,?,'pendente')",d.endpoint,key).changes)return
  try{
   await push.sendNotification(JSON.parse(d.sub),JSON.stringify({...payload,url:destination(d)}),{TTL:900,timeout:10000})
   run("UPDATE deliveries SET status='aceito' WHERE endpoint=? AND day=?",d.endpoint,key)
  }catch(e){
   if([404,410].includes(e.statusCode))run('DELETE FROM devices WHERE endpoint=? AND uid=?',d.endpoint,d.uid)
   if(e.statusCode===429||e.statusCode>=500)run('DELETE FROM deliveries WHERE endpoint=? AND day=?',d.endpoint,key)
   else run("UPDATE deliveries SET status='falhou' WHERE endpoint=? AND day=?",d.endpoint,key)
  }
 }
 let busy=false
 async function morning(){
 if(busy||clock()<420||clock()>=1200)return
 busy=true
 try{
 const day=today()
 for(const {id,name} of all("SELECT id,json_extract(cfg,'$.name') name FROM companies WHERE active=1")){
 if(!one('SELECT 1 FROM morning WHERE company=? AND day=?',id,day))run('INSERT OR IGNORE INTO morning VALUES(?,?,?)',id,day,summary(id,day))
 for(const d of all("SELECT d.*,u.role,u.name,u.company AS tenant,c.slug FROM devices d JOIN users u ON d.uid=u.id AND d.company=u.company JOIN companies c ON c.id=d.company WHERE d.company=?",id)){
  const current=one('SELECT c.cfg FROM devices d JOIN companies c ON c.id=d.company WHERE endpoint=? AND uid=? AND c.active=1',d.endpoint,d.uid)
  if(!current)continue
  if(d.role==='empresa'&&clock()<720){
   await deliver(d,day,{title:'Bom dia · '+name,body:one('SELECT body FROM morning WHERE company=? AND day=?',id,day).body.split(', ')[0]+'. Abra seu resumo de caixa e retornos.',tag:'resumo'})
  }else if(d.role==='cliente'&&clock()>=540){
   const cfg=JSON.parse(current.cfg)
   const items=inbox({id:d.uid,company:id,name:d.name},cfg,day).filter(m=>m.day===day)
   if(items.length)await deliver(d,day+'-cliente-'+d.uid,{title:name,body:items.some(m=>m.tag.startsWith('retorno-'))?'Está na hora do seu retorno. Escolha seu horário.':'Você tem um novo aviso na sua agenda.',tag:'avisos'})
  }
 }
 }
 run('DELETE FROM deliveries WHERE day<?',plus(day,-30))
 run('DELETE FROM morning WHERE day<?',plus(day,-30))
 }catch{console.warn('Resumo diário indisponível')}finally{busy=false}
 }
 setInterval(morning,60000).unref()
 setImmediate(morning)
 return {
 morning,pushKey:keys.publicKey,
 async testDevice(cid,uid,endpoint){
  const d=one('SELECT d.*,u.role,c.slug FROM devices d JOIN users u ON u.id=d.uid JOIN companies c ON c.id=d.company WHERE d.company=? AND d.uid=? AND endpoint=? AND c.active=1',cid,uid,endpoint)
  check(d,'Ative os avisos neste aparelho primeiro.',409)
  try{await push.sendNotification(JSON.parse(d.sub),JSON.stringify({title:'Reúna',body:'Teste de avisos. Toque para abrir sua agenda.',url:destination(d),tag:'teste'}),{TTL:120,timeout:10000})}
  catch{check(false,'O serviço de notificações recusou o teste. Reative os avisos.',409)}
  return {ok:true}
 },
 state(cid){
 const day=today()
 return {ledger:all('SELECT * FROM caixa WHERE company=? ORDER BY day DESC,id DESC',cid),methods,pushKey:keys.publicKey,summary:summary(cid,day),morning:one('SELECT body FROM morning WHERE company=? AND day=?',cid,day)?.body}
 },
 change(cid,uid,c,op,b){
 if(op==='device'){
 const endpoint=String(b.endpoint),url=new URL(endpoint)
 check(url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&/^(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(url.hostname),'Navegador sem suporte para estes avisos.',400)
 check(typeof b.enable==='boolean'&&endpoint.length<2500)
 if(b.enable){
 check(/^[a-zA-Z0-9_-]{22}$/.test(b.keys?.auth||'')&&/^[a-zA-Z0-9_-]{87}$/.test(b.keys?.p256dh||''))
 run('INSERT OR REPLACE INTO devices VALUES(?,?,?,?)',endpoint,cid,uid,JSON.stringify({endpoint,keys:{auth:b.keys.auth,p256dh:b.keys.p256dh}}))
 }else run('DELETE FROM devices WHERE endpoint=? AND company=? AND uid=?',endpoint,cid,uid)
 return {ok:true}
 }
 if(op==='voidentry'){
 check(run('UPDATE caixa SET voided=? WHERE id=? AND company=? AND voided IS NULL',Date.now(),b.id,cid).changes,'Lançamento já estornado.',409)
 return {ok:true}
 }
 const {day,method,nonce}=b
 check(typeof nonce==='string'&&/^[a-f0-9-]{36}$/.test(nonce))
 if(one('SELECT id FROM caixa WHERE company=? AND nonce=?',cid,nonce))return {ok:true}
 check(/^\d{4}-\d\d-\d\d$/.test(day)&&day<=today()&&day>='2000-01-01'&&plus(day,0)===day&&methods.includes(method),'Confira a data e a forma de pagamento.',400)
 let {kind,label,cents,client,booking}=b
 if(booking){
 const j=one("SELECT b.client,b.svc,p.cents FROM bookings b JOIN prices p ON p.booking=b.id WHERE b.id=? AND b.company=? AND status='concluído'",booking,cid)
 check(j&&!one('SELECT id FROM caixa WHERE booking=? AND voided IS NULL',booking),'Confira o atendimento. Ele pode já estar pago.',409)
 client=j.client;cents=j.cents;kind='entrada';label=c.services[j.svc].title
 }
 check(['entrada','saída'].includes(kind)&&Number.isSafeInteger(cents)&&cents>0&&cents<=99999999&&typeof label==='string'&&label.trim()&&label.length<=100,'Revise o valor e a descrição.',400)
 if(client)check(one("SELECT id FROM users WHERE id=? AND company=? AND role='cliente'",client,cid))
 run('INSERT INTO caixa(company,day,kind,cents,method,label,client,booking,nonce) VALUES(?,?,?,?,?,?,?,?,?)',cid,day,kind,cents,method,label.trim(),client||null,booking||null,nonce)
 return {ok:true}
 }
 }
}
