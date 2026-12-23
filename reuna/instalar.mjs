// Página que instala a agenda da empresa no celular. Abre pela etiqueta NFC ou pelo QR.
import fs from 'node:fs'
import {qr} from './qr.mjs'
import {vars} from './site.mjs'
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function installer({db,one,run,check,site,root}){
 db.exec('CREATE TABLE IF NOT EXISTS app_icons(company INTEGER PRIMARY KEY REFERENCES companies,key TEXT NOT NULL,png BLOB NOT NULL)')
 const company=slug=>{const r=one("SELECT id,cfg FROM companies WHERE slug=? AND active=1",slug);return r&&{id:r.id,c:JSON.parse(r.cfg),d:site.open(slug)?.d}}
 const manifest=(slug,x)=>({
  // O id antigo mantém como o mesmo aplicativo quem instalou antes do endereço próprio.
  id:'/cliente?empresa='+encodeURIComponent(slug),name:x.c.name,short_name:x.c.name,lang:'pt-BR',start_url:'/app/'+slug+'/',scope:'/app/'+slug+'/',display:'standalone',
  background_color:'#ffffff',theme_color:x.d?.color||x.c.color,
  icons:['any','maskable'].map(purpose=>({src:'/app/'+slug+'/icone.png',sizes:'512x512',type:'image/png',purpose}))
 })
 const page=(slug,x)=>{
  const name=esc(x.c.name),base='/app/'+slug+'/',d=x.d||{tone:'claro',color:x.c.color,accent:x.c.color,font:'moderna',corner:'suave'}
  return `<!doctype html><html lang=pt-BR><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${name} · Instalar agenda</title><meta name=robots content=noindex>
<meta name=theme-color content="${d.color}"><meta name=apple-mobile-web-app-title content="${name}"><meta name=apple-mobile-web-app-capable content=yes><link rel=manifest href="/cliente.webmanifest?empresa=${slug}"><link rel=apple-touch-icon href="${base}icone.png"><link rel=icon href="${base}icone.png">
<style>*{box-sizing:border-box}body{${vars(d)};margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:var(--s-bg);color:var(--s-ink);font:17px/1.5 var(--s-body);overflow-wrap:anywhere}main{width:min(100%,430px);padding:32px 22px;text-align:center}
.app{display:block;width:108px;height:108px;border-radius:25px;margin:0 auto 20px;box-shadow:0 10px 30px #0000002b}h1{font:var(--s-weight) 34px/1.1 var(--s-title);letter-spacing:var(--s-track);margin:0 0 10px;text-wrap:balance}p{margin:0 0 20px;color:var(--s-muted)}
[hidden]{display:none!important}.go{display:block;width:100%;min-height:56px;border:0;border-radius:var(--s-rb);background:var(--s-brand);color:var(--s-on);font:600 18px var(--s-body);cursor:pointer}.go:disabled{opacity:.6}
ol{list-style:none;margin:0;padding:0;text-align:left;background:var(--s-card);border:1px solid var(--s-line);border-radius:min(var(--s-r),20px);counter-reset:n}li{counter-increment:n;display:grid;grid-template-columns:30px 1fr;gap:12px;padding:15px 16px}li+li{border-top:1px solid var(--s-line)}li:before{content:counter(n);width:30px;height:30px;border-radius:50%;background:var(--s-brand);color:var(--s-on);font-weight:600;text-align:center;line-height:30px}li small{display:block;color:var(--s-muted);font-size:15px}li svg{width:20px;height:20px;vertical-align:-3px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.code{display:block;width:210px;height:210px;margin:0 auto 18px;border-radius:14px}.skip{display:inline-block;margin-top:18px;padding:10px;color:var(--s-link)}a:focus-visible,button:focus-visible{outline:3px solid var(--s-link);outline-offset:3px}</style></head>
<body data-app="${base}"><main><img class=app src="${base}icone.png" alt="" width=108 height=108><h1>${name}</h1><p id=lead>Coloque a agenda no seu celular e marque horário quando quiser.</p>
<div id=install hidden><button class=go id=go type=button>Instalar</button></div>
<ol id=android hidden><li><span>Toque nos três pontinhos do navegador<small>Ficam no canto da tela.</small></span></li><li><span>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b></span></li><li><span>Confirme em <b>Instalar</b></span></li></ol>
<ol id=iphone hidden><li><span>Toque em Compartilhar <svg viewBox="0 0 24 24" aria-hidden=true><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg><small>Se não aparecer, toque antes nos três pontinhos.</small></span></li><li><span>Escolha <b>Adicionar à Tela de Início</b><small>Role a lista para baixo ou toque em Ver mais.</small></span></li><li><span>Toque em <b>Adicionar</b></span></li></ol>
<div id=inside hidden><ol><li><span>Abra o menu desta tela<small>Três pontinhos, no canto.</small></span></li><li><span>Escolha <b>Abrir no navegador</b><small>A instalação continua por lá.</small></span></li></ol></div>
<div id=desktop hidden><img class=code src="${base}qr.svg" alt="QR code para abrir no celular" width=210 height=210><p>Aponte a câmera do celular para instalar.</p></div>
<div id=done hidden><p><b>Pronto.</b> Procure o ícone de ${name} no seu celular.</p></div>
<a class=skip id=skip href="${base}">Continuar sem instalar</a></main><script src=/instalar.js></script></body></html>`
 }
 return {
  key:id=>one('SELECT key FROM app_icons WHERE company=?',id)?.key||'',
  save(id,b){
   check(typeof b.key==='string'&&/^[a-f0-9]{16}$/.test(b.key)&&typeof b.png==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(b.png),'Ícone inválido.',400)
   const png=Buffer.from(b.png.slice(22),'base64')
   check(png.length<1500000&&png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&png.length>32&&png.readUInt32BE(16)===512&&png.readUInt32BE(20)===512,'Ícone inválido.',400)
   run('INSERT INTO app_icons VALUES(?,?,?) ON CONFLICT(company) DO UPDATE SET key=excluded.key,png=excluded.png',id,b.key,png);return {ok:true}
  },
  manifest(slug){const x=company(slug);return x&&manifest(slug,x)},
  // Devolve falso quando o endereço é o da própria agenda, que o servidor entrega.
  serve(res,slug,part,origin){
   const x=company(slug);check(x,'Página não encontrada',404)
   if(part===undefined){res.writeHead(302,{Location:'/app/'+slug+'/'});res.end();return true}
   if(!part)return false
   if(part==='icone.png'){res.setHeader('Content-Type','image/png');res.setHeader('Cache-Control','public, max-age=300');res.end(one('SELECT png FROM app_icons WHERE company=?',x.id)?.png||fs.readFileSync(root+'publico/Icone-512.png'))}
   else if(part==='qr.svg'){res.setHeader('Content-Type','image/svg+xml');res.end(qr(origin+'/app/'+slug+'/instalar'))}
   else{res.setHeader('Content-Type','text/html;charset=utf-8');res.end(page(slug,x))}
   return true
  }
 }
}
