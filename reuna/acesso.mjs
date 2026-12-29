import {effectiveSetup} from './pagamentos.mjs'
// O contrato que gerou o bloqueio distingue suspensão automática de pausa do gestor.
export function access({db,one,all,run,tx,latest,subscribe,recurring,monthly}){
 db.exec(`CREATE TABLE IF NOT EXISTS auto_hold(
 company INTEGER PRIMARY KEY REFERENCES pedidos(company),contract INTEGER NOT NULL,reason TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS trial_access(company INTEGER PRIMARY KEY REFERENCES pedidos(company),until_ms INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS trial_expiry ON trial_access(until_ms);
 CREATE TABLE IF NOT EXISTS internal_access(
 company INTEGER PRIMARY KEY REFERENCES pedidos(company),granted_at INTEGER NOT NULL,granted_by INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS requires_monthly(company INTEGER PRIMARY KEY REFERENCES pedidos(company));
 CREATE INDEX IF NOT EXISTS recurring_expiry ON recurring(until_ms);
 CREATE INDEX IF NOT EXISTS contracts_access ON contracts(company,id);`)
 const internal=id=>!!one('SELECT 1 FROM internal_access WHERE company=?',id)
 const trial=id=>one('SELECT until_ms FROM trial_access WHERE company=?',id)?.until_ms
 function reason(id){
  if(internal(id))return null
  const setup=effectiveSetup(one,id)
  if(!setup)return trial(id)<=Date.now()?'Implantação após teste':null
  if(setup!=='ativada')return setup
  const b=recurring.view(id)
  if(b.status==='Sem assinatura'&&one('SELECT 1 FROM requires_monthly WHERE company=?',id))return 'Primeira mensalidade'
  if(['Sem assinatura','Em dia'].includes(b.status))return null
  if(['Cancelada','Em atraso'].includes(b.status)&&b.until>Date.now())return null
  return 'Mensalidade · '+b.status
 }
 function sync(id,initial=false){
  const c=one('SELECT active FROM companies WHERE id=?',id)
  if(!c)return
  const old=latest(id),why=reason(id),hold=one('SELECT * FROM auto_hold WHERE company=?',id)
  if(!old)return
  if(hold&&hold.contract!==old.id)run('DELETE FROM auto_hold WHERE company=?',id)
  const automatic=hold?.contract===old.id
  if(why){
   if(!c.active&&!automatic&&!initial)return
   if(!c.active&&automatic&&hold.reason===why)return
   run('UPDATE companies SET active=0 WHERE id=?',id)
   const fee=why==='Primeira mensalidade'&&trial(id)!=null?Math.round(monthly[one('SELECT plan FROM pedidos WHERE company=?',id).plan]*100):old.fee
   subscribe(id,'Pausada',fee,why)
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
   WHERE c.active=1 AND NOT EXISTS(SELECT 1 FROM internal_access i WHERE i.company=c.id) AND r.until_ms<=? AND r.rowid=(SELECT max(rowid) FROM recurring WHERE company=r.company)
   UNION SELECT t.company FROM trial_access t JOIN companies c ON c.id=t.company
   WHERE c.active=1 AND t.until_ms<=? AND NOT EXISTS(SELECT 1 FROM internal_access i WHERE i.company=t.company)
   AND NOT EXISTS(SELECT 1 FROM setup_paid s WHERE s.company=t.company AND result='ativada')`,Date.now(),Date.now())
  if(ids.length)tx(()=>{for(const row of ids)sync(row.company)})
 }
 return {sync,reason,sweep,internal,trial}
}
