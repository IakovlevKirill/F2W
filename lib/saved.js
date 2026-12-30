import {lstatSync, readFileSync, readdirSync, unlinkSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {norm,splitTitle} from './names.js'

// Preserve the old providers' keys (including OK). Never use a filename or
// source URL supplied by a catalogue or the UI as a deletion path.
const validKey=k=>typeof k==='string' && /^[a-zA-Z0-9][\w.-]*$/.test(k)
const stale=()=>Error('Медиатека изменилась. Проверьте выбор ещё раз.')

export function classify(job) {
  const title=job.catalogTitle || job.title || job.key
  const single={group:'file:'+job.key,title}
  if(job.key.startsWith('local-'))return single
  const code=job.title?.match(/ · S(\d+)E(\d+(?:\.\d+)?)$/i)
  const legacy=job.key.match(/^(?:boom-\d+-\w+|anime-\d+)-(\d+(?:\.\d+)?)-\d+$/)
  if(job.serial===false || (job.catalogTitle && !code && job.title===job.catalogTitle)) {
    return job.catalogId ? {group:'movie:'+job.catalogId,title} : single
  }
  if(!code && !legacy && job.number==null)return single
  const base=job.catalogTitle || title.split(' · ')[0]
  const parsed=splitTitle(base,!job.catalogTitle)
  const name=job.catalogTitle || (job.season && parsed.season!==job.season ? base : parsed.name)
  const group='series:'+(job.catalogId || norm(name) || job.key)
  return {group,title:name,season:job.season ?? parsed.season ?? Number(code?.[1]||1),
    episode:job.number ?? Number(code?.[2]||legacy?.[1]||1)}
}

function checkDirectory(dir) {
  for(const path of [dirname(dir),dir])if(!lstatSync(path).isDirectory())throw stale()
}

function inspect(dir,key) {
  if(!validKey(key))throw stale()
  const video=join(dir,key+'.mp4'), meta=join(dir,key+'.json')
  const files=[lstatSync(video,{bigint:true}),lstatSync(meta,{bigint:true})]
  if(files.some(f=>!f.isFile()))throw stale()
  const revision=files.map(f=>[f.dev,f.ino,f.size,f.ctimeNs].join('-')).join('/')
  return {video,meta,revision,size:Number(files[0].size),bytes:Number(files[0].size+files[1].size)}
}

// Reuse parsed records only while both files have the same identity and size.
export function scanSaved(dir,jobs,index) {
  checkDirectory(dir)
  const seen=new Set()
  for(const name of readdirSync(dir)) {
    if(!name.endsWith('.json'))continue
    const key=name.slice(0,-5)
    if(!validKey(key) || (jobs.has(key)&&jobs.get(key).status!=='ready'))continue
    try {
      const {meta,revision,size,bytes}=inspect(dir,key)
      if(index.get(key)?.revision!==revision || !jobs.has(key)) {
        const job=JSON.parse(readFileSync(meta,'utf8'))
        if(job.key!==key || job.status!=='ready' || job.size!==size)continue
        index.set(key,{...classify(job),revision,bytes})
        jobs.set(key,job)
      }
      seen.add(key)
    } catch(e) {if(e.code!=='ENOENT')console.error('Ошибка чтения медиатеки',name,e.message)}
  }
  for(const [key,job] of jobs)if(job.status==='ready' && !seen.has(key)) {
    jobs.delete(key)
    index.delete(key)
  }
}

// A short synchronous critical section keeps IPC polling and queue mutations
// out of the gap between validation and unlink. Validate the entire selection
// first. Files added while confirmation was open are never included.
export function removeSaved(dir,jobs,index,storage,selection) {
  if(!Array.isArray(selection)||!selection.length||selection.length>index.size)throw stale()
  const unlock=storage.lock()
  try {
    checkDirectory(dir)
    const targets=new Map()
    for(const item of selection) {
      const {key,revision}=item ?? {}
      if(!validKey(key)||targets.has(key)||jobs.get(key)?.status!=='ready'||
          !revision||index.get(key)?.revision!==revision)throw stale()
      const target=inspect(dir,key)
      if(target.revision!==revision)throw stale()
      targets.set(key,target)
    }
    for(const [key,{video,meta}] of targets) {
      unlinkSync(video)
      jobs.delete(key)
      index.delete(key)
      unlinkSync(meta)
    }
  } catch(e) {
    if(e.code==='ENOENT')throw stale()
    if(e.code)throw Error('Не удалось удалить все файлы. Проверьте медиатеку.')
    throw e
  } finally {unlock()}
}
