const el=id=>document.getElementById(id),app=document.body.dataset.app,ua=navigator.userAgent
const show=id=>{for(const x of ['install','android','iphone','inside','desktop','done'])el(x).hidden=x!==id}
const iphone=/iPhone|iPad|iPod/.test(ua)||/Macintosh/.test(ua)&&navigator.maxTouchPoints>1
// Quem já instalou e encosta de novo na etiqueta vai direto para a agenda.
if(navigator.standalone||matchMedia('(display-mode: standalone)').matches)location.replace(app)
else if(/Instagram|FBAN|FBAV|FB_IAB/.test(ua))show('inside')
else if(iphone){show('iphone');el('lead').textContent='Coloque a agenda na tela do seu iPhone em três toques.';if(/iPad/.test(ua)||/Macintosh/.test(ua))el('lead').textContent='Coloque a agenda na tela do seu iPad em três toques.'}
else if(/Android/.test(ua))show('android')
else show('desktop')
let ask
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;if(/Android/.test(ua))show('install')})
addEventListener('appinstalled',()=>{show('done');el('lead').hidden=true;el('skip').textContent='Abrir a agenda aqui'})
el('go').onclick=async()=>{
 if(!ask)return
 el('go').disabled=true
 const e=ask;ask=null;e.prompt()
 const {outcome}=await e.userChoice
 // O navegador só deixa perguntar uma vez. Se a pessoa recusar, fica o caminho pelo menu.
 if(outcome!=='accepted')show('android')
 else el('go').textContent='Instalando…'
}
