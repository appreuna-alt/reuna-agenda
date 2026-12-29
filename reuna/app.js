const $=id=>document.getElementById(id),main=$('main'),inApp=location.pathname.match(/^\/app\/([a-z0-9-]+)\/$/),role=inApp?'cliente':location.pathname.slice(1),labels={admin:'Administração geral',empresa:'Minha empresa',cliente:'Área do cliente'}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const fmt=x=>x.split('-').reverse().join('/'),time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
const money=x=>x.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),plus=(d,n)=>{let x=new Date(d+'T12:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
const btn=(text,action,id='',cls='')=>`<button type=button data-act="${action}" data-id="${id}" class="${cls}">${text}</button>`,send=t=>`<button class="action wide">${t}</button>`
const field=(label,n,type='text',v='')=>`<label>${label}<input name="${n}" type="${type}" required value="${esc(v)}" ${type==='password'?'minlength=8 maxlength=128':''}></label>`
const email=field('E-mail','email','email'),pass=field('Senha · mínimo de 8 caracteres','pass','password'),empty='<article>Nada por aqui ainda.</article>'
const slugField=()=>slug?`<input type=hidden name=slug value="${esc(slug)}">`:field('Identificador da empresa','slug')
let state,c,tab=0,timer,editing,registering=false,request=0
const slug=inApp?inApp[1]:new URLSearchParams(location.search).get('empresa')
if(role==='cliente'&&new URLSearchParams(location.search).has('avisos'))tab=2
$('area').textContent=labels[role]||'Central de acesso'
function crew(c){return c.team.flatMap((n,i)=>{const p=c.people?.[i];return p?.off?[]:esc(n)+(p?.role?' · '+esc(p.role):'')+(p&&c.team.length>1?' · '+p.svcs.map(s=>esc(c.services[s].title)).join(', '):'')}).join('<br>')}
function brief(c){const n=c.notes||'';return [['Identidade',c.identity],['Referências',c.references],['Observações',n]].filter(([k,v])=>v&&(k==='Observações'||!n.includes(v))).map(([k,v])=>`<p>${k} · ${esc(v)}</p>`).join('')}
function toast(t){const inside=document.querySelector('#sheet[open] .sheetError');if(inside){inside.textContent=t;inside.scrollIntoView({block:"nearest"});return}clearTimeout(timer);$('toast').textContent=t;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4800)}
async function api(op,data={}){
 let r=await fetch('/api/'+role+'/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,tenant:slug})})
 let x=await r.json()
 if(!r.ok){if(r.status===401&&op!=='login'){state=null;login()}throw Error(x.error)}
 return x
}
function home(){main.innerHTML=`<section class=hero><em>Agenda e retornos</em><h1>Qual é a sua área?</h1><p>Escolha onde entrar. Cada espaço tem sua própria conta e sessão.</p></section><div class=grid>${Object.entries(labels).map(([k,n],i)=>`<article><em>0${i+1}</em><h2>${n}</h2><p>${['Cadastre empresas e acompanhe pedidos de suporte.','Gerencie reservas, clientes e retornos da equipe.','Escolha um horário ou acompanhe suas próximas visitas.'][i]}</p><a class="btn action" href="/${k}">Entrar →</a></article>`).join('')}</div>`}
const readRecoveryKey=()=>location.hash.match(/^#redefinir=([a-zA-Z0-9_-]{32})$/)?.[1]
let recoveryKey=readRecoveryKey()
addEventListener('hashchange',()=>{
 const key=readRecoveryKey()
 if(!key||!role)return
 recoveryKey=key;state=null;registering=false
 history.replaceState(null,'',location.pathname+location.search)
 recovery('reset')
})
function recovery(step){
 const first=step==='forgot',reset=step==='reset'
 const title=first?'Esqueci minha senha':reset?'Crie uma nova senha':'Confira seu e-mail'
 const note=first?'Informe o e-mail cadastrado para receber um link de recuperação.':reset?'Use de 8 a 128 caracteres. Os outros acessos serão encerrados.':'Se houver uma conta com esses dados, você receberá um link válido por 15 minutos. Confira também o spam. Para pedir outro link, aguarde um minuto.'
 const fields=first?(role==='cliente'?slugField():'')+email+send('Enviar link de recuperação'):reset?field('Nova senha','pass','password')+field('Repita a nova senha','confirm','password')+send('Salvar nova senha'):''
 main.innerHTML=`<div class="login recuperar"><em>Reúna / ${labels[role]}</em><h1 tabindex="-1">${title}</h1><p>${note}</p>${fields?`<form method=post class=panel id=${step}>${fields}</form>`:''}${!first?btn('Solicitar outro link','forgot','','esqueci'):''}${btn('Voltar ao login','backlogin')}</div>`
 main.querySelectorAll('input[type=password]').forEach(x=>x.autocomplete='new-password')
 main.querySelector('h1').focus()
}
function login(){document.body.classList.remove("personal","owner");document.body.style.removeProperty('--brand');main.innerHTML=`<div class=login><em>Reúna / ${labels[role]}</em><h1>${registering?'Criar conta':'Boas-vindas.'}</h1><form method=post class=panel id=${registering?'register':'login'}>${registering?slugField()+field('Como podemos chamar você?','name'):''}${role==='cliente'&&!registering?slugField():''}${email+pass+send(registering?'Criar conta e entrar':'Entrar')}${!registering?btn('Esqueci minha senha','forgot','','esqueci'):''}${role==='cliente'?btn(registering?'Já tenho conta':'Cadastrar com link da empresa','registering'):''}</form>${role==='empresa'?'<p>Nova empresa? <a href="/briefing">Teste por 15 dias grátis</a>. Depois, implantação única + mensalidade.</p>':''}<a href="/">Outras áreas</a></div>`}
const stat=(n,t)=>`<article><small>${t}</small><strong class=stat>${n}</strong></article>`
const support=()=>`<h2>Atendimento</h2>${role==='empresa'?'<form id=ticket class=panel><label>Novo pedido ao Estúdio Amaral<textarea name=text maxlength=500 required placeholder="Descreva sua dúvida sem dados de clientes"></textarea></label>'+send('Enviar ao painel geral')+'</form>':''}${state.tickets.map(t=>`<article><em>${esc(t.slug)} · ${t.closed?'Resolvido':'Aberto'}</em><p>${esc(t.body)}</p>${role==='admin'?btn(t.closed?'Reabrir':'Resolver','resolve',t.id):''}</article>`).join('')||empty}`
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
function waStatus(key){
 return ({desconectado:'Sem envio · canal não configurado',aguardando:'Aguardando assinatura',fila:'Aguardando envio',incerto:'Conferir envio na Meta',falha:'Envio recusado',failed:'Falha de entrega',suprimido:'Envio suspenso',aceito:'Aceito pela Meta',sent:'Enviado',delivered:'Entregue',read:'Lido'})[key]||'Sem autorização'
}
function waPanel(){
 const w=state.whatsapp
 const greeting=state.now<720?'Bom dia':state.now<1080?'Boa tarde':'Boa noite'
 return `<article><em>Reúna · Ativação</em><h2>Boas-vindas</h2><p>${w.central?'Canal configurado':'Canal da Reúna ainda não conectado'} · ${waStatus(w.welcome)}</p>
 <section class="waPreview"><small>PRÉVIA · WHATSAPP DA REÚNA</small>
 ${c.logo?'<img alt="Logo da empresa" src="'+esc(c.logo)+'">':''}
 <p>${greeting}, ${esc(w.owner||state.name)}! Sou a assistente virtual da Reúna. A agenda da sua empresa, ${esc(c.name)}, foi ativada.</p>
 <p>Entre no painel para conferir serviços, equipe e horários antes de compartilhar o link com suas clientes. Para interromper os avisos, responda SAIR.</p>
 <a href="/empresa">Abrir painel</a></section><small>Exemplo ilustrativo. O texto final depende da aprovação da Meta.</small></article>
 <article><em>Atendimento da sua empresa</em><h2>${w.phone?'+'+esc(w.phone):'Conecte seu WhatsApp'}</h2>
 ${w.phone?`<p>${w.ai?'Interpretação por IA configurada':'Atendimento por menu'} · Agenda, remarcações e cancelamentos.</p><a class="btn action" href="https://wa.me/${esc(w.phone)}?text=MENU">Abrir conversa</a>`:w.connect?'<p>Conecte o número que já está no seu WhatsApp Business. Ele continua no celular e a assistente passa a responder agenda, preços, remarcações e cancelamentos.</p><a class="btn action" href="/conectar">Conectar meu WhatsApp</a>':'<p>A conexão depende da liberação da Meta para a Reúna. Avisaremos quando estiver disponível. Não envie senhas ou chaves.</p>'}
 ${w.own?(w.expires?`<p>${w.expires<Date.now()?'<b>A autorização venceu. Desconecte e conecte de novo.</b>':'Autorização da Meta até '+new Date(w.expires).toLocaleDateString('pt-BR')+'. Depois, conecte de novo.'}</p>`:'')+btn('Desconectar assistente','wadisconnect'):''}
 <p>${w.errors} envio(s) para conferir nos últimos sete dias.</p></article>
 <article><h2>Atendimento humano</h2><p>O robô pausa quando a cliente pede a equipe. Atenda pelo canal oficial antes de retomar.</p>${w.human.map(n=>'<div class=list>+'+esc(n)+btn('Retomar assistente','waresume',n)+'</div>').join('')||'Nenhum pedido pendente.'}</article>`
}
function profileForm(){
 let p=state.profile
 return `<form id=profile class=panel><h2>Dados da conta</h2>${field('Nome do responsável ou titular','name','text',state.name)+field('E-mail de login','email','email',state.email)+opt('WhatsApp','whatsapp',p.whatsapp,'tel')+opt('Telefone','phone',p.phone,'tel')}${role==='cliente'?`<label>Aniversário · dia/mês<input name=birthday placeholder="24/08" maxlength=5 pattern="[0-9]{2}/[0-9]{2}" value="${(p.birthday||'').split('-').reverse().join('/')}"></label>${cb('greeting','Quero receber uma mensagem de aniversário',p.greeting)+cb('tips','Quero dicas da empresa até duas vezes por semana',p.tips)}<small>Você pode desligar esses avisos aqui. Lembretes de retorno são autorizados em cada reserva.</small>`:opt('Endereço de contato','address',p.address)}${send('Salvar minha conta')}</form>`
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
 return `<article><h2>Evolução dos acessos à agenda</h2><p>${btn('Exportar empresas · CSV','export')+btn('Exportar evolução · CSV','monthly')}</p>${rows.slice(-12).map(r=>`<div class=list><div class=row><b>${r.month.split('-').reverse().join('/')}</b><b>${money(r.fee/100)}</b></div><div class=track><div style="width:${100*r.fee/max}%"></div></div><small>${r.active} ativas · saldo ${r.change??'—'} · crescimento das contas ${r.delta} · ${r.lost} saídas · variação da mensalidade total ${r.growth}</small></div>`).join('')}<small>Até 12 meses. Cada barra soma os contratos ativos no fim do mês ou até hoje. A primeira referência é o cadastro inicial. Sem cobrança integrada.</small></article><h2>Saídas e acompanhamento · ${lost.length}</h2>${lost.slice().reverse().map(e=>`<article><b>${esc(list.find(x=>x.id===e.company).cfg.name)} · ${fmt(e.day)}</b>${e.reason?'<p>'+esc(e.reason)+'</p>':`<p class=pill>Buscar feedback</p><p>${esc(list.find(x=>x.id===e.company).email)}</p><form id="follow-${e.id}">${field('Motivo informado','reason')+send('Registrar resposta')}</form>`}</article>`).join('')||empty}`
}
function contract(x){
 let k=x.contract
 return `<details><summary>${k.status} · ${x.internal?'Acesso interno permanente':money(k.fee/100)+'/mês'}</summary><form id="contract-${x.id}"><label>Acesso à agenda<select name=status>${['Ativa','Pausada','Cancelada'].map(v=>'<option '+(k.status===v?'selected':'')+'>'+v+'</option>').join('')}</select></label><label>Mensalidade<input type=number min=0 step=.01 name=fee required ${x.internal?'readonly':''} value="${k.fee/100}"></label>${opt('Motivo da saída, se conhecido','reason',k.reason)}<small>Pausar ou cancelar encerra as sessões dessa empresa e dos clientes. Sem motivo, a saída fica pendente de contato.</small>${send('Salvar assinatura')}</form></details>`
}
function csv(monthly){
 const map=new Map(state.orders.map(p=>[p.company,p.billing]))
 const billingColumns=id=>{
  const b=map.get(id)
  return [b?.status||'Sem vínculo',b?.lastPaid?billDate(b.lastPaid):'',b?.until?billDate(b.until):'']
 }
 let rows=monthly?[['Mês','Acessos ativos','Saldo de contas','Crescimento das contas','Cancelamentos','Mensalidade total (R$)','Crescimento'],...series().map(x=>[x.month,x.active,x.change??'',x.delta,x.lost,(x.fee/100).toFixed(2).replace('.',','),x.growth])]:[['Código','Empresa','Segmento','E-mail','WhatsApp','Telefone','Endereço','Clientes','Status','Mensalidade (R$)','Desde','Motivo','Ação','Mensalidade Kiwify','Último pagamento','Fim do período'],...state.companies.map(x=>[x.slug,x.cfg.name,x.cfg.sector,x.email,x.profile.whatsapp||x.cfg.whatsapp,x.profile.phone||x.cfg.phone,x.profile.address||x.cfg.address,x.clients,x.contract.status,(x.contract.fee/100).toFixed(2).replace('.',','),fmt(x.contract.day),x.contract.reason,x.contract.status==='Cancelada'&&!x.contract.reason?'Buscar feedback':'',...billingColumns(x.id)]),['','Total ativo','','','','','',state.companies.reduce((n,x)=>n+x.clients,0),'',(series().at(-1).fee/100).toFixed(2).replace('.',',')]]
 let content=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(';')).join('\r\n')
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+content],{type:'text/csv;charset=utf-8'}));a.download=monthly?'evolucao.csv':'empresas.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
const choice=i=>c.services.map((x,j)=>`<option value=${j} ${j===i?'selected':''}>${esc(x.title)}</option>`).join('')
function gallery(edit=false){
 return `<div class=grid>${(c.photos||[]).map((x,i)=>`<article><img class=photo alt="${esc(x.caption||c.services[x.svc].title)}" src="${x.src}"><h3>${esc(x.caption||c.services[x.svc].title)}</h3><small>${esc(c.services[x.svc].title)} · ${money(c.services[x.svc].price)}</small>${edit?cb('remove'+i,'Remover foto',false):active().some(j=>j.svc===x.svc)?'Já reservado':btn('Agendar este serviço','book',x.svc,'action')}</article>`).join('')}</div>`
}
function brand(){
 return `<form id=brand class=panel><h2>Vitrine da empresa</h2>${opt('Endereço público','address',c.address)+opt('Instagram','instagram',c.instagram)+opt('WhatsApp comercial','whatsapp',c.whatsapp,'tel')+opt('Telefone comercial','phone',c.phone,'tel')+opt('Cor de destaque','color',c.color,'color')}<label>Substituir logotipo<input name=logo type=file accept="image/jpeg,image/png,image/webp"></label>${c.logo?cb('clearlogo','Remover logotipo',false):''}${gallery(true)}<label>Adicionar fotos do serviço · até 31 com a capa<input type=file name=photos multiple accept="image/jpeg,image/png,image/webp"></label><label>Serviço das novas fotos<select name=svc>${choice(0)}</select></label>${opt('Título das novas fotos','caption')}<small>Use apenas imagens autorizadas. Importe um serviço por vez. As cópias são otimizadas neste navegador.</small>${send('Salvar vitrine')}</form><form id=catalog class=panel><h2>Tabela de preços</h2><small>O catálogo é compartilhado com todos os clientes desta empresa. Reservas existentes mantêm o preço anterior.</small>${c.services.map((s,i)=>`<label>${esc(s.title)} · ${esc(c.slug)}-${i+1}<input name=p${i} type=number min=0 max=99999 step=.01 value="${s.price}" required></label>`).join('')}${send('Atualizar preços')}</form>`
}
function tips(){return `<form method=post class=panel id=tips><h2>Conteúdo semanal</h2><p>Somente para quem autorizou em Conta. O aviso de aniversário é automático no dia escolhido.</p><label>Frequência<select name=frequency>${['Desligado','Terça','Terça e sexta'].map((v,i)=>'<option value='+i+((c.frequency||0)===i?' selected':'')+'>'+v+'</option>').join('')}</select></label>${opt('Dica de terça','tip',c.tip??'Que tal escolher uma referência para a próxima visita? Veja nosso portfólio.')+opt('Dica de sexta','tip2',c.tip2??'Vai mudar o visual? Salve suas inspirações e converse com a nossa equipe.')}<small>Até 220 caracteres por dica. Avisos internos enquanto o servidor local estiver ligado. Sem envio externo.</small>${send('Salvar programação')}</form>`}
function messages(){return `<article><h2>Avisos neste celular</h2><p>Receba um aviso por dia quando houver novidades autorizadas. No iPhone, adicione à Tela de Início e abra pelo ícone. Ativar substitui a conta de avisos deste navegador.</p>${btn('Ativar avisos','pushOn')+btn('Testar aviso','pushTest')+btn('Desativar','pushOff')}</article><article><p>Ative aniversário e dicas em Conta. Os lembretes dependem da sua autorização a cada reserva.</p>${state.messages.map(x=>`<div class=list><small>${fmt(x.day)}</small>${esc(x.body)}${x.svc!=null?btn('Escolher horário','book',x.svc):''}</div>`).join('')||'Sem avisos.'}</article>`}
function showcase(){
 let last=state.jobs.filter(j=>j.done).sort((a,b)=>b.done.localeCompare(a.done))[0]
 return `<article class=summary>${last?'<p>Última visita · '+fmt(last.done)+' · '+esc(c.services[last.svc].title)+'</p>':''}<small>${esc(c.address||'')}　${esc(c.whatsapp||c.phone||'')}</small>${c.maps?`<a class=btn href="${esc(c.maps)}" target=_blank rel="noopener noreferrer">Abrir Google Maps ↗</a>`:''}</article>`
}
const plans=['Solo','Equipe','Negócio'],fees=['69,90','129,90','249,90'],setup=[149,299,499]
const billDate=t=>new Date(t).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})
function billInfo(b){
 if(!b)return ''
 const date=b.status==='Em dia'?'Próxima cobrança':b.status==='Cancelada'?'Período pago até':'Fim do período'
 return '<b>'+esc(b.status)+'</b>'+(b.lastPaid?'<br>Último pagamento · '+billDate(b.lastPaid)+' · '+money(b.amount/100):'')+(b.until?'<br>'+date+' · '+billDate(b.until):'')
}
function monthlyPanel(){
 const b=state.billing
 if(!b)return ''
 if(b.trialUntil)return `<article><h2>15 dias grátis</h2><p>Teste até ${new Date(b.trialUntil).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}. Para continuar, pague ${money(b.setup)} de implantação uma única vez e ${money(b.price)} por mês. Sem pagamento, a agenda pausa ao fim do teste.</p></article>`
 if(b.internal)return '<article><h2>Acesso interno permanente</h2><p>Sem mensalidade e sem data de vencimento.</p></article>'
 return `<article><h2>Mensalidade · ${money(b.price)}</h2>${billInfo(b)}
 ${state.monthly?`<p>Para renovar automaticamente, escolha cartão de crédito e use ${esc(b.contact)}. A primeira mensalidade será cobrada na contratação.</p><a class="btn action" href="${esc(state.monthly)}">Assinar na Kiwify</a><p>Já assinou? Atualize a página após a confirmação. Não repita o pagamento.</p>`:b.status==='Em dia'?'':b.status==='Cancelada'?'<p>A renovação foi encerrada. Sua agenda segue disponível até o fim do período pago.</p>':'<p>Confira a cobrança na Kiwify ou fale com a Reúna antes de pagar novamente.</p>'}</article>`
}
function billingBoard(){
 const list=state.orders.filter(p=>p.payment==='ativada'||p.billing.status!=='Sem assinatura').sort((a,b)=>Number(b.billing.status==='Em atraso')-Number(a.billing.status==='Em atraso'))
 const paid=list.filter(p=>p.billing.status==='Em dia')
 return `<section class=orderlist><h2>Mensalidades · Kiwify</h2>
 <div class=grid>${['Em dia','Em atraso','Cancelada','Sem assinatura','A confirmar'].map(k=>stat(list.filter(p=>p.billing.status===k).length,k)).join('')}${stat(money(paid.reduce((n,p)=>n+p.billing.amount,0)/100),'Mensalidades em dia')}</div>
 ${list.map(p=>`<div class=list><b>${esc(p.name)} · ${plans[p.plan]}</b><br>${esc(p.contact)}<p>${billInfo(p.billing)} · Agenda ${p.active?"ativa":"pausada"}</p></div>`).join('')||'<p>Aguardando a primeira implantação.</p>'}
 ${state.billingAlerts.length?'<h3>Conferir na Kiwify</h3>'+state.billingAlerts.map(x=>'<p>'+esc(x.result)+' · '+esc(x.oid||'Sem referência')+' · '+billDate(x.at)+'</p>').join(''):''}
 <small>O acesso pausa ao fim do período pago ou no estorno confirmado. Alterar o acesso aqui não cancela a cobrança na Kiwify.</small></section>`
}
function orders(){
 const orders=state.orders||[]
 return `<section class=orderlist><h2>Briefings recebidos · ${orders.length}</h2>
 <p>Cópia do banco · ${state.integrations.backup.failed?"Falha na última tentativa · ":""}${state.integrations.backup.last?new Date(state.integrations.backup.last).toLocaleString("pt-BR"):"Aguardando primeira cópia"}</p>
 <p>Gmail · ${esc(state.integrations.email)}<br>Kiwify · ${state.integrations.signed?'Verificação de assinatura configurada':'Aguardando token'}${state.integrations.received?' · Último evento assinado desde o reinício em '+new Date(state.integrations.received).toLocaleString('pt-BR'):''}. Confira na Kiwify qualquer pagamento sem confirmação antes de liberar o acesso manualmente.</p>
 ${state.integrations.unlinked.length?'<p>Pagamentos sem referência de briefing · '+state.integrations.unlinked.map(esc).join(', ')+'</p>':''}<p>Use o mesmo e-mail no briefing e no pagamento.</p>
 ${orders.map(p=>{const co=state.companies.find(x=>x.id===p.company),cfg=co.cfg
 return `<article><em>${esc(p.created.slice(0,10).split('-').reverse().join('/'))} · ${esc(p.ref.slice(0,10))}</em><h2>${esc(p.name)}</h2><p>${esc(p.owner)} · ${esc(p.contact)} · ${esc(cfg.whatsapp||cfg.phone||'')}</p><p>${plans[p.plan]} · Implantação R$ ${setup[p.plan]} · R$ ${fees[p.plan]}/mês</p><p>Implantação · ${esc(p.payment||"Sem confirmação automática")}<br>Briefing para a Reúna · ${esc(p.briefing)}<br>Acesso por e-mail · ${esc(p.welcome)}<br>WhatsApp após o briefing · ${waStatus(p.waBrief)}<br>WhatsApp na ativação · ${waStatus(p.waWelcome)}</p><details><summary>Conferir briefing</summary><p>${esc(cfg.sector)}</p><p>${crew(cfg)}</p>${brief(cfg)}${cfg.services.map(s=>esc(s.title)+' · '+money(s.price)).join('<br>')}<p>${btn('Baixar original com imagens','original',p.company)}</p></details>${contract(co)}</article>`}).join('')||'<p>Nenhum pedido recebido ainda.</p>'}
 <details><summary>Kiwify · Ofertas e links</summary><form method=post id=offers class=offers><p>Cadastre os produtos na Kiwify e use os links públicos. Campos vazios desativam as cobranças. Nenhuma senha ou chave é necessária.</p>
 ${plans.map((n,i)=>`<h3>Reúna ${n}</h3><p>Agenda para até ${[1,4,10][i]} profissional(is) e ${[10,20,30][i]} serviços. Implantação com personalização e uma rodada de ajustes. A primeira mensalidade libera a agenda após a implantação.</p>`+['implantacao','mensalidade'].map((kind,j)=>opt('Reúna '+n+' · '+(j?'Mensalidade de R$ '+fees[i]:'Implantação de R$ '+setup[i]),'url'+(i*2+j),state.offers.find(o=>o.plan===i&&o.kind===kind)?.url||'','url')).join('')).join('')}
 ${send('Salvar links da Kiwify')}</form></details></section>`
}

function admin(){
 let list=state.companies,active=list.filter(x=>x.active),plan=x=>x.contract.fee/100
 return `${billingBoard()}${orders()}<div class=grid>${stat(active.length,'Empresas ativas')+stat(list.reduce((n,x)=>n+x.clients,0),'Clientes cadastrados')+stat(money(active.reduce((n,x)=>n+plan(x),0)),'Valor dos acessos ativos')}</div><div class=grid>${list.map(x=>`<article><em>${esc(x.cfg.sector)}</em><h2>${esc(x.cfg.name)}</h2><span class="pill ${x.active?'':'off'}">${x.active?'Ativa':'Pausada'}</span><p>${x.clients} clientes · ${x.bookings} reservas em aberto</p><small>${esc(x.email)}</small><p><a href="/cliente?empresa=${x.slug}" target=_blank>Cadastro · ${x.slug} ↗</a></p>${btn('Site da empresa','siteopen',x.id)}${contract(x)}<details><summary>Briefing</summary><p>${crew(x.cfg)}</p>${brief(x.cfg)}${x.cfg.services.map(s=>esc(s.title)+' · '+money(s.price)).join('<br>')}</details></article>`).join('')}</div>`
}
function create(){return `<form method=post class=panel id=create><h2>Cadastrar empresa</h2><p>Importe um JSON de configuração para inclusão manual. Pedidos do site aparecem automaticamente em Empresas.</p><label>Arquivo do briefing<input type=file accept=".json" name=file required></label>${email+pass+send('Criar empresa e conta')}</form>`}
const active=()=>state.jobs.filter(j=>j.status==='marcado').sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start)
function item(j){
 let pending=j.status==='marcado',can=j.day<state.today||j.day===state.today&&j.start<=state.now,s=c.services[j.svc]
 return `<article class=accent><em>${fmt(j.day)}　·　${time(j.start)} – ${time(j.end)}</em><h2>${role==='empresa'?esc(j.name):esc(s.title)}</h2><p>${role==='empresa'?esc(s.title)+' · ':''}${esc(c.team[j.staff])} · ${money(j.cents==null?s.price:j.cents/100)}</p>${pending?`<small>Aviso de retorno ${j.consent?'autorizado':'desligado'}</small>${role==='empresa'?(can?`<form id="finish-${j.id}" class=inline><label>Retorno em dias · 0 sem retorno<input type=number min=0 max=365 required name=days value="${s.repeat}"></label><button class=action>Concluir${c.club?' + 1 selo':''}</button></form>`:''):btn('Remarcar','move',j.id,'action')+(j.consent?btn('Desligar aviso','off',j.id):'')}${btn('Cancelar','cancel',j.id)}`:`<span class=pill>${j.status}${j.stamp?' · +1 selo':''}</span>`}</article>`
}
const jobs=arr=>'<div class=grid>'+(arr.map(item).join('')||empty)+'</div>'
function pendingVisits(){
 const booked=new Set(active().filter(j=>j.day>=state.today).map(j=>j.client+':'+j.svc))
 return state.jobs.filter(j=>j.due&&!booked.has(j.client+':'+j.svc))
}
function crm(){
 const groups=[[],[],active(),[],[]],pending=new Set(pendingVisits())
 state.jobs.filter(j=>j.due).forEach(j=>groups[!pending.has(j)?4:j.due<state.today?1:j.due<=plus(state.today,7)?0:3].push(j))
 const labels=['Próximos 7 dias','Em atraso','Agendamentos ativos','Mais adiante','Já reagendados']
 return `<h2>Retornos</h2>`+[1,0,3,4,2].map(i=>`<details class=crmGroup ${i===(groups[1].length?1:0)&&groups[i].length?'open':''}><summary>${labels[i]} <span>${groups[i].length}</span></summary>
 ${groups[i].sort((x,y)=>(x.due||x.day).localeCompare(y.due||y.day)).map(j=>`<div class="row crmVisit"><div><b>${esc(j.name)}</b><small>${esc(c.services[j.svc].title)} · ${fmt(j.due||j.day)} · ${i===2?time(j.start):j.notice?'Aviso autorizado':'Sem aviso'}</small></div>${j.due?`<details><summary>Alterar retorno</summary><form class=inline id="return-${j.id}"><label>Nova data<input type=date required name=day min=${state.today} value=${j.due}></label><button>Salvar data</button></form></details>`:''}</div>`).join('')||'<small>Nenhum registro nesta lista.</small>'}</details>`).join('')
}
function settings(){return `<form id=settings class=panel><h2>Expediente da equipe</h2><div class=days>${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map((d,i)=>`<label><input type=checkbox name=week value=${i} ${c.week.includes(i)?'checked':''}> ${d}</label>`).join('')}</div><div class=inline>${field('Abertura','open','time',time(c.open))+field('Fechamento','end','time',time(c.end))}</div><label>Política de remarcação<textarea name=policy maxlength=500 required>${esc(c.policy)}</textarea></label><label><input type=checkbox name=club ${c.club?'checked':''}> Cartão fidelidade</label>${send('Salvar expediente')}</form><article><h2>Catálogo</h2>${c.services.map(x=>`<p>${esc(x.title)} · ${x.minutes} min · ${money(x.price)}</p>`).join('')}</article>${teamForm()}`}
function member(i,name='',p={role:'',svcs:c.services.map((_,k)=>k)}){
 return `<fieldset class=member data-i="${i??''}" data-was="${esc(name)}"><div class=inline><label>Nome<input class=who required maxlength=40 value="${esc(name)}" placeholder="Ex. Ana"></label><label>Função<input class=role required maxlength=40 value="${esc(p.role)}" placeholder="Ex. Manicure"></label></div><small>Serviços que essa pessoa faz</small><div class=days>${c.services.map((s,k)=>`<label><input type=checkbox value=${k} ${p.svcs.includes(k)?'checked':''}> ${esc(s.title)}</label>`).join('')}</div>${btn('Retirar da agenda','memberoff')}</fieldset>`
}
function teamForm(){
 const gone=c.team.map((n,i)=>i).filter(i=>c.people?.[i].off)
 return `<form id=team class=panel><h2>Equipe</h2><p>Seu plano atende até ${state.teamLimit} ${state.teamLimit===1?'pessoa':'pessoas'}. A cliente só vê quem faz o serviço escolhido.</p><div id=members>${c.team.map((n,i)=>c.people?.[i].off?'':member(i,n,c.people?.[i])).join('')}</div>${btn('+ Adicionar pessoa','memberadd')}${gone.length?`<div id=gone><h3>Fora da agenda</h3><p>O histórico continua guardado.</p>${gone.map(i=>btn('Trazer '+esc(c.team[i])+' de volta','memberback',i)).join('')}</div>`:''}${send('Salvar equipe')}</form>`
}
function memberAct(act,id,el){
 const box=$('members')
 if(act==='memberoff'){
  if(box.children.length<2)throw Error('A agenda precisa de ao menos uma pessoa.')
  el.closest('.member').remove();return
 }
 if(box.children.length>=state.teamLimit)throw Error('Seu plano atende até '+state.teamLimit+(state.teamLimit===1?' pessoa':' pessoas')+'. Para aumentar, fale com a Reúna em Suporte.')
 box.insertAdjacentHTML('beforeend',act==='memberback'?member(id,c.team[id],c.people[id]):member())
 if(act==='memberback')el.remove()
 box.lastElementChild.querySelector('.who').focus()
}
function clients(){return `<article><h2>Cadastro de clientes</h2><a target=_blank href="/cliente?empresa=${c.slug}">${location.origin}/cliente?empresa=${c.slug}</a></article><div class=grid>${state.clients.map(x=>`<article><h3>${esc(x.name)}</h3>${esc(x.email)}<small>${esc(x.whatsapp||x.phone||"")} ${x.birthday?" · Aniversário "+esc(x.birthday.split("-").reverse().join("/")):""}</small><small>${state.jobs.filter(j=>j.client===x.id&&j.status==='concluído').length} visitas concluídas</small></article>`).join('')}</div>`}
function customer(){
 let marks=state.jobs.reduce((n,j)=>n+(j.stamp||0),0)
 return `${showcase()}<h2>Meus horários</h2>${jobs(active())}${state.jobs.filter(j=>j.due).map(j=>`<article><em>${j.notice&&j.due<=plus(state.today,1)?'Lembrete de retorno':'Próxima visita sugerida'}</em><h2>${esc(c.services[j.svc].title)} · ${fmt(j.due)}</h2>${btn('Escolher horário','book',j.svc,'action')}${j.notice?btn('Desligar aviso','off',j.id):''}</article>`).join('')}<h2>Serviços</h2><div class=grid>${c.services.map((s,i)=>`<article><h3>${esc(s.title)}</h3><p>${s.minutes} min · ${money(s.price)}</p>${active().some(j=>j.svc===i)?'Já reservado':btn('Agendar','book',i,'action')}</article>`).join('')}</div>${c.club?`<article><em>Fidelidade</em><h2>${marks} selo(s)</h2><p>${'✦ '.repeat(Math.min(12,marks))}</p></article>`:''}<small>${esc(c.policy)}</small>`
}
const glyphs=[
'<path d="M3 11 12 3l9 8v10H3zM9 21v-8h6v8"/>',
'<path d="M5 3h12a3 3 0 0 1 3 3v3h-4M5 3a3 3 0 0 0-3 3v3h5M5 3c2 0 2 2 2 3v12M17 3c-1 0-1 2-1 3v12M4 18h15a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3ZM10 9h3m-3 4h3"/>',
'<path d="M5 10a7 7 0 0 1 14 0c0 5 2 6 2 7H3c0-1 2-2 2-7M10 20q2 3 4 0M12 2v1"/>',
'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.6"/><path d="m4 18 5-5 3 3 4-5 5 6"/>',
'<circle cx="12" cy="12" r="3"/><path d="m10 2-.7 2.5-2 .9L5 4.3 2.8 8l2 1.7v4.6l-2 1.7L5 19.7l2.3-1.1 2 .9L10 22h4l.7-2.5 2-.9 2.3 1.1 2.2-3.7-2-1.7V9.7l2-1.7L19 4.3l-2.3 1.1-2-.9L14 2z"/>',
'<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h4"/>',
'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.4 3.4 0 0 1 0 6.4M18 14.6c2.3.8 3.5 2.7 3.5 5.4"/>',
'<path d="M4 7h16M4 12h16M4 17h16"/>',
'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 2v5M16 2v5M8 14h3"/>',
'<path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>',
'<path d="M4 16a9 9 0 1 1 4 4l-5 1zM8 12h.5m3 0h.5m3 0h.5"/>',
'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/>'

]
function glyph(i){return '<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+glyphs[i]+'</svg>'}
function badge(){return state.messages.length?'<b class=count>'+state.messages.length+'</b>':''}
function clientPanel(tabs,body){
 document.body.classList.add('personal')
 let tool=i=>`<button type=button data-act=tab data-id="${i}" title="${tabs[i]}" aria-label="${tabs[i]}" aria-pressed="${tab===i}" class=tool>${glyph(i)}${i===2?'<span id=counter>'+badge()+'</span>':''}</button>`
 let nav=`<nav class=tools><button class=home data-act=tab data-id=0 aria-label="Voltar ao início">${c.logo?`<img class=brandlogo src="${c.logo}" alt="">`:'<span>'+esc(c.name[0])+'</span>'}${esc(c.name)}</button>${[2,1,4].map(tool).join('')}</nav>`
 let top=tab?`<div class=row>${btn('← Início','tab',0,'light')}<small>${esc(c.name)}</small></div><h1 class=title>${tabs[tab]}</h1>`:`<div class=personalHero><em>Meu espaço</em><h1>Olá, ${esc(state.name)}.</h1><div class=pair>${btn(glyph(0)+' Agenda','tab',0,'current')+btn(glyph(3)+' Portfólio','tab',3,'folio')}</div></div>`
 main.innerHTML=nav+top+'<div id=body>'+body()+'</div><div class=row><small>'+esc(state.email)+'</small><div>'+btn('Atualizar','refresh')+btn('Sair','logout')+'</div></div>'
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

function paint(){
 if(state.pending&&state.hold){
 const o=state.order
 if(state.first){
 main.innerHTML=`<section class=login><em>Implantação paga · Plano ${plans[o.plan]}</em><h1>Ative sua agenda</h1>
 <p>Falta confirmar a primeira mensalidade de R$ ${fees[o.plan]}. A assinatura se renova todo mês. Assim que a Kiwify confirmar o pagamento, sua agenda abre automaticamente.</p>
 ${state.checkout?`<p>Use o e-mail ${esc(o.contact)}.</p><a class="btn action" href="${esc(state.checkout)}">Assinar por R$ ${fees[o.plan]}/mês</a>`:'<p>Vamos conferir seu pagamento. Entre em contato com o suporte.</p>'}
 <p>Já pagou? Atualize a página sem repetir a compra.</p><a href="mailto:appreuna@gmail.com">Falar com a Reúna</a>
 <div class=row>${btn('Atualizar','refresh')+btn('Sair','logout')}</div></section>`
 return
 }
 const why=state.hold==='Implantação após teste'?'Seus 15 dias grátis terminaram. Para continuar, pague R$ '+setup[o.plan]+' de implantação uma única vez. Depois, assine o plano por R$ '+fees[o.plan]+'/mês.':state.billing.status==='A confirmar'?'O período pago terminou e ainda não recebemos a confirmação da renovação.':state.hold
 main.innerHTML=`<section class=login><em>${esc(state.name)} · ${plans[o.plan]}</em><h1>Agenda pausada</h1>
 <p>${esc(why)}</p><p>Seus dados e reservas estão preservados. O acesso volta automaticamente assim que a Kiwify confirmar a regularização de todas as pendências.</p>
 ${state.checkout?`<p>Use o e-mail ${esc(o.contact)}.</p><a class="btn action" href="${esc(state.checkout)}">${state.hold==='Implantação após teste'?'Pagar implantação · R$ '+setup[o.plan]:state.setup?'Regularizar implantação · R$ '+setup[o.plan]:'Assinar novamente · R$ '+fees[o.plan]+'/mês'}</a>`:'<p>Abra o e-mail da assinatura da Kiwify e use Gerenciar assinatura para conferir o pagamento ou atualizar a forma de cobrança.</p>'}
 <p>Já pagou? Aguarde a confirmação. Não pague de novo.</p><a href="mailto:appreuna@gmail.com">Falar com a Reúna</a>
 <div class=row>${btn('Atualizar','refresh')+btn('Sair','logout')}</div></section>`
 return
 }
 if(state.pending){
 main.innerHTML='<h1>'+esc(state.name)+'</h1><article><h2>Agenda aguardando liberação</h2>'+(state.order?'<p>Pedido '+esc(state.order.ref.slice(0,10))+' · Plano '+plans[state.order.plan]+'</p>':'')+'<p>Em caso de dúvida, fale com a Reúna pelo e-mail appreuna@gmail.com.</p>'+(state.checkout?'<p><a class="btn action" href="'+esc(state.checkout)+'">Pagar implantação na Kiwify</a></p><small>Use o e-mail do briefing. Se já pagou, clique em Atualizar após a confirmação. Não repita o pagamento.</small>':'')+'</article>'+btn('Atualizar','refresh')+btn('Sair','logout');return
 }
 
 let tabs=role==='admin'?['Empresas','Nova empresa','Suporte','Assinaturas e planilha']:role==='empresa'?['Agenda','Retornos','Clientes','Configuração','Suporte','Vitrine e preços','Avisos','Caixa','WhatsApp','Meu site','App da cliente']:['Visão geral','Histórico','Avisos','Portfólio']
 tabs.push('Conta')
 document.body.style.setProperty('--brand',c?.color||'#4455DE')
 let body=tab===tabs.length-1?()=>profileForm()+(state.waEnabled?'<article><h2>WhatsApp</h2><p>Vincule seu próprio número para gerenciar reservas pelo chat. O link é pessoal e expira em dez minutos.</p>'+btn('Vincular WhatsApp','walink')+'</article>':'')+`<form id=password class=panel><h2>Alterar senha</h2>${esc(state.email)}${field('Senha atual','old','password')+pass+send('Salvar e encerrar outras sessões')}</form>`:({admin:[admin,create,support,report],empresa:[company,crm,clientRecords,settings,support,brand,tips,cashPanel,waPanel,sitePanel,appPanel],cliente:[customer,()=>jobs(state.jobs.filter(j=>j.status!=='marcado')),messages,portfolio]})[role][tab]
 if(role==="cliente")return clientPanel(tabs,body)
 if(role==='empresa')return ownerPanel(tabs,body)
 main.innerHTML=`<div class=row><small>${esc(state.email)}</small><div>${btn('Atualizar','refresh')+btn('Sair','logout')}</div></div>${tab===0||tab===tabs.length-1?monthlyPanel():""}<section class=hero>${c?.logo?`<img class=brandlogo alt="Logotipo" src="${c.logo}">`:""}<em>${esc(c?.name||'Estúdio Amaral')} · ${fmt(state.today)}</em><h1>${role==='cliente'?'Olá, '+esc(state.name):esc(state.name)}</h1></section><nav>${tabs.map((t,i)=>btn(t,'tab',i,i===tab?'selected':'')).join('')}</nav><div id=body>${body()}</div>`
}
function ownerPanel(tabs,body){
 const bar=[[0,'Agenda',8],[2,'Clientes',6],[7,'Caixa',5],[1,'Retornos',2],[-1,'Menu',7]]
 document.body.classList.add('owner')
 const groups=[['Dia a dia',[0,2,1,7]],['Minha empresa',[5,9,10,8,6]],['Preferências',[3,4,11]]]
 const icons=[8,9,6,4,10,3,2,5,10,0,11,12]
 const menu=groups.map(([name,ids])=>`<div><small>${name}</small>${ids.map(i=>`<button type=button data-act=tab data-id=${i} ${tab===i?'aria-current=page':''}>${glyph(icons[i])}${tabs[i]}</button>`).join('')}</div>`).join('')+btn('Sair','logout')
 const billing=state.billing
 main.innerHTML=`<aside class=crmRail><img src="/publico/Reuna.svg" alt="Reúna"><nav aria-label="Painel da empresa">${menu}</nav></aside>
 <div class="row ownerTop"><div class=ownerName>${c.logo?`<img class=brandlogo alt="" src="${esc(c.logo)}">`:`<span>${esc(c.name.slice(0,1))}</span>`}<b>${esc(c.name)}</b></div>
 <div><button type=button data-act=refresh title="Atualizar" aria-label="Atualizar">${glyph(9)}</button>${tab===0?btn('+ Adicionar','agplus','','action'):''}</div></div>
 ${tab===tabs.length-1?monthlyPanel():tab===0&&billing&&!billing.internal&&billing.status!=='Em dia'?btn(esc(billing.status)+' · Ver assinatura','tab',tabs.length-1):''}
 <div id=body>${tab<0?`<nav class=crmMenu aria-label="Menu">${menu}</nav>`:body()}</div>
 <nav class=ownerBar aria-label="Atalhos">${bar.map(([i,t,g])=>`<button type=button data-act=${i<0?'menu':'tab'} data-id=${i} ${tab===i||i<0&&![0,1,2,7].includes(tab)?'aria-current=page':''}>${glyph(g)}${t}</button>`).join('')}</nav>`
}
async function load(){state=await api('state');c=state.cfg;paint();if(role==='empresa'&&c&&state.appIcon!==undefined)appIconSync().catch(()=>{});await wanted()}
// Quem veio do site já escolheu o serviço.
let want=new URLSearchParams(location.search).get('servico')
async function wanted(){
 if(role!=='cliente'||tab||!/^\d+$/.test(want||'')||!c.services[want])return
 const i=+want;want=null
 if(!active().some(j=>j.svc===i))await book(i)
}
function book(i,j){
 editing={svc:i,id:j?.id||0,quote:c.services[i].price}
 let due=state.jobs.find(x=>x.svc===i&&x.due)?.due
 let d=j?.day||due||plus(state.today,1)
 if(d<state.today)d=state.today
 while(!c.week.includes(new Date(d+'T12:00Z').getUTCDay()))d=plus(d,1)
 $('body').innerHTML=`<article><h2>${j?'Remarcar':'Agendar'} · ${esc(c.services[i].title)}</h2><p>${money(j?.cents==null?c.services[i].price:j.cents/100)}</p><div class=inline><label>Profissional<select id=staff>${c.team.map((x,k)=>c.people&&(c.people[k].off||!c.people[k].svcs.includes(i))?'':`<option value=${k} ${j?.staff===k?'selected':''}>${esc(x)}${c.people?.[k].role?' · '+esc(c.people[k].role):''}</option>`).join('')}</select></label><label>Data<input type=date id=day min=${state.today} max=${plus(state.today,366)} value=${d}></label></div><small>Brasília · ${esc(c.policy)}</small><label><input type=checkbox id=consent ${j?.consent?'checked':''}> Autorizo um aviso nesta área na véspera do próximo retorno. Posso desligar a qualquer momento.</label><h3>Toque para confirmar</h3><div class=slots id=slots></div>${btn('Voltar','refresh')}</article>`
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
 if(act.startsWith('member')){memberAct(act,id,el);return}
 if(act==='wadisconnect'){if(!confirm('Desconectar a assistente? Seu WhatsApp continua no celular e o robô para de responder.'))return;await api(act);await load();toast('Assistente desconectada.');return}
 if(act==='walink'){const r=await api('walink');location.assign(r.url);return}
 if(act==='waresume'){await api('waresume',{sender:el.dataset.id});await load();return}
 if(act==='pushTest'){await deviceNotice(false,true);return}
 if(act==='pushOn'||act==='pushOff'){await deviceNotice(act==='pushOn');return}
 if(act==='voidentry'&&!confirm('Estornar este lançamento? Ele continuará no histórico.'))return
 if(act==='original'){const item=await api('briefing',{id});let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(item,null,2)],{type:'application/json'}));a.download='pedido-'+id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);return}
 if(['export','monthly'].includes(act)){csv(act==='monthly');return}
 if(act.startsWith('ag')){await agendaAct(act,el);return}
 if(act.startsWith('site')){await siteAct(act,id);return}
 if(act==='appcopy'){await appCopy();return}
 if(act==='menu'){tab=-1;paint();scrollTo(0,0);return}
 if(act==='forgot'){
  const old=$('login'),saved=old?new FormData(old):null
  recoveryKey=null;recovery('forgot')
  if(saved)for(const key of ['email','slug'])if(saved.get(key))$('forgot').elements[key].value=saved.get(key)
  return
 }
 if(act==='backlogin'){recoveryKey=null;registering=false;login();return}
 if(act==='registering'){registering=!registering;login();return}
 if(act==='photo'){photoOpen(id);return}
 if(act==='tab'){tab=id;await load();scrollTo(0,0);if(role==='empresa'&&!tab)centerDay();return}
 if(act==='refresh'){await load();return}
 if(act==='logout'){await api('logout');location.assign(inApp?location.pathname:'/'+role+(slug?'?empresa='+encodeURIComponent(slug):''));return}
 if(act==='book'){await book(id);$('body').scrollIntoView();return}
 if(act==='move'){let j=state.jobs.find(x=>x.id===id);await book(j.svc,j);return}
 if(['cancel','toggle'].includes(act)&&!confirm(act==='cancel'?'Cancelar esta reserva? O horário volta a ficar livre.':'Alterar acesso da empresa e encerrar suas sessões?'))return
 if(act==='reserve'){await api('book',{...editing,start:id,consent:$('consent').checked});toast('Reserva confirmada.')}
 else {await api(act,{id});$('sheet')?.remove();toast('Alteração salva.')}
 await load()
 }catch(e){toast(e.message);if(act==='reserve'&&$('slots'))slots().catch(()=>{})}finally{el.disabled=false}
}
main.onsubmit=async e=>{
 e.preventDefault();let f=e.target,fd=new FormData(f),data=Object.fromEntries(fd),[op,id]=f.id.split('-')
 e.submitter.disabled=true
 try{
 if(op==='forgot'){await api(op,data);recovery('sent');return}
 if(op==='reset'){
  if(data.pass!==data.confirm)throw Error('As senhas precisam ser iguais.')
  await api(op,{key:recoveryKey,pass:data.pass})
  recoveryKey=null;registering=false;state=null;login();toast('Senha alterada. Entre com a nova senha.');return
 }
 if(op.startsWith('site')){await siteSave(op,data);return}
 if(id)data.id=+id
 if(op==='entry'){
 data.cents=Math.round(Number(data.amount)*100);data.client=Number(data.client)||null;data.booking=Number(data.booking)||null
 data.nonce=f.dataset.nonce ||= crypto.randomUUID()
 }
 if(op==='offers'){if(!confirm('Publicar estes links de pagamento para os respectivos planos? Confira os valores no painel Kiwify.'))return;data.values=Array.from({length:6},(_,i)=>data['url'+i])}
 if(op==='contract'){if(data.status==='Ativa'&&!confirm('Você conferiu a contratação e quer liberar a agenda para a empresa e seus clientes?'))return;data.fee=Math.round(+data.fee*100);if(data.status!=='Ativa'&&!confirm('Confirmar alteração e encerrar os acessos desta empresa?'))return}
 if(op==='team'){
  const rows=[...f.querySelectorAll('.member')].map(m=>({...(m.dataset.i===''?{}:{i:+m.dataset.i}),name:m.querySelector('.who').value,role:m.querySelector('.role').value,svcs:[...m.querySelectorAll('[type=checkbox]:checked')].map(x=>+x.value)}))
  const idle=rows.find(x=>!x.svcs.length),orphan=c.services.find((s,k)=>!rows.some(x=>x.svcs.includes(k)))
  if(idle)throw Error('Marque ao menos um serviço para '+idle.name+'.')
  if(orphan)throw Error('Ninguém está marcado para '+orphan.title+'.')
  const out=c.team.filter((n,i)=>!c.people?.[i].off&&!rows.some(x=>x.i===i))
  if(out.length&&!confirm('Retirar '+out.join(', ')+' da agenda? O histórico continua guardado.'))return
  data={rows,seen:JSON.stringify([c.team,c.people||null])}
 }
 if(op==='catalog')data={values:c.services.map((s,i)=>Math.round(+data['p'+i]*100))}
 if(op==='profile'){data.birthday=(data.birthday||'').split('/').reverse().join('-');data.tips=fd.has('tips');data.greeting=fd.has('greeting')}
 if(op==='tips')data.frequency=+data.frequency
 if(op==='brand'){
 if(data.address===c.address){data.addressParts=c.addressParts;data.maps=c.maps}
 data.logo=await picture(data.logo,true)||(data.clearlogo?'':c.logo||'')
 data.photos=(c.photos||[]).filter((p,i)=>!fd.has('remove'+i))
 for(let file of fd.getAll('photos'))if(file.size){if(data.photos.length>=31)throw Error('Máximo de 31 imagens.');data.photos.push({svc:+data.svc,caption:data.caption,src:await picture(file)})}
 }
 if(op==='create'){if(data.file.size>12500000)throw Error('Arquivo grande.');data.cfg=JSON.parse(await data.file.text());data.cfg=data.cfg.original||data.cfg;delete data.file}
 if(['schedule','block','client'].includes(op))data=agendaData(op,f,fd,data)
 if(op==='finish'){data.days=+data.days;data.id=+id}
 if(op==='settings'){for(let k of ['open','end']){let [h,m]=data[k].split(':');data[k]=60*h+Number(m)}data.week=fd.getAll('week').map(Number);data.club=fd.has('club')}
 await api(op,data);$('sheet')?.remove();if(data.day&&['schedule','block'].includes(op))agDay=data.day;if(!['client','entry','settings','team','ticket','catalog','brand','tips','profile','contract','follow','return'].includes(op))tab=0
 await load();if(role==='empresa'&&tab===0&&!state.pending)centerDay();toast(['login','register'].includes(op)?'Acesso confirmado.':'Salvo no banco de dados.')
 }catch(e){toast(e.message)}finally{e.submitter.disabled=false}
}
if(role==='cliente')setInterval(async()=>{if(!state)return;try{let m=await api('messages');if(m.some(x=>!state.messages.some(y=>y.tag===x.tag)))toast('Novo aviso em sua conta. Abra Avisos para conferir.');state.messages=m;if($('counter'))$('counter').innerHTML=badge();if(tab===2&&!$('slots'))$('body').innerHTML=messages()}catch{}},60000)
if(role&&recoveryKey){history.replaceState(null,'',location.pathname+location.search);recovery('reset')}else if(role){registering=role==='cliente'&&!!slug&&tab!==2;load().then(()=>{if(role==='empresa'&&!state.pending)centerDay()}).catch(e=>{login();if(e.message!=='Entre para continuar.')toast(e.message)})}else home()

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

if(role==='empresa'){
 const refreshAccess=async()=>{
  if(!state||document.hidden)return
  try{
   const {active,hold}=await api('availability')
   if(state&&(active===!!state.pending||hold!==state.hold)){tab=0;await load()}
  }catch{}
 }
 setInterval(refreshAccess,30000)
 document.addEventListener('visibilitychange',refreshAccess)
}
