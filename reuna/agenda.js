// Agenda do dono: dia por horário, uma coluna por profissional.
const STEP=15,PX=1.5,weekday=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
let agDay='',agWho=null
const dow=d=>new Date(d+'T12:00Z').getUTCDay()
const minutesOf=v=>{const [h,m]=v.split(':');return 60*h+Number(m)}
const mail=x=>/\.invalid$/.test(x||'')?'Sem e-mail':x
const people=()=>c.team.map((n,i)=>i).filter(i=>!c.people?.[i].off)
// Quem saiu da equipe ainda aparece nos dias em que atendeu.
const columns=()=>c.team.map((n,i)=>i).filter(i=>(!c.people?.[i].off||state.jobs.some(j=>j.staff===i&&j.day===agDay&&j.status!=='cancelado'))&&(agWho===null||agWho===i))
function lanes(list){
 let group=[],end=-1
 const close=()=>{const n=Math.max(0,...group.map(x=>x.lane+1));group.forEach(x=>x.of=n);group=[]}
 for(const x of list.sort((a,b)=>a.start-b.start||a.end-b.end)){
  if(x.start>=end){close();end=-1}
  const taken=group.filter(y=>y.end>x.start).map(y=>y.lane)
  x.lane=0;while(taken.includes(x.lane))x.lane++
  group.push(x);end=Math.max(end,x.end)
 }
 close();return list
}
function company(){
 agDay ||= state.today
 if(agWho!==null&&!people().includes(agWho))agWho=null
 const first=plus(agDay,-dow(agDay)),cols=columns()
 const list=state.jobs.filter(j=>j.day===agDay&&j.status!=='cancelado'&&cols.includes(j.staff)),blocks=state.blocks.filter(b=>b.day===agDay)
 const from=60*Math.floor(Math.min(c.open,...list.map(j=>j.start))/60),to=60*Math.ceil(Math.max(c.end,...list.map(j=>j.end))/60)
 const y=m=>(m-from)*PX,open=c.week.includes(dow(agDay)),month=new Date(agDay+'T12:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})
 const hours=[];for(let t=from;t<=to;t+=60)hours.push(t)
 const cell=i=>{
  let html=''
  if(agDay>=state.today)for(let t=from;t<to;t+=STEP)html+=`<button type=button tabindex=-1 class=agSlot data-act=agslot data-id="${i}-${t}" style="top:${y(t)}px;height:${STEP*PX}px" aria-label="${time(t)} com ${esc(c.team[i])}"></button>`
  const off=(a,b)=>b>a?`<i class=agOff style="top:${y(a)}px;height:${(b-a)*PX}px"></i>`:''
  html+=open?off(from,c.open)+off(c.end,to):off(from,to)
  for(const b of blocks)if(b.staff===null||b.staff===i){const a=Math.max(b.start,from),z=Math.min(b.end,to);if(z>a)html+=`<button type=button class=agBlock data-act=agblocked data-id=${b.id} style="top:${y(a)}px;height:${(z-a)*PX}px">Bloqueado${b.note?' · '+esc(b.note):''}</button>`}
  for(const j of lanes(list.filter(j=>j.staff===i).map(j=>({...j})))){
   const late=j.status==='marcado'&&(j.day<state.today||j.day===state.today&&j.end<=state.now)
   html+=`<button type=button class="agJob ${j.status!=='marcado'?'done':late?'late':''}" data-act=agopen data-id=${j.id} style="top:${y(j.start)}px;height:${Math.max(20,(j.end-j.start)*PX-2)}px;left:${100*j.lane/j.of}%;width:calc(${100/j.of}% - 3px)"><b>${time(j.start)} ${esc(j.name)}</b><span>${esc(c.services[j.svc].title)}${state.extras[j.id]?.fit?' · Encaixe':''}${j.status!=='marcado'?' · Concluído':late?' · Concluir':''}</span></button>`
  }
  return html
 }
 const now=agDay===state.today&&state.now>=from&&state.now<=to?`<i class=agNow style="top:${y(state.now)}px"></i>`:''
 return `${todayOverview()}<section class=agenda><div class=agTop><h2>${month[0].toUpperCase()+month.slice(1)}</h2><div>${btn('Hoje','agday',state.today)}<label class=agPick>Ir para a data<input type=date id=agPick value="${agDay}"></label></div></div>
 <div class=agWeek><button type=button data-act=agday data-id="${plus(agDay,-7)}" aria-label="Semana anterior">‹</button>${weekday.map((n,i)=>{const d=plus(first,i),busy=state.jobs.some(j=>j.day===d&&j.status==='marcado');return `<button type=button data-act=agday data-id="${d}" ${d===agDay?'aria-current=date':''} class="${d===state.today?'today ':''}${c.week.includes(i)?'':'shut'}"><small>${n}</small>${+d.slice(8)}<i class="${busy?'dot':''}"></i></button>`}).join('')}<button type=button data-act=agday data-id="${plus(agDay,7)}" aria-label="Próxima semana">›</button></div>
 <div class="row crmTeam"><p class=agInfo>${weekday[dow(agDay)]}, ${fmt(agDay)} · ${list.length} ${list.length===1?'atendimento':'atendimentos'}${open?'':' · Fechado nesse dia'}</p>
 ${people().length>1?`<select aria-label="Filtrar por profissional" id=agTeam><option value="">Toda a equipe</option>${people().map(i=>`<option value="${i}" ${agWho===i?'selected':''}>${esc(c.team[i])}</option>`).join('')}</select>`:''}</div>
 ${cols.length>2?'<small class=crmSwipe>Deslize para ver a equipe →</small>':''}
 <div class=agScroll><div class=agGrid style="grid-template-columns:48px repeat(${cols.length},minmax(var(--agWidth,132px),1fr))"><span></span>${cols.map(i=>'<b class=agName>'+esc(c.team[i])+'</b>').join('')}
 <div class=agHours style="height:${y(to)}px">${hours.map(t=>`<small style="top:${y(t)}px">${time(t)}</small>`).join('')}</div>${cols.map(i=>`<div class=agCol style="height:${y(to)}px;background-size:100% ${60*PX}px">${cell(i)}${now}</div>`).join('')}</div></div>
 </section>
 <details><summary>Todas as reservas em aberto · ${active().length}</summary>${jobs(active())}</details><details><summary>Histórico e cancelamentos</summary>${jobs(state.jobs.filter(j=>j.status!=='marcado'))}</details>`
}
function sheet(title,html){
 $('sheet')?.remove()
 main.insertAdjacentHTML('beforeend',`<dialog id=sheet aria-labelledby=sheetTitle><div class=row><h2 id=sheetTitle>${title}</h2><button type=button data-act=agclose aria-label="Fechar">✕</button></div>${html}<p class=sheetError role=alert></p></dialog>`)
 $('sheet').showModal()
}
const who=(k,all)=>`<label>Profissional<select name=staff>${all?'<option value="">Toda a equipe</option>':''}${people().map(i=>`<option value=${i} ${k===i?'selected':''}>${esc(c.team[i])}</option>`).join('')}</select></label>`
const when=(day,start,last)=>`<label>Data<input type=date name=day required min=${state.today} max=${plus(state.today,366)} value="${day}"></label><div class=inline><label>Início<input type=time name=start required value="${time(start)}"></label>${last}</div>`
const newFields=()=>field('Nome do cliente','name')+opt('Celular com DDD · opcional','phone','','tel')
function clientOptions(q=''){
 q=q.trim().toLowerCase()
 const list=state.clients.filter(x=>(x.name+' '+(x.whatsapp||'')+' '+(x.phone||'')).toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name))
 return `<option value="">${list.length?'Escolha o cliente':'Ninguém encontrado'}</option><option value=new>+ Novo cliente</option>${list.map(x=>`<option value=${x.id}>${esc(x.name)}${x.whatsapp||x.phone?' · '+esc(x.whatsapp||x.phone):''}</option>`).join('')}`
}
function startAt(){
 if(agDay>state.today)return c.open
 return Math.min(Math.max(c.open,Math.ceil(state.now/STEP)*STEP),1425)
}
function scheduleSheet(k=agWho,start=startAt(),j=null){
 const day=j?.day>=state.today||!j&&agDay>=state.today?(j?.day||agDay):state.today
 const x=j&&state.extras[j.id],staff=k??people()[0],svc=j?j.svc:Math.max(0,c.services.findIndex((s,i)=>!c.people||c.people[staff].svcs.includes(i)))
 sheet(j?'Mudar horário':'Novo agendamento',`<form id="schedule${j?'-'+j.id:''}">${j?`<p><b>${esc(j.name)}</b> · ${esc(c.services[svc].title)}</p><input type=hidden name=svc value=${svc}>`:`<label>Buscar cliente<input type=search id=agFind placeholder="Nome ou celular"></label><label>Cliente<select name=client required>${clientOptions()}</select></label><div id=agNew hidden>${newFields()}</div><label>Serviço<select name=svc>${choice(svc)}</select></label>`}
 ${who(staff)}${when(day,start,`<label>Duração · minutos<input type=number name=minutes required min=5 max=720 step=5 value="${j?j.end-j.start:c.services[svc].minutes}"></label>`)}<p id=agEnd class=muted></p>
 ${cb('fit','Encaixe · marca mesmo com horário ocupado, bloqueado ou fora do expediente',x?.fit)}<label>Observação interna · o cliente não vê<textarea name=note maxlength=300>${esc(x?.note||'')}</textarea></label>${send(j?'Salvar mudança':'Agendar')}</form>`)
 $('sheet').querySelectorAll('#agNew input').forEach(i=>i.disabled=true)
 staffOptions(staff);endLabel()
}
function staffOptions(keep){
 const f=$('sheet').querySelector('form'),svc=+f.svc.value,list=people().filter(i=>!c.people||c.people[i].svcs.includes(svc))
 f.staff.innerHTML=list.map(i=>`<option value=${i} ${i===keep?'selected':''}>${esc(c.team[i])}</option>`).join('')
}
function endLabel(){
 const f=$('sheet')?.querySelector('form');if(!f?.minutes||!f.start.value)return
 const end=minutesOf(f.start.value)+Number(f.minutes.value)
 $('agEnd').textContent=end<=1440?'Termina às '+time(end)+'.':'Passa da meia-noite. Diminua a duração.'
}
function blockSheet(k=agWho,start=startAt()){
 sheet('Bloquear horário',`<form id=block><p>Ninguém consegue reservar nesse período.</p>${who(k,true)}${when(agDay>=state.today?agDay:state.today,start,`<label>Fim<input type=time name=end required value="${time(Math.min(start+60,1439))}"></label>`)}${cb('whole','Dia inteiro',false)}${opt('Motivo · opcional','note')}${send('Bloquear')}</form>`)
}
function jobSheet(id){
 const j=state.jobs.find(x=>x.id===id),x=state.extras[id],p=state.clients.find(y=>y.id===j.client),n=String(p?.whatsapp||p?.phone||'').replace(/\D/g,'')
 sheet('Atendimento',`${item(j)}${x?.fit?'<span class="pill">Encaixe</span>':''}${x?.note?'<p><b>Observação</b><br>'+esc(x.note)+'</p>':''}<div>${j.status==='marcado'?btn('Mudar horário','agmove',id,'action'):''}${n.length>=10?`<a class=btn target=_blank rel="noopener noreferrer" href="https://wa.me/${n.length>11?n:'55'+n}">Abrir WhatsApp</a>`:''}</div>`)
}
async function agendaAct(act,el){
 const id=el.dataset.id
 if(act==='agclose')$('sheet').remove()
 else if(act==='agday'||act==='agwho'){if(act==='agday')agDay=id;else agWho=id===''?null:+id;paint();centerDay()}
 else if(act==='agplus')sheet('Adicionar',`<div class=agMenu>${btn('Agendar horário','agbook')+btn('Bloquear horário','agblock')+btn('Novo cliente','agclient')}</div>`)
 else if(act==='agslot'){const [k,t]=id.split('-').map(Number);sheet(esc(c.team[k])+' · '+time(t),`<div class=agMenu>${btn('Agendar horário','agbook',id)+btn('Bloquear horário','agblock',id)}</div>`)}
 else if(act==='agbook'||act==='agblock'){const open=act==='agbook'?scheduleSheet:blockSheet;if(id)open(...id.split('-').map(Number));else open()}
 else if(act==='agclient')sheet('Novo cliente',`<form id=client>${newFields()}${send('Cadastrar')}</form>`)
 else if(act==='agopen')jobSheet(+id)
 else if(act==='agmove'){const j=state.jobs.find(x=>x.id===+id);scheduleSheet(j.staff,j.start,j)}
 else if(act==='agblocked'){const b=state.blocks.find(x=>x.id===+id);sheet('Horário bloqueado',`<p>${fmt(b.day)} · ${time(b.start)} às ${time(b.end)}<br>${b.staff===null?'Toda a equipe':esc(c.team[b.staff])}${b.note?'<br>'+esc(b.note):''}</p>${btn('Liberar horário','unblock',b.id,'action')}`)}
}
function agendaData(op,f,fd,data){
 if(op==='client')return {name:data.name,phone:data.phone}
 const staff=data.staff===''?null:+data.staff,start=data.start?minutesOf(data.start):0
 if(op==='block')return {day:data.day,staff,start:fd.has('whole')?0:start,end:fd.has('whole')?1440:minutesOf(data.end),note:data.note}
 return {id:data.id,day:data.day,staff,start,minutes:+data.minutes,svc:+data.svc,client:data.client==='new'?null:Number(data.client),name:data.name,phone:data.phone,note:data.note,fit:fd.has('fit')}
}
// Rola até o primeiro horário útil do dia.
function centerDay(){
 const box=document.querySelector('.agScroll');if(!box)return
 const mark=box.querySelector('.agNow')||box.querySelector('.agJob')
 if(mark)box.scrollTop=Math.max(0,parseFloat(mark.style.top)-115)
}
document.addEventListener('input',e=>{
 if(e.target.id==='agFind'){const f=e.target.form,was=f.client.value;f.client.innerHTML=clientOptions(e.target.value);f.client.value=was;if(!f.client.value)f.client.value='';f.client.dispatchEvent(new Event('change',{bubbles:true}))}
 if(['start','minutes'].includes(e.target.name))endLabel()
})
document.addEventListener('change',e=>{
 if(e.target.id==='agTeam'){agWho=e.target.value===''?null:+e.target.value;paint();centerDay();return}
 if(e.target.id==='agPick'&&e.target.value){agDay=e.target.value;paint();centerDay();return}
 const f=e.target.closest?.('#sheet form');if(!f)return
 if(e.target.name==='client'){const on=e.target.value==='new';$('agNew').hidden=!on;$('agNew').querySelectorAll('input').forEach(i=>i.disabled=!on)}
 if(e.target.name==='svc'){staffOptions(+f.staff.value);f.minutes.value=c.services[+f.svc.value].minutes;endLabel()}
 if(e.target.name==='whole')for(const n of ['start','end'])f[n].disabled=e.target.checked
})
