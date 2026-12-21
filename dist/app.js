const $=id=>document.getElementById(id),main=$('main'),role=location.pathname.startsWith('/empresa')?'empresa':'cliente',labels={admin:'Administração geral',empresa:'Minha empresa',cliente:'Área do cliente'}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const fmt=x=>x.split('-').reverse().join('/'),time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
const money=x=>x.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),plus=(d,n)=>{let x=new Date(d+'T12:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
const btn=(text,action,id='',cls='')=>`<button type=button data-act="${action}" data-id="${id}" class="${cls}">${text}</button>`,send=t=>`<button class="action wide">${t}</button>`
const field=(label,n,type='text',v='')=>`<label>${label}<input name="${n}" type="${type}" required value="${esc(v)}" ${type==='password'?'minlength=12 maxlength=128':''}></label>`
const email=field('E-mail','email','email'),pass=field('Senha · mínimo de 12 caracteres','pass','password'),empty='<article>Nada por aqui ainda.</article>'
let state,c,tab=role==='empresa'?1:0,timer,editing,registering=false,request=0
if(role==='empresa'&&location.hash==='#caixa')tab=7
const slug=new URLSearchParams(location.search).get('empresa')||'virela'
$('area').textContent=labels[role]||'Central de acesso'
function toast(t){clearTimeout(timer);$('toast').textContent=t;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4800)}
const other=$('other')
other.href=(role==='cliente'?'/empresa/':'/cliente/')+'?empresa='+encodeURIComponent(slug)
other.textContent=role==='cliente'?'Painel da empresa':'Área da cliente'
async function api(op,data={}){return ReunaDemo.api(slug,role,op,data)}
const stat=(n,t)=>`<article><small>${t}</small><strong class=stat>${n}</strong></article>`
const support=()=>`<h2>Atendimento</h2>${role==='empresa'?'<form id=ticket class=panel><label>Demonstração de atendimento<textarea name=text maxlength=500 required placeholder="Descreva sua dúvida sem dados de clientes"></textarea></label>'+send('Simular pedido neste navegador')+'</form>':''}${state.tickets.map(t=>`<article><em>${esc(t.slug)} · ${t.closed?'Resolvido':'Aberto'}</em><p>${esc(t.body)}</p>${role==='admin'?btn(t.closed?'Reabrir':'Resolver','resolve',t.id):''}</article>`).join('')||empty}`
async function picture(file,logo=false){
 if(!file?.size)return ''
 if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>16000000)throw Error('Use JPG, PNG ou WebP de até 16 MB.')
 let im=await createImageBitmap(file),canvas=document.createElement('canvas')
 let ratio=Math.min(1,(logo?480:1440)/Math.max(im.width,im.height))
 canvas.width=Math.max(1,Math.round(im.width*ratio));canvas.height=Math.max(1,Math.round(im.height*ratio))
 canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);im.close()
 let src=canvas.toDataURL(logo?'image/png':'image/jpeg',.87)
 if(src.length>=1350000)throw Error('Reduza o tamanho da imagem e tente novamente.')
 return src
}
const opt=(l,n,v='',type='text')=>`<label>${l}<input name="${n}" type="${type}" value="${esc(v||'')}"></label>`
const cb=(n,l,on)=>`<label><input type=checkbox name="${n}" ${on?'checked':''}> ${l}</label>`
function profileForm(){
 let p=state.profile
 return `<form id=profile class=panel><h2>Dados da conta</h2>${field('Nome do responsável ou titular','name','text',state.name)+field('E-mail de contato','email','email',state.email)+opt('WhatsApp','whatsapp',p.whatsapp,'tel')+opt('Telefone','phone',p.phone,'tel')}${role==='cliente'?`<label>Aniversário · dia/mês<input name=birthday placeholder="24/08" maxlength=5 pattern="[0-9]{2}/[0-9]{2}" value="${(p.birthday||'').split('-').reverse().join('/')}"></label>${cb('greeting','Quero receber uma mensagem de aniversário',p.greeting)+cb('tips','Quero dicas da empresa até duas vezes por semana',p.tips)}<small>Você pode desligar esses avisos aqui. Lembretes de retorno são autorizados em cada reserva.</small>`:opt('Endereço de contato','address',p.address)}${send('Salvar minha conta')}</form>`
}
function series(){
 let data=state.events,result=[],now=state.today.slice(0,7),month=data[0]?.day.slice(0,7)||now
 while(month<=now){
 let m=new Map(),lost=0
 for(let e of data)if(e.day.slice(0,7)<=month){m.set(e.company,e);if(e.status==='Cancelada'&&e.day.startsWith(month))lost++}
 let active=[...m.values()].filter(x=>x.status==='Ativa'),fee=active.reduce((n,x)=>n+x.fee,0),prev=result.at(-1)
 result.push({month,active:active.length,fee,lost,growth:prev?.fee?((fee/prev.fee-1)*100).toFixed(1).replace('.',',')+'%':'—',delta:prev?.active?((active.length/prev.active-1)*100).toFixed(1).replace('.',',')+'%':'—',change:prev?active.length-prev.active:null})
 month=plus(month+'-01',32).slice(0,7)
 }
 return result
}
function report(){
 let rows=series(),max=Math.max(1,...rows.map(r=>r.fee)),list=state.companies,lost=state.events.filter(x=>x.status==='Cancelada')
 return `<article><h2>Evolução das assinaturas</h2><p>${btn('Exportar empresas · CSV','export')+btn('Exportar evolução · CSV','monthly')}</p>${rows.slice(-12).map(r=>`<div class=list><div class=row><b>${r.month.split('-').reverse().join('/')}</b><b>${money(r.fee/100)}</b></div><div class=track><div style="width:${100*r.fee/max}%"></div></div><small>${r.active} ativas · saldo ${r.change??'—'} · crescimento das contas ${r.delta} · ${r.lost} saídas · variação da mensalidade total ${r.growth}</small></div>`).join('')}<small>Até 12 meses. Cada barra soma os contratos ativos no fim do mês ou até hoje. A primeira referência é o cadastro inicial. Sem cobrança integrada.</small></article><h2>Saídas e acompanhamento · ${lost.length}</h2>${lost.slice().reverse().map(e=>`<article><b>${esc(list.find(x=>x.id===e.company).cfg.name)} · ${fmt(e.day)}</b>${e.reason?'<p>'+esc(e.reason)+'</p>':`<p class=pill>Buscar feedback</p><p>${esc(list.find(x=>x.id===e.company).email)}</p><form id="follow-${e.id}">${field('Motivo informado','reason')+send('Registrar resposta')}</form>`}</article>`).join('')||empty}`
}
function contract(x){
 let k=x.contract
 return `<details><summary>${k.status} · ${money(k.fee/100)}/mês</summary><form id="contract-${x.id}"><label>Assinatura<select name=status>${['Ativa','Pausada','Cancelada'].map(v=>'<option '+(k.status===v?'selected':'')+'>'+v+'</option>').join('')}</select></label><label>Mensalidade<input type=number min=0 step=.01 name=fee required value="${k.fee/100}"></label>${opt('Motivo da saída, se conhecido','reason',k.reason)}<small>Na prévia, a mudança de status não bloqueia as abas. Sem retorno, a saída fica pendente de contato.</small>${send('Salvar assinatura')}</form></details>`
}
function csv(monthly){
 let rows=monthly?[['Mês','Assinaturas ativas','Saldo de contas','Crescimento das contas','Cancelamentos','Mensalidade total (R$)','Crescimento'],...series().map(x=>[x.month,x.active,x.change??'',x.delta,x.lost,(x.fee/100).toFixed(2).replace('.',','),x.growth])]:[['Código','Empresa','Segmento','E-mail','WhatsApp','Telefone','Endereço','Clientes','Status','Mensalidade (R$)','Desde','Motivo','Ação'],...state.companies.map(x=>[x.slug,x.cfg.name,x.cfg.sector,x.email,x.profile.whatsapp||x.cfg.whatsapp,x.profile.phone||x.cfg.phone,x.profile.address||x.cfg.address,x.clients,x.contract.status,(x.contract.fee/100).toFixed(2).replace('.',','),fmt(x.contract.day),x.contract.reason,x.contract.status==='Cancelada'&&!x.contract.reason?'Buscar feedback':'']),['','Total ativo','','','','','',state.companies.reduce((n,x)=>n+x.clients,0),'',(series().at(-1).fee/100).toFixed(2).replace('.',',')]]
 let content=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(';')).join('\r\n')
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+content],{type:'text/csv;charset=utf-8'}));a.download=monthly?'evolucao.csv':'empresas.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
const choice=i=>c.services.map((x,j)=>`<option value=${j} ${j===i?'selected':''}>${esc(x.title)}</option>`).join('')
function gallery(edit=false){
 return `<div class=grid>${(c.photos||[]).map((x,i)=>`<article><img class=photo alt="${esc(x.caption||c.services[x.svc].title)}" src="${x.src}"><h3>${esc(x.caption||c.services[x.svc].title)}</h3><small>${esc(c.services[x.svc].title)} · ${money(c.services[x.svc].price)}</small>${edit?cb('remove'+i,'Remover foto',false):active().some(j=>j.svc===x.svc)?'Já reservado':btn('Agendar este serviço','book',x.svc,'action')}</article>`).join('')}</div>`
}
function brand(){
 return palette()+`<form id=brand class=panel><h2>Vitrine da empresa</h2>${opt('Endereço público','address',c.address)+opt('Link do Google Maps','maps',c.maps,'url')+opt('WhatsApp comercial','whatsapp',c.whatsapp,'tel')+opt('Telefone comercial','phone',c.phone,'tel')+opt('Cor de destaque','color',c.color,'color')}<label>Substituir logotipo<input name=logo type=file accept="image/jpeg,image/png,image/webp"></label>${c.logo?cb('clearlogo','Remover logotipo',false):''}<label>Foto do espaço<input type=file name=room accept="image/jpeg,image/png,image/webp"></label>${cover?cb('removeRoom','Remover capa',false):''}${gallery(true)}<label>Adicionar fotos do serviço · até 8 no total<input type=file name=photos multiple accept="image/jpeg,image/png,image/webp"></label><label>Serviço das novas fotos<select name=svc>${choice(0)}</select></label>${opt('Título das novas fotos','caption')}<small>Use apenas imagens autorizadas. Importe um serviço por vez. As cópias são otimizadas neste navegador.</small>${send('Salvar vitrine')}</form><form id=catalog class=panel><h2>Tabela de preços</h2><small>O catálogo é compartilhado com todos os clientes desta empresa. Reservas existentes mantêm o preço anterior.</small>${c.services.map((s,i)=>`<label>${esc(s.title)} · ${esc(c.slug)}-${i+1}<input name=p${i} type=number min=0 max=99999 step=.01 value="${s.price}" required></label>`).join('')}${send('Atualizar preços')}</form>`
}
function tips(){return `<form class=panel id=tips><h2>Conteúdo semanal</h2><p>Somente para quem autorizou em Conta. O aviso de aniversário é automático no dia escolhido.</p><label>Frequência<select name=frequency>${['Desligado','Terça','Terça e sexta'].map((v,i)=>'<option value='+i+((c.frequency||0)===i?' selected':'')+'>'+v+'</option>').join('')}</select></label>${opt('Dica de terça','tip',c.tip??'Que tal escolher uma referência para a próxima visita? Veja nosso portfólio.')+opt('Dica de sexta','tip2',c.tip2??'Vai mudar o visual? Salve suas inspirações e converse com a nossa equipe.')}<small>Até 220 caracteres por dica. Avisos internos enquanto o servidor local estiver ligado. Sem envio externo.</small>${send('Salvar programação')}</form>`}
function messages(){return `<article><p>Ative aniversário e dicas em Conta. Os lembretes dependem da sua autorização a cada reserva.</p>${state.messages.map(x=>`<div class=list><small>${fmt(x.day)}</small>${esc(x.body)}${x.svc!=null?btn('Escolher horário','book',x.svc):''}</div>`).join('')||'Sem avisos.'}</article>`}
function showcase(){
 let last=state.jobs.filter(j=>j.done).sort((a,b)=>b.done.localeCompare(a.done))[0]
 return `<article class=summary>${last?'<p>Última visita · '+fmt(last.done)+' · '+esc(c.services[last.svc].title)+'</p>':''}<small>${esc(c.address||'')}　${esc(c.whatsapp||c.phone||'')}</small>${c.maps?`<a class=btn href="${esc(c.maps)}" target=_blank rel="noopener noreferrer">Abrir Google Maps ↗</a>`:''}</article>`
}
let dayFilter=''
function daily(){return `<div class=row><label>Agenda por data<input type=date id=filterday value="${dayFilter}"></label><div>${btn('Hoje','today')+btn('Todas','all')}</div></div>`}

function create(){return `<form class=panel id=create><h2>Cadastrar empresa</h2><p>Preencha o <a href="/briefing" target=_blank>briefing ↗</a> e importe o JSON. A prévia cria uma empresa e uma cliente fictícia.</p><label>Arquivo do briefing<input type=file accept=".json" name=file required></label>${send('Criar empresa')}</form>`}
const active=()=>state.jobs.filter(j=>j.status==='marcado').sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start)
function item(j){
 let pending=j.status==='marcado',can=j.day<state.today||j.day===state.today&&j.start<=state.now,s=c.services[j.svc]
 return `<article class=accent><em>${fmt(j.day)}　·　${time(j.start)} – ${time(j.end)}</em><h2>${role==='empresa'?esc(j.name):esc(s.title)}</h2><p>${role==='empresa'?esc(s.title)+' · ':''}${esc(c.team[j.staff])} · ${money(j.cents==null?s.price:j.cents/100)}</p>${pending?`<small>Aviso de retorno ${j.consent?'autorizado':'desligado'}</small>${role==='empresa'?(can?`<form id="finish-${j.id}" class=inline><label>Retorno em dias · 0 sem retorno<input type=number min=0 max=365 required name=days value="${s.repeat}"></label><button class=action>Concluir${c.club?' + 1 selo':''}</button></form>`:''):btn('Remarcar','move',j.id,'action')+(j.consent?btn('Desligar aviso','off',j.id):'')}${btn('Cancelar','cancel',j.id)}`:`<span class=pill>${j.status}${j.stamp?' · +1 selo':''}</span>`}</article>`
}
const jobs=arr=>'<div class=grid>'+(arr.map(item).join('')||empty)+'</div>'
function company(){return morningPanel()+`<div class=row><h2>Agenda</h2><small>${active().length} reservas · Horário de Brasília</small></div>${daily()}${jobs(active().filter(j=>!dayFilter||j.day===dayFilter))}<details><summary>Histórico e cancelamentos</summary>${jobs(state.jobs.filter(j=>j.status!=='marcado'))}</details>`}
function settings(){return `<form id=settings class=panel><h2>Expediente da equipe</h2><div class=days>${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map((d,i)=>`<label><input type=checkbox name=week value=${i} ${c.week.includes(i)?'checked':''}> ${d}</label>`).join('')}</div><div class=inline>${field('Abertura','open','time',time(c.open))+field('Fechamento','end','time',time(c.end))}</div><label>Política de remarcação<textarea name=policy maxlength=500 required>${esc(c.policy)}</textarea></label><label><input type=checkbox name=club ${c.club?'checked':''}> Cartão fidelidade</label>${send('Salvar expediente')}</form><article><h2>Catálogo</h2>${c.services.map(x=>`<p>${esc(x.title)} · ${x.minutes} min · ${money(x.price)}</p>`).join('')}<small>Equipe · ${esc(c.team.join(', '))}</small></article>`}
function clients(){return `<article><h2>Cadastro de clientes</h2><a target=_blank href="/cliente/?empresa=${c.slug}">${location.origin}/cliente/?empresa=${c.slug}</a></article><div class=grid>${state.clients.map(x=>`<article><h3>${esc(x.name)}</h3>${esc(x.email)}<small>${esc(x.whatsapp||x.phone||"")} ${x.birthday?" · Aniversário "+esc(x.birthday.split("-").reverse().join("/")):""}</small><small>${state.jobs.filter(j=>j.client===x.id&&j.status==='concluído').length} visitas concluídas</small></article>`).join('')}</div>`}
const glyphs=[
'<path d="M3 11 12 3l9 8v10H3zM9 21v-8h6v8"/>',
'<path d="M5 3h12a3 3 0 0 1 3 3v3h-4M5 3a3 3 0 0 0-3 3v3h5M5 3c2 0 2 2 2 3v12M17 3c-1 0-1 2-1 3v12M4 18h15a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3ZM10 9h3m-3 4h3"/>',
'<path d="M5 10a7 7 0 0 1 14 0c0 5 2 6 2 7H3c0-1 2-2 2-7M10 20q2 3 4 0M12 2v1"/>',
'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.6"/><path d="m4 18 5-5 3 3 4-5 5 6"/>',
'<circle cx="12" cy="12" r="3"/><path d="m10 2-.7 2.5-2 .9L5 4.3 2.8 8l2 1.7v4.6l-2 1.7L5 19.7l2.3-1.1 2 .9L10 22h4l.7-2.5 2-.9 2.3 1.1 2.2-3.7-2-1.7V9.7l2-1.7L19 4.3l-2.3 1.1-2-.9L14 2z"/>'
]
function glyph(i){return '<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+glyphs[i]+'</svg>'}
function badge(){return state.messages.length?'<b class=count>'+state.messages.length+'</b>':''}
function clientPanel(tabs,body){
 document.body.classList.add('personal')
 let tool=i=>`<button type=button data-act=tab data-id="${i}" title="${tabs[i]}" aria-label="${tabs[i]}" aria-pressed="${tab===i}" class=tool>${glyph(i)}${i===2?'<span id=counter>'+badge()+'</span>':''}</button>`
 let nav=`<nav class=tools><button class=home data-act=tab data-id=0 aria-label="Voltar ao início">${signature()}</button>${[2,1,4].map(tool).join('')}</nav>`
 let top=tab?`<div class=row>${btn('Início','tab',0,'light')}<small>${esc(c.name)}</small></div><h1 class=title>${tabs[tab]}</h1>`:`<div class=heading><span>Olá, ${esc(state.name)}.</span>${(c.photos?.length?btn(glyph(3)+' Portfólio','tab',3,'folio'):'')}</div>`
 main.innerHTML=nav+(tab?'':banner())+top+'<div id=body>'+body()+'</div><div class=row><small>'+esc(state.email)+'</small><div>'+btn('Atualizar','refresh')+'</div></div>'
}
function portfolio(){
 let photos=c.photos||[]
 if(!photos.length)return '<article class=blank>'+glyph(3)+'<h2>Em breve, por aqui</h2><p>A equipe ainda não adicionou fotos. Conheça os serviços disponíveis na agenda.</p>'+btn('Ver agenda','tab',0,'action')+'</article>'
 return '<p class=muted>Toque em uma foto para ver os detalhes e escolher o serviço.</p><div class=portfolio>'+photos.map((p,i)=>`<button class=tile data-act=photo data-id=${i}><img src="${p.src}" alt="${esc(p.caption||c.services[p.svc].title)}"><strong>${esc(p.caption||c.services[p.svc].title)}</strong><small>${money(c.services[p.svc].price)} ↗</small></button>`).join('')+'</div>'
}
function photoOpen(i){
 let x=c.photos[i],s=c.services[x.svc]
 $('body').innerHTML=`<article>${btn('← Todas as fotos','tab',3)}<img class=photo src="${x.src}" alt="${esc(x.caption||s.title)}"><h2>${esc(x.caption||s.title)}</h2><p>${esc(s.title)} · ${s.minutes} min · ${money(s.price)}</p>${active().some(j=>j.svc===x.svc)?btn('Ver minha reserva','tab',0,'action'):btn('Agendar este serviço','book',x.svc,'action')}</article>`
 scrollTo(0,0)
}

let category=-1
const pretty=day=>new Date(day+'T12:00:00').toLocaleDateString('pt-BR',{day:'numeric',month:'long'})
const weekDay=day=>new Date(day+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long'})
const past=j=>j.day<state.today||j.day===state.today&&j.end<=state.now
function filters(names,nums,adminMode=false){
 return '<div class=filters>'+names.map((v,i)=>`<button class="tone${i}" aria-pressed="${category===i}" data-act="${adminMode?'target':'filter'}" data-id="${adminMode?[0,3,2][i]:i}"><span>${v}</span><b>${String(nums[i]).padStart(2,'0')}</b></button>`).join('')+'</div>'
}
function admin(){
 let list=state.companies,live=list.filter(x=>x.active),need=state.events.filter(x=>x.status==='Cancelada'&&!x.reason),tickets=state.tickets.filter(x=>!x.closed)
 return `<div class=heading><h1>Assinaturas</h1>${btn('Nova empresa','tab',1,'action')}</div>
 <section class=income><div>Mensalidades ativas<strong>${money(live.reduce((n,x)=>n+x.contract.fee,0)/100)}</strong></div><small>Valor estimado · Sem cobrança</small></section>
 ${filters(['Ativas','Sem feedback','Suporte'],[live.length,need.length,tickets.length],true)}
 <h2>Cadastros pelo site · ${state.leads.length}</h2>
 ${state.leads.map(l=>`<div class=line><div><h3>${esc(l.companyName)}</h3><small>${esc(l.owner)} · ${esc(l.email)} · ${fmt(l.created)}</small></div><div>${l.slug?['Solo','Equipe','Negócio'][l.plan]+' · '+(localStorage.getItem('reuna:simulado:'+l.ref)==='1'?'Pagamento simulado':'Pagamento pendente'):'Briefing pendente'}</div><a href="/${l.slug?'entrega':'briefing'}?ref=${encodeURIComponent(l.ref)}">${l.slug?'Ver pedido':'Retomar'}</a></div>`).join('')||'<p>Nenhum cadastro pelo site.</p>'}
 <h2>Pendências</h2>${need.length||tickets.length?(need.length?btn('Buscar feedback de '+need.length+' saída(s)','tab',3):'')+(tickets.length?btn('Ver pedidos em aberto','tab',2):''):'<p class=muted>Nenhuma saída sem motivo ou solicitação em aberto.</p>'}
 <div class=heading id=list><h2>Empresas · ${category===0?live.length:list.length}</h2>${category===0?btn('Ver todas','clear'):''}<small>${list.reduce((n,x)=>n+x.clients,0)} clientes no total</small></div>
 ${(category===0?live:list).map(x=>`<div class=line><div><h3>${esc(x.cfg.name)}</h3><small>${esc(x.cfg.sector)} · ${x.clients} ${x.clients===1?'cliente':'clientes'} · ${x.bookings} ${x.bookings===1?'reserva aberta':'reservas abertas'}</small></div><div>${contract(x)}</div><details><summary>Cadastro</summary><p>${esc(x.email)}</p><a href="/cliente/?empresa=${x.slug}" target=_blank>Link da empresa</a><p>${esc(x.cfg.team.join(', '))}</p><p>${esc(x.cfg.notes)}</p>${x.cfg.services.map(s=>esc(s.title)+' · '+money(s.price)).join('<br>')}</details></div>`).join('')}`
}
function crm(){
 let groups=[[],[],active(),[]],names=['Próximos','Em atraso','Agendados','Mais adiante']
 for(let j of state.jobs.filter(x=>x.due))groups[j.due<state.today?1:j.due<=plus(state.today,7)?0:3].push(j)
 let rows=groups.flatMap((g,i)=>g.map(j=>({j,i}))).filter(x=>category<0?x.i!==3:x.i===category).sort((a,b)=>(a.j.due||a.j.day).localeCompare(b.j.due||b.j.day))
 return `${cover?'<div class=workspace>'+banner()+'<div><em>Minha agenda</em><h2>Olá, '+esc(c.team[0])+'.</h2>'+btn('Ver vitrine','tab',5,'light')+'</div></div>':''}${morningPanel()}<div class=heading><h1>Retornos</h1><small>${pretty(state.today)}</small></div><p class=muted>Veja quem precisa voltar nos próximos 7 dias e quem já marcou.</p>
 ${filters(names.slice(0,3),groups.map(g=>g.length))}
 <div class=heading><h2>${names[category]||'Clientes e serviços'} · ${rows.length}</h2>${category>=0?btn('Ver resumo','clear'):groups[3].length?btn('Mais adiante · '+groups[3].length,'filter',3):''}</div>
 ${rows.map(({j,i})=>`<div class="line follow"><div><span class="label tone${i}">${names[i]}</span><h3>${esc(j.name)} · ${esc(c.services[j.svc].title)}</h3><small>${fmt(j.due||j.day)}${i===2?' às '+time(j.start)+(past(j)?' · Pendente':''):j.notice?' · Aviso autorizado':' · Sem aviso'}</small></div>${i===2?btn('Ver horário','day',j.id):`<details><summary>Ajustar data</summary><form id="return-${j.id}" class=inline><label>Retorno<input type=date required name=day min=${state.today} value=${j.due}></label><button class=action>Salvar</button></form></details>`}</div>`).join('')||empty}<small>Demonstração · Avisos somente no aplicativo</small>`
}
function customer(){
 const pending=active(),upcoming=pending.filter(j=>!past(j)),old=pending.filter(past),due=state.jobs.filter(j=>j.due).sort((a,b)=>a.due.localeCompare(b.due)),marks=state.jobs.reduce((n,j)=>n+(j.stamp||0),0)
 function visit(j,main=false){
 let s=c.services[j.svc]
 return `<section class="${main?'primary':'visit'}"><em>${past(j)?'Horário passado · Em aberto':'Horário confirmado'}</em><h2>${pretty(j.day)} · ${time(j.start)}</h2><p>${esc(s.title)} com ${esc(c.team[j.staff])} · ${money(j.cents==null?s.price:j.cents/100)}</p>
 <details><summary>Gerenciar horário</summary><div class=manage>${btn('Remarcar','move',j.id,'action')+(j.consent?btn('Desligar aviso','off',j.id):'')+btn('Cancelar reserva','cancel',j.id,'danger')}</div></details></section>`
 }
 function suggested(j,first=false){
 let last=state.jobs.find(x=>x.id===j.id)
 return `<section class="${first?'primary':'visit'}"><em>Retorno sugerido · ${weekDay(j.due)}</em><h2>${pretty(j.due)}</h2><p>${esc(c.services[j.svc].title)} · Última visita com ${esc(c.team[last.staff])}</p>${btn('Escolher horário','book',j.svc,'action')}${j.notice?'<details><summary>Aviso ativado</summary>'+btn('Desligar aviso','off',j.id)+'</details>':''}</section>`
 }
 let lead=upcoming.length?visit(upcoming.shift(),true):due.length?suggested(due.shift(),true):old.length?visit(old.shift(),true):''
 return lead+collection()+'<div class=split><div>'+upcoming.map(j=>visit(j)).join('')+due.map(j=>suggested(j)).join('')+old.map(j=>visit(j)).join('')+showcase()+'</div><div><h2>Serviços</h2>'+c.services.map((s,i)=>`<div class=line><div><h3>${esc(s.title)}</h3><small>${s.minutes} min · ${money(s.price)}</small></div>${pending.some(j=>j.svc===i)?'<small>Já reservado</small>':btn('Agendar','book',i,lead?'':'action')}</div>`).join('')+(c.club?`<p class=loyal>Fidelidade · ${marks} ${marks===1?'selo':'selos'}</p>`:'')+'<small>'+esc(c.policy)+'</small></div></div>'
}

let cover=null
function applyIdentity(){
 if(!c)return
 document.body.classList.add('atelier')
 document.body.classList.toggle('virela',c.slug==='virela')
 let hex=c.color
 let rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16))
 const luminance=()=>rgb.map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0)
 while(luminance()>.17)rgb=rgb.map(v=>Math.floor(v*.93))
 document.body.style.setProperty('--inkBrand','rgb('+rgb.join(',')+')')
 document.title=c.name+' · Demonstração · '+(role==='empresa'?'Retornos':'Minha agenda')
 if(c.photos?.some(x=>x.caption==='@capa')){
 cover=c.photos.find(x=>x.caption==='@capa')
 c.photos=c.photos.filter(x=>x!==cover)
 }
}
function signature(){return c.logo?`<img src="${c.logo}" class="signature" alt="${esc(c.name)}">`:esc(c.name)}
function banner(){
 return cover?`<img class=room src="${cover.src}" alt="Interior de ${esc(c.name)}">`:''
}
function collection(){
 if(!c.photos?.length)return ''
 return `<section class=lookbook><div class=heading><h2>${['massagem','fisio'].includes(c.slug)?'Atendimentos':'Inspirações'}</h2>${btn('Ver portfólio','tab',3,'light')}</div><div class=examplesGrid>${c.photos.slice(0,3).map((p,i)=>`<button data-act=photo data-id="${i}"><img alt="" src="${p.src}"><span>${esc(p.caption||c.services[p.svc].title)}</span></button>`).join('')}</div></section>`
}
function palette(){
 if(!c)return ''
 let colors=c.slug==='virela'?[c.color,'#B98048','#EED9C9','#FDF8F2']:[c.color]
 return `<section class=palette><h2>Identidade do espaço</h2>${signature()}<div class=samples>${colors.map(x=>`<div><div style="background:${x}"></div>${esc(x.toUpperCase())}</div>`).join('')}</div>${banner()}</section>`
}

function paint(){
 applyIdentity()
 $('examples').innerHTML='<span>Demonstração</span>'+(role==='admin'?'':'<select aria-label="Trocar empresa">'+state.demos.map(x=>'<option value="'+esc(x.slug)+'" '+(x.slug===c.slug?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>')
 if(role!=='admin')$('examples').querySelector('select').onchange=e=>location.search='?empresa='+encodeURIComponent(e.target.value)

 let tabs=role==='admin'?['Empresas','Nova empresa','Suporte','Assinaturas e planilha']:role==='empresa'?['Agenda','Retornos','Clientes','Configuração','Suporte','Vitrine e preços','Avisos','Caixa']:['Visão geral','Histórico','Avisos','Portfólio']
 tabs.push('Conta')
 document.body.style.setProperty('--brand',c?.color||'#4455DE')
 let body=tab===tabs.length-1?profileForm:({admin:[admin,create,support,report],empresa:[company,crm,clientRecords,settings,support,brand,tips,cashPanel],cliente:[customer,()=>jobs(state.jobs.filter(j=>j.status!=='marcado')),messages,portfolio]})[role][tab]
 if(role==="cliente")return clientPanel(tabs,body)
 let core=role==='admin'?[0,3,2]:[1,0,2,7]
 let more=tabs.map((v,i)=>core.includes(i)?'':btn(v,'tab',i,tab===i?'selected':'')).join('')
 main.innerHTML=`<div class=heading><div class=companyname>${c?signature():'Estúdio Amaral'}</div><div>${btn('Atualizar','refresh')}</div></div><nav class=desk>${core.map(i=>btn(i===3?'Relatórios':tabs[i],'tab',i,tab===i?'selected':'')).join('')}<details><summary>Mais</summary><aside>${more}<small>${esc(state.email)}</small></aside></details></nav><div id=body>${body()}</div>`

}
async function load(){state=await api('state');cover=null;c=state.cfg;paint()}
function book(i,j){
 editing={svc:i,id:j?.id||0,quote:c.services[i].price}
 let due=state.jobs.find(x=>x.svc===i&&x.due)?.due
 let d=j?.day||due||plus(state.today,1)
 if(d<state.today)d=state.today
 while(!c.week.includes(new Date(d+'T12:00Z').getUTCDay()))d=plus(d,1)
 $('body').innerHTML=`<article><h2>${j?'Remarcar':'Agendar'} · ${esc(c.services[i].title)}</h2><p>${money(j?.cents==null?c.services[i].price:j.cents/100)}</p><div class=inline><label>Profissional<select id=staff>${c.team.map((x,k)=>`<option value=${k} ${j?.staff===k?'selected':''}>${esc(x)}</option>`).join('')}</select></label><label>Data<input type=date id=day min=${state.today} max=${plus(state.today,366)} value=${d}></label></div><small>Brasília · ${esc(c.policy)}</small><label><input type=checkbox id=consent ${j?.consent?'checked':''}> Autorizo um aviso nesta área na véspera do próximo retorno. Posso desligar a qualquer momento.</label><h3>Toque para confirmar</h3><div class=slots id=slots></div>${btn('Voltar','refresh')}</article>`
 $('staff').onchange=$('day').onchange=()=>slots().catch(e=>toast(e.message));return slots()
}
async function slots(){
 let seq=++request;editing.staff=+$('staff').value;editing.day=$('day').value;$('slots').textContent='Buscando…'
 let {options}=await api('slots',editing)
 if(seq===request&&$('slots'))$('slots').innerHTML=options.map(t=>btn(time(t),'reserve',t)).join('')||'Sem horários. Escolha outra data.'
}
main.onclick=async e=>{
 const el=e.target.closest('[data-act]');if(!el)return
 let {act,id}=el.dataset;id=+id;el.disabled=true
 try{
 if(act==='voidentry'&&!confirm('Estornar este lançamento da demonstração?'))return
 if(['export','monthly'].includes(act)){csv(act==='monthly');return}
 if(['today','all'].includes(act)){dayFilter=act==='today'?state.today:'';paint();return}
 
 if(act==='photo'){tab=3;paint();photoOpen(id);return}
 if(act==='filter'||act==='clear'){category=act==='clear'||category===id?-1:id;paint();return}
 if(act==='target'){if(id===0){category=category===0?-1:0;paint();$('list').scrollIntoView();return}act='tab'}
 if(act==='day'){dayFilter=state.jobs.find(x=>x.id===id).day;act='tab';id=0}
 if(act==='tab'){category=-1;tab=id;await load();scrollTo(0,0);return}
 if(act==='refresh'){await load();return}
 
 if(act==='book'){await book(id);$('body').scrollIntoView();return}
 if(act==='move'){let j=state.jobs.find(x=>x.id===id);await book(j.svc,j);return}
 if(['cancel','toggle'].includes(act)&&!confirm(act==='cancel'?'Cancelar esta reserva?':'Alterar acesso da empresa e encerrar suas sessões?'))return
 if(act==='reserve'){await api('book',{...editing,start:id,consent:$('consent').checked});tab=0;scrollTo(0,0);toast('Reserva confirmada.')}
 else {await api(act,{id});toast('Alteração salva.')}
 await load()
 }catch(e){toast(e.message);if(act==='reserve'&&$('slots'))slots().catch(()=>{})}finally{el.disabled=false}
}
main.addEventListener('change',e=>{if(e.target.id==='filterday'){dayFilter=e.target.value;paint()}})
main.onsubmit=async e=>{
 e.preventDefault();let f=e.target,fd=new FormData(f),data=Object.fromEntries(fd),[op,id]=f.id.split('-')
 e.submitter.disabled=true
 try{
 if(id)data.id=+id
 if(op==='entry'){data.cents=Math.round(Number(data.amount)*100);data.client=Number(data.client)||null;data.booking=Number(data.booking)||null}
 if(op==='contract'){data.fee=Math.round(+data.fee*100);if(data.status!=='Ativa'&&!confirm('Alterar o status da empresa fictícia?'))return}
 if(op==='catalog')data={values:c.services.map((s,i)=>Math.round(+data['p'+i]*100))}
 if(op==='profile'){data.birthday=(data.birthday||'').split('/').reverse().join('-');data.tips=fd.has('tips');data.greeting=fd.has('greeting')}
 if(op==='tips')data.frequency=+data.frequency
 if(op==='brand'){
 data.logo=await picture(data.logo,true)||(data.clearlogo?'':c.logo||'')
 data.photos=(c.photos||[]).filter((p,i)=>!fd.has('remove'+i))
 let room=await picture(data.room)||(data.removeRoom?'':cover?.src)
 delete data.room
 if(room)data.photos.unshift({svc:0,caption:'@capa',src:room})
 for(let file of fd.getAll('photos'))if(file.size){if(data.photos.length>=8)throw Error('Máximo de 8 fotos.');data.photos.push({svc:+data.svc,caption:data.caption,src:await picture(file)})}
 }
 if(op==='create'){if(data.file.size>12500000)throw Error('Arquivo grande.');data.cfg=JSON.parse(await data.file.text());delete data.file}
 if(op==='finish'){data.days=+data.days;data.id=+id}
 if(op==='settings'){for(let k of ['open','end']){let [h,m]=data[k].split(':');data[k]=60*h+Number(m)}data.week=fd.getAll('week').map(Number);data.club=fd.has('club')}
 await api(op,data);if(!['entry','settings','ticket','catalog','brand','tips','profile','contract','follow','return'].includes(op))tab=role==='empresa'&&op==='login'?1:0
 await load();if(!['login','register'].includes(op))toast('Alterações salvas.')
 }catch(e){toast(e.message)}finally{e.submitter.disabled=false}
}
if(role==='cliente')setInterval(async()=>{if(!state)return;try{let m=await api('messages');if(m.some(x=>!state.messages.some(y=>y.tag===x.tag)))toast('Novo aviso em sua conta. Abra Avisos para conferir.');state.messages=m;if($('counter'))$('counter').innerHTML=badge();if(tab===2&&!$('slots'))$('body').innerHTML=messages()}catch{}},60000)
document.querySelectorAll('.switcher a').forEach(a=>{if(a.dataset.role===role)a.setAttribute('aria-current','page');if(slug&&a.dataset.role!=='briefing')a.search='?empresa='+encodeURIComponent(slug)})
const reais=n=>money(n/100)
function clientRecords(){
 return `<article><h2>Clientes · ${state.clients.length}</h2><a href="/cliente/?empresa=${c.slug}" target="_blank">Ver área da cliente</a><label>Buscar por nome, telefone ou e-mail<input id="findClient" type="search"></label></article>
 ${state.clients.map(x=>{
 const history=state.jobs.filter(j=>j.client===x.id),done=history.filter(j=>j.done),next=history.filter(j=>j.status==='marcado'&&j.day>=state.today).sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start)[0]
 const paid=state.ledger.filter(l=>!l.voided&&l.client===x.id&&l.kind==='entrada').reduce((n,l)=>n+l.cents,0)
 return `<article class="record"><h2>${esc(x.name)}</h2><p>${esc(x.email)} · ${esc(x.whatsapp||x.phone||'Sem telefone')}</p><b>${done.length} visitas · ${reais(paid)} recebidos</b><p>Última visita · ${done.length?fmt(done[0].day):'Nenhuma'}<br>Próxima reserva · ${next?fmt(next.day)+' às '+time(next.start):'Sem horário'}</p>
 <details><summary>Histórico · ${history.length}</summary>${history.map(j=>`<p>${fmt(j.day)} · ${esc(c.services[j.svc].title)} · ${esc(c.team[j.staff])} · ${j.status} · ${reais(j.cents)}${j.due?' · Retorno '+fmt(j.due):''}</p>`).join('')}</details></article>`
 }).join('')}`
}
document.addEventListener('input',e=>{
 if(e.target.id==='findClient')document.querySelectorAll('.record').forEach(a=>a.hidden=!a.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()))
})
let cashMonth=''
function cashPanel(){
 cashMonth ||= state.today.slice(0,7)
 const lines=state.ledger.filter(x=>x.day.startsWith(cashMonth))
 const total=k=>lines.reduce((n,x)=>n+(!x.voided&&x.kind===k?x.cents:0),0)
 const income=total('entrada'),out=total('saída')
 const paid=new Set(state.ledger.filter(x=>!x.voided).map(x=>x.booking))
 const due=state.jobs.filter(j=>j.done&&j.cents>0&&!paid.has(j.id))
 const payment=`<label>Data<input name=day type=date required value="${state.today}" max="${state.today}"></label><label>Forma<select name=method>${state.methods.map(m=>'<option>'+m+'</option>').join('')}</select></label>`
 return `<div class=row><h2>Caixa</h2><label>Mês do extrato<input type=month id=cashMonth value="${cashMonth}"></label></div>
 <div class="grid balances">${stat(reais(income),'Entradas')+stat(reais(out),'Saídas')+stat(reais(income-out),'Saldo do mês')}</div>
 <article><details><summary>Novo lançamento manual</summary><p>Para atendimentos concluídos, use a lista de pendências abaixo.</p><form id=entry><label>Movimento<select name=kind><option>saída</option><option>entrada</option></select></label><label>Descrição<input name=label maxlength=100 required placeholder="Ex. Compra de materiais"></label><label>Valor em reais<input type=number name=amount step=0.01 min=0.01 max=999999.99 required></label>${payment}<label>Cliente opcional<select name=client><option value="">Sem vínculo</option>${state.clients.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')}</select></label>${send('Registrar')}</form></details></article>
 <article><h2>Sem baixa · ${reais(due.reduce((n,j)=>n+j.cents,0))}</h2><p>Atendimentos concluídos de todos os meses. Confira o pagamento antes de registrar.</p>
 ${due.map(j=>`<details><summary>${fmt(j.day)} · ${esc(j.name)} · ${reais(j.cents)}</summary><p>${esc(c.services[j.svc].title)} com ${esc(c.team[j.staff])}</p><form id="entry-${j.id}"><input type=hidden name=booking value="${j.id}">${payment}${send('Confirmar recebimento')}</form></details>`).join('')||'Tudo em dia.'}</article>
 <article><h2>Extrato mensal</h2>${lines.map(x=>`<details><summary>${fmt(x.day)} · ${esc(x.label)} · ${x.voided?'Estornado':x.kind==='entrada'?'+':'−'} ${reais(x.cents)}</summary><p>${esc(x.method)} · ${esc(state.clients.find(y=>y.id===x.client)?.name||'Sem cliente')}</p>${x.voided?'':btn('Estornar','voidentry',x.id)}</details>`).join('')||'Sem lançamentos neste mês.'}</article>`
}
document.addEventListener('change',e=>{if(e.target.id==='cashMonth'&&e.target.value){cashMonth=e.target.value;paint()}})

load().catch(e=>{main.innerHTML='<p>'+esc(e.message)+'</p><a href="/">Voltar à Reúna</a>'})

if(role==='cliente')setInterval(async()=>{
 if(!state||document.hidden||tab===4)return
 try{
 let rates=await api('rates')
 if(c.services.some((s,i)=>s.price!==rates[i])){
 if($('slots')){toast('Tabela atualizada. Confira o preço antes de reservar.');return}
 await load();toast('Tabela de preços atualizada.')
 }
 }catch{}
},15000)

if(role==='cliente'&&new URLSearchParams(location.search).has('vitrine')){
 document.querySelector('.switcher').hidden=true
 document.querySelector('.switcher').style.display='none'
 $('examples').style.display='none'
}

function morningPanel(){
 const agenda=state.jobs.filter(j=>j.day===state.today&&j.status!=='cancelado')
 const pending=state.jobs.filter(j=>j.done&&j.cents&&!state.ledger.some(x=>x.booking===j.id&&!x.voided))
 const net=state.ledger.reduce((n,l)=>l.day===plus(state.today,-1)&&!l.voided?n+(l.kind==='entrada'?1:-1)*l.cents:n,0)
 const late=new Set(state.jobs.filter(j=>j.due&&j.due<state.today).map(j=>j.client)).size
 return `<section class=dawn><small>07h00 · Prévia da notificação</small><h2>Bom dia, ${esc(c.team[0])}!</h2><p>Hoje você tem ${agenda.length} ${agenda.length===1?'atendimento':'atendimentos'} · ${reais(agenda.reduce((n,j)=>n+j.cents,0))} em serviços.</p>
 <details><summary>Ver resumo privado</summary><p>Saldo de ontem · ${reais(net)}<br>Clientes com retorno atrasado · ${late}<br>Atendimentos sem baixa · ${pending.length}</p>
 ${btn('Abrir caixa','tab',7,'action')}<p>Exemplo com dados fictícios. Na conta da empresa, os avisos são opcionais. A previsão de atendimentos aparece após 14 dias com histórico.</p></details></section>`
}
