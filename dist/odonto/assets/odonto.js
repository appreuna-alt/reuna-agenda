const $=id=>document.getElementById(id),wa=text=>'https://wa.me/5527996496961?text='+encodeURIComponent('Olá, Reúna! '+text)
for(const a of document.querySelectorAll('[data-venda]')){
 a.href=wa(a.dataset.venda?'Quero conhecer o pacote '+a.dataset.venda+'. Podemos conversar sobre a implantação?':'Quero conhecer os sites e o CRM para minha clínica.');a.target='_blank';a.rel='noopener noreferrer'
}
if($('toggle')){
 const menu=b=>{$('toggle').setAttribute('aria-expanded',b);$('nav').classList.toggle('active',b)}
 document.addEventListener('click',e=>menu($('toggle').contains(e.target)&&!$('nav').classList.contains('active')))
 document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
 const chats=[
 ['Oi! Sou a Lívia, assistente virtual da clínica. Como posso ajudar?',{'Agendar avaliação':1,'Ver horários de atendimento':2,'Falar com a equipe':3}],
 ['Na sexta temos 14h e 16h para avaliação. Qual horário fica melhor?',{'14h':4,'16h':4,'Outra data':3}],
 ['Atendemos de segunda a sexta, das 8h às 18h. Quer ver as opções desta sexta?',{'Ver horários':1,'Falar com a equipe':3}],
 ['Vou encaminhar a conversa para a recepção. A equipe responde no horário de atendimento.',{}],
 ['Posso confirmar sua avaliação para sexta às HORA?',{'Confirmar':5,'Trocar horário':1}],
 ['Pronto! Na versão integrada, sua consulta de sexta às HORA seria registrada na agenda da clínica.',{'Remarcar':1}]]
 let time=''
 function chat(i,t){
 if(!i)$('conversa').innerHTML=''
 if(i===4)time=t
 if(i)$('conversa').insertAdjacentHTML('beforeend','<span>'+t+'</span>')
 $('conversa').insertAdjacentHTML('beforeend','<div>'+chats[i][0].replace('HORA',time)+'</div>')
 $('conversa').scrollTop=$('conversa').scrollHeight
 $('opcoes').replaceChildren()
 for(let [k,j] of Object.entries({...chats[i][1],...(i?{'Reiniciar':0}:{})})){
 let b=document.createElement('button');b.textContent=k;b.onclick=()=>chat(j,k);$('opcoes').append(b)
 }}
 chat(0)
}
