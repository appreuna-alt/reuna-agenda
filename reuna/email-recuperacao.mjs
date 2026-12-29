import {readFileSync} from 'node:fs'

const logo=readFileSync(new URL('./marca-email.png',import.meta.url))
const cid='marca@reuna'
const escapeHtml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const areas={empresa:'Painel da empresa',cliente:'Área do cliente',admin:'Administração'}
export const resetMinutes=15

export function recoveryMail({email,role,link,now}){
 const area=areas[role]
 const zone={timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}
 const until=new Date(now+resetMinutes*60000).toLocaleString('pt-BR',{...zone,day:'2-digit',month:'2-digit'})
 const expiry=`${until} (horário de Brasília)`
 const href=escapeHtml(link)
 const subject='Reúna · Crie uma nova senha'
 const intro='Recebemos um pedido para redefinir sua senha. Use o botão abaixo para escolher uma nova com pelo menos 8 caracteres.'
 const warning='Ignore este e-mail. Sua senha continuará a mesma. Não compartilhe este link com ninguém.'
 const text=[subject,area,'Use o link abaixo para escolher uma senha com pelo menos 8 caracteres.',link,
  `O link é de uso único e vale por ${resetMinutes} minutos, até ${expiry}.`,
  'Ao salvar, você precisará entrar novamente em todos os dispositivos.','Não pediu a troca? '+warning,'Reúna · Estúdio Amaral'].join('\n\n')
 const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${subject}</title>
 <style>@media(max-width:520px){.outside{padding:14px 10px!important}.inside{padding:24px 20px!important}.title{font-size:28px!important;line-height:33px!important}}</style></head>
 <body style="margin:0;background:#f1f3fb;color:#1d2132;font-family:Arial,Helvetica,sans-serif">
 <div style="display:none;max-height:0;overflow:hidden">Seu link para o ${area} vale por ${resetMinutes} minutos e pode ser usado uma vez.</div>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="outside" align="center" style="padding:36px 16px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:536px;background:#ffffff;border-radius:20px;border:1px solid #e0e4f1">
 <tr><td class="inside" style="padding:34px 38px;text-align:left">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td><img src="cid:${cid}" alt="Reúna" width="104" height="35" style="display:block;border:0"></td>
 <td align="right" style="font:13px Arial,sans-serif;color:#585e77">${area}</td></tr></table>
 <h1 class="title" style="font:600 34px/40px Arial,sans-serif;letter-spacing:-1.2px;margin:36px 0 12px">Crie uma nova senha</h1>
 <p style="font:16px/24px Arial,sans-serif;color:#444b63;margin:0 0 22px">${intro}</p>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="#4455de" align="center" style="border-radius:12px">
 <a href="${href}" style="display:block;padding:16px 8px;font:bold 16px/21px Arial,sans-serif;text-decoration:none;color:#fff">Criar nova senha &nbsp; →</a></td></tr></table>
 <p style="font:14px/21px Arial,sans-serif;color:#525b75;margin:14px 0 24px;text-align:center"><strong style="color:#3645b8">Uso único · ${resetMinutes} minutos</strong><br>Válido até ${expiry}</p>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#f3f5ff;border-radius:12px;padding:16px 18px;color:#404966;font:14px/21px Arial,sans-serif"><strong style="color:#1d2132">Não pediu a troca?</strong><br>${warning}</td></tr></table>
 <p style="font:14px/21px Arial,sans-serif;color:#525b75;margin:20px 0 0">Ao salvar a nova senha, você precisará entrar novamente em todos os dispositivos.</p>
 <p style="font:13px/19px Arial,sans-serif;color:#606983;margin:20px 0 0;padding-top:18px;border-top:1px solid #e2e6f2">Se o botão não abrir, <a style="color:#3645b8" href="${href}">acesse a redefinição por este link</a>.</p>
 </td></tr></table><p style="font:13px/20px Arial,sans-serif;color:#606983;margin:18px 0 0">Reúna &nbsp;·&nbsp; Estúdio Amaral</p>
 </td></tr></table></body></html>`
 return {to:email,subject,text,html,attachments:[{filename:'reuna.png',content:logo,contentType:'image/png',cid,contentDisposition:'inline'}]}
}
