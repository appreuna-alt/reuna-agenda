const KiwifyReuna=(()=>{
 const ofertas=[
  {plano:'Solo',implantacao:'https://pay.kiwify.com.br/ARzNoAX',mensalidade:'https://pay.kiwify.com.br/2P2O79i'},
  {plano:'Equipe',implantacao:'https://pay.kiwify.com.br/Uvilj9J',mensalidade:'https://pay.kiwify.com.br/QKBSUVz'},
  {plano:'Negócio',implantacao:'https://pay.kiwify.com.br/9zcRuRJ',mensalidade:'https://pay.kiwify.com.br/6RGqv2h'}
 ]
 return {link:(i,tipo)=>ofertas[i]?.[tipo]||null}
})()
