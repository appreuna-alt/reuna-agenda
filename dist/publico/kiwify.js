// Desativado no piloto. Habilitar somente com entrega, confirmação no servidor e ofertas verificadas.
const KiwifyReuna=(()=>{
 const ativo=false
 const ofertas=[
  {plano:'Solo',implantacao:'',mensalidade:''},
  {plano:'Equipe',implantacao:'',mensalidade:''},
  {plano:'Negócio',implantacao:'',mensalidade:''}
 ]
 function link(i,tipo){
  if(!ativo||!['implantacao','mensalidade'].includes(tipo))return null
  try{
   const url=new URL(ofertas[i][tipo])
   if(url.origin!=='https://pay.kiwify.com.br'||url.username||url.password||url.pathname.length<2)return null
   return url.href
  }catch{return null}
 }
 return {link}
})()
