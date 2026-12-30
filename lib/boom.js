import {routedFetch} from './network.js'
import {open} from 'node:fs/promises'
import {checkURL,bytes,request,limit} from './net.js'

const unescape=s=>s.replaceAll('&quot;','"').replaceAll('&amp;','&')
const normalize=s=>s.toLowerCase().replace(/[^a-zа-яё0-9]/gi,'')
async function load(url, family, options={}) {
  const r=await routedFetch(checkURL(url,family),{redirect:'error',signal:AbortSignal.timeout(20000),...options},true)
  if (!r.ok) throw Error('HTTP '+r.status+' · '+family)
  return (await bytes(r,3*1024**2)).toString()
}

export async function players(id) {
  if(!/^\/anime\/[a-z\d-]+-\d+$/.test(id)) throw Error('Неверная карточка')
  const root='https://animego.me'+id
  const headers={'X-Requested-With':'XMLHttpRequest',Referer:root,Accept:'text/html'}
  const body=await load('https://animego.me/player/'+id.split('-').at(-1),'go',{headers})
  const html=JSON.parse(body).data.content
  const total=Number(html.match(/data-anime-player-episodes-total-value="(\d+)"/)?.[1])
  const available=[...html.matchAll(/data-episode-number="(\d+)"/g)].map(m=>Number(m[1]))
  return html.split('data-player="').slice(1).flatMap(row=>{
    const url=unescape(row.split('"')[0])
    const name=row.match(/data-translation-title="([^"]+)"/)?.[1]
    if(!name||!url.startsWith('//aniboom.one/embed/'))return []
    const link=checkURL('https:'+url,'boom')
    return [{address:link.href,root,name,total,available,series:id.split('-').at(-1)}]
  })
}

async function params(player,n) {
  const url=checkURL(player.address,'boom')
  url.searchParams.set('episode',String(n))
  const t=await load(url,'boom',{headers:{Referer:player.root}})
  const value=t.match(/data-parameters="([^"]+)"/)?.[1]
  if(!value) throw Error('Нет данных плеера')
  const p=JSON.parse(unescape(value))
  const picker=p.episodePicker
  if(+picker?.episode!==n || normalize(picker.translationTitle)!==normalize(player.name)) throw Error('Серия или озвучка не совпадает')
  return {...p,address:url.href}
}

export function numbers(player){
  const values=[...new Set(player.available)].filter(n=>Number.isSafeInteger(n)&&n>0).sort((a,b)=>a-b)
  if(!values.length || values.length>500)throw Error('Нет доступных серий')
  return values
}

export function master(text,url) {
  const lines=text.split(/\r?\n/)
  const variants=[]
  for(let i=0;i<lines.length;i++) {
    const row=lines[i]
    if(!row.startsWith('#EXT-X-STREAM-INF:'))continue
    const resolution=Number(row.match(/RESOLUTION=\d+x(\d+)/)?.[1])
    const group=row.match(/AUDIO="(.*?)"/)?.[1]
    const audio=lines.find(s=>s.startsWith('#EXT-X-MEDIA:TYPE=AUDIO')&&s.includes('GROUP-ID="'+group+'"'))
    const uri=audio?.match(/URI="([^"]+)"/)?.[1]
    if(!uri||!resolution||!lines[i+1])continue
    variants.push({resolution,video:checkURL(new URL(lines[i+1],url),'boomcdn').href,audio:checkURL(new URL(uri,url),'boomcdn').href})
  }
  return variants.sort((a,b)=>b.resolution-a.resolution)
}

export async function streams(player,n) {
  const p=await params(player,n)
  const body=await load(p.sourceEndpoint,'boom',{method:'POST',headers:{Referer:p.address,'X-Requested-With':'XMLHttpRequest'}})
  const link=JSON.parse(body).hls?.src
  if(!link) throw Error('Нет открытого HLS')
  const variants=master(await load(link,'boomcdn'),link)
  return {variants,duration:Number(p.duration),id:p.id,voice:p.episodePicker.translationTitle}
}

export function fragments(text,base) {
  if(!text.startsWith('#EXTM3U')||!text.includes('#EXT-X-ENDLIST')||/#EXT-X-(?:KEY|SESSION-KEY|GAP|BYTERANGE)/.test(text)) throw Error('Нет открытого конечного плейлиста')
  const map=text.match(/#EXT-X-MAP:URI="([^"]+)"/g)
  if(map?.length!==1)throw Error('Нужен один начальный сегмент')
  const init=map[0].split('"')[1]
  const parts=text.split(/\r?\n/).filter(s=>s&&!s.startsWith('#'))
  const seconds=[...text.matchAll(/#EXTINF:([\d.]+),/g)].map(m=>Number(m[1]))
  if(parts.length!==seconds.length||parts.length<1||parts.length>3500||seconds.some(x=>!(x>0&&x<120)))throw Error('Неполный плейлист')
  return {duration:seconds.reduce((a,b)=>a+b,0),urls:[init,...parts].map(s=>{
    if(!/^[a-z0-9_.-]+\.m4s$/i.test(s))throw Error('Неожиданный формат сегмента')
    return checkURL(new URL(s,base),'boomcdn')
  })}
}

export async function fetchPair(stream,folder,progress,signal,checkInput=()=>{}) {
  const [video,audio]=await Promise.all([stream.video,stream.audio].map(async path=>fragments(await load(path,'boomcdn'),path)))
  if(Math.abs(video.duration-audio.duration)>1 || Math.abs(video.duration-stream.duration)>3) throw Error('Длительность потоков не совпала')
  const total=video.urls.length+audio.urls.length
  let size=0,count=0
  async function get(url,init) {
    for(let n=0;;n++) {
      try {
        signal?.throwIfAborted()
        const data=await bytes(await request(url,'boomcdn',signal,60000),16*1024**2)
        const box=data.toString('ascii',4,8)
        if(init ? box!=='ftyp' : !['styp','moof','sidx'].includes(box)) throw Error('Неизвестный заголовок fMP4: '+box)
        size+=data.length
        if(size>limit)throw Error('Превышен 1 ГиБ')
        return data
      }catch(e){
        if(n===3||size>limit||signal?.aborted)throw e
        await new Promise(resolve=>setTimeout(resolve,300*(n+1)))
      }
    }
  }
  for(const [name,track] of [['sound',audio],['picture',video]]) {
    const file=await open(folder+'/'+name+'.part','wx',0o600)
    try{
      for(let i=0;i<track.urls.length;i+=8){
        const batch=await Promise.all(track.urls.slice(i,i+8).map((url,j)=>get(url,i+j===0)))
        checkInput(size)
        for(const data of batch) await file.writeFile(data)
        count+=batch.length
        progress(size,count/total)
      }
    }finally{await file.close()}
  }
  return video.duration
}
