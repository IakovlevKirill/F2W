import {routedFetch,reportBrokenBody} from './network.js'
export const limit = 1024 ** 3

// Fixed API endpoints and their media CDNs. Never turn a search term into a URL.
export function checkURL(value, family) {
  const url = new URL(value)
  const domains = {
    boom:['aniboom.one'], boomcdn:['*.ya-ligh123.site','*.ya-low1.site'], archive:['archive.org','*.archive.org'], anime:['*.libria.fun','libria.fun'],
    api:['anilibria.top'], tv:['api.tvmaze.com'], rt:['rutube.ru','*.rutube.ru','*.rtbcdn.ru'],
    go:['animego.me'], a365:['smotret-anime.online']
  }
  const allowed = domains[family]?.some(d=>d.startsWith('*.') ? url.hostname.endsWith(d.slice(1)) : url.hostname===d)
  if (!allowed || url.protocol !== 'https:' || url.username || url.password || url.port) {
    throw Error('Редирект за пределы медиасервера или небезопасный URL')
  }
  return url
}

export async function request(value, family, signal, timeout = 18000, range) {
  let url = checkURL(value, family)
  const deadline = AbortSignal.timeout(timeout)
  for (let hop = 0; hop <= 5; hop++) {
    const r=await routedFetch(url,{headers:range ? {Range:range} : {},redirect:'manual',
      signal:signal ? AbortSignal.any([signal,deadline]) : deadline}).catch(e=>{
        signal?.throwIfAborted()
        throw Error('Нет ответа от '+url.hostname,{cause:e})
      })
    if (r.status === 200 || (range && r.status === 206)) return r
    await r.body?.cancel()
    if (![301, 302, 303, 307, 308].includes(r.status) || !r.headers.get('location')) {
      throw Error(url.hostname + ' · HTTP ' + r.status)
    }
    url = checkURL(new URL(r.headers.get('location'), url), family)
  }
  throw Error('Слишком много перенаправлений')
}

export async function bytes(response, max) {
  const chunks = []
  let size = 0
  try {for await (const chunk of response.body) {
    size += chunk.length
    if (size > max) throw Error('Превышен лимит размера')
    chunks.push(chunk)
  }
  } catch(e){reportBrokenBody(response,e);throw e}
  return Buffer.concat(chunks)
}

export async function json(url, family) {
  const body = await bytes(await request(url, family), 12 * 1024 ** 2)
  return JSON.parse(body.toString())
}
