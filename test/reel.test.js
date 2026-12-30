import {transport} from "../lib/agents.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { relevant, matchEpisode, candidate, search } from '../lib/search.js'
import { checkURL, bytes, limit } from '../lib/net.js'
import { playlist, checkTS, joinCounters, download } from '../lib/download.js'

test('Совпадение всех слов, дефисы и ё', () => {
  assert(relevant(['Она и её кот: Всё меняется'],['Она и ее кот']))
  assert(relevant(['Ван-Пис'],['ван пис']))
  assert(!relevant(['Вторая атака'],['Атака титанов']))
  assert(!relevant(['Наруто'],['рут']))
})
test('Связь с эпизодом учитывает год и неоднозначность',()=>{
  const item = {title:'Sherlock Holmes – The Case of Lady Beryl',year:1954}
  const e = {name:'The Case of Lady Beryl',year:1954}
  assert.equal(matchEpisode(item,[e]),e)
  assert.equal(matchEpisode(item,[e,e]),null)
  assert.equal(matchEpisode(item,[{...e,year:2013}]),null)
})
test('Проверка хоста, схемы и порта при переходах',()=>{
  for (const x of ['http://archive.org/','https://archive.org.evil.test/','file:///etc/hosts',
    'https://user@archive.org/','https://archive.org:444/','https://127.0.0.1/','https://badarchive.org/']) {
    assert.throws(()=>checkURL(x,'archive'))
  }
  assert.equal(checkURL('https://dn1.ca.archive.org/a','archive').pathname,'/a')
})
test('Некорректные записи архива',()=>{
  const metadata={name:'1.mp4',size:50000,sha1:'a'.repeat(40),format:'h.264'}
  assert(candidate('id','test',metadata))
  for (const fields of [{size:limit+1},{name:'../1.mp4'},{name:'a.mp4.app'},{sha1:'bad'},{private:true}]) {
    assert.equal(candidate('id','test',{...metadata,...fields}),null)
  }
})
test('Только конечные открытые TS-плейлисты',()=>{
  const base='https://cache.libria.fun/videos/1.m3u8'
  const src='#EXTM3U\n#EXTINF:5.5,\npart.ts\n#EXT-X-ENDLIST'
  assert.equal(playlist(src,base).duration,5.5)
  for(const s of [src.replace('#EXT-X-ENDLIST',''),src.replace('part.ts','file:///tmp/x.ts'),
    src.replace('part.ts','https://localhost/a.ts'),src.replace('#EXTINF','#EXT-X-KEY:METHOD=AES-128\n#EXTINF'),
    src.replace('part.ts','part.exe'),src.replace('5.5','NaN')]) assert.throws(()=>playlist(s,base))
})
test('TS со сбросом счётчика на границе и пропуском внутри',()=>{
  const packet = n => {const b=Buffer.alloc(188); b[0]=71; b[3]=16+n;return b}
  const previous = new Map()
  joinCounters(packet(15),previous)
  const part = Buffer.concat([packet(2),packet(5)])
  checkTS(part)
  joinCounters(part,previous)
  assert.equal(part[3],16)
  assert.equal(part[191],19)
  assert.throws(()=>checkTS(Buffer.alloc(188)))
  assert.throws(()=>checkTS(part.subarray(2)))
})
test('Ограничение тела ответа',async()=>{
  await assert.rejects(bytes(new Response('abcd'),3))
})
test('Архив не выдаёт повреждённый или подменённый файл',async t=>{
  const dir=await mkdtemp(tmpdir()+'/reel-')
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const body=Buffer.alloc(1500)
  body.write('ftyp',4)
  const f={kind:'mp4',size:1500,url:'https://archive.org/download/id/sample.mp4',
    sha1:createHash('sha1').update(body).digest('hex')}
  t.mock.method(transport,'fetch',async()=>new Response(body,{status:206,headers:{
    'content-range':'bytes 0-1499/1500','content-type':'video/mp4'
  }}))
  await download(f,dir+'/good',()=>{})
  assert.deepEqual(await readFile(dir+'/good'),body)
  body[12]=1
  await assert.rejects(download(f,dir+'/wrong',()=>{}),/SHA-1/)
  body.write('html',4)
  await assert.rejects(download(f,dir+'/html',()=>{}),/MP4/)
})
test('Отказ каталога не скрывает остальные результаты',async t=>{
  t.mock.method(transport,'fetch',async url=>{
    if (url.hostname==='api.tvmaze.com') return Response.json([{show:{id:169,name:'Breaking Bad'}}])
    if (url.hostname==='anilibria.top') return new Response('',{status:503})
    assert.match(url.searchParams.get('q'),/breaking bad/)
    return Response.json({response:{docs:[{identifier:'test',title:'Breaking Bad 01'}]}})
  })
  const r=await search('Во все тяжкие')
  assert.equal(r.series[0].id,169)
  assert.equal(r.items.length,1)
  assert.match(r.warnings[0],/503/)
})
test('Внешний идентификатор не определяет путь на диске',async()=>{
  const { enqueue } = await import('../lib/library.js')
  assert.throws(()=>enqueue({key:'anime-123-../../other-720'}))
})
import {episodeCode,exactEpisode,parseAnimeGo,rtVariants} from '../lib/providers.js'

test('Отличаем пилот от коротких фрагментов, другого сериала и шестой серии',()=>{
  assert.deepEqual(episodeCode('Banshee S01E01'),[1,1])
  assert(exactEpisode('Повелитель - сезон 2 серия 1 / Overlord','Повелитель',[2,1],1450))
  assert(!exactEpisode('Повелитель тьмы 2 сезон 1 серия','Повелитель',[2,1],1450))
  assert(!exactEpisode('Банши 1 сезон 1 серия','Банши',[1,1],94))
  assert(!exactEpisode('Банши 1 сезон 6 серия','Банши',[1,1],3202))
})
test('AnimeGO принимает только карточки аниме и убирает дубли',()=>{
  const card='<a title="Пример" href="/anime/example-99">'
  const result=parseAnimeGo(card+card+'<a title="Персонаж" href="/actor/1">')
  assert.equal(result.length,1)
  assert.equal(result[0].name,'Пример')
})
test('RUTUBE преобразует миллисекунды, объединяет зеркала, проверяет домен',()=>{
  const line='#EXT-X-STREAM-INF:RESOLUTION=1920x1080\nhttps://river-7.rtbcdn.ru/1.m3u8\n'
  const parse=text=>rtVariants(text,'https://bl.rutube.ru/test.m3u8',{duration:1451000})
  assert.equal(parse(line+line).length,1)
  assert.equal(parse(line)[0].duration,1451)
  assert.throws(()=>parse(line.replace('river-7.rtbcdn.ru','127.0.0.1')))
})
import {master,fragments,numbers} from '../lib/boom.js'

const base='https://ella.ya-ligh123.site/example/master.m3u8'
const index='#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="dub",URI="sound.m3u8"\n#EXT-X-STREAM-INF:RESOLUTION=1920x1080,AUDIO="dub"\nfull.m3u8'
const video='#EXTM3U\n#EXT-X-MAP:URI="init.m4s"\n#EXTINF:4.50,\nchunk-1.m4s\n#EXTINF:3.80,\nchunk-2.m4s\n#EXT-X-ENDLIST'

test('Отдельное аудио соответствует выбранной группе видео',()=>{
  const [v]=master(index,base)
  assert.equal(v.resolution,1080)
  assert.equal(v.audio,new URL('sound.m3u8',base).href)
  assert.equal(v.video,new URL('full.m3u8',base).href)
  assert.deepEqual(master(index.replace('GROUP-ID="dub"','GROUP-ID="another"'),base),[])
  assert.throws(()=>master(index.replace('sound.m3u8','https://127.0.0.1/private'),base))
})
test('CMAF проверяет начальный сегмент, длительность и завершённость',()=>{
  const track=fragments(video,base)
  assert.equal(track.urls.length,3)
  assert.equal(track.duration,8.3)
  for(const s of ['#EXT-X-KEY:METHOD=AES-128\n','#EXT-X-GAP\n','#EXT-X-BYTERANGE:77\n']) {
    assert.throws(()=>fragments(video.replace('#EXTINF:',s+'#EXTINF:'),base))
  }
  for(const s of ['../foo.m4s','//example.org/init.m4s','init.exe'])assert.throws(()=>fragments(video.replace('init.m4s',s),base))
  assert.throws(()=>fragments(video.replace('#EXT-X-ENDLIST',''),base))
})
test('Серия выбирается по реальному номеру, без дубликатов',()=>{
  assert.deepEqual(numbers({available:[3,0,1,7,3,2,NaN]}),[1,2,3,7])
})

import {streams} from '../lib/boom.js'

test('Другая студия или номер эпизода останавливают загрузку до обращения за видео',async t=>{
  const player={address:'https://aniboom.one/embed/test',root:'https://animego.me/anime/test-123',name:'Студия А'}
  let calls=0
  t.mock.method(transport,'fetch',async () => {
    calls++
    const episodePicker=calls===1 ? {episode:4,translationTitle:'Студия А'} : {episode:3,translationTitle:'Студия Б'}
    return new Response('<div data-parameters="'+JSON.stringify({episodePicker}).replaceAll('"','&quot;')+'">')
  })
  for(let i=0;i<2;i++) await assert.rejects(streams(player,3),/Серия или озвучка/)
  assert.equal(calls,2)
})

test('Каталог на диске получает новые эпизоды только при полном совпадении файла и карточки',async()=>{
  const {mkdir,writeFile}=await import('node:fs/promises')
  const dir=await mkdtemp(tmpdir()+'/reel-test-')
  const previous=process.cwd()
  try {
    process.chdir(dir)
    const {init,syncLibrary,jobs,library,storage}=await import('../lib/library.js?disk')
    await mkdir(library,{recursive:true})
    const row={key:'boom-123-test-03-1080',size:4,status:'ready'}
    await writeFile(library+'/'+row.key+'.json',JSON.stringify(row))
    await writeFile(library+'/wrong.json',JSON.stringify({...row,key:'other'}))
    await init()
    assert.equal(jobs.size,0)
    await writeFile(library+'/'+row.key+'.mp4','123')
    await syncLibrary()
    assert.equal(jobs.size,0)
    await writeFile(library+'/'+row.key+'.mp4','1234')
    await syncLibrary()
    assert.deepEqual([...jobs.values()],[row])
    storage.db.close()
  } finally {
    process.chdir(previous)
    await rm(dir,{recursive:true,force:true})
  }
})
