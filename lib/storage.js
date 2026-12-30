import {DatabaseSync} from 'node:sqlite'
import {lstat,mkdir,readdir,statfs,writeFile,rename,rm} from 'node:fs/promises'
import {join} from 'node:path'

export const GB=1_000_000_000
const MiB=1024**2
const infoReserve=256*1024
export const quotaError=()=>Object.assign(Error('Лимит хранилища исчерпан'),{code:'EQUOTA'})

async function bytes(path) {
  try {
    const s=await lstat(path)
    if(s.isSymbolicLink())return 0
    if(s.isFile())return s.size
    if(!s.isDirectory())return 0
    let n=0
    for(const entry of await readdir(path))n+=await bytes(join(path,entry))
    return n
  } catch(e) {
    if(e.code==='ENOENT')return 0 // An in-flight job moved or cleaned a file.
    throw e
  }
}

// Include both the incoming data and concurrent processing output. The original
// file of a local import stays outside the data directory and is not counted.
export function budgetFor({limit,used,free}) {
  if(free<4*1024**3)throw Object.assign(Error('Нужно хотя бы 4 ГБ свободного места'),{code:'EDISK'})
  const available=Math.min(limit===0?Infinity:limit-used,free)-infoReserve
  const checkInput=n=>{
    if(!Number.isSafeInteger(n)||n<0||2*n+MiB>available)throw quotaError()
  }
  checkInput(0)
  return {
    checkInput,
    output(n) {
      checkInput(n)
      return Math.min(2*1024**3,Math.floor((available-n)/1024)*1024)
    }
  }
}

export class Storage {
  constructor(root) { this.root=root; this.media=root }
  async open() {
    await mkdir(this.root,{recursive:true,mode:0o700})
    if(this.db)return
    this.db=new DatabaseSync(join(this.root,'.settings.sqlite'))
    this.db.exec('CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, maxBytes INTEGER NOT NULL); INSERT OR IGNORE INTO settings VALUES (1,30000000000)')
  }
  get limit(){return this.db.prepare('SELECT maxBytes FROM settings WHERE id=1').get().maxBytes}
  // A SQLite write transaction is an OS-backed lock shared by the app and
  // optional web server. A crashed worker cannot leave the lock behind.
  lock() {
    if(this.writing)throw Error('Дождитесь окончания обработки')
    try {this.db.exec('BEGIN IMMEDIATE')}
    catch(e){if(e.errcode===5)throw Error('Дождитесь окончания обработки');throw e}
    this.writing=true
    return ()=>{this.db.exec('ROLLBACK');this.writing=false}
  }
  change(gb) {
    if(!Number.isSafeInteger(gb)||gb<0||gb>100000)throw Error('Некорректный лимит')
    if(this.writing)throw Error('Дождитесь окончания обработки')
    try {this.db.prepare('UPDATE settings SET maxBytes=? WHERE id=1').run(gb*GB)}
    catch(e){if(e.errcode===5)throw Error('Дождитесь окончания обработки');throw e}
  }
  async snapshot() {
    const disk=await statfs(this.media)
    const [library,temporary,art,db]=await Promise.all(
      [bytes(join(this.media,'library')),bytes(join(this.media,'staging')),bytes(join(this.root,'art')),bytes(join(this.root,'db'))])
    const used=library+temporary+art+db
    return {path:join(this.media,'library'),limit:this.limit,used,library,temporary,service:art+db,
      free:disk.bavail*disk.bsize,total:disk.blocks*disk.bsize}
  }
  async saveArt(key,str) {
    if(!/^[a-f0-9]{64}$/.test(key)||str.length>11_000_000)return
    const data=Buffer.from(str,'base64')
    if(!data.length||data.length>8_000_000)return
    const dir=join(this.root,'art')
    const target=join(dir,key)
    const tmp=join(dir,key+'.tmp')
    let unlock
    try {
      unlock=this.lock()
      const s=await this.snapshot()
      if((s.limit&&data.length>s.limit-s.used)||s.free<4*1024**3)return
      await mkdir(dir,{recursive:true,mode:0o700})
      await writeFile(tmp,data,{flag:'wx',mode:0o600})
      await rename(tmp,target)
    } catch { /* Poster caching is optional. */ }
    finally {if(unlock){await rm(tmp,{force:true}).catch(()=>{});unlock()}}
  }
}
