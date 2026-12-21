const paramsPlanos=new URLSearchParams(location.search)
const protocolo=paramsPlanos.get('pedido')||''
const recebido=/^[A-F0-9]{8}$/.test(protocolo)
const minimum=Number(paramsPlanos.get('min')||0)
const minimo=[0,1,2].includes(minimum)?minimum:0
const nomes=['Solo','Equipe','Negócio'],implantacao=[149,299,499],mensalidade=['69,90','129,90','249,90'],limites=['1 profissional e até 10 serviços','Até 4 profissionais e 20 serviços','Até 10 profissionais e 30 serviços']
if(recebido)document.getElementById('intro').textContent='Protocolo '+protocolo+'. Confira o plano adequado à sua empresa. Após a implantação e a ativação, a mensalidade é contratada separadamente.'
for(let i=0;i<3;i++){
 const card=document.createElement('div'),title=document.createElement('h2'),desc=document.createElement('p'),value=document.createElement('h3'),fee=document.createElement('p')
 title.textContent=nomes[i];desc.textContent=limites[i];value.textContent='R$ '+implantacao[i];fee.textContent='Implantação única + R$ '+mensalidade[i]+'/mês após ativação'
 card.append(title,desc,value,fee)
 if(recebido&&i<minimo){let note=document.createElement('small');note.textContent='Este plano fica abaixo da necessidade informada.';card.append(note)}
 else{
  const a=document.createElement('a');a.className='btn'
  if(recebido){let url=new URL(KiwifyReuna.link(i,'implantacao'));url.searchParams.set('sck',protocolo);a.href=url.href;a.textContent='Pagar implantação na Kiwify'}
  else{a.href='/contratar/?plano='+i;a.textContent='Preencher briefing'}
  card.append(a)
 }
 document.getElementById('cards').append(card)
}
