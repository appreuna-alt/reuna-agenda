const KiwifyReuna=(()=>{
 const ofertas=[
  {plano:'Solo',implantacao:'https://pay.kiwify.com.br/ARzNoAX',mensalidade:'https://pay.kiwify.com.br/AdBIQSq'},
  {plano:'Equipe',implantacao:'https://pay.kiwify.com.br/Uvilj9J',mensalidade:'https://pay.kiwify.com.br/QufsN7m'},
  {plano:'Negócio',implantacao:'https://pay.kiwify.com.br/9zcRuRJ',mensalidade:'https://pay.kiwify.com.br/9gdkOY2'}
 ]
 return {link:(i,tipo)=>ofertas[i]?.[tipo]||null}
})()
