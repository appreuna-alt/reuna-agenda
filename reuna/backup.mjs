import {backup,DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import {pipeline} from 'node:stream/promises'
import {createGzip,createGunzip} from 'node:zlib'
import {fileURLToPath} from 'node:url'

function verify(file){
 const db=new DatabaseSync(file,{readOnly:true})
 try{
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').get())throw Error('Cópia inconsistente')
  for(const t of ['companies','bookings','setup_paid','pedidos'])db.prepare('SELECT 1 FROM '+t+' LIMIT 1').get()
 }finally{db.close()}
}
export async function restore(source,target){
 if(fs.existsSync(target))throw Error('Use um diretório novo para a restauração')
 fs.mkdirSync(target,{mode:0o700})
 try{
  const file=path.join(target,'reuna.sqlite')
  await pipeline(fs.createReadStream(path.join(source,'base.gz')),createGunzip(),fs.createWriteStream(file,{flags:'wx',mode:0o600}))
  verify(file)
  const d=new DatabaseSync(file)
  try{d.exec('DROP TRIGGER IF EXISTS drop_password_link; DROP TABLE IF EXISTS password_links; DELETE FROM sessions; PRAGMA wal_checkpoint(TRUNCATE)')}finally{d.close()}
  const keys=JSON.parse(fs.readFileSync(path.join(source,'push-keys.json')))
  if(!keys.publicKey||!keys.privateKey)throw Error('Chaves ausentes')
  fs.writeFileSync(path.join(target,'push-keys.json'),JSON.stringify(keys),{mode:0o600,flag:'wx'})
 }catch(e){fs.rmSync(target,{recursive:true,force:true});throw e}
}
export function snapshots(db,dir){
 const folder=path.join(dir,'copias')
 fs.mkdirSync(folder,{recursive:true,mode:0o700})
 const list=()=>fs.readdirSync(folder).filter(n=>/^\d{13}$/.test(n)).sort()
 let busy=false,failed=false
 const status=()=>({last:Number(list().at(-1))||null,failed})
 async function save(force=false){
  if(busy||!force&&Date.now()-status().last<6*3600000)return
  busy=true
  const tmp=path.join(folder,'parcial')
  try{
   fs.rmSync(tmp,{recursive:true,force:true})
   const stat=fs.statfsSync(dir),size=fs.statSync(path.join(dir,'reuna.sqlite')).size+(fs.statSync(path.join(dir,'reuna.sqlite-wal'),{throwIfNoEntry:false})?.size||0)
   if(stat.bavail*stat.bsize<2.2*size+100000000)throw Error('Disco insuficiente')
   fs.mkdirSync(tmp,{mode:0o700})
   const file=path.join(tmp,'base')
   await backup(db,file)
   verify(file)
   fs.copyFileSync(path.join(dir,'push-keys.json'),path.join(tmp,'push-keys.json'))
   await pipeline(fs.createReadStream(file),createGzip(),fs.createWriteStream(path.join(tmp,'base.gz'),{mode:0o600}))
   for(const n of ['base','base-shm','base-wal'])fs.rmSync(path.join(tmp,n),{force:true})
   fs.renameSync(tmp,path.join(folder,String(Date.now())))
   for(const old of list().slice(0,-4))fs.rmSync(path.join(folder,old),{recursive:true})
   failed=false
  }catch(e){failed=true;throw e}finally{busy=false}
 }
 return {status,save}
}
if(process.argv[1]===fileURLToPath(import.meta.url)&&process.argv[2]==='restaurar'){
 await restore(process.argv[3],process.argv[4])
 console.log('Cópia restaurada e verificada. Sessões anteriores removidas.')
}
