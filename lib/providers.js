import { bytes, checkURL, json, request } from './net.js'
import { relevant } from './search.js'

const api365='https://smotret-anime.online/api/'
const rt='https://rutube.ru/api/'
const go='https://animego.me'
const html = async (url,family) => (await bytes(await request(url,family,undefined,9000),4*1024**2)).toString()
const clean = s => s.replace(/<[^>]*>/g,'').replaceAll('&amp;','&').replaceAll('&quot;','"').trim()

export function parseAnimeGo(text) {
  const pattern=/<a title="([^"]+)" href="(\/anime\/[a-z\d-]+-\d+)"/g
  return [...new Map([...text.matchAll(pattern)].map(([,name,id])=>[id,{
    name:clean(name),id,provider:'AnimeGO',link:go+id
  }])).values()].slice(0,12)
}

export async function goStudios(id) {
  if (!/^\/anime\/[a-z\d-]+-\d+$/.test(id)) throw Error('Неизвестный релиз')
  const source=await html(go+id,'go')
  const names=[...source.matchAll(/<a [^>]*href="\/anime\/dubbing\/[^"]+"[^>]*>([^<]+)<\/a>/g)].map(m=>clean(m[1]))
  return [...new Set(names)].map(name=>({name,link:go+id,provider:'Озвучка · AnimeGO'}))
}

export async function catalog365(q) {
  const {data}=await json(api365+'series?limit=12&query='+encodeURIComponent(q),'a365')
  return data.filter(r=>r.isActive&&!r.isHentai).map(r=>({
    provider:'Anime365',id:String(r.id),name:r.title.split(' / ')[0],year:String(r.year||''),
    poster:r.posterUrlSmall,link:r.url,count:r.numberOfEpisodes
  }))
}

export async function episodes365(id) {
  if (!/^\d+$/.test(id)) throw Error('Некорректный номер')
  const {data}=await json(api365+'series/'+id,'a365')
  return (data.episodes||[]).filter(e=>e.isActive&&e.episodeType!=='preview').map(e=>({
    provider:'Переводы',id:String(e.id),name:e.episodeFull+(e.episodeTitle?' · '+e.episodeTitle:'')
  }))
}

export async function voices365(id) {
  if (!/^\d+$/.test(id)) throw Error('Некорректный номер')
  const {data}=await json(api365+'episodes/'+id,'a365')
  return (data.translations||[]).filter(t=>t.isActive&&t.typeKind==='voice').map(t=>({
    name:t.authorsSummary||'Без указания студии',provider:'Озвучка · '+String(t.typeLang).toUpperCase(),
    link:t.url,quality:t.height
  })).sort((a,b)=>Number(b.provider.endsWith('RU'))-Number(a.provider.endsWith('RU')))
}

export function episodeCode(title) {
  const t=title.toLowerCase().replaceAll('c','с')
  const m=title.match(/\bs(\d{1,2})\s*e(\d{1,4})\b/i)||
    t.match(/(\d{1,2})\s*сезон\D{0,15}(\d{1,4})\s*сери/)||
    t.match(/сезон\s*(\d{1,2})\D{0,15}сери[яи]\s*(\d{1,4})/)
  return m ? [+m[1],+m[2]] : null
}

export function exactEpisode(title,name,match,duration) {
  const code=episodeCode(title)
  const base=title.split(/\bs\d+\s*e\d+|\d+\s*[сc]езон|[сc]езон\s*\d+/i)[0].trim()
  return duration>600 && relevant([base],[name]) && relevant([name],[base]) &&
    Boolean(code && code[0]===match[0] && code[1]===match[1])
}

export async function rutube(q) {
  const match=episodeCode(q)
  const name=match ? q.split(/\bs\d+\s*e\d+|\d+\s*[сc]езон|[сc]езон\s*\d+/i)[0].trim() : q
  const {results}=await json(rt+'search/video/?format=json&query='+encodeURIComponent(q),'rt')
  return results.filter(r=>{
    return match ? exactEpisode(r.title,name,match,r.duration) : r.duration>60 && relevant([r.title],[name])
  }).slice(0,12).map(r=>({name:r.title,provider:'RUTUBE',id:r.id,link:r.video_url,duration:r.duration}))
}

export function rtVariants(m,url,info) {
  const lines=m.split(/\r?\n/)
  const variants=new Map()
  for(let i=0;i<lines.length;i++) {
    if(!lines[i].startsWith('#EXT-X-STREAM-INF:')) continue
    const quality=Number(lines[i].match(/RESOLUTION=\d+x(\d+)/)?.[1])
    if (!quality || variants.has(quality) || !lines[i+1]) continue
    const src=checkURL(new URL(lines[i+1],url),'rt')
    variants.set(quality,{url:src.href,kind:'hls',family:'rt',key:'rt-'+info.id+'-'+quality,
      source:'RUTUBE',title:info.title,duration:info.duration/1000,quality})
  }
  return [...variants.values()].sort((a,b)=>b.quality-a.quality)
}

export async function rtFiles(id) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw Error('Неизвестное видео')
  const r=await json(rt+'play/options/'+id+'/?format=json','rt')
  const url=r.video_balancer?.m3u8
  if(!url) throw Error('Нет открытого HLS')
  return rtVariants(await html(url,'rt'),url,{...r,id})
}

export const moreProviders = {
  Anime365:catalog365, AnimeGO:async q=>parseAnimeGo(await html(go+'/search/all?q='+encodeURIComponent(q),'go')),
  RUTUBE:rutube
}
