import {routedFetch} from './network.js'
import {bytes} from './net.js'

export const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replaceAll('ё','е')
  .replace(/[^\p{L}\d]+/gu,' ').trim()
const roman=['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']
const known=[
  ['Повелитель','Overlord','Оверлорд','不死者之王','骨王'],
  ['Во все тяжкие','Breaking Bad','绝命毒师','絕命毒師'],
  ['Банши','Banshee','黑吃黑'],
  ['Провожающая в последний путь Фрирен','Frieren','Фрирен','Sousou no Frieren','葬送的芙莉莲','葬送的芙莉蓮','Frieren: Beyond Journey’s End'],
  ['Настоящий детектив','True Detective','真探'],
  ['Игра престолов','Game of Thrones','权力的游戏','Le Trône de fer'],
  ['Ван Пис','One Piece','海贼王','航海王'],
  ['Семья шпиона','Spy x Family','间谍过家家'],
  ['Одни из нас','The Last of Us','最后生还者'],
  ['Чёрное зеркало','Black Mirror','黑镜']
]

export function splitTitle(name, loose=false) {
  const title=name.trim().replace(/\s+·\s+Серия\s+\d+$/iu,'')
  const m=title.match(/^(.*?)\s*(?:第\s*(\d{1,2})\s*季|\s+(?:сезон|season|saison|staffel|s)\s*(\d{1,2})|\s+(\d{1,2})[. \-]+(?:сезон|season|saison|staffel))$/iu)
  if(m && m[1].trim())return {name:m[1].trim(),season:Number(m[2]||m[3]||m[4])}
  const marker=title.match(/^(.+?)\s+(\d{1,2}|[IVX]+)$/i)
  if(marker && loose) {
    const n=Number(marker[2])||roman.indexOf(marker[2].toUpperCase())
    if(n>0 && n<=50)return {name:marker[1],season:n}
  }
  return {name:title}
}
async function wiki(params,signal) {
  const url=new URL('https://www.wikidata.org/w/api.php')
  url.search=new URLSearchParams({format:'json',...params})
  const result=await routedFetch(url,{headers:{'User-Agent':'F2W/0.6 (https://github.com/IakovlevKirill/F2W)'},redirect:'error',signal},false,1400)
  if(!result.ok)throw Error('Wikidata')
  return JSON.parse((await bytes(result,1024**2)).toString())
}
const cache=new Map()
export async function resolveName(input,lang='ru') {
  if(!input.trim() || !norm(input) || input.length>100)throw Error('Введите название до 100 символов')
  const spec=splitTitle(input,true)
  const base=spec.name
  const match=known.find(a=>a.some(x=>norm(x)===norm(base)))
  if(match)return {...spec,ru:match[0],en:match[1],aliases:match}
  const language=/\p{Script=Han}/u.test(base)?'zh':/[а-яё]/i.test(base)?'ru':
    /^(le|la|les|une|des|l’)\s|[çàèéœ]/i.test(base)?'fr':/^(der|die|das|ein|eine)\s|[äöüß]/i.test(base)?'de':
    ['fr','de','en'].includes(lang)?lang:'en'
  const key=language+norm(base)
  if(cache.has(key))return {...spec,...cache.get(key)}
  try {
    const signal=AbortSignal.timeout(3600)
    const {search}=await wiki({action:'wbsearchentities',language,uselang:'en',search:base,limit:8},signal)
    const hit=search.find(x=>/^Q\d+$/.test(x.id) && /series|film\b|anime|sitcom|television show|cartoon|drama|manga/i.test(x.description)
      && [x.label,x.match?.text,...(x.aliases||[])].some(a=>norm(a)===norm(base)))
    if(hit){
      const {entities}=await wiki({action:'wbgetentities',ids:hit.id,props:'labels',languages:'ru|en|de|fr|zh|zh-hans'},signal)
      const labels=entities[hit.id].labels
      const en=labels.en?.value||hit.label
      const translated=Object.fromEntries(Object.entries(labels).map(([k,v])=>[k,v.value]))
      translated.zh=translated['zh-hans']||translated.zh
      const result={labels:{...translated,en},ru:labels.ru?.value,en,aliases:[...new Set([base,en,...Object.values(labels).map(l=>l.value)].filter(Boolean))]}
      if(cache.size>=200)cache.clear()
      cache.set(key,result)
      return {...spec,...result}
    }
  } catch { /* The original query remains usable offline or during an outage. */ }
  return {...spec,aliases:[base]}
}
