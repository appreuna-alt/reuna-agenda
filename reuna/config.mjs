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
if(!Array.isArray(c.team)||!num(c.team.length,1,10)||!c.team.every(n=>validText(n,40))||new Set(c.team).size!==c.team.length)throw Error('Use de 1 a 10 nomes de agenda distintos.')
if(!num(c.open,0,1439)||!num(c.end,c.open+15,1440)||!Array.isArray(c.week)||!c.week.length||!c.week.every(x=>num(x,0,6)))throw Error('Confira dias e expediente.')
if(!Array.isArray(c.services)||!num(c.services.length,1,30)||!c.services.every(x=>validText(x.title,70)&&Number.isFinite(x.price)&&x.price>=0&&x.price<=99999&&num(x.minutes,15,c.end-c.open)&&num(x.repeat,0,365)))throw Error('Use 1 a 30 serviços, com preço válido, ao menos 15 minutos dentro do expediente e retorno entre 0 e 365 dias.')
return c}
const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
export {examples,validate,time}
