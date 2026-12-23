// Painel da empresa: link de instalação, QR, etiqueta NFC e ícone do aplicativo.
function appPanel(){
 const link=location.origin+'/app/'+c.slug+'/instalar'
 return `<article><h2>App no celular da cliente</h2><p>A cliente encosta o celular na etiqueta NFC ou aponta a câmera para o QR. A página abre e mostra como instalar. Ela sempre confirma: o celular não permite instalar sozinho.</p>
 <div class=appCard><img class=appQr src="/app/${c.slug}/qr.svg" alt="QR code de instalação"><div><img class=appIcon id=appIcon src="/app/${c.slug}/icone.png?${state.appIcon}" alt="Ícone do aplicativo"><p><a href="${link}" target=_blank>${link}</a></p>${btn('Copiar link','appcopy','','action')}<a class=btn href="/app/${c.slug}/qr.svg" download="qr-${c.slug}.svg">Baixar QR</a></div></div></article>
 <article><h2>Gravar a etiqueta NFC</h2><ol><li>Compre uma etiqueta NFC simples, como a NTAG213. Para colar em metal, escolha a versão para metal.</li><li>Copie o link acima.</li><li>Em um aplicativo de gravação, como o NFC Tools, escolha gravar, adicione o link como URL e encoste na etiqueta.</li><li>Teste em um iPhone e em um Android.</li></ol><small>Se for bloquear a gravação para ninguém trocar o link, teste antes. O bloqueio não pode ser desfeito.</small></article>`
}
async function appCopy(){await navigator.clipboard.writeText(location.origin+'/app/'+c.slug+'/instalar');toast('Link copiado.')}
// O ícone é desenhado aqui, com o logotipo ou as iniciais, e refeito quando a marca muda.
async function appIconSync(){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(['1',c.name,c.color,c.logo||''].join('|')))
 const key=[...new Uint8Array(digest)].slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join('')
 if(key===state.appIcon)return
 const k=document.createElement('canvas'),g=k.getContext('2d',{willReadFrequently:true});k.width=k.height=512
 const light=(r,v,b)=>(r*299+v*587+b*114)/1000,rgb=[1,3,5].map(i=>parseInt(c.color.slice(i,i+2),16))
 const fill=x=>{g.fillStyle=x;g.fillRect(0,0,512,512)}
 if(c.logo){
  const im=new Image();im.src=c.logo;await im.decode()
  const z=Math.min(330/im.naturalWidth,330/im.naturalHeight),w=im.naturalWidth*z,h=im.naturalHeight*z,x=(512-w)/2,y=(512-h)/2
  g.drawImage(im,x,y,w,h)
  const p=g.getImageData(Math.ceil(x),Math.ceil(y),Math.max(1,Math.floor(w)-1),Math.max(1,Math.floor(h)-1)).data
  let sum=0,n=0;for(let i=0;i<p.length;i+=16)if(p[i+3]>128){sum+=light(p[i],p[i+1],p[i+2]);n++}
  // Logotipo com fundo próprio continua o fundo dele. Logotipo claro e transparente recebe a cor da marca.
  const clear=n&&sum/n>215
  fill(p[3]>250?`rgb(${p[0]},${p[1]},${p[2]})`:clear?(light(...rgb)<170?c.color:'#1d2132'):'#ffffff')
  g.drawImage(im,x,y,w,h)
 }else{
  fill(c.color);g.fillStyle=light(...rgb)>160?'#1d2132':'#ffffff';g.textAlign='center';g.textBaseline='middle'
  const words=c.name.split(/\s+/).filter(x=>/^[\p{L}\d]/u.test(x)&&!/^(de|da|do|das|dos|e)$/i.test(x)),text=(words.length>1?words[0][0]+words.at(-1)[0]:c.name[0]).toUpperCase()
  g.font='500 220px "Helvetica Neue",Arial,sans-serif';g.fillText(text,256,268)
 }
 await api('appicon',{key,png:k.toDataURL('image/png')})
 state.appIcon=key;if($('appIcon'))$('appIcon').src='/app/'+c.slug+'/icone.png?'+key
}
