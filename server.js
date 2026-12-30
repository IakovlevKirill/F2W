import http from 'node:http'
import { createReadStream } from 'node:fs'
import { readFile,stat } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { randomUUID } from 'node:crypto'
import { search, episodes, files, guide, matchEpisode } from './lib/search.js'
import { init, jobs, enqueue, cancel, library } from './lib/library.js'

const port = Number(process.env.PORT || 4187)
const host = '127.0.0.1:' + port
const origin = 'http://' + host
const tokens = new Map()
const results = new Map()
const assets = new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']]])
function offer(f) {
  const token = randomUUID()
  if (tokens.size >= 12000) tokens.delete(tokens.keys().next().value)
  tokens.set(token,f)
  const {key,title,quality,size,filename} = f
  return {token,key,title,quality,size,filename}
}

async function media(req,res,key) {
  if (!/^[\w.-]+$/.test(key) || jobs.get(key)?.status !== 'ready') throw Error('Видео недоступно')
  const path = library + '/' + key + '.mp4'
  const {size} = await stat(path)
  const range = req.headers.range
  const m = range?.match(/^bytes=(\d+)-(\d*)$/)
  const start = Number(m?.[1] || 0)
  const end = Math.min(Number(m?.[2] || size-1),size-1)
  if (range && (!m || start>end)) {
    res.writeHead(416,{'Content-Range':'bytes */'+size}).end()
    return
  }
  if (range) res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`)
  res.writeHead(range?206:200,{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1})
  if (req.method === 'HEAD') return res.end()
  await pipeline(createReadStream(path,{start,end}),res)
}

await init()
http.createServer(async(req,res) => {
  const send = (data,status=200) => {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify(data))
  }
  try {
    res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin) ||
        req.headers['sec-fetch-site'] === 'cross-site') return send({},403)
    const {pathname,searchParams:p} = new URL(req.url,origin)
    const id = p.get('id')
    if (req.method === 'POST' && req.headers['x-reel'] === '1') {
      if (pathname === '/download') {
        const f = tokens.get(id)
        if (!f) throw Error('Вариант устарел. Повторите поиск')
        enqueue(f)
        return send({ok:true})
      }
      if (pathname === '/cancel') { cancel(id); return send({ok:true}) }
    }
    if (!['GET','HEAD'].includes(req.method)) return send({},405)
    if (assets.has(pathname)) {
      const [file,mime] = assets.get(pathname)
      res.setHeader('Content-Type',mime+'; charset=utf-8')
      return res.end(await readFile('public/'+file))
    }
    if (pathname === '/jobs') return send([...jobs.values()].reverse())
    if (pathname === '/media') return await media(req,res,id)
    if (pathname === '/search') {
      const result = await search(p.get('q') || '')
      result.sid = randomUUID()
      if (results.size >= 24) results.delete(results.keys().next().value)
      results.set(result.sid,result.items)
      return send(result)
    }
    if (pathname === '/episodes') {
      const rows = await episodes(Number(id))
      return send(rows.map(e=>({...e,variants:e.variants.map(offer)})))
    }
    if (pathname === '/guide') {
      const list = await guide(Number(id))
      const matched = new Map()
      for (const item of results.get(p.get('sid')) || []) {
        const e = matchEpisode(item,list)
        if (e && !matched.has(e)) matched.set(e,item)
      }
      return send(list.map(e=>({...e,item:matched.get(e)})))
    }
    if (pathname === '/files') return send((await files(id)).map(offer))
    send({},404)
  } catch(e) {
    if (!res.headersSent) send({error:e.message},400)
  }
}).listen(port,'127.0.0.1',()=>console.log('Reel Scout · ' + origin))
