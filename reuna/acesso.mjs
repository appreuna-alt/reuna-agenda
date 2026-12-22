// O contrato que gerou o bloqueio distingue suspensão automática de pausa do gestor.
export function access({db,one,all,run,tx,latest,subscribe,recurring}){
 db.exec(`CREATE TABLE IF NOT EXISTS auto_hold(
 company INTEGER PRIMARY KEY REFERENCES pedidos(company),contract INTEGER NOT NULL,reason TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS recurring_expiry ON recurring(until_ms);
 CREATE INDEX IF NOT EXISTS contracts_access ON contracts(company,id);`)
 function reason(id){
  const setup=one("SELECT result FROM setup_paid WHERE company=? AND result IN ('ativada','Implantação reembolsada','Implantação contestada') ORDER BY rowid DESC LIMIT 1",id)
  if(!setup)return null
  if(setup.result!=='ativada')return setup.result
  const b=recurring.view(id)
  if(['Sem assinatura','Em dia'].includes(b.status))return null
  if(['Cancelada','Em atraso'].includes(b.status)&&b.until>Date.now())return null
  return 'Mensalidade · '+b.status
 }
 function sync(id){
  const c=one('SELECT active FROM companies WHERE id=?',id)
  if(!c)return
  const old=latest(id),why=reason(id),hold=one('SELECT * FROM auto_hold WHERE company=?',id)
  if(!old)return
  if(hold&&hold.contract!==old.id)run('DELETE FROM auto_hold WHERE company=?',id)
  const automatic=hold?.contract===old.id
  if(why){
   if(!c.active&&!automatic)return
   if(!c.active&&hold.reason===why)return
   run('UPDATE companies SET active=0 WHERE id=?',id)
   subscribe(id,'Pausada',old.fee,why)
   run('INSERT OR REPLACE INTO auto_hold VALUES(?,?,?)',id,latest(id).id,why)
   run("DELETE FROM sessions WHERE uid IN (SELECT id FROM users WHERE company=? AND role='cliente')",id)
  }else if(automatic){
   run('DELETE FROM auto_hold WHERE company=?',id)
   run('UPDATE companies SET active=1 WHERE id=?',id)
   subscribe(id,'Ativa',old.fee,'Pagamento regularizado na Kiwify')
  }
 }
 function sweep(initial=false){
  const ids=initial?all('SELECT company FROM pedidos'):all(`SELECT DISTINCT r.company FROM recurring r JOIN companies c ON c.id=r.company
   WHERE c.active=1 AND r.until_ms<=? AND r.rowid=(SELECT max(rowid) FROM recurring WHERE company=r.company)`,Date.now())
  if(ids.length)tx(()=>{for(const row of ids)sync(row.company)})
 }
 return {sync,reason,sweep}
}
