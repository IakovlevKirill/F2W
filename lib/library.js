import { copyFile, lstat, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import {Storage,budgetFor,quotaError} from './storage.js'
import {scanSaved,removeSaved} from './saved.js'
import {initMedia,moveMedia,mediaRoot} from './location.js'
import {prepare} from './tools.js'
import { resolve } from 'node:path'
import { download } from './download.js'
import {fetchPair,streams} from './boom.js'
import { verifyPair,verify,selectAudio } from './verify.js'

export const storage=new Storage(resolve('.data'))
let artWrites=Promise.resolve()
export function saveArt(id,data) {
  if(maintenance||queue.length)return
  artWrites=artWrites.then(()=>queue.length?undefined:storage.saveArt(id,data))
  return artWrites
}
export async function changeLimit(gb) {
  await artWrites
  storage.change(gb)
  resumeQueue()
}
export function resumeQueue(){
  if(queue[0]?.job.status==='paused') {
    queue[0].job.status='queued'
    void drain()
  }
}
export let library = resolve('.data/library')
let staging = resolve('.data/staging')
export const jobs = new Map()
const queue = []
let busy = false

export async function init() {
  await storage.open()
  storage.media=await initMedia(storage.root)
  setPaths()
  await syncLibrary()
}

let maintenance=false
function setPaths() {
  library=resolve(storage.media,'library')
  staging=resolve(storage.media,'staging')
}
export async function maintain(op,arg) {
  if(maintenance || queue.length)throw Error('Сначала завершите или отмените загрузки')
  maintenance=true
  try {
    await artWrites
    if(op==='prepare') {
      const unlock=storage.lock()
      try {await prepare()} finally {unlock()}
    } else {
      const warning=await moveMedia(storage,arg)
      setPaths()
      syncLibrary()
      return warning
    }
  } finally {maintenance=false}
}

export const savedIndex=new Map()
export function syncLibrary() {
  scanSaved(library,jobs,savedIndex)
}
export async function deleteVideos(selection) {
  await artWrites
  removeSaved(library,jobs,savedIndex,storage,selection)
}

export function enqueue(file) {
  if(maintenance)throw Error('Дождитесь окончания обработки')
  if (!/^(?:boom-\d+-[a-z0-9]+-\d+-\d{3,4}|anime-\d+-\d+(?:\.\d+)?-(?:480|720|1080)|ia-[a-f0-9]{40}|rt-[a-f0-9]{32}-\d{3,4}|local-[a-f0-9]{32})$/.test(file.key)) {
    throw Error('Некорректный идентификатор видео')
  }
  if(file.collection) {
    const prior=[...jobs.values()].find(j=>j.collection===file.collection && j.number===file.number && j.status!=='error')
    if(prior)return
  }
  const prior = jobs.get(file.key)
  if (prior && prior.status !== 'error') return
  const { key, title, source, quality, filename } = file
  const job = { key,title,source,quality,filename,season:file.season,collection:file.collection,catalogTitle:file.catalogTitle,catalogId:file.catalogId,serial:file.serial,number:file.number,studio:file.studio,series:file.series,poster:file.poster,status:'queued',stage:'В очереди' }
  jobs.set(key,job)
  queue.push({job,file,controller:new AbortController()})
  void drain()
}

export function cancel(key) {
  const item = queue.find(x => x.job.key === key)
  if(item && item.job.status!=='active') {
    queue.splice(queue.indexOf(item),1)
    jobs.delete(key)
    void drain()
    return
  }
  item?.controller.abort()
  if (jobs.get(key)?.status === 'error') jobs.delete(key)
}

async function drain() {
  if (busy) return
  busy = true
  try {
    while (queue.length) {
      await artWrites
      if(!queue.length||queue[0].job.status==='paused')break
      const {job,file,controller} = queue[0]
      const {signal} = controller
      let folder,unlock,pause=false
      try {
        signal.throwIfAborted()
        job.status='active'
        unlock=storage.lock()
        if(await mediaRoot(storage.root)!==storage.media)throw Error('Перезапустите F2W')
        const budget=budgetFor(await storage.snapshot())
        const progress=(n,f)=>{job.bytes=n; job.progress=Math.floor(f*100)}
        const stage=s=>{job.stage=s}
        const result=await trySources(file,signal,async variant=>{
          if(variant.size)budget.checkInput(variant.size)
          if(folder)await rm(folder,{recursive:true,force:true})
          folder=await mkdtemp(staging+'/job-')
          job.progress=0
          job.source=variant.source
          job.stage='Загрузка'
          const input=folder+'/input.part'
          let expected
          if (variant.kind==='pair') {
            const info=await streams(variant.player,variant.number)
            const src=info.variants.find(x=>x.resolution===file.quality)
            if(!src) throw Error('Для этой серии нет выбранного разрешения')
            expected=await fetchPair({...src,duration:info.duration},folder,progress,signal,budget.checkInput)
          } else if (variant.local) {
            const info=await lstat(variant.local)
            if (!info.isFile() || info.size > 1024**3) throw Error('Нужен файл до 1 ГиБ')
            budget.checkInput(info.size)
            await copyFile(variant.local,input)
            if ((await lstat(input)).size !== info.size) throw Error('Размер файла изменился')
          } else expected=await download(variant,input,progress,signal,budget.checkInput)
          signal.throwIfAborted()
          const used=variant.kind==='pair'
            ? (await lstat(folder+'/picture.part')).size+(await lstat(folder+'/sound.part')).size
            : (await lstat(input)).size
          const maxOutput=budget.output(used)
          return variant.kind==='pair'
            ? verifyPair(folder,expected,file.quality,file.studio,stage,signal,maxOutput)
            : verify(input,folder,variant.kind,expected,stage,signal,undefined,file.collection?file.quality:undefined,maxOutput)
        })
        signal.throwIfAborted()
        const saved = {...job,status:'ready',stage:'Готово',size:result.size,duration:result.duration,tracks:result.tracks,at:Date.now()}
        const meta=JSON.stringify(saved)
        const current=await storage.snapshot()
        if(current.limit && current.used+Buffer.byteLength(meta)>current.limit)throw quotaError()
        signal.throwIfAborted()
        await writeFile(folder + '/record.json',meta)
        await rename(result.path,library + '/' + job.key + '.mp4')
        await rename(folder + '/record.json',library + '/' + job.key + '.json')
        jobs.set(job.key,saved)
      } catch (e) {
        if (signal.aborted) jobs.delete(job.key)
        else if(['EQUOTA','EDISK','ENOSPC'].includes(e.code)){
          pause=true
          job.stage=e.code==='EQUOTA'?e.message:'Нужно хотя бы 4 ГБ свободного места'
        } else Object.assign(job,{status:'error',stage:e.message})
      } finally {
        if (folder) await rm(folder,{recursive:true,force:true}).catch(console.error)
        unlock?.()
        if(pause&&!signal.aborted) Object.assign(job,{status:'paused',progress:0,bytes:0})
        else {
          if(pause)jobs.delete(job.key)
          queue.shift()
        }
      }
    }
  } finally { busy = false }
}

export async function trySources(file,signal,attempt) {
  const candidates=[file,...(file.alternatives||[])]
  let failure
  for(const candidate of candidates) {
    signal.throwIfAborted()
    if(candidate.number!==file.number || candidate.quality!==file.quality ||
       candidate.studio?.toLowerCase()!==file.studio?.toLowerCase())continue
    try {return await attempt(candidate)}
    catch(e) {
      signal.throwIfAborted()
      if(e.code==='EQUOTA'||/ClamAV|Sandbox|ENOSPC|EACCES|EPERM/.test(e.message))throw e
      failure=e
    }
  }
  throw failure||Error('Нет подходящих источников')
}

let audioTemp
export async function releaseAudio(){
  const folder=audioTemp
  if(!folder)return
  audioTemp=undefined
  try {await rm(folder,{recursive:true,force:true,maxRetries:4})}
  catch(e){audioTemp=folder;throw e}
}

export async function audioCopy(key,index){
  if(maintenance || queue.length)throw Error('Сначала завершите или отмените загрузки')
  maintenance=true
  let unlock
  try {
    await artWrites
    unlock=storage.lock()
    syncLibrary()
    const file=jobs.get(key)
    if(!savedIndex.has(key)||file?.status!=='ready'||!Number.isInteger(index)||!file.tracks?.[index])throw Error('Файл отсутствует на диске')
    await releaseAudio()
    const {free,limit,used}=await storage.snapshot()
    const maxOutput=file.size+4*1024**2
    if(free-maxOutput<1024**3||limit>0&&used+maxOutput>limit)throw quotaError()
    audioTemp=await mkdtemp(staging+'/job-')
    return await selectAudio(resolve(library,key+'.mp4'),audioTemp,index,file.duration,maxOutput)
  } catch(e) {await releaseAudio();throw e}
  finally {unlock?.();maintenance=false}
}
