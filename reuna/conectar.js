// Conexão do número da empresa pelo Cadastro Incorporado da Meta, sem tirar o WhatsApp do celular.
const $=id=>document.getElementById(id),say=t=>{$('msg').textContent=t}
let setup,code='',asset=null,busy=false
async function call(op,data={}){
 const r=await fetch('/api/empresa/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),b=await r.json()
 if(!r.ok)throw Object.assign(Error(b.error),{status:r.status})
 return b
}
// O código e a conta chegam por caminhos separados, em qualquer ordem.
async function finish(){
 if(!code||!asset||busy)return
 busy=true;say('Conectando. Deixe o WhatsApp Business aberto no celular…')
 try{
  const r=await call('waconnect',{code,...asset})
  $('before').hidden=true;say('Pronto. O número +'+r.phone+' está conectado e a assistente já responde.')
 }catch(e){say(e.message);$('go').disabled=false}
 finally{code='';asset=null;busy=false}
}
addEventListener('message',e=>{
 let host='';try{host=new URL(e.origin).hostname}catch{return}
 if(host!=='facebook.com'&&!host.endsWith('.facebook.com'))return
 let m;try{m=JSON.parse(e.data)}catch{return}
 if(m?.type!=='WA_EMBEDDED_SIGNUP')return
 if(m.data?.waba_id){asset={waba:String(m.data.waba_id),number:m.data.phone_number_id?String(m.data.phone_number_id):''};finish()}
 else if(m.event==='CANCEL'||m.event==='ERROR'){say('A conexão não foi concluída. Nada mudou no seu número.');$('go').disabled=false}
})
function launch(){
 code='';asset=null;$('go').disabled=true;say('Siga as etapas na janela da Meta.')
 FB.login(r=>{
  if(r.authResponse?.code){code=r.authResponse.code;finish()}
  else{say('A conexão não foi concluída. Nada mudou no seu número.');$('go').disabled=false}
 },{config_id:setup.config,response_type:'code',override_default_response_type:true,extras:{setup:{},featureType:'whatsapp_business_app_onboarding',sessionInfoVersion:'3'}})
}
async function start(){
 try{setup=await call('waconfig')}catch{$('who').innerHTML='Entre na <a href="/empresa">área da empresa</a> para conectar.';return}
 $('who').textContent=setup.name||''
 if(setup.phone){say('O número +'+setup.phone+' já está conectado.');return}
 if(!setup.ready){say('A conexão pelo celular ainda não foi liberada pela Meta para a Reúna.');return}
 $('before').hidden=false;$('go').onclick=launch
 window.fbAsyncInit=()=>{FB.init({appId:setup.app,autoLogAppEvents:false,xfbml:false,version:setup.version});$('go').disabled=false}
 const s=document.createElement('script');s.src='https://connect.facebook.net/pt_BR/sdk.js';s.async=true;s.crossOrigin='anonymous'
 s.onerror=()=>say('Não foi possível abrir a Meta. Desative o bloqueador de anúncios e recarregue.')
 document.head.append(s)
}
start()
