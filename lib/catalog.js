import {createHash,randomUUID} from 'node:crypto'
import {norm,splitTitle} from './names.js'
import {players,numbers,streams} from './boom.js'
import {episodes,guide,files} from './search.js'
import {episodeCode,exactEpisode,rutube,rtFiles} from './providers.js'

const api={players,streams,episodes,guide,files,rutube,rtFiles}
const keyOf=s=>norm(s).replaceAll(' ','')
const voiceOf=s=>['анилибрия','anilibria','anilibriatv'].includes(keyOf(s))?'anilibria':keyOf(s)
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,16)
const unknown='Студия не указана'
const anime=new Set(['episodes','AnimeGO','Anime365'])
const isInt=n=>Number.isSafeInteger(n)&&n>0
const defined=n=>isInt(n)?n:0
const suffix=/\s+(?:s\d+\s*e\d+|\d+\s*[сc]езон|[сc]езон\s*\d+)/i
const byNumber=(a,b)=>a.number-b.number
const unique=items=>[...new Set(items)]
const episodeName=n=>'Серия '+String(n).padStart(2,'0')

export function groupTitles(rows,spec) {
  const aliases=new Set(spec.aliases.map(norm))
  const canonical=spec.ru||spec.name
  const titles=new Map()
  // Separate remakes if a catalogue reports different premieres for the same title.
  const premieres=new Map()
  for(const r of rows.filter(r=>r.action==='guide' && r.year)) {
    const k=norm(r.name)
    if(!premieres.has(k))premieres.set(k,new Set())
    premieres.get(k).add(String(r.year))
  }
  for(const r of rows) {
    if(!['play','guide','episodes','AnimeGO','Anime365','RUTUBE','files'].includes(r.action))continue
    const code=episodeCode(r.name)
    const movie=r.action==='RUTUBE' && !code && r.name.match(/^(.+?)\s*\((?:фильм|movie)[, ]+((?:19|20)\d\d)\)$/iu)
    const raw=movie?movie[1]:r.catalogTitle || (r.action==='play'?r.name.split(' · ')[0]:code?r.name.split(suffix)[0]:r.name)
    const parsed=splitTitle(raw,anime.has(r.action)||r.action==='play')
    const season=defined(r.season)||parsed.season||code?.[0]||1
    const match=aliases.has(norm(parsed.name))
    if((r.action==='guide'||anime.has(r.action))&&!match&&!spec.aliases.some(a=>norm(raw).includes(norm(a))))continue
    if(r.action==='RUTUBE'||r.action==='files') {
      if(!match)continue
      if(r.action==='RUTUBE'&&!code&&r.duration<1200)continue
      if(code&&r.action==='RUTUBE'&&!exactEpisode(r.name,raw,code,r.duration))continue
    }
    const name=match?canonical:parsed.name
    if(!name||!norm(name))continue
    const multiple=premieres.get(norm(raw))?.size>1
    const id=norm(name)+(multiple?' '+r.year:'')+(movie?' movie '+movie[2]:'')
    let t=titles.get(id)
    if(!t){
      t={name,id,match,rows:[],aliases:match?unique([...spec.aliases,name]):[name],preferred:match?spec.season:undefined}
      titles.set(id,t)
    }
    t.rows.push({...r,season,code,...(movie?{year:movie[2],movie:true}:{})})
    if(r.poster && (!t.poster||season===spec.season))t.poster=r.poster

  }
  for(const t of titles.values()) {
    t.anime=t.rows.some(r=>anime.has(r.action))
    t.tv=t.rows.find(r=>r.action==='guide')
    t.serial=t.anime||!!t.tv||t.rows.some(r=>r.code||r.number||r.season>1)
    // An unnumbered archive item is never an episode of a show.
    if(t.serial)t.rows=t.rows.filter(r=>!['files','RUTUBE'].includes(r.action)||r.code)
    const years=t.rows.map(r=>Number(r.year)).filter(y=>y>1800&&y<2200)
    if(years.length)t.year=String(Math.min(...years))
    t.score=100*Number(t.match)+30*Number(t.anime)+20*Number(!!t.tv)+10*Number(t.rows.some(r=>r.action==='play'))+Number(t.rows.some(r=>r.season===t.preferred))*5
  }
  return [...titles.values()].filter(t=>t.rows.length).sort((a,b)=>b.score-a.score)
}

export async function listSeasons(t,io=api) {
  const groups=new Map()
  function get(n) {
    if(!groups.has(n))groups.set(n,{n,t,rows:[],expected:0})
    return groups.get(n)
  }
  for(const r of t.rows){
    if(r.action==='guide')continue
    const g=get(r.season)
    g.rows.push(r)
    if(r.action==='Anime365'||r.action==='episodes')g.expected=Math.max(g.expected,defined(+r.count))
    if(r.poster)g.poster=r.poster
    if(r.year)g.year=r.year
  }
  if(t.tv&&!t.anime) {
    const list=await io.guide(+t.tv.id).catch(()=>[])
    for(const e of list.filter(e=>isInt(e.season)&&isInt(e.number))) {
      const g=get(e.season)
      g.expected=Math.max(g.expected,e.number)
      g.year ||= e.year
    }
    if(!groups.size)get(t.preferred||1)
  }
  return [...groups.values()].sort((a,b)=>a.n-b.n)
}

export function pairFile(player,number,quality,title) {
  const tag=voiceOf(player.name)==='студийнаябанда'?'studioband':digest(player.name)
  return {kind:'pair',key:['boom',player.series,tag,String(number).padStart(2,'0'),quality].join('-'),
    title,series:player.series,number,quality,studio:player.name,player,source:'AnimeGO · AniBoom'}
}

async function pool(items,limit,fn) {
  const todo=[...items],results=[]
  await Promise.all(Array.from({length:Math.min(limit,todo.length)},async()=>{
    while(todo.length){
      const item=todo.shift()
      try{results.push(...await fn(item))}catch{ /* A broken listing cannot remove the other offers. */ }
    }
  }))
  return results
}

export async function gather(g,io=api) {
  const {t,n,rows}=g
  const candidates=[]
  const videos=new Map()
  const tasks=[]
  for(const r of rows) {
    if(r.action==='episodes')tasks.push(async()=>{
      const list=await io.episodes(+r.id)
      return list.filter(e=>isInt(e.number)).flatMap(e=>e.variants.map(f=>({...f,studio:'AniLibria',number:e.number})))
    })
    if(r.action==='AnimeGO')tasks.push(async()=>{
      const options=await io.players(r.id)
      return pool(options.filter(p=>!/(субтит|subtitles|оригинал)/i.test(p.name)).slice(0,16),3,async p=>{
        const list=numbers(p)
        const info=await io.streams(p,list[0])
        g.expected=Math.max(g.expected,defined(p.total))
        return list.flatMap(number=>info.variants.map(v=>pairFile(p,number,v.resolution,t.name)))
      })
    })
    if(r.action==='files')tasks.push(async()=>{
      const list=await io.files(r.id)
      // Do not guess which file is the episode inside multi-video collections.
      if(list.length!==1)return []
      return [{...list[0],number:r.code?.[1]||1,studio:unknown}]
    })
    if(r.action==='RUTUBE')videos.set(r.id,r)
    if(r.action==='play') {
      const number=r.number||(r.key.startsWith('anime-')?Number(r.key.split('-').at(-2)):1)
      const studio=r.studio||(r.key.startsWith('anime-')?'AniLibria':r.tracks?.[0]?.title||unknown)
      candidates.push({...r,number,studio,localKey:r.key})
    }
  }
  if(t.tv&&!t.anime)tasks.push(async()=>{
    const found=await io.rutube(t.name+' '+n+' сезон')
    for(const r of found)videos.set(r.id,r)
    return []
  })
  candidates.push(...await pool(tasks,4,fn=>fn()))
  const valid=[...videos.values()].filter(r=>{
    const code=episodeCode(r.name)
    return t.serial?code?.[0]===n&&t.aliases.some(a=>exactEpisode(r.name,a,code,r.duration)):
      (r.movie||t.aliases.some(a=>norm(a)===norm(r.name)))&&r.duration>1200
  })
  candidates.push(...await pool(valid.slice(0,24),3,async r=>{
    const list=await io.rtFiles(r.id)
    return list.filter(f=>f.duration>(t.serial?600:1200)&&(t.serial?
        t.aliases.some(a=>exactEpisode(f.title,a,episodeCode(r.name),f.duration)):norm(r.name)===norm(f.title)))
      .map(f=>({...f,studio:unknown,number:episodeCode(r.name)?.[1]||1}))
  }))
  return candidates
}

// Match exact variants first. Prefer a local copy, then a confirmed native
// release, then a matching alternate stream. Never mix voices or resolutions.
export function plan(g,candidates,jobs,remember) {
  const choices=new Map()
  const {t,n}=g
  const coverage=new Map()
  for(const f of candidates) {
    if(!isInt(f.number)||!isInt(f.quality)||!f.studio||f.quality>4320)continue
    const voice=voiceOf(f.studio)
    const k=voice+'|'+f.quality
    if(!choices.has(k))choices.set(k,new Map())
    const eps=choices.get(k)
    if(!eps.has(f.number))eps.set(f.number,new Map())
    eps.get(f.number).set(f.key,f)
    const code=k+f.source
    if(!coverage.has(code))coverage.set(code,new Set())
    coverage.get(code).add(f.number)
  }
  const output=[]
  for(const [k,eps] of choices) {
    const variants=[]
    let studio,quality,hasPair=false
    const collection='title-'+digest(t.id+'|'+n+'|'+k)
    const rank=f=>(jobs.get(f.key)?.status==='ready'?1e6:0)+(f.source==='AniLibria'?3000:f.kind==='pair'?2000:f.kind==='mp4'?1000:0)+coverage.get(k+f.source).size
    for(const [number,options] of eps) {
      const list=[...options.values()].sort((a,b)=>rank(b)-rank(a)||a.key.localeCompare(b.key))
      const first=list[0]
      quality=first.quality
      studio=voiceOf(first.studio)==='anilibria'?'AniLibria':first.studio
      const title=t.serial?t.name+' · S'+String(n).padStart(2,'0')+'E'+String(number).padStart(2,'0'):t.name
      const current=list.map(f=>jobs.get(f.key)).find(j=>j&&j.status!=='error')
        || [...jobs.values()].find(j=>j.collection===collection&&j.number===number&&j.status!=='error')
      const optionsForDownload=list.filter(f=>!f.localKey)
      hasPair ||= optionsForDownload.some(f=>f.kind==='pair')
      const row=current?{key:current.key,id:current.key,action:'play'}:optionsForDownload.length?
        remember({...optionsForDownload[0],title,number,season:n,studio,quality,collection,catalogTitle:t.name,catalogId:t.id,serial:t.serial,
          poster:g.poster||t.poster,alternatives:optionsForDownload.slice(1).map(f=>({...f,studio}))}):null
      if(row)variants.push({...row,number,name:episodeName(number),provider:'',quality})
    }
    if(!variants.length)continue
    variants.sort(byNumber)
    output.push({id:randomUUID(),action:'selection',name:studio,provider:'',studio,quality,variants,hasPair,
      count:Math.max(g.expected,...variants.map(v=>v.number))})
  }
  return output.sort((a,b)=>Number(a.studio===unknown)-Number(b.studio===unknown)
    ||b.variants.length-a.variants.length||b.quality-a.quality
    ||Number(voiceOf(b.studio)==='студийнаябанда')-Number(voiceOf(a.studio)==='студийнаябанда')||a.name.localeCompare(b.name))
}

export function createCatalog(jobs,remember,io=api){
  const tokens=new Map()
  const keep=(type,value)=>{
    if(tokens.size>=1600)tokens.delete(tokens.keys().next().value)
    const id=randomUUID()
    tokens.set(id,{type,value})
    return id
  }
  const get=(type,id)=>{
    const row=tokens.get(id)
    if(row?.type!==type)throw Error('Повторите поиск релиза')
    return row.value
  }
  return {
    titles(rows,spec){
      return groupTitles(rows,spec).slice(0,45).map(t=>({
        name:t.name,labels:t.match?spec.labels:undefined,id:keep('title',t),provider:'',action:'title',poster:t.poster,year:t.year,season:t.preferred,
        category:t.anime?'anime':t.serial?'series':'film',count:unique(t.rows.map(r=>r.season)).length
      }))
    },
    async seasons(id){
      const groups=await listSeasons(get('title',id),io)
      return groups.map(g=>({id:keep('season',g),name:String(g.n),provider:'',action:'season',poster:g.poster,
        year:g.year,season:g.n,count:g.expected}))
    },
    async choices(id){
      const g=get('season',id)
      return plan(g,await gather(g,io),jobs,remember)
    }
  }
}
