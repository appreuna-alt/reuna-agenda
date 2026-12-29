const appSlug=location.pathname.match(/^\/app\/([a-z0-9-]+)\/$/)?.[1]
if(appSlug||['/empresa','/cliente'].includes(location.pathname)){
 const link=document.createElement('link');link.rel='manifest';link.href=location.pathname==='/empresa'?'/empresa.webmanifest':'/cliente.webmanifest?empresa='+encodeURIComponent(appSlug||new URLSearchParams(location.search).get('empresa')||'');document.head.append(link)
 if(appSlug)document.querySelector('link[rel=apple-touch-icon]').href='/app/'+appSlug+'/icone.png'
}
function todayOverview(){
 const day=state.jobs.filter(j=>j.day===state.today&&j.status!=='cancelado')
 const late=new Set(pendingVisits().filter(j=>j.due<state.today).map(j=>j.client))
 const metrics=[['Atendimentos',day.length,8],['Valor agendado',reais(day.reduce((n,j)=>n+j.cents,0)),5],['Retorno em atraso',late.size,9]]
 return `<div class=crmOverview><h2>Resumo de hoje</h2><details><summary>Ver detalhes</summary>${morningPanel()}</details>
 <div class=crmStats>${metrics.map(([title,value,g])=>`<div>${glyph(g)}<small>${title}</small><strong>${value}</strong></div>`).join('')}</div></div>`
}
function morningPanel(){
 return `<article class="morning"><small>HOJE · HORÁRIO DE BRASÍLIA</small><p>${esc(state.summary)}</p>
 ${state.morning?'<details><summary>Resumo desta manhã</summary>'+esc(state.morning)+'</details>':''}
 <details><summary>Avisos diários às 7h</summary><p>Ativar substitui a conta de avisos deste navegador. O aviso mostra o nome da empresa e a quantidade de atendimentos. Abra o painel para consultar os valores. No iPhone, adicione o painel à Tela de Início e abra pelo ícone.</p>${btn('Ativar neste aparelho','pushOn')+btn('Testar aviso','pushTest')+btn('Desativar','pushOff')}</details></article>`
}
async function deviceNotice(enable,test=false){
 if(!('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window))throw Error('Abra em um navegador compatível. No iPhone, use o ícone da Tela de Início.')
 if(enable&&await Notification.requestPermission()!=='granted')throw Error('Permita notificações nas configurações do navegador.')
 await navigator.serviceWorker.register('/avisos.js')
 const pm=(await navigator.serviceWorker.ready).pushManager
 let sub=await pm.getSubscription()
 if(enable&&!sub)sub=await pm.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(state.pushKey.replace(/-/g,'+').replace(/_/g,'/')),ch=>ch.charCodeAt(0))})
 if(test){
  if(!sub)throw Error('Ative os avisos neste aparelho primeiro.')
  await api('testpush',{endpoint:sub.endpoint})
  return toast('Teste aceito pelo serviço. Confira se chegou ao aparelho.')
 }
 if(sub){await api('device',{...sub.toJSON(),enable});if(!enable)await sub.unsubscribe()}
 toast(enable?'Avisos ativados neste aparelho.':'Avisos desativados.')
}
const reais=n=>money(n/100)
function clientRecords(){
 return `<div class="row crmTitle"><h2>Clientes <span>${state.clients.length}</span></h2>${btn('+ Novo cliente','agclient','','action')}</div>
 <div class="row crmSearch"><input id="findClient" type="search" aria-label="Buscar clientes" placeholder="Nome, telefone ou e-mail"><a href="/cliente?empresa=${c.slug}" target="_blank">Abrir cadastro de cliente ↗</a></div>
 <div class=crmDirectory>${state.clients.map(x=>{
 const history=state.jobs.filter(j=>j.client===x.id),done=history.filter(j=>j.done),next=history.filter(j=>j.status==='marcado'&&j.day>=state.today).sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start)[0]
 const paid=state.ledger.filter(l=>!l.voided&&l.client===x.id&&l.kind==='entrada').reduce((n,l)=>n+l.cents,0)
 return `<details class=record><summary><span><b>${esc(x.name)}</b><small>${esc(x.whatsapp||x.phone||mail(x.email)||'Sem telefone')}</small></span><span><small>Visitas</small>${done.length}</span><span><small>Recebido</small>${reais(paid)}</span><span><small>Próxima reserva</small>${next?fmt(next.day)+' às '+time(next.start):'Sem horário'}</span></summary>
 <div><p>${esc(mail(x.email))} · ${esc(x.whatsapp||x.phone||'Sem telefone')}</p><p>Última visita · ${done.length?fmt(done.map(j=>j.day).sort().pop()):'Nenhuma'}</p><b>Histórico · ${history.length}</b>${history.map(j=>`<p>${fmt(j.day)} · ${esc(c.services[j.svc].title)} · ${esc(c.team[j.staff])} · ${j.status} · ${reais(j.cents)}${j.due?' · Retorno '+fmt(j.due):''}</p>`).join('')}</div></details>`
 }).join('')}<p id=noClients ${state.clients.length?'hidden':''}>${state.clients.length?'Nenhum cliente encontrado.':'Nenhum cliente cadastrado.'}</p></div>`
}
document.addEventListener('input',e=>{
 if(e.target.id!=='findClient')return
 const query=e.target.value.trim().toLowerCase()
 document.querySelectorAll('.record').forEach(a=>a.hidden=!a.textContent.toLowerCase().includes(query))
 $('noClients').hidden=!!document.querySelector('.record:not([hidden])')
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
