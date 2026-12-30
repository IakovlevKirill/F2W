import {transport} from "../lib/agents.js"
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolveName,splitTitle} from '../lib/names.js'
import {groupTitles,listSeasons,createCatalog,plan} from '../lib/catalog.js'
import {trySources} from '../lib/library.js'

const spec=await resolveName('Overlord Staffel 4')
const fixtures=[
  {name:'Overlord',action:'guide',year:2015,id:'100'},
  {name:'Повелитель',action:'episodes',year:2015,id:'774'},
  {name:'Повелитель 2 сезон',action:'Anime365',year:2018,count:13},
  {name:'Повелитель III · Серия 01',action:'play',number:1,season:3,key:'boom-542-studioband-01-1080'},
  {name:'Повелитель IV',action:'episodes',year:2022,id:'9209',count:13},
  {name:'Повелитель 4',action:'AnimeGO',id:'/anime/demo-11'},
  {name:'Повелитель: Спецвыпуск',action:'episodes',year:2019},
  {name:'Повелитель (фильм)',action:'Anime365',year:2024},
  {name:'Overlord',action:'files',year:2008}
]

test('Номер сезона распознаётся на пяти языках и римскими цифрами',async()=>{
  for(const q of ['Оверлорд 4','Overlord Season 4','Overlord saison 4','Overlord Staffel 4','不死者之王第4季','Повелитель IV']) {
    const s=await resolveName(q)
    assert.equal(s.ru,'Повелитель')
    assert.equal(s.season,4)
  }
  assert.equal(splitTitle('Blade Runner 2049',true).season,undefined)
})

test('Один тайтл с четырьмя сезонами не поглощает фильм и спецвыпуск',async()=>{
  const results=groupTitles(fixtures,spec)
  assert.equal(results.length,3)
  assert.equal(results[0].year,'2015')
  assert.equal(results[0].preferred,4)
  const seasons=await listSeasons(results[0])
  assert.deepEqual(seasons.map(s=>s.n),[1,2,3,4])
  assert.equal(seasons[3].rows.length,2)
  assert.equal(seasons[3].year,2022)
})

test('Подбор разделяет релизы по озвучке и качеству, берёт доступные номера и пропускает повторы',async()=>{
  const mock={
    episodes:async()=>[1,3].map(number=>({number,variants:[{kind:'hls',source:'AniLibria',key:'anime-123-'+number+'-720',quality:720}]})),
    players:async()=>['AniLibria','Субтитры','Другая студия'].map(name=>({series:'11',name,total:13,available:[1,2,3]})),
    streams:async()=>({variants:[{resolution:720},{resolution:1080}]})
  }
  const offered=[]
  const jobs=new Map([['anime-123-1-720',{key:'anime-123-1-720',status:'ready'}]])
  const catalog=createCatalog(jobs,f=>{offered.push(f);return {id:f.key,key:f.key,action:'download'}},mock)
  const first=catalog.titles(fixtures,spec)[0]
  const season=(await catalog.seasons(first.id))[3]
  const choices=await catalog.choices(season.id)
  assert.equal(choices.length,4)
  const selected=choices.find(o=>o.name==='AniLibria'&&o.quality===720)
  assert.equal(selected.count,13)
  assert.deepEqual(selected.variants.map(e=>e.action),['play','download','download'])
  const third=offered.find(f=>f.key==='anime-123-3-720')
  assert.equal(third.alternatives.length,1)
  assert.equal(third.alternatives[0].number,3)
  assert.equal(third.alternatives[0].quality,720)
  assert.equal(third.alternatives[0].player.name,'AniLibria')
  await assert.rejects(catalog.choices(first.id))
})
test('Сбой одного каталога не скрывает остальные озвучки',async()=>{
  const catalog=createCatalog(new Map(),f=>({id:f.key}),{
    players:async()=>{throw Error('offline')},
    episodes:async()=>[{number:1,variants:[{quality:720,key:'anime-123-1-720',source:'AniLibria'}]}]
  })
  const title=catalog.titles(fixtures,spec)[0]
  const seasons=await catalog.seasons(title.id)
  const choices=await catalog.choices(seasons[3].id)
  assert.equal(choices[0].studio,'AniLibria')
  assert.equal(choices[0].variants.length,1)
})

test('После обрыва резерв сохраняет номер, студию и качество',async()=>{
  const file={number:1,quality:1080,studio:'A',source:'a'}
  file.alternatives=[{...file,number:2},{...file,quality:720},{...file,studio:'B'},{...file,source:'b'}]
  const seen=[]
  const result=await trySources(file,new AbortController().signal,async f=>{
    seen.push(f.source)
    if(f.source==='a')throw Error('offline')
    return 'ok'
  })
  assert.equal(result,'ok')
  assert.deepEqual(seen,['a','b'])
})

test('Антивирусная ошибка или отмена не запускают запасной источник',async()=>{
  for(const cancel of [true,false]){
    let count=0
    const controller=new AbortController()
    await assert.rejects(trySources({alternatives:[{}]},controller.signal,async()=>{
      count++
      if(cancel)controller.abort()
      throw Error('ClamAV')
    }))
    assert.equal(count,1)
  }
})

test('У разных студий нет общего варианта даже при одном разрешении',()=>{
  const options=plan({n:1,t:{id:'test',name:'Test'}},['A','B'].map(studio=>({
    source:studio,number:1,key:studio,studio,quality:1080
  })),new Map(),f=>({id:f.key}))
  assert.equal(options.length,2)
})
test('Wikidata связывает локализованное название с оригиналом из поиска',async t=>{
  t.mock.method(transport,'fetch',async url=>url.searchParams.get('action')==='wbsearchentities'
    ?Response.json({search:[{id:'Q111',description:'comedy television series',label:'Sample Show',match:{text:'Le feuilleton'}}]})
    :Response.json({entities:{Q111:{labels:{ru:{value:'Сериал'},fr:{value:'Le feuilleton'}}}}}))
  const result=await resolveName('Le feuilleton','fr')
  assert.equal(result.en,'Sample Show')
  assert.equal(result.ru,'Сериал')
  assert.ok(result.aliases.includes('Sample Show'))
})
test('Поиск работает при отказе словаря',async t=>{
  t.mock.method(transport,'fetch',async()=>{throw Error('offline')})
  const result=await resolveName('Незнакомый тайтл')
  assert.deepEqual(result.aliases,['Незнакомый тайтл'])
})
