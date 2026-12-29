const el=id=>document.getElementById(id),params=new URLSearchParams(location.search)
const names=['Solo','Equipe','Negócio'],setup=[149,299,499],fees=['69,90','129,90','249,90']
const api=ReunaDemo.sales
 api('status',{ref:params.get('ref')}).then(({name,slug,plan})=>{
 if(!slug) return location.replace('/briefing/?'+params)
 el('download').onclick=async()=>{
 try{
 const cfg=await api('export',{ref:params.get('ref')})
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify(cfg,null,2)],{type:'application/json'}))
 link.download='briefing-reuna.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)
 el('backup').textContent='Cópia gerada. Confira seus downloads.'
 }catch{el('backup').textContent='Não foi possível gerar a cópia.'}
 }
 el('company').textContent=name
 el('client').href='/cliente/?empresa='+encodeURIComponent(slug)+'&vitrine=1'
 el('business').href='/empresa/?empresa='+encodeURIComponent(slug)
 el('offer').textContent='15 dias grátis. Depois, plano '+names[plan]+' · R$ '+setup[plan]+' de implantação e R$ '+fees[plan]+'/mês após ativação. Sem cobrança nesta prévia.'
 el('invite').value='Oi! Aqui é da equipe '+name+'. Já dá para ver os serviços, conferir os valores e escolher seu próximo horário por aqui 👉 [link público da agenda]'
 const key='reuna:simulado:'+params.get('ref')
 el('summary').textContent=name+' · O plano '+names[plan]+' foi calculado com base na equipe e nos serviços informados.'
 el('tier').textContent='Reúna · '+names[plan]
 el('once').textContent='Implantação única · R$ '+setup[plan]
 el('monthly').textContent='Após os 15 dias · R$ '+fees[plan]+'/mês'
 el('total').textContent='15 dias grátis · Hoje, R$ 0'
 const a=document.createElement('a')
 a.className='cta';a.href='https://reuna-central.onrender.com/briefing?plano='+plan;a.textContent='Testar 15 dias grátis'
 el('pay').replaceWith(a)
 el('bill').querySelector('small').textContent='Preencha o cadastro na Reúna para começar. Depois do teste, pague a implantação uma vez e a mensalidade para continuar.'
 el('checkout').hidden=el('bill').hidden=false
 el('copy').onclick=async()=>{try{await navigator.clipboard.writeText(el('invite').value);el('copy').textContent='Modelo copiado'}catch{el('invite').select();el('copy').textContent='Texto selecionado · copie manualmente'}}
 }).catch(e=>el('error').textContent=e.message)
