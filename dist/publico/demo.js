const ReunaDemo=(()=>{
const models={
 cabelo:['Studio Âmbar','Cabeleireiro','#70412d','Lívia',['Corte reto',115,60,60],['Mechas caramelo',360,180,90],['Escova modelada',95,45,14]],
 barbearia:['Barbearia Atlas','Barbearia','#233c45','Caio',['Corte clássico',65,45,21],['Barba com toalha quente',48,30,14],['Corte e barba',99,75,21]],
 sobrancelhas:['Arco Studio','Sobrancelhas','#592d53','Malu',['Design de sobrancelhas',65,35,21],['Design com henna',90,50,21],['Brow lamination',150,60,35]],
 massagem:['Casa Serena','Massoterapia','#345244','Laura',['Massagem relaxante',160,60,14],['Massagem expressa',80,30,7],['Reflexologia',110,45,14]],
 fisio:['Movimento','Fisioterapia','#274570','Beatriz',['Sessão individual',150,50,0],['Avaliação inicial',190,60,0],['Pilates individual',125,50,0]]
}
const day=(d,n)=>new Date(Date.parse(d+'T12:00Z')+86400000*n).toISOString().slice(0,10)
function date(){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,p.value]))
 return {today:parts.year+'-'+parts.month+'-'+parts.day,now:60*parts.hour+Number(parts.minute)}
}
function save(key,edit){
 return new Promise((resolve,reject)=>{
 const req=indexedDB.open('reuna-demonstracao',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('dados')
 req.onerror=()=>reject(req.error)
 req.onsuccess=()=>{
 const db=req.result,tx=db.transaction('dados','readwrite'),s=tx.objectStore('dados'),r=s.get(key)
 let result
 tx.oncomplete=()=>{db.close();resolve(result)}
 tx.onabort=()=>{db.close();reject(tx.error||Error('Não foi possível salvar neste navegador.'))}
 r.onsuccess=()=>{try{let o=r.result||{};result=edit(o);if(o.upgraded||!['messages','rates','slots','state'].includes(result?.read)||!r.result){delete o.upgraded;s.put(o,key)}}catch(e){reject(e);tx.abort()}}
 }
 })
}
function check(ok,msg='Confira os dados informados.'){if(!ok)throw Error(msg)}
function sales(op,b){
 const ref=op==='start'?crypto.randomUUID():b.ref
 return save('pedido-'+ref,o=>{
 if(op==='start')Object.assign(o,{ref,name:b.name,owner:b.owner,email:b.email,plan:0})
 check(o.ref,'Abra este pedido no navegador em que preencheu o briefing.')
 if(op==='export'&&o.agenda)return {...o.agenda.cfg,owner:o.owner,email:o.email};
 if(op==='finish'&&!o.slug){
 const cfg=b.cfg,n=cfg.services.length,t=cfg.team.length
 o.plan=t>4||n>20?2:t>1||n>10?1:0
 o.name=cfg.name;o.slug='agenda-'+ref;cfg.slug=o.slug;o.agenda=initial(cfg,false)
 }
 return {ref,name:o.name,owner:o.owner,plan:o.plan,slug:o.slug}
 })
}
function initial(cfg,example){
 let {today}=date(),jobs=[],name=cfg.slug==='barbearia'?'Rafa':'Marina'
 if(example){
 let repeat=cfg.services[0].repeat
 let next=day(today,1)
 if(new Date(next+'T12:00Z').getUTCDay()===0)next=day(next,1)
 jobs=[{id:1,client:1,name,day:day(next,-(repeat||10)),due:repeat?next:null,notice:!!repeat,stamp:cfg.club?1:0,svc:0,staff:0,start:600,status:'concluído'},
 {id:2,client:2,name:'Alex',day:day(today,-23),due:repeat?day(today,-2):null,svc:1,staff:0,start:720,status:'concluído'},
 {id:3,client:3,name:'Sam',day:next,svc:2,staff:0,start:900,status:'marcado'}]
 for(let j of jobs){j.end=j.start+cfg.services[j.svc].minutes;if(j.status==='concluído')j.done=j.day}
 }
 return {cfg,jobs,cliente:{name,email:'cliente@example.invalid'},empresa:{name:cfg.team[0],email:'agenda@example.invalid'},tickets:[]}
}
async function api(slug,role,op,b){
 let model
 if(slug==='virela')model=await virela()
 else if(Object.hasOwn(models,slug)){
 let [name,sector,color,owner,...svcs]=models[slug]
 model={name,sector,color,slug,team:[owner],services:svcs.map(([title,price,minutes,repeat])=>({title,price,minutes,repeat})),photos:[{svc:0,caption:'@capa',src:'/publico/'+slug+'0.jpg'},...svcs.map(([caption],svc)=>({svc,caption,src:'/publico/'+slug+(svc+1)+'.jpg'}))],open:540,end:1080,week:[1,2,3,4,5,6],club:slug==='barbearia',policy:'Remarque com 24 horas de antecedência.'}
 }
 const key=model?'modelo-'+slug:'pedido-'+slug.slice(7)
 return save(key,o=>{
 if(!o.agenda&&model)o.agenda=initial(model,true)
 if(model&&slug!=='virela'&&o.agenda.cfg.photos.some(p=>p.src==='/publico/'+slug+'.svg')){
 const cfg=o.agenda.cfg
 const existing=cfg.photos.filter(p=>!p.src.endsWith('.svg'))
 cfg.photos=existing.length?[model.photos[0],...existing]:model.photos
 if(slug==='fisio'&&cfg.team[0]==='Bruno')cfg.team[0]='Beatriz'
 o.upgraded=true
 }
 check(o.agenda&&o.agenda.cfg.slug===slug,'Agenda disponível apenas no navegador que criou a demonstração.')
 const a=o.agenda,c=a.cfg,customer=role==='cliente',p=a[role],{today,now}=date()
 const jobs=a.jobs.filter(j=>!customer||j.client===1),j=jobs.find(x=>x.id===b.id)
 const messages=jobs.filter(x=>x.client===1&&((x.notice&&x.due&&x.due<=day(today,1))||(x.consent&&x.status==='marcado'&&x.day>=today&&x.day<=day(today,1)))).map(x=>({tag:x.id,day:today,body:x.due?'Seu retorno de '+c.services[x.svc].title+' está próximo.':'Horário marcado · '+c.services[x.svc].title,svc:x.due?x.svc:null}))
 if(a.cliente.greeting&&a.cliente.birthday===today.slice(5))messages.push({tag:'aniversario',day:today,body:'Feliz aniversário! Com carinho, '+c.name})
 const dow=new Date(today+'T12:00Z').getUTCDay()
 if(a.cliente.tips&&(c.frequency>=1&&dow===2||c.frequency===2&&dow===5))messages.push({tag:'dica',day:today,body:dow===2?c.tip:c.tip2})
 if(!a.ledger){
 const yesterday=day(today,-1)
 if(model){
 const svc=c.services[0],start=c.open
 if(c.week.includes(dow)&&start+svc.minutes<=c.end&&!a.jobs.some(x=>x.day===today&&x.staff===0&&x.status!=="cancelado"&&x.start<start+svc.minutes&&x.end>start))a.jobs.push({id:a.jobs.length+1,client:4,name:'Lia',day:today,svc:0,staff:0,start,end:start+svc.minutes,status:'marcado',consent:true,cents:Math.round(svc.price*100)})
 }
 a.ledger=model?[
 {id:3,day:today,kind:'saída',label:'Materiais',cents:3200,method:'Pix'},
 {id:2,day:today,kind:'entrada',label:'Venda de produto',client:2,cents:6500,method:'Crédito'},
 {id:1,day:yesterday,kind:'entrada',label:c.services[0].title,client:1,booking:1,cents:Math.round(c.services[0].price*100),method:'Pix'}]:[]
 o.upgraded=true
 }
 for(const row of a.jobs)row.cents??=Math.round(c.services[row.svc].price*100)
 if(op==='entry'&&!customer){
 const booked=b.booking?a.jobs.find(x=>x.id===b.booking):null
 if(b.booking)check(booked?.done&&!a.ledger.some(x=>!x.voided&&x.booking===b.booking),'Confira se o atendimento já foi pago.')
 const line=booked?{...b,kind:'entrada',label:c.services[booked.svc].title,cents:booked.cents,client:booked.client}:b
 check(line.cents>0&&line.day<=today&&line.label.trim())
 a.ledger.unshift({...line,id:a.ledger.length+1})
 return {ok:true}
 }
 if(op==='voidentry'&&!customer){const line=a.ledger.find(x=>x.id===b.id);check(line&&!line.voided);line.voided=Date.now();return {ok:true}}
 if(op==='state'){
 const clients=[{...a.cliente,id:1},...(model?[{id:2,name:'Alex',email:'alex@example.invalid'},{id:3,name:'Sam',email:'sam@example.invalid'},{id:4,name:'Lia',email:'lia@example.invalid'}]:[])]
 return {read:op,today,now,cfg:c,profile:p,name:p.name,email:p.email,messages,jobs:customer?a.jobs.filter(x=>x.client===1):a.jobs,tickets:a.tickets,demos:[c],clients,ledger:customer?[]:a.ledger,methods:['Pix','Dinheiro','Débito','Crédito','Transferência','Outro']}
 }
 if(op==='rates')return c.services.map(s=>s.price)
 if(op==='messages')return messages
 if(op==='slots'||op==='book'){
 const svc=c.services[b.svc],options=[]
 if(c.week.includes(new Date(b.day+'T12:00Z').getUTCDay())&&b.day>=today){
 for(let i=c.open;i+svc.minutes<=c.end;i+=15)if((b.day!==today||i>now)&&!a.jobs.some(x=>x!==j&&x.status==='marcado'&&x.day===b.day&&(x.client===1||x.staff===b.staff)&&x.start<i+svc.minutes&&x.end>i))options.push(i)
 }
 if(op==='slots')return {read:op,options}
 check(options.includes(b.start)&&(!b.id||j?.status==='marcado'),'Escolha outro horário.')
 check(!jobs.some(x=>x!==j&&x.svc===b.svc&&x.status==='marcado'),'Você já agendou este serviço.')
 const item=j||{id:a.jobs.length+1,client:1,name:p.name,cents:svc.price*100}
 if(!j)a.jobs.unshift(item)
 Object.assign(item,{svc:b.svc,staff:b.staff,day:b.day,start:b.start,end:b.start+svc.minutes,status:'marcado',consent:b.consent})
 jobs.filter(x=>x.svc===b.svc&&x.due).forEach(x=>{x.due=null;x.notice=false})
 }else if(op==='off'){j.notice=j.consent=false}
 else if(op==='cancel'){j.status='cancelado';j.notice=j.consent=false}
 else if(op==='finish'){check(j.status==='marcado');Object.assign(j,{status:'concluído',done:today,stamp:+!!c.club,due:b.days?day(today,b.days):null,notice:j.consent&&b.days>0})}
 else if(op==='return')j.due=b.day
 else if(op==='catalog')c.services.forEach((s,i)=>s.price=b.values[i]/100)
 else if(op==='settings'){check(b.week.length&&c.services.every(s=>s.minutes<=b.end-b.open));Object.assign(c,b)}
 else if(op==='tips')Object.assign(c,b)
 else if(op==='brand'){check(!b.maps||/^https:\/\//.test(b.maps));for(const k of ['logo','photos','color','address','phone','maps','whatsapp'])c[k]=b[k]}
 else if(op==='profile'){Object.assign(p,b);if(customer)jobs.forEach(x=>x.name=p.name)}
 else if(op==='ticket')a.tickets.unshift({slug,body:b.text,id:a.tickets.length+1,day:today})
 else throw Error('Opção indisponível na demonstração.')
 return {ok:true}
 })
}
let data
function virela(){return data??=fetch('/publico/virela.json').then(r=>r.json())}
return {api,sales,models}
})()
