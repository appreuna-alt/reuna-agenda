// Renderização compartilhada pelo briefing local e pelo servidor.
export const models={panorama:'Panorama',dueto:'Dueto',perfil:'Perfil',linha:'Linha',arco:'Arco',cinema:'Cinema',menu:'Menu',poster:'Pôster',estudio:'Estúdio',mosaico:'Mosaico'}
export const modelOf=k=>typeof k==='string'&&Object.hasOwn(models,k)?k:'panorama'
export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
export const options={
 look:{editorial:'Revista',vitrine:'Foto em destaque',essencial:'Minimalista',marcante:'Cor forte'},
 font:{classica:'Clássica',moderna:'Moderna',forte:'Forte',suave:'Suave',elegante:'Elegante'},
 corner:{reto:'Retos',suave:'Suaves',redondo:'Redondos'},
 tone:{claro:'Claro',quente:'Quente',escuro:'Escuro'},
 order:{servicos:'Serviços primeiro',fotos:'Fotos primeiro',equipe:'Equipe primeiro'}
}
const fonts={
 classica:["Georgia,'Noto Serif',serif","Georgia,'Noto Serif',serif",400,'-.02em'],
 moderna:["'Helvetica Neue',Roboto,Arial,sans-serif","'Helvetica Neue',Roboto,Arial,sans-serif",500,'-.045em'],
 forte:["'Avenir Next Condensed','Arial Narrow',sans-serif-condensed,Impact,sans-serif","'Avenir Next','Segoe UI',Roboto,sans-serif",700,'-.015em'],
 suave:["ui-rounded,'SF Pro Rounded','Arial Rounded MT Bold',Nunito,'Trebuchet MS',sans-serif","ui-rounded,'SF Pro Rounded',Nunito,'Trebuchet MS',sans-serif",600,'-.03em'],
 elegante:["Didot,'Bodoni 72','Playfair Display','Noto Serif Display','Times New Roman',serif","'Avenir Next','Segoe UI',Roboto,sans-serif",400,'-.02em']
}
export const hex=/^#[\da-f]{6}$/i
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))
const join=a=>'#'+a.map(n=>Math.round(Math.min(255,Math.max(0,n))).toString(16).padStart(2,'0')).join('')
const mix=(a,b,p)=>{const x=rgb(a),y=rgb(b);return join(x.map((n,i)=>n*p+y[i]*(1-p)))}
const light=h=>{const [r,g,b]=rgb(h).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b}
export const contrast=(a,b)=>{const [x,y]=[light(a),light(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)}
const over=bg=>contrast('#ffffff',bg)>=contrast('#14141a',bg)?'#ffffff':'#14141a'
// Aproxima a cor da tinta até o texto ficar legível nos dois fundos.
function readable(color,ink,backs){for(let p=1;p>0;p-=.05){const x=mix(color,ink,p);if(backs.every(b=>contrast(x,b)>=4.6))return x}return ink}
export function palette(d){
 const dark=d.tone==='escuro',base={claro:'#ffffff',quente:'#fbf5ea',escuro:'#121216'}[d.tone]
 const bg=mix(d.color,base,dark?.09:d.tone==='quente'?.04:.03),card=dark?mix('#ffffff',bg,.07):mix('#ffffff',bg,.75)
 const ink=dark?'#f7f4ef':mix(d.color,'#17161a',.12),soft=mix(d.accent,bg,dark?.24:.2)
 const pop=contrast(d.accent,d.color)>=1.8?d.accent:over(d.color)
 return {bg,card,ink,soft,pop,popon:over(pop),muted:readable(mix(ink,bg,.66),ink,[bg,card,soft]),line:mix(ink,bg,.16),brand:d.color,on:over(d.color),link:readable(d.color,ink,[bg,card,soft]),accent:d.accent}
}
export function vars(d){
 const p=palette(d),[title,body,weight,track]=fonts[d.font],r={reto:['0','0'],suave:['12px','12px'],redondo:['26px','99px']}[d.corner]
 return Object.entries({...p,title,body,weight,track,r:r[0],rb:r[1]}).map(([k,v])=>'--s-'+k+':'+v).join(';')
}
const named=[[/dourad|\bouro\b/,'#b8924a'],[/terracota|telha/,'#b5573a'],[/\brosa|\brose\b/,'#d98ba0'],[/lilas|lavanda/,'#a891c9'],[/roxo|vinho|bordo/,'#6d2943'],[/nude|bege|areia|creme/,'#cdb193'],[/verde|oliva|salvia/,'#7a8f6a'],[/azul/,'#4a6fa5'],[/vermelh/,'#b83232'],[/amarel|mostarda/,'#d6a52b'],[/laranja|coral|pessego/,'#e0805a'],[/marrom|cafe|chocolate/,'#6f4a35'],[/prata|cinza/,'#9a9ca5']]
// "Evitar rosa" não pode virar rosa.
const wanted=s=>plain(s).replace(/\b(evit\w*|nao quer\w*|nao gost\w*|nada de|sem|menos)\b[^.;\n]*/g,' ')
const moods=[
 [/luxo|sofistic|elegan|premium|refinad/,{look:'editorial',font:'elegante',corner:'reto'}],
 [/minimal|clean|simples|discret/,{look:'essencial',font:'moderna',corner:'reto'}],
 [/delicad|feminin|romantic/,{look:'vitrine',font:'elegante',corner:'redondo'}],
 [/ousad|forte|urban|industrial|jovem|marcante|street/,{look:'marcante',font:'forte',corner:'reto'}],
 [/divertid|colorid|alegre|descontra/,{look:'marcante',font:'suave',corner:'redondo'}],
 [/rustic|natural|organic|acolhed|aconcheg|vintage|retro/,{look:'vitrine',font:'classica',corner:'suave',tone:'quente'}],
 [/modern|tecnolog/,{look:'editorial',font:'moderna',corner:'suave'}],
 [/suave|leve|calm|tranquil|relax/,{look:'essencial',font:'suave',corner:'redondo'}]
]
const trades=[
 [/unha|manicure|nail/,'Suas unhas, no seu horário.','unhas',['vitrine','editorial','essencial'],['elegante','suave','moderna']],
 [/sobrancelh/,'Seu olhar com hora marcada.','sobrancelhas1',['editorial','essencial','vitrine'],['elegante','moderna','classica']],
 [/cili|lash/,'Seu olhar com hora marcada.','',['editorial','essencial','marcante'],['elegante','suave','moderna']],
 [/barb/,'Cabelo e barba com hora marcada.','barbearia1',['marcante','vitrine','editorial'],['forte','moderna','classica']],
 [/cabel|salao|beleza/,'Seu cabelo, no seu horário.','cabelo2',['vitrine','editorial','marcante'],['moderna','elegante','classica']],
 [/massag|spa|estet/,'Uma pausa na sua agenda.','massagem1',['essencial','vitrine','editorial'],['suave','classica','elegante']],
 [/fisio|quiro|pilates|saude/,'Seu atendimento com hora marcada.','fisio1',['essencial','editorial','vitrine'],['moderna','suave','classica']]
]
const trade=c=>trades.find(t=>t[0].test(plain(c.sector)))||[0,'Seu horário, do seu jeito.','',['editorial','essencial','marcante'],['moderna','classica','forte']]
export function design(c,n,request=''){
 const t=trade(c),said=wanted([request,c.references,c.notes].join('. ')),asked=wanted(request)
 const d={look:t[3][n[0]%3],font:t[4][n[1]%3],corner:['reto','suave','redondo'][n[2]%3],tone:['claro','quente'][n[3]%2],order:'servicos'}
 // O pedido de agora vale mais que o briefing.
 for(const text of [said,asked]){
  Object.assign(d,moods.find(([re])=>re.test(text))?.[1])
  if(/escur|\bpreto|\bdark|noturn/.test(text))d.tone='escuro'
  else if(/quente|terros|bege|creme|areia/.test(text))d.tone='quente'
  else if(/clar[oa]|branc|clean/.test(text))d.tone='claro'
 }
 d.color=c.color.toLowerCase()
 d.accent=named.find(([re])=>re.test(asked))?.[1]||named.find(([re])=>re.test(said))?.[1]||(c.palette||[]).find(x=>hex.test(x)&&contrast(x,d.color)>1.35)?.toLowerCase()||mix(d.color,['#e8b27a','#d9a7b5','#9fb7a4'][n[4]%3],.35)
 const photos=c.photos||[],cover=photos.findIndex(p=>p.caption==='@capa')
 return {...d,model:modelOf(c.model),cover:cover>=0?cover:photos.length?0:-1,headline:t[1],intro:'Escolha o serviço, veja os horários livres e reserve on-line.',about:''}
}
const css=`*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--s-bg);color:var(--s-ink);font:17px/1.55 var(--s-body);overflow-wrap:anywhere}h1,h2,h3{font-family:var(--s-title);font-weight:var(--s-weight);letter-spacing:var(--s-track);line-height:1.06;margin:0;text-wrap:balance}h1{font-size:clamp(42px,7.4vw,92px)}h2{font-size:clamp(30px,4vw,50px);margin-bottom:28px}h3{font-size:21px;line-height:1.2}p{margin:0}a{color:var(--s-link)}img{display:block;max-width:100%}
.in{width:min(1020px,91%);margin:auto}
section{padding:36px 0;scroll-margin-top:65px}h2{font-size:clamp(29px,4vw,40px);margin-bottom:20px}h3{font-size:20px}
.go,.book,.actions a,.chips a{display:inline-flex;align-items:center;justify-content:center;gap:9px;text-decoration:none;border-radius:var(--s-rb);font:600 15px/1.2 var(--s-body);padding:14px 20px}
.go,.book{background:var(--s-brand);color:var(--s-on)}
a:hover{filter:brightness(1.1);text-decoration:underline}
.shot{width:100%;object-fit:cover;border-radius:var(--s-r)}
.hero{position:relative;isolation:isolate;background:#141415;color:white;display:grid;align-items:end;min-height:clamp(500px,70svh,670px);padding:64px 0 42px}
.hero figure,.hero:after{position:absolute;inset:0;z-index:-2}
.hero .shot{height:100%;border-radius:0;object-position:50% 42%}
.hero:after{content:"";z-index:-1;background:linear-gradient(90deg,#07080ae8,#07080ab5 47%,transparent 88%),linear-gradient(transparent 44%,#07080ab0)}
.marcante .hero,.nophoto{background:var(--s-brand)}.marcante figure{opacity:.64}
.editorial .hero{min-height:clamp(480px,63svh,600px)}
.essencial .hero,.hero.nophoto{min-height:auto}
.tag{position:absolute;right:12px;top:12px;font-size:11px;padding:3px 8px;border-radius:6px;background:#111b}
.profile{max-width:min(560px,50vw)}
.mark{width:76px;height:76px;object-fit:contain;padding:4px;background:white;border-radius:var(--s-r);margin-bottom:18px}
span.mark{white-space:nowrap;display:grid;place-items:center;font:var(--s-weight) 30px var(--s-title);background:var(--s-brand);color:var(--s-on)}
h1{font-size:clamp(38px,5vw,64px);line-height:1.01}
.lead{font-size:18px;margin:12px 0 16px;line-height:1.4}
.chips,.actions{display:flex;flex-wrap:wrap;gap:9px;align-items:center}
.chips a,.chips span,.actions a:not(.go){color:white;border:1px solid #ffffff55;background:#17171763;backdrop-filter:blur(9px)}
.chips a,.chips span{border-radius:40px;padding:7px 12px;font-size:13px;display:inline-flex;align-items:center;gap:7px}
.actions{margin-top:24px;max-width:440px}
.actions a{flex:1 auto;min-height:46px;padding:12px}
.actions .go{flex-basis:100%;font-size:17px;min-height:54px;border:1px solid #ffffff40}
svg{width:18px;height:18px;flex:none}.chips svg{width:15px;height:15px}
.mute,.subtitle{color:var(--s-muted);font-size:14px}
.subtitle{margin:-12px 0 22px}
.svc{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.svc article{display:flex;align-items:center;gap:16px;padding:14px;background:var(--s-card);border-radius:var(--s-r);border:1px solid var(--s-line)}
.svc img{width:94px;height:100px;border-radius:var(--s-r);object-fit:cover}
.svc b{display:block;font-size:16px;margin-top:4px}
.book{margin-left:auto;font-size:14px;padding:13px 16px}
.sticky{display:none}
.pics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:14px}.pics figure{margin:0}.pics img{aspect-ratio:4/5}.pics figcaption{font-size:14px;margin-top:8px;color:var(--s-muted)}.pics.one{max-width:460px}.crew{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:26px 20px}.crew h3{font-size:26px}.us p{font-size:clamp(19px,2.1vw,25px);line-height:1.5;max-width:32em}.find{background:var(--s-soft)}.find .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:30px}.find h3{margin-bottom:8px}.find .cols a{display:inline-block;padding:4px 0}.find .go{margin-top:36px}footer{padding:26px 0 40px;font-size:14px;color:var(--s-muted)}
@media(max-width:840px){
.profile{max-width:530px}.hero{min-height:530px;padding:122px 0 28px}
.hero:after{background:linear-gradient(#07080a19,#07080aba 32%,#07080af5)}
.svc{grid-template-columns:1fr}.in{width:min(92%,600px)}.svc article{gap:12px;padding:11px}
.svc img{width:75px;height:86px}.svc h3{font-size:18px}.book{padding:13px 12px}
.pics,.crew{grid-template-columns:1fr 1fr;gap:10px}.pics.one{grid-template-columns:1fr}
.mark{width:64px;height:64px}.actions a{font-size:14px}
section{padding:28px 0}.lead{font-size:16px}
.sticky{display:block;position:sticky;top:0;z-index:2;background:var(--s-bg);border-bottom:1px solid var(--s-line)}
.sticky .in{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;font-size:15px}
.sticky a:not(.go){font-size:14px;font-weight:600;text-decoration:none;padding:10px 0}
.sticky .go{padding:12px 18px;font-size:14px}
}
@media(max-width:370px){.svc article{flex-wrap:wrap}.svc article div{flex:1;min-width:100px}.book{flex:1 0 100%}}
/* As composições usam a mesma paleta e preservam o conteúdo e a ordem das seções. */
[data-model=linha] span.mark,[data-model=mosaico] span.mark,[data-model=menu] span.mark,[data-model=dueto] span.mark{font-size:20px}
[data-model] .profile,.svc article>div{min-width:0}
[data-model] .svc img{flex:none}
[data-model] .svc .book{flex-shrink:0}
:is([data-model=dueto],[data-model=perfil],[data-model=linha],[data-model=arco],[data-model=menu],[data-model=poster],[data-model=estudio]) .hero{background:var(--s-bg);color:var(--s-ink);padding:0;min-height:auto;align-items:center}
:is([data-model=dueto],[data-model=perfil],[data-model=linha],[data-model=arco],[data-model=menu],[data-model=poster],[data-model=estudio]) .hero:after{display:none}
:is([data-model=dueto],[data-model=perfil],[data-model=linha],[data-model=arco],[data-model=menu],[data-model=poster],[data-model=estudio]) .hero figure{position:relative;z-index:0;opacity:1}
.hero .tag{color:white}
body:not([data-model=panorama]):not([data-model=cinema]) :is(.chips a,.chips span,.actions a:not(.go)){background:var(--s-card);border-color:var(--s-line);color:var(--s-link)}
body:not([data-model=panorama]):not([data-model=cinema]) .profile{max-width:100%}
body:not([data-model=panorama]) .hero.nophoto .in{padding-block:40px}
[data-model=dueto] .hero:not(.nophoto){grid-template-columns:1fr 1fr;max-width:1440px;margin:auto}
[data-model=dueto] .hero figure{height:100%;min-height:490px;order:1}
[data-model=dueto] .hero .shot{position:absolute;inset:0}
[data-model=dueto] .hero .in{padding:52px 6%}
[data-model=dueto] .svc article{background:transparent;border:0;border-top:1px solid var(--s-line);border-radius:0;padding-inline:0}
[data-model=dueto] .svc img{border-radius:50%;height:76px;width:76px}
[data-model=perfil] .hero figure{height:clamp(190px,29vw,330px)}
[data-model=perfil] .hero .in{position:relative;text-align:center;max-width:650px}
[data-model=perfil] .hero:not(.nophoto) .in{margin-top:-54px}
[data-model=perfil] .mark{width:108px;height:108px;border:5px solid var(--s-bg);border-radius:50%;margin:0 auto 14px}
[data-model=perfil] :is(.chips,.actions),[data-model=cinema] :is(.chips,.actions){justify-content:center;margin-inline:auto}
[data-model=perfil] .svc{grid-template-columns:1fr;max-width:680px;margin:auto}
[data-model=perfil] #servicos{text-align:center}
[data-model=perfil] .svc article{text-align:left}
[data-model=linha] .hero{max-width:1020px;width:91%;margin:40px auto 0}
[data-model=linha] .hero figure{order:1;width:100%;height:clamp(120px,20vw,240px);margin-top:26px!important}
[data-model=linha] .hero .in{width:100%;max-width:none}
[data-model=linha] .profile{display:grid;grid-template-columns:1fr 40%;gap:10px 24px}
[data-model=linha] .actions{grid-column:2;grid-row:1/5;align-self:center;margin:0}
[data-model=linha] .mark{height:48px;width:48px;margin:0}
[data-model=linha] .lead{margin:0}
:is([data-model=linha],[data-model=menu]) .svc{grid-template-columns:1fr;gap:0;counter-reset:row}
:is([data-model=linha],[data-model=menu]) .svc article{border:none;border-radius:0;border-bottom:1px solid var(--s-line);background:transparent;padding:18px 0}
[data-model=linha] .svc article:before{counter-increment:row;content:counter(row,decimal-leading-zero);color:var(--s-link);font-size:14px;font-weight:bold}
[data-model=linha] .svc img{width:56px;height:64px}
[data-model=linha] .book{background:none;color:var(--s-link);padding-inline:0;text-decoration:underline}
[data-model=arco] .hero{background:var(--s-soft);grid-template-columns:42% 58%;padding:54px max(5%,(100% - 1030px)/2);gap:3%}
[data-model=arco] .hero figure{height:clamp(420px,40vw,560px)}
[data-model=arco] .hero .shot{border-radius:50% 50% 8px 8px / 40% 40% 8px 8px}
[data-model=arco] .hero.nophoto{display:block}
[data-model=arco] .hero .tag{top:auto;bottom:10px}
[data-model=arco] .mark{border-radius:50%}
:is([data-model=arco],[data-model=poster],[data-model=cinema]) .svc{grid-template-columns:repeat(auto-fit,minmax(min(100%,265px),1fr))}
:is([data-model=arco],[data-model=poster],[data-model=cinema]) .svc article{flex-direction:column;align-items:stretch}
:is([data-model=arco],[data-model=poster],[data-model=cinema]) .svc img{width:100%;height:clamp(165px,17vw,240px)}
:is([data-model=arco],[data-model=poster],[data-model=cinema]) .book{margin:auto 0 0;flex:0 0 auto}
[data-model=cinema] .hero{min-height:75svh;text-align:center;align-items:center}
[data-model=cinema] .hero:after{background:linear-gradient(#0008,#000b)}
[data-model=cinema] .profile{margin:auto;max-width:760px}
[data-model=cinema] .mark{margin:0 auto 28px;border-radius:50%}
[data-model=cinema] h1{font-size:clamp(42px,7vw,94px)}
[data-model=cinema] .svc article{padding:0;border:0;background:transparent}
[data-model=cinema] .svc img{height:clamp(220px,24vw,390px)}
[data-model=menu] main{display:grid;grid-template-columns:minmax(0,36%) minmax(0,64%);align-items:start}
[data-model=menu] .hero{grid-row:1/10;position:sticky;top:0;background:var(--s-soft);max-height:100svh;overflow:auto}
[data-model=menu] .hero figure{height:26vh}
[data-model=menu] .hero .in{padding:28px 4% 40px}
[data-model=menu] h1{font-size:clamp(32px,3.6vw,48px)}
[data-model=menu] .mark{width:54px;height:54px}
[data-model=menu] .svc img{order:1}
[data-model=menu] .find{background:var(--s-card)}
[data-model=poster] .hero{overflow:hidden;background:var(--s-brand);color:var(--s-on);padding:64px 0}
[data-model=poster] .hero figure{position:absolute;inset:12% 7% auto auto;width:34%;height:76%;transform:rotate(5deg);border:9px solid var(--s-card);box-shadow:0 18px 55px #0003}
[data-model=poster] .hero:not(.nophoto) .profile{width:51%}
[data-model=poster] .mark,[data-model=poster] .actions .go{background:var(--s-on);color:var(--s-brand)}
[data-model=poster] h1{text-transform:uppercase;font-weight:800;letter-spacing:-.04em}
[data-model=poster] .svc img{order:2}
[data-model=poster] .book{order:3}
[data-model=estudio] .hero{padding:32px 0;background:var(--s-soft)}
[data-model=estudio] .hero figure{height:clamp(380px,42vw,560px);width:85%;justify-self:end}
[data-model=estudio] .hero .in,[data-model=estudio] .hero figure{grid-area:1/1}
[data-model=estudio] .hero .in{position:relative;padding:24px 0}
[data-model=estudio] .profile{background:var(--s-card);box-shadow:0 16px 48px #0002;max-width:470px!important;padding:32px;border-radius:var(--s-r)}
[data-model=estudio] h1{font-size:clamp(32px,4vw,48px)}
[data-model=estudio] .svc article{border-left:5px solid var(--s-brand)}
[data-model=mosaico] .hero{display:grid;grid-template-columns:1fr 1fr;gap:16px;background:var(--s-bg);width:min(95%,1160px);margin:24px auto 0;padding:0;min-height:auto;align-items:stretch}
[data-model=mosaico] .hero:after{display:none}
[data-model=mosaico] .hero figure{position:relative;z-index:0;min-height:270px;opacity:1}
[data-model=mosaico] .hero .shot{position:absolute;inset:0;border-radius:22px}
[data-model=mosaico] .hero .in{width:100%;padding:36px;background:var(--s-brand);color:var(--s-on);border-radius:22px;align-content:center}
[data-model=mosaico] .hero.nophoto{grid-template-columns:1fr}
[data-model=mosaico] .mark,[data-model=mosaico] .actions .go{background:var(--s-card);color:var(--s-ink)}
[data-model=mosaico] .svc article{position:relative;overflow:hidden;padding:22px;min-height:215px;align-items:end;isolation:isolate}
[data-model=mosaico] .svc article:has(img){color:white}
[data-model=mosaico] .svc article:has(img) .mute{color:white}
[data-model=mosaico] .svc img,[data-model=mosaico] .svc article:has(img):before{position:absolute;inset:0;width:100%;height:100%;z-index:-2}
[data-model=mosaico] .svc article:has(img):before{content:"";background:linear-gradient(transparent,#080808dd 72%);z-index:-1}
@media(max-width:840px){
[data-model=dueto] .hero:not(.nophoto),[data-model=arco] .hero,[data-model=menu] main,[data-model=mosaico] .hero,[data-model=linha] .profile{display:block}
[data-model=dueto] .hero figure{min-height:0;height:225px}
[data-model=dueto] .hero .in{padding:24px 0}
[data-model=dueto] .mark{float:right;width:52px;height:52px;margin:0 0 10px 10px}
[data-model=linha] .hero{margin-top:24px}
[data-model=linha] .lead,[data-model=linha] h1{margin-block:12px}
[data-model=linha] .actions{margin-top:18px}
[data-model=arco] .hero{padding:24px 0;text-align:center}
[data-model=arco] .hero figure{width:min(72%,320px);height:245px;margin:auto!important}
[data-model=arco] .mark{position:relative;margin:-32px auto 14px}
[data-model=arco] .chips,[data-model=arco] .actions{justify-content:center;margin-inline:auto}
[data-model=menu] .hero{position:relative;max-height:none;overflow:visible}
[data-model=menu] .hero figure{height:110px}
[data-model=menu] .hero .in{padding:20px 0}
[data-model=menu] .mark{float:left;margin:0 14px 6px 0}
[data-model=menu] .lead{clear:both;padding-top:10px}
[data-model=menu] .actions{margin-top:14px}
[data-model=menu] .svc img{order:-1;width:56px;height:56px}
[data-model=poster] .hero{padding:28px 0}
[data-model=poster] .hero figure{width:35%;height:115px;top:27px;right:6%;border-width:4px}
[data-model=poster] .hero:not(.nophoto) .profile{width:100%}
[data-model=poster] .hero:not(.nophoto) h1{max-width:57%;font-size:clamp(28px,7vw,42px)}
[data-model=poster] .hero:not(.nophoto) .lead{margin-top:24px}
[data-model=estudio] .hero{display:block;padding:0}
[data-model=estudio] .hero figure{width:100%;height:285px}
[data-model=estudio] .hero:not(.nophoto) .in{margin-top:-118px}
[data-model=estudio] .profile{padding:20px;margin:auto}
[data-model=mosaico] .hero{margin-top:10px}
[data-model=mosaico] .hero figure{min-height:195px;margin-bottom:10px!important}
[data-model=mosaico] .hero .in{padding:22px}
[data-model=mosaico] .mark{float:right;margin:0 0 8px 8px;width:48px;height:48px}
}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`
const paths={
 calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 15h2m4 0h2',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 chat:'M4 17a9.5 9.5 0 1 1 3 3l-5 2zM8 8q1 6 8 8l1-2-3-1-1 1-3-3 1-1-1-3z',
 camera:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 7h.1',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2'
}
const icon=k=>`<svg aria-hidden=true viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[k]}"/></svg>`
const days=['dom','seg','ter','qua','qui','sex','sáb']
function week(w){
 const s=[...w].sort((a,b)=>a-b)
 return s.length===7?'Todos os dias':s.length>2&&s.at(-1)-s[0]===s.length-1?days[s[0]]+' a '+days[s.at(-1)]:s.map(i=>days[i]).join(', ')
}
const money=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
export function render(c,d,photoURL,time,origin=''){
 const book='/cliente?empresa='+encodeURIComponent(c.slug),stock=trade(c)[2]
 const src=d.cover>=0&&c.photos?.[d.cover]?photoURL(c,d.cover):stock&&!c.photos?.length?'/publico/'+stock+'.jpg':''
 const fake=src.startsWith('/publico/')
 const fig=src?`<figure style="margin:0"><img class=shot src="${src}" alt="${fake?'':esc(c.name)}">${fake?'<figcaption class=tag>Imagem ilustrativa</figcaption>':''}</figure>`:''
 const mark=c.logo?`<img class=mark src="/e/${c.slug}/logo" alt="">`:`<span class=mark aria-hidden=true>${esc(c.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase())}</span>`
 const place=c.addressParts?[c.addressParts.city,c.addressParts.state].join(' · '):''
 const map=c.maps||(c.address?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(c.address):'')
 const external=(url,key,text)=>url?`<a href="${esc(url)}" target=_blank rel="noopener noreferrer">${icon(key)}${esc(text)}</a>`:''
 const thumbnails=c.services.map((_,i)=>(c.photos||[]).findIndex(p=>p.svc===i&&p.caption!=='@capa'))
 const pics=(c.photos||[]).map((p,i)=>[p,i]).filter(([,i])=>i!==d.cover&&(!thumbnails.includes(i)||d.order==='fotos'))
 const team=c.team.map((name,i)=>({name,...c.people?.[i]})).filter(p=>!p.off)
 const parts={
  servicos:`<section id=servicos><div class=in><h2>Serviços e preços</h2><p class=subtitle>${esc(d.intro)}</p><div class=svc>${c.services.map((s,i)=>`<article>${thumbnails[i]<0?'':`<img loading=lazy src="${photoURL(c,thumbnails[i])}" alt="">`}<div><h3>${esc(s.title)}</h3><span class=mute>${s.minutes} min</span><b>${money(s.price)}</b></div><a class=book href="${book}&servico=${i}" aria-label="Agendar ${esc(s.title)}">Agendar</a></article>`).join('')}</div></div></section>`,
  fotos:pics.length?`<section id=fotos><div class=in><h2>Nosso trabalho</h2><div class="pics${pics.length===1?' one':''}">${pics.map(([p,i])=>{const name=p.caption&&p.caption!=='@capa'?p.caption:p.caption?'Nosso espaço':c.services[p.svc].title;return `<figure><img class=shot loading=lazy src="${photoURL(c,i)}" alt="${esc(name)}"><figcaption>${esc(name)}</figcaption></figure>`}).join('')}</div></div></section>`:'',
  equipe:team.length>1||team[0]?.role?`<section id=equipe><div class=in><h2>Quem atende</h2><div class=crew>${team.map(p=>`<div><h3>${esc(p.name)}</h3>${p.role?'<span class=mute>'+esc(p.role)+'</span>':''}</div>`).join('')}</div></div></section>`:''
 }
 const about=d.about?`<section class=us><div class=in><h2>Quem somos</h2><p>${esc(d.about)}</p></div></section>`:''
 const order=[d.order,...['servicos','fotos','equipe'].filter(k=>k!==d.order)],phone=String(c.whatsapp||'').replace(/\D/g,'')
 const wa=phone.length>=10?'https://wa.me/'+(phone.length>11?phone:'55'+phone):''
 return `<!doctype html><html lang=pt-BR><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(c.name)} · ${esc(c.sector)}</title><meta name=description content="${esc(d.intro)}"><meta name=theme-color content="${d.color}"><meta property=og:title content="${esc(c.name)}"><meta property=og:description content="${esc(d.headline)}">${src&&origin?`<meta property=og:image content="${origin+src}">`:''}<style>${css}</style></head><body data-model=${modelOf(d.model)} class=${d.look} style="${esc(vars(d))}">
<main><div class="hero${src?'':' nophoto'}">${fig}<div class=in><div class=profile>${mark}<h1>${esc(c.name)}</h1><p class=lead>${esc(d.headline)}</p>
<div class=chips><a href="#contato">${icon('clock')}Ver horários</a>${place?`<span>${icon('pin')}${esc(place)}</span>`:''}</div>
<div class=actions><a class=go href="${book}">${icon('calendar')}Agendar online</a>${external(wa,'chat','WhatsApp')}${external(c.instagram?'https://www.instagram.com/'+encodeURIComponent(c.instagram)+'/':'','camera','Instagram')}${external(map,'pin','Como chegar')}</div></div></div></div>
<div class=sticky><div class=in><a href="#servicos">Serviços</a><a href="#contato">Contato</a><a class=go href="${book}">Agendar</a></div></div>

${parts[order[0]]}${about}${parts[order[1]]}${parts[order[2]]}
<section id=contato class=find><div class=in><h2>Horários e contato</h2><div class=cols><div><h3>Atendimento</h3><p>${week(c.week)}<br>${time(c.open)} às ${time(c.end)}</p></div>${c.address?`<div><h3>Endereço</h3><p>${esc(c.address)}</p>${map?`<a href="${esc(map)}" target=_blank rel="noopener noreferrer">Abrir no mapa</a>`:''}</div>`:''}${wa||c.phone?`<div><h3>Contato</h3>${wa?`<p><a href="${wa}" target=_blank rel="noopener noreferrer">Conversar no WhatsApp</a></p>`:''}${c.phone?`<p>${esc(c.phone)}</p>`:''}</div>`:''}<div><h3>Remarcações</h3><p>${esc(c.policy)}</p></div></div><a class=go href="${book}">Agendar horário</a></div></section></main>
<footer><div class=in>${esc(c.name)} · Agenda pela <a href="/">Reúna</a> · <a href="/privacidade">Privacidade</a></div></footer></body></html>`
}
