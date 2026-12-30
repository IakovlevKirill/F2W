import {configureNetwork,routedFetch} from './lib/network.js'
import {bytes} from './lib/net.js'
import {playbackIndex} from './lib/playback.js'
import { createInterface } from 'node:readline'
import { basename, extname,resolve } from 'node:path'
import { players,numbers,streams } from './lib/boom.js'
import { randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import { search,episodes,guide,files,matchEpisode } from './lib/search.js'
import { moreProviders,episodes365,goStudios,voices365,rtFiles,rutube } from './lib/providers.js'
import { audioCopy,releaseAudio,init,maintain,library,syncLibrary,savedIndex,deleteVideos,jobs,enqueue,cancel,storage,changeLimit,resumeQueue,saveArt } from './lib/library.js'

import {createCatalog,pairFile} from './lib/catalog.js'
import {resolveName,norm} from './lib/names.js'

const offers=new Map()
const studios=new Map()
const remember=f=>{
  const id=randomUUID()
  if(offers.size>20000) offers.delete(offers.keys().next().value)
  offers.set(id,f)
  return {id,name:f.filename||f.title,provider:f.source,quality:f.quality,size:f.size,key:f.key,action:'download'}
}
const catalog=createCatalog(jobs,remember)
const wrap=(provider,action,items)=>items.map(r=>({...r,provider:r.provider||provider,action,id:String(r.id)}))
const warn=(name,msg)=>({name:msg,provider:name,action:'notice'})
let matches=[]
let query=''
async function lookup(q,spec) {
  if(!q.trim()||q.length>100)throw Error('Введите название')
  q=q.replace(/^оверлорд(?=\s|$)/i,'Повелитель')
  const sources=Object.entries(moreProviders).map(async ([provider,fn])=>{
    try{return wrap(provider,provider,await fn(q))}
    catch(e){return [warn(provider,e.message)]}
  })
  const [base,a365,go,rt]=await Promise.all([search(q,spec?.en,spec?.name),...sources])
  query=q
  matches=base.items
  const rows=[
    ...wrap('На диске','play',[...jobs.values()].filter(j=>j.status==='ready'&&
      (spec?.aliases||base.terms).some(term=>norm(j.title).includes(norm(term)))).sort((a,b)=>(a.number||0)-(b.number||0)).map(j=>({...j,name:j.title,id:j.key}))),
    ...wrap('AniLibria','episodes',base.releases),
    ...wrap('TVmaze','guide',base.series),
    ...a365,...go,...rt,...wrap('Internet Archive','files',base.items.map(r=>({...r,name:r.title,year:String(r.year||'')}))),
    ...base.warnings.map(w=>warn('Поиск',w))]
  return rows
}

async function route({op,id,arg}) {
  switch(op) {
    case 'audioCopy':return [{name:await audioCopy(id,Number(arg))}]
    case 'releaseAudio':await releaseAudio();return []
    case 'network':configureNetwork(arg==='auto');return []
    case 'poster': {
      const url=new URL(arg)
      if(!['static.tvmaze.com','anilibria.top','smotret-anime.online'].includes(url.hostname)||
        url.protocol!=='https:'||url.port||url.username||url.password)throw Error('Invalid poster')
      const r=await routedFetch(url,{redirect:'error',signal:AbortSignal.timeout(14000)})
      if(!r.ok){await r.body?.cancel();throw Error('Poster unavailable')}
      return [{name:(await bytes(r,8000000)).toString('base64'),provider:'',action:'poster'}]
    }
    case 'move':
    case 'prepare': {
      const warning=await maintain(op,arg)
      return [{name:warning||'',provider:'',action:op}]
    }
    case 'setLimit':
      if(!/^(0|[1-9][0-9]{0,5})$/.test(arg))throw Error('Некорректный лимит')
      await changeLimit(Number(arg))
      return []
    case 'resume':resumeQueue();return []
    case 'art':await saveArt(id,arg);return []
    case 'storage':return [{name:'F2W',provider:'',action:'storage',storage:await storage.snapshot()}]
    case 'remove':await deleteVideos(JSON.parse(arg));return []
    case 'jobs': {
      syncLibrary()
      const playback=playbackIndex(jobs,savedIndex)
      return [...jobs.values()].map(j=>({...j,...playback.get(j.key),directory:library,saved:savedIndex.get(j.key),id:j.key,name:j.title,provider:j.source,
      action:j.status==='ready'?'play':'cancel'})).sort((a,b)=>(b.at||0)-(a.at||0))
    }
    case 'titles': {
      const spec=await resolveName(arg,id)
      const rows=await lookup(spec.ru||spec.name,spec)
      return catalog.titles(rows,spec)
    }
    case 'seasons':return catalog.seasons(id)
    case 'choices':return catalog.choices(id)
    case 'search':return lookup(arg)
    case 'episodes':return (await episodes(Number(id))).map(e=>({
      name:'Серия '+e.number+(e.name?' · '+e.name:''),id:String(e.number),
      provider:'AniLibria',action:'variants',variants:e.variants.map(remember)
    }))
    case 'files':return (await files(id)).map(remember)
    case 'RUTUBE':return (await rtFiles(id)).map(remember)
    case 'Anime365':return wrap('Anime365','voices',await episodes365(id))
    case 'AnimeGO':{
      const [labels,options]=await Promise.all([goStudios(id).catch(()=>[]),players(id).catch(()=>[])])
      const direct=options.filter(p=>p.available.length).map(p=>{
        const token=randomUUID()
        if(studios.size>=300) studios.delete(studios.keys().next().value)
        studios.set(token,{...p,title:arg})
        return {id:token,name:p.name,provider:'AniBoom · Выбор серий',action:'boom'}
      })
      return [...direct,...wrap('AnimeGO','link',labels.filter(x=>!options.some(p=>p.name===x.name)))]
    }
    case 'boom': {
      const player=studios.get(id)
      if(!player) throw Error('Повторите поиск релиза')
      const list=numbers(player)
      const info=await streams(player,list[0])
      return list.map(number=>{
        const label='Серия '+String(number).padStart(2,'0')
        return {name:label,id:String(number),provider:player.name,action:'variants',
          variants:info.variants.map(({resolution})=>remember(pairFile(player,number,resolution,player.title+' · '+label)))}
      })
    }
    case 'voices':return wrap('Anime365','link',await voices365(id))
    case 'guide':{
      const list=await guide(Number(id))
      return list.map(e=>{
        const item=matches.find(x=>matchEpisode(x,list)===e)
        const code='S'+String(e.season).padStart(2,'0')+'E'+String(e.number).padStart(2,'0')
        return {id:item?.id||query+' '+e.season+' сезон '+e.number+' серия',name:code+'   '+e.name,
          provider:item?'Internet Archive':'TVmaze',action:item?'files':'findEpisode',season:e.season}
      })
    }
    case 'findEpisode': return wrap('RUTUBE','RUTUBE',await rutube(id))
    case 'download': {
      const file=offers.get(id)
      if(!file) throw Error('Ссылка устарела. Повторите поиск')
      enqueue(file)
      return []
    }
    case 'import': {
      const path=resolve(arg)
      const ext=extname(path).toLowerCase()
      if(!['.mkv','.mov','.mp4','.m4v'].includes(ext) || !(await stat(path)).isFile()) throw Error('Выберите MP4, MOV или MKV')
      enqueue({local:path,key:'local-'+randomUUID().replaceAll('-',''),title:basename(path,extname(path)),
        source:'Мой Mac',kind:ext==='.mkv'?'mkv':'mp4'})
      return []
    }
    case 'cancel':cancel(id);return []
    default:throw Error('Неизвестная команда')
  }
}
await init()
const lines=createInterface({input:process.stdin})
lines.on('line',async line=>{
  let msg
  try {
    msg=JSON.parse(line)
    const result=await route(msg)
    console.log(JSON.stringify({seq:msg.seq,result},(k,v)=>k==='year' && v!=null ? String(v) : v))
  } catch(e) { console.log(JSON.stringify({seq:msg?.seq,error:e.message})) }
})
lines.on('close',()=>{for(const key of jobs.keys())cancel(key);void releaseAudio().catch(console.error)})
