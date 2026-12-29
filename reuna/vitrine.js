// Meu site: prévia, ajustes e publicação. Serve ao dono e à gestão da Reúna.
let site=null,siteId=0,siteWide=false
const siteCall=(op,data={})=>api(op,{...data,...(role==='admin'?{id:siteId}:{})})
function sitePanel(){
 if(role==='empresa')siteId=0
 siteLoad().catch(e=>toast(e.message))
 return '<div id=siteBox><p>Abrindo a prévia…</p></div>'
}
async function siteLoad(){site=await siteCall('site');siteShow()}
// A prévia usa as fotos já carregadas no painel, porque o rascunho não é público.
function siteHtml(){
 const cfg=site.files||c
 return site.html.replace(/src="\/e\/[a-z0-9-]+\/(logo|foto\/(\d+))[^"]*"/g,(m,kind,i)=>`src="${kind==='logo'?cfg.logo:cfg.photos[i].src}"`)
}
const siteCfg=()=>state.companies.find(x=>x.id===siteId).cfg
function siteShow(){
 if(!$('siteBox'))return
 const d=site.design,link=location.origin+'/e/'+site.slug
 const pick=(label,k)=>`<label>${label}<select name=${k}>${Object.entries(site.options[k]).map(([v,t])=>`<option value=${v} ${d[k]===v?'selected':''}>${t}</option>`).join('')}</select></label>`
 $('siteBox').innerHTML=`${role==='admin'?btn('← Empresas','tab',0):''}<article><h2>${role==='admin'?'Site · '+esc(siteCfg().name):'Meu site'}</h2>
 <p>${site.live?`No ar em <a href="${link}" target=_blank>${link}</a>${site.changed?'<br><b>A prévia tem mudanças que ainda não foram publicadas.</b>':''}`:'Ainda não publicado. Confira a prévia antes.'}</p>
 <div>${!site.live||site.changed?btn(site.live?'Publicar mudanças':'Publicar site','sitepublish','','action'):''}${site.live?btn('Tirar do ar','sitehide'):''}</div></article>
 <div id=modelTools><label>Modelo do site<select name=model form=siteedit>${Object.entries(site.options.model).map(([v,t],i)=>`<option value=${v} ${v===d.model?'selected':''}>${i+1} · ${t}</option>`).join('')}</select></label>
 <button type=submit form=siteedit hidden>Salvar modelo na prévia</button></div>
 <div class=siteTools role=group aria-label="Tamanho da prévia">${btn('Celular','sitephone','',siteWide?'':'selected')+btn('Computador','sitewide','',siteWide?'selected':'')}</div>
 <div class="siteView ${siteWide?'full':''}"><iframe title="Prévia do site" sandbox></iframe></div>
 <form id=sitebuild class=panel><h2>${site.smart?'Pedir mudança à IA':'Montar pelo briefing'}</h2><label>O que você quer mudar? · opcional<textarea name=ask maxlength=300 placeholder="Ex. Fundo escuro, mais elegante e com detalhes dourados"></textarea></label><small>${site.smart?'A IA usa só o que está no briefing. Confira os textos antes de publicar.':'Nesta versão, reconhece estilos e cores. Não muda os textos.'} Em branco, monta tudo de novo.</small>${send('Montar prévia')}</form>
 <form id=siteedit class=panel><h2>Ajustar</h2>${field('Título','headline','text',d.headline)}<label>Apresentação<textarea name=intro maxlength=200 required>${esc(d.intro)}</textarea></label><label>Sobre a empresa · opcional<textarea name=about maxlength=500>${esc(d.about)}</textarea></label>
 <div class=grid>${pick('Estilo','look')+pick('Letras','font')+pick('Cantos','corner')+pick('Fundo','tone')+pick('Ordem','order')}<label>Foto de capa<select name=cover><option value=-1>Sem foto</option>${site.photos.map((t,i)=>`<option value=${i} ${d.cover===i?'selected':''}>${esc(t)}</option>`).join('')}</select></label>${opt('Cor principal','color',d.color,'color')+opt('Cor de apoio','accent',d.accent,'color')}</div>${send('Atualizar prévia')}</form>`
 const frame=$('siteBox').querySelector('iframe'),select=$('modelTools').querySelector('select')
 const html=siteHtml()
 select.onchange=()=>{
  const dirty=select.value!==d.model
  $('modelTools').querySelector('button').hidden=!dirty
  frame.srcdoc=html.replace(/<body data-model=[a-z]+/,'<body data-model='+select.value)
  $('siteBox').querySelectorAll('[data-act="sitepublish"]').forEach(b=>b.disabled=dirty)
 }
 select.onchange();siteScale()
}
function siteScale(){
 const box=document.querySelector('.siteView');if(!box)return
 const w=siteWide?1200:390,z=Math.min(1,box.clientWidth/w),f=box.firstChild
 f.style.width=w+'px';f.style.height=640/z+'px';f.style.transform='scale('+z+')'
}
addEventListener('resize',siteScale)
async function siteAct(act,id){
 if(act==='siteopen'){siteId=id;$('body').innerHTML=sitePanel();scrollTo(0,0);return}
 if(act==='sitephone'||act==='sitewide'){siteWide=act==='sitewide';document.querySelector('.siteView').classList.toggle('full',siteWide);document.querySelectorAll('.siteTools button').forEach(b=>b.classList.toggle('selected',b.dataset.act===act));siteScale();return}
 if(act==='sitepublish'&&!confirm('Publicar este visual? O site fica aberto a todos e a área do cliente passa a usar as mesmas cores.'))return
 if(act==='sitehide'&&!confirm('Tirar o site do ar? O link volta a abrir o cadastro da agenda, com o visual padrão.'))return
 site=await siteCall(act);siteShow();toast(act==='sitepublish'?'Site no ar.':'Site fora do ar.')
}
async function siteSave(op,data){
 if(op==='sitebuild'&&!data.ask&&!confirm('Montar tudo de novo? Os ajustes da prévia serão trocados. O que está no ar não muda.'))return
 site=await siteCall(op,op==='siteedit'?{...data,cover:+data.cover}:data)
 siteShow();document.querySelector('.siteTools').scrollIntoView();toast('Prévia atualizada. Nada mudou no site publicado.')
}
