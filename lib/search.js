import { json, checkURL, limit } from './net.js'

const api = 'https://anilibria.top/api/v1/'
const tv = 'https://api.tvmaze.com/'
const archive = 'https://archive.org/'
const norm = s => String(s ?? '').toLowerCase().replaceAll('ё','е').match(/[\p{L}\p{N}]+/gu)?.join(' ') || ''
const contains = (text, words) => words && (' ' + norm(text) + ' ').includes(' ' + norm(words) + ' ')

export function relevant(names, queries) {
  return queries.some(q => names.some(name => contains(name, q)))
}

async function anime(q) {
  const releases = await json(api + 'app/search/releases?query=' + encodeURIComponent(q), 'api')
  return releases.filter(r => relevant(Object.values(r.name), [q])).map(r => ({
    id: r.id, name: r.name.main, year: r.year, count: r.episodes_total, poster:r.poster?.src ? "https://anilibria.top"+r.poster.src : null
  }))
}

export async function episodes(id) {
  if (!Number.isSafeInteger(id) || id < 1) throw Error('Неверный номер релиза')
  const r = await json(api + 'anime/releases/' + id, 'api')
  if (r.id !== id || !Array.isArray(r.episodes)) throw Error('Нет списка серий')
  return r.episodes.filter(e => Number.isFinite(e.ordinal) && e.ordinal >= 0).map(e => ({
    number: e.ordinal, name: e.name, variants: [480,720,1080].flatMap(quality => {
      const url = e['hls_' + quality]
      if (!url) return []
      return [{ kind:'hls', title:r.name.main + ' · Серия ' + e.ordinal, quality, duration:e.duration,
        url:checkURL(url, 'anime').href, source:'AniLibria', key:'anime-' + id + '-' + e.ordinal + '-' + quality }]
    })
  })).sort((a,b) => a.number - b.number)
}

async function shows(q) {
  const items = await json(tv + 'search/shows?q=' + encodeURIComponent(q), 'tv')
  return items.slice(0,6).map(({show:s}) => ({ id:s.id, name:s.name, poster:s.image?.medium, year:s.premiered?.slice(0,4) }))
}

export async function guide(id) {
  if (!Number.isSafeInteger(id) || id < 1) throw Error('Неверный номер сериала')
  return (await json(tv + 'shows/' + id + '/episodes', 'tv')).map(e =>
    ({ season:e.season, number:e.number, name:e.name, year:e.airdate?.slice(0,4) }))
}

export function matchEpisode(item, list) {
  const matches = list.filter(e => norm(e.name).length >= 5 && contains(item.title, e.name)
    && (!item.year || !e.year || Math.abs(item.year - e.year) <= 1))
  return matches.length === 1 ? matches[0] : null
}

async function lookup(terms) {
  const titles = terms.map(s => '"' + norm(s) + '"').join(' OR ')
  const q = 'mediatype:movies AND title:(' + titles + ') AND (format:"h.264" OR format:"h.264 IA" OR format:"MPEG4")'
  const params = new URLSearchParams({ q, 'fl[]':'identifier,title,year', 'sort[]':'downloads desc', rows:60, output:'json' })
  const {response} = await json(archive + 'advancedsearch.php?' + params, 'archive')
  return response.docs.filter(x => /^[a-z0-9_][a-z0-9._-]{0,150}$/i.test(x.identifier) &&
    relevant([x.title], terms)).map(x => ({ id:x.identifier, title:String(x.title), year:x.year }))
}

export function candidate(id, title, f) {
  if (!/^[\da-f]{40}$/i.test(f.sha1) || !/\.mp4$/i.test(f.name) || f.private ||
      !Number.isSafeInteger(+f.size) || +f.size < 1024 || +f.size > limit ||
      !['h.264','h.264 IA','MPEG4','512Kb MPEG4'].includes(f.format)) return null
  const parts = f.name.split('/')
  if (parts.some(p => !p || p === '.' || p === '..' || /[\\\x00-\x1f]/.test(p))) return null
  return { kind:'mp4', title, filename:f.name, source:'Internet Archive', quality:+f.height || null,
    size:+f.size, sha1:f.sha1.toLowerCase(), key:'ia-' + f.sha1.toLowerCase(),
    url:archive + 'download/' + id + '/' + parts.map(encodeURIComponent).join('/') }
}

export async function files(id) {
  if (!/^[a-z0-9_][a-z0-9._-]{0,150}$/i.test(id)) throw Error('Неверный идентификатор')
  const x = await json(archive + 'metadata/' + id, 'archive')
  if (x.metadata?.identifier !== id || x.metadata?.mediatype !== 'movies') throw Error('Нет видео')
  return x.files.map(f => candidate(id, String(x.metadata.title), f)).filter(Boolean)
    .sort((a,b) => a.filename.localeCompare(b.filename, 'ru', { numeric:true })).slice(0,500)
}

export async function search(q,original,input) {
  q = q.trim()
  if (!norm(q) || q.length > 100) throw Error('Введите название до 100 символов')
  const warnings = []
  const safe = (name, p) => p.catch(e => { warnings.push(name + ' · ' + e.message); return [] })
  const [primary, alternate, releases] = await Promise.all([
    safe('TVmaze', shows(input||q)),
    original && norm(original)!==norm(input||q) ? safe('TVmaze',shows(original)) : [],
    safe('AniLibria', anime(q))
  ])
  const exact=primary.filter(s=>norm(s.name)===norm(input||q))
  const series=exact.length?exact:[...new Map([...alternate,...primary].map(s=>[s.id,s])).values()]
  const alias = original || series[0]?.name
  const terms = [q]
  if (alias && norm(alias) !== norm(q) && /[а-яё]/i.test(q) && /[a-z]/i.test(alias)) terms.push(alias)
  const [items, extra] = await Promise.all([safe('Internet Archive', lookup(terms)),
    terms[1] && !releases.length ? safe('AniLibria', anime(alias)) : []])
  return { series, releases:[...releases, ...extra], items, terms, warnings }
}
