self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',e=>{
 const {title,body,tag,url}=e.data.json()
 e.waitUntil(self.registration.showNotification(title,{body,tag:tag||'resumo',icon:'/publico/Icone-192.png',data:{url}}))
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 const target=new URL(e.notification.data?.url||'/empresa',self.location.origin)
 if(target.origin===self.location.origin&&(['/empresa','/cliente'].includes(target.pathname)||/^\/app\/[a-z0-9-]+\/$/.test(target.pathname)))
  e.waitUntil(clients.openWindow(target.href))
})
