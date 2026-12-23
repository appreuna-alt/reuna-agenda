// Simulação da abertura: a pessoa marca no celular da cliente e vê a reserva cair na agenda do salão. Tudo fictício.
(()=>{
const trades={
 unhas:{name:'Espaço Unhas Virela',photo:'unhas',color:'#6d2943',list:[['Manutenção de unhas',110,90],['Banho de gel',130,90],['Esmaltação',45,45]]},
 cabelo:{name:'Estúdio Corte & Cor',photo:'cabelo2',color:'#243c54',list:[['Corte',85,45],['Escova',70,60],['Hidratação',95,60]]},
 barbearia:{name:'Barbearia Oficina',photo:'barbearia1',color:'#2f4a3f',list:[['Corte',50,40],['Barba',40,30],['Corte e barba',80,60]]},
 sobrancelhas:{name:'Arco Sobrancelhas',photo:'sobrancelhas1',color:'#5f3927',list:[['Design',65,30],['Design com henna',85,45],['Limpeza',40,20]]},
 massagem:{name:'Casa Pausa',photo:'massagem1',color:'#4a4f35',list:[['Massagem relaxante',150,60],['Drenagem',160,60],['Pés e pernas',90,40]]},
 fisio:{name:'Eixo Fisioterapia',photo:'fisio1',color:'#125553',list:[['Sessão',140,50],['Avaliação',180,60],['Alongamento',90,40]]}
}
const $=id=>document.getElementById(id),stage=$('simulacao'),her=$('dela'),you=$('seu'),path=$('ida')
let key='unhas',svc=-1,hour=0
const narrow=()=>matchMedia('(max-width:760px)').matches
function side(s){stage.dataset.side=s;for(const b of stage.querySelectorAll('.sides button'))b.setAttribute('aria-pressed',b.dataset.side===s)}
function paint(focus){
 const t=trades[key],s=t.list[svc]
 stage.style.setProperty('--c',t.color)
 her.innerHTML=`<div class=cover><img src="/publico/${t.photo}.jpg" alt=""><b>${t.name}</b></div><div class=body>${
  hour?`<div class=ok><svg width=26 height=26 viewBox="0 0 26 26" aria-hidden=true><path d="M5 14l6 6L22 7"/></svg></div><strong>Horário marcado.</strong><div class=sum>${s[0]}<br>Sexta, às ${hour}h</div><p>Precisa mudar? Ela mesma remarca pelo link.</p><button class=again type=button data-act=reset>Marcar de novo</button>`
  :s?`<strong>Qual horário?</strong><div class=days aria-hidden=true><span>qua<br>10</span><span>qui<br>11</span><span class=now>sex<br>12</span><span>sáb<br>13</span></div><div class=hours>${[10,14,15,17].map((h,i)=>`<button type=button class="opt${i===1?' hint':''}" data-hour=${h}>${h}h</button>`).join('')}</div><button class=again type=button data-act=reset>Voltar aos serviços</button>`
  :`<strong>Escolha o serviço</strong>${t.list.map((x,i)=>`<button type=button class="opt${i?'':' hint'}" data-svc=${i}><span>${x[0]}<small>${x[2]} min</small></span>R$ ${x[1]}</button>`).join('')}<p>Toque em um serviço para testar.</p>`}</div>`
 const busy={9:['Bia',1],11:['Lia',0],16:['Ana',2]},n=3+(hour?1:0)
 you.innerHTML=`<div class=bar><p>Sexta, 12</p><strong>${n} atendimentos</strong></div><ul class=slots>${[9,10,11,14,15,16,17].filter(h=>h!==17||hour===17||!hour).slice(0,7).map(h=>`<li>${h}h${busy[h]?`<div class=busy>${busy[h][0]}<br>${t.list[busy[h][1]][0]}</div>`:h===hour?`<div class=new>Nova reserva · Marina<br>${s[0]}</div>`:'<div>Livre</div>'}</li>`).join('')}</ul>`
 path.classList.toggle('on',!!hour);$('aviso').textContent=hour?'A reserva caiu na sua agenda.':'Ela marca de um lado. Aparece do outro.'
 if(focus)her.querySelector('.hint,.again')?.focus({preventScroll:true})
}
her.onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 if(b.dataset.act){svc=-1;hour=0}else if(b.dataset.svc)svc=+b.dataset.svc
 else{hour=+b.dataset.hour;if(narrow())setTimeout(()=>{if(hour)side('you')},900)}
 paint(true)
}
stage.querySelector('.sides').onclick=e=>{const b=e.target.closest('button');if(b)side(b.dataset.side)}
document.querySelector('.trades').onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 key=b.dataset.k;svc=-1;hour=0
 for(const x of b.parentNode.children)x.setAttribute('aria-pressed',x===b)
 side('her');paint()
}
paint()
})()
