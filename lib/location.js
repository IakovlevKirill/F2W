import {join,basename,isAbsolute,relative,sep} from 'node:path'
import {randomUUID} from 'node:crypto'
import {mkdir,lstat,readFile,writeFile,rename,copyFile,unlink,rmdir,readdir,realpath,statfs,constants} from 'node:fs/promises'
import {scanSaved} from './saved.js'

const pref=root=>join(root,'location.json')
const marker=root=>join(root,'.f2w-media')
async function directory(path) {
  if(!(await lstat(path)).isDirectory())throw Error('Папка медиатеки недоступна')
}
export async function mediaRoot(root) {
  await directory(root)
  let config
  try {config=JSON.parse(await readFile(pref(root),'utf8'))}
  catch(e){if(e.code==='ENOENT')return root;throw e}
  const {path,key}=config
  if(!isAbsolute(path)||basename(path)!=='F2W Media'||!key)throw Error('Некорректный путь')
  await directory(path)
  if(await readFile(marker(path),'utf8')!==key)throw Error('Папка медиатеки недоступна')
  return path
}

export async function initMedia(root) {
  const path=await mediaRoot(root)
  for(const name of ['library','staging']) {
    const dir=join(path,name)
    await mkdir(dir,{recursive:true,mode:0o700})
    await directory(dir)
  }
  return path
}

async function records(path) {
  const dir=join(path,'library')
  const jobs=new Map()
  scanSaved(dir,jobs,new Map())
  return [...jobs.keys()].flatMap(k=>[k+'.mp4',k+'.json'])
}
async function empty(dir) {
  await rmdir(dir).catch(e=>{if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code))throw e})
}
async function retire(path,files,external) {
  for(const name of files)await unlink(join(path,'library',name))
  await empty(join(path,'library'))
  await empty(join(path,'staging'))
  if(external) {
    await unlink(marker(path))
    await empty(path)
  }
}

// Copy into a brand new app-owned subfolder, then atomically switch the
// pointer. No existing folder, import source or unrelated file is overwritten.
export async function moveMedia(store,parent) {
  if(!isAbsolute(parent))throw Error('Некорректный путь')
  const unlock=store.lock()
  let target,created=false
  const copied=[]
  try {
    const root=store.root,src=await mediaRoot(root)
    if(src!==store.media)throw Error('Перезапустите F2W')
    const base=await realpath(parent)
    target=join(base,'F2W Media')
    const rel=relative(await realpath(src),target)
    if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))throw Error('Выберите другую папку')
    const files=await records(src)
    const disk=await statfs(base)
    if(disk.bavail*disk.bsize<(await store.snapshot()).library)throw Error('Недостаточно места для переноса')
    await mkdir(target,{mode:0o700})
    created=true
    const key=randomUUID()
    await writeFile(marker(target),key,{flag:'wx'})
    for(const dir of ['library','staging'])await mkdir(join(target,dir),{mode:0o700})
    for(const name of files) {
      const file=join(src,'library',name),dest=join(target,'library',name)
      const before=await lstat(file)
      if(!before.isFile())throw Error('Файл изменился')
      await copyFile(file,dest,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE)
      copied.push(name)
      const after=await lstat(file)
      if(before.size!==(await lstat(dest)).size||before.ctimeMs!==after.ctimeMs)throw Error('Файл изменился')
    }
    const tmp=pref(root)+'.'+key
    await writeFile(tmp,JSON.stringify({path:target,key}),{flag:'wx',mode:0o600})
    await rename(tmp,pref(root))
    store.media=target
    // Once committed, a cleanup error must not roll back to a partial source.
    try {await retire(src,files,src!==root)}
    catch {return 'Проверьте старую папку. Часть копий осталась на диске.'}
  } catch(e) {
    if(created)await retire(target,copied,true).catch(()=>{})
    if(e.code==='EEXIST')throw Error('Папка F2W Media уже существует. Выберите другую.')
    throw e
  } finally {unlock()}
}

async function clean(dir,pattern) {
  try {
    await directory(dir)
    for(const entry of await readdir(dir,{withFileTypes:true})) {
      if(entry.isFile()&&pattern.test(entry.name))await unlink(join(dir,entry.name))
    }
    await empty(dir)
  } catch(e) {if(e.code!=='ENOENT')throw e}
}

// Invoked only by the standalone uninstallers after confirmation and app exit.
export async function purge(root) {
  const path=await mediaRoot(root)
  const files=await records(path)
  const temp=join(path,'staging')
  await directory(temp)
  for(const d of await readdir(temp,{withFileTypes:true})) {
    if(!d.isDirectory()||!/^job-[a-zA-Z0-9]{6}$/.test(d.name))continue
    const job=join(temp,d.name)
    for(const name of ['scan','check','encode','output'])await clean(join(job,name),/^clean\.mp4$/)
    await clean(job,/^(?:input|picture|sound)\.part$|^record\.json$/)
  }
  await retire(path,files,path!==root)
  await clean(join(root,'art'),/^[a-f0-9]{64}(?:\.tmp)?$/)
  await clean(join(root,'db'),/^(?:main|daily|bytecode)(?:-\d+)?\.(?:cvd|cld)(?:\.sign)?$|^freshclam\.dat$/)
  await clean(root,/^(?:\.settings\.sqlite(?:-journal|-wal|-shm)?|location\.json)$/)
}
