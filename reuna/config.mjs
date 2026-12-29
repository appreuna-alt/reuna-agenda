const examples=[
['Lume Atelier','Unhas','#77263c','Nina','Banho de gel',110,90,21],
['Arco','Sobrancelhas','#5f3927','Sol','Design',65,30,30],
['Íris','Cílios','#4d3765','Eva','Manutenção de cílios',135,90,14],
['Corte & Cor','Cabelo','#243c54','Teo, Rui, Leo','Corte',85,45,45],
['Eixo','Quiropraxia','#125553','Isa, Lua','Sessão',180,45,0],
['Oficina Norte','Outros','#464844','Dani','Revisão de bicicleta',120,75,0]
].map(([name,sector,color,team,title,price,minutes,repeat],i)=>({name,sector,color,team:team.split(', '),slug:['lume','arco','iris','corte','eixo','norte'][i],services:[{title,price,minutes,repeat}],open:540,end:1080,week:[1,2,3,4,5,6],club:i===0,notes:'',policy:'Remarcação com 24 horas de antecedência.'}))
const validText=(v,n)=>typeof v=='string'&&v.trim().length>0&&v.length<=n
function validate(c){
const num=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b
if(!validText(c.name,60)||!validText(c.sector,45)||!validText(c.slug,40)||!/^([a-z0-9]+-)*[a-z0-9]+$/.test(c.slug)||!/^#[\da-f]{6}$/i.test(c.color)||typeof c.club!='boolean'||!validText(c.policy,500)||typeof c.notes!='string'||c.notes.length>1200)throw Error('Confira nome, segmento, cor, política e link em minúsculas sem espaços.')
const here=Array.isArray(c.team)?c.team.filter((n,i)=>!c.people?.[i]?.off):[]
if(!num(here.length,1,10)||c.team.length>200||!c.team.every(n=>validText(n,40))||new Set(here).size!==here.length)throw Error('Use de 1 a 10 nomes de agenda distintos.')
if(!num(c.open,0,1439)||!num(c.end,c.open+15,1440)||!Array.isArray(c.week)||!c.week.length||!c.week.every(x=>num(x,0,6)))throw Error('Confira dias e expediente.')
if(!Array.isArray(c.services)||!num(c.services.length,1,30)||!c.services.every(x=>validText(x.title,70)&&Number.isFinite(x.price)&&x.price>=0&&x.price<=99999&&num(x.minutes,15,c.end-c.open)&&num(x.repeat,0,365)))throw Error('Use 1 a 30 serviços, com preço válido, ao menos 15 minutos dentro do expediente e retorno entre 0 e 365 dias.')
if(c.people!==undefined&&(!Array.isArray(c.people)||c.people.length!==c.team.length||!c.people.every(p=>p&&typeof p.role==='string'&&p.role.length<=40&&Array.isArray(p.svcs)&&p.svcs.length&&p.svcs.every(i=>num(i,0,c.services.length-1))&&new Set(p.svcs).size===p.svcs.length)||!c.services.every((s,i)=>c.people.some(p=>!p.off&&p.svcs.includes(i)))))throw Error('Cada pessoa precisa fazer ao menos um serviço, e cada serviço precisa de ao menos uma pessoa.')
return c}
function emailError(v){
 const m=/^[^\s@]+@([^\s@]+)\.([^\s@.]+)$/.exec(String(v).trim().toLowerCase())
 if(!m)return 'Confira o e-mail. Ex. nome@gmail.com'
 const [,host,end]=m,brand={gmial:'gmail',gmai:'gmail',gmal:'gmail',gnail:'gmail',hotmial:'hotmail',hotmal:'hotmail',outlok:'outlook'}[host]||host
 const fixed=['xom','con','cim','vom','cmo','ocm','cpm','comm','coom'].includes(end)||brand==='gmail'?'com':end
 return brand===host&&fixed===end?'':'Confira o final do e-mail. Você quis dizer @'+brand+'.'+fixed+'?'
}
function addressError(v){
 v=String(v||'').trim()
 return !v||v.length>=8&&/\p{L}{3}/u.test(v)&&/\d|\bs\/n/i.test(v)?'':'Informe rua, número e bairro, ou deixe em branco. Sem número, escreva s/n.'
}
const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
// Sem a ficha da equipe (empresas antigas), todos fazem todos os serviços.
const staffFor=(c,svc)=>c.team.map((_,i)=>i).filter(i=>!c.people||!c.people[i].off&&c.people[i].svcs.includes(svc))
const crew=c=>c.team.flatMap((n,i)=>{const p=c.people?.[i];return p?.off?[]:n+(p?.role?' ('+p.role+')':'')+(p&&c.team.length>1?': '+p.svcs.map(s=>c.services[s].title).join(', '):'')})
// A posição na lista identifica a pessoa nas reservas. Quem sai fica marcado como off e mantém o histórico.
function editTeam(c,rows){
 const team=[...c.team],all=c.services.map((_,i)=>i)
 const people=team.map((_,i)=>({...(c.people?.[i]||{role:'',svcs:all}),off:true}))
 const used=new Set()
 for(const r of rows){
  const p={role:String(r?.role??'').trim(),svcs:Array.isArray(r?.svcs)?[...r.svcs].sort((a,b)=>a-b):[]},name=String(r?.name??'').trim()
  if(r?.i==null){team.push(name);people.push(p);continue}
  if(!Number.isInteger(r.i)||!(r.i in c.team)||used.has(r.i))throw Error('Pessoa inválida.')
  used.add(r.i);team[r.i]=name;people[r.i]=p
 }
 return validate({...c,team,people})
}
function formatAddress(a){
 if(!a)return ''
 const {street,number,district,city,state,country,zip}=a
 if(![street,number,district,city,state,country,zip].every(x=>typeof x==='string'&&x.trim()))throw Error('Complete todos os campos do endereço ou deixe o endereço em branco.')
 if(!/^\d|^s\/n$/i.test(number))throw Error('Informe o número ou use s/n.')
 if(/^(brasil|brazil|br)$/i.test(country)&&!/^\d{5}-?\d{3}$/.test(zip))throw Error('Confira os oito dígitos do CEP.')
 const text=street+', '+number+', '+district+', '+city+' - '+state+', '+country+', '+zip
 if(text.length>300||addressError(text))throw Error('Confira o endereço informado (até 300 caracteres).')
 return text
}
export {formatAddress,editTeam,staffFor,crew,examples,validate,time,emailError,addressError}
