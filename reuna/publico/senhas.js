// Unicamente o campo vizinho muda de visibilidade.
(()=>{
 const style=document.createElement('style')
 style.textContent=`.senhaBox{position:relative;display:block;width:100%;min-width:0}
 .senhaBox input{width:100%;padding-right:50px!important;min-height:46px}
 body .senhaBox button.olho{position:absolute;top:50%;right:3px;transform:translateY(-50%);display:grid;place-items:center;margin:0;width:42px;height:42px;min-height:0;padding:0;border:0;border-radius:10px;background:transparent;color:#525974}
 body .senhaBox button.olho:hover,body .senhaBox button.olho:focus-visible{background:#eef0ff;color:#3548cf}
 .olho[aria-pressed=false] .risco{display:none}
 #main .esqueci{background:transparent;color:#394cbd;border:0;padding:8px 2px;text-decoration:underline;text-underline-offset:3px}
 #main .recuperar h1{font-size:clamp(30px,5vw,42px);line-height:1.1}
 #main .recuperar p{line-height:1.5}`
 document.head.append(style)
 function enhance(input){
  if(input.closest('.senhaBox'))return
  const box=document.createElement('span'),button=document.createElement('button')
  box.className='senhaBox'
  button.type='button';button.className='olho'
  button.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="risco" d="M4 3L20 21"/></svg>'
  function toggle(visible){
   input.type=visible?'text':'password'
   button.setAttribute('aria-pressed',String(visible))
   button.setAttribute('aria-label',button.title=visible?'Ocultar senha':'Mostrar senha')
  }
  button.onmousedown=e=>e.preventDefault()
  button.onclick=()=>toggle(input.type==='password')
  toggle(false)
  input.before(box);box.append(input,button)
 }
 function update(){document.querySelectorAll('input[type=password]').forEach(enhance)}
 new MutationObserver(update).observe(document.body,{subtree:true,childList:true})
 update()
})()
