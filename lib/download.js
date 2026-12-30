import { createHash } from 'node:crypto'
import { open } from 'node:fs/promises'
import { checkURL, request, bytes, limit } from './net.js'

export function playlist(text, base, family='anime') {
  const lines = text.trim().split(/\r?\n/).map(s => s.trim())
  if (lines[0] !== '#EXTM3U' || !lines.includes('#EXT-X-ENDLIST') ||
      lines.some(s => /^#EXT-X-(?:KEY|MAP|STREAM-INF|BYTERANGE|SESSION-KEY|GAP)/.test(s))) {
    throw Error('Нужен конечный незашифрованный HLS-плейлист с TS-сегментами')
  }
  const segments = []
  let pending = false, duration = 0
  for (const line of lines) {
    if (line.startsWith('#EXTINF:')) {
      const n = Number(line.slice(8).split(',')[0])
      if (pending || !(n > 0 && n <= 120)) throw Error('Некорректная длительность сегмента')
      duration += n
      pending = true
    } else if (line && !line.startsWith('#')) {
      if (!pending) throw Error('Некорректный плейлист')
      const url = checkURL(new URL(line, base), family)
      if (!url.pathname.endsWith('.ts')) throw Error('Ожидался TS-сегмент')
      segments.push(url)
      pending = false
    }
  }
  if (pending || !segments.length || segments.length > 7200) throw Error('Неполный или слишком большой плейлист')
  return { segments, duration }
}

export function checkTS(buffer) {
  if (!buffer.length || buffer.length % 188) throw Error('Обрыв TS-сегмента')
  for (let i=0; i<buffer.length; i+=188) {
    if (buffer[i] !== 0x47) throw Error('Некорректный MPEG-TS')
  }
}

// Some encoders restart the MPEG-TS continuity counters at each HLS boundary.
// Offset the first packet of each PID, preserving any gaps inside the segment.
export function joinCounters(data, previous) {
  const offset = new Map()
  for (let i=0; i<data.length; i+=188) {
    const pid = data.readUInt16BE(i+1) & 8191
    if (pid === 8191) continue
    const header = data[i+3]
    if (!offset.has(pid)) {
      const expected = previous.get(pid) + ((header >> 4) & 1)
      offset.set(pid, previous.has(pid) ? expected - (header & 15) : 0)
    }
    const cc = (header + offset.get(pid)) & 15
    data[i+3] = (header & 240) | cc
    previous.set(pid,cc)
  }
}

export async function download(file, input, progress, signal, checkInput=()=>{}) {
  const handle = await open(input,'wx',0o600)
  const sha1 = createHash('sha1')
  let size = 0
  async function append(data) {
    size += data.length
    if (size > limit || (file.size != null && size > file.size)) throw Error('Превышен размер файла')
    checkInput(size)
    sha1.update(data)
    await handle.writeFile(data)
  }
  try {
    if (file.kind === 'hls') {
      const r = await request(file.url,file.family||'anime',signal)
      const {segments,duration} = playlist((await bytes(r,1024**2)).toString(), r.url, file.family)
      if (file.duration && duration < file.duration * 0.9) throw Error('Плейлист короче заявленной серии')
      const counters = new Map()
      for (let i=0; i<segments.length; i+=4) {
        const batch = await Promise.all(segments.slice(i,i+4).map(async url => {
          for (let attempt=0; ; attempt++) {
            try {
              const part = await bytes(await request(url,file.family||'anime',signal,90000),32 * 1024**2)
              checkTS(part)
              return part
            } catch (e) {
              if (signal?.aborted || attempt >= 2) throw e
            }
          }
        }))
        for (const part of batch) {
          joinCounters(part,counters)
          await append(part)
        }
        progress(size,(i+batch.length)/segments.length)
      }
      return duration
    }
    const step = 4 * 1024**2
    let mirror = file.url
    async function block(start) {
      const end = Math.min(file.size,start+step)-1
      for (let attempt=0; ; attempt++) {
        try {
          const r = await request(mirror,'archive',signal,160000,'bytes=' + start + '-' + end)
          if (r.headers.get('content-range') !== 'bytes ' + start + '-' + end + '/' + file.size ||
              !/^(video\/mp4|application\/octet-stream)(;|$)/i.test(r.headers.get('content-type'))) {
            await r.body.cancel()
            throw Error('Ответ не соответствует запрошенному диапазону MP4')
          }
          mirror = r.url
          const data = await bytes(r,step)
          if (data.length !== end-start+1) throw Error('Обрыв при загрузке MP4')
          return data
        } catch (e) {
          if (signal?.aborted || attempt >= 2) throw e
          mirror = file.url
        }
      }
    }
    for (let start=0; start<file.size; start+=4*step) {
      const parts = await Promise.all([0,1,2,3].map(n=>start+n*step).filter(n=>n<file.size).map(block))
      if (start === 0 && parts[0].toString('ascii',4,8) !== 'ftyp') throw Error('Отсутствует заголовок MP4')
      for (const data of parts) {
        await append(data)
        progress(size,size/file.size)
      }
    }
    if (size !== file.size || sha1.digest('hex') !== file.sha1) throw Error('Размер или SHA-1 не совпадает с архивом')
    return null
  } finally { await handle.close() }
}
