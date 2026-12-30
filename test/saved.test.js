import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, mkdir, writeFile, rm, symlink, readFile, readdir, rename} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Storage} from '../lib/storage.js'
import {scanSaved,removeSaved,classify} from '../lib/saved.js'

async function setup(t) {
  const root=await mkdtemp(join(tmpdir(),'f2w-removal-'))
  const dir=join(root,'library')
  const store=new Storage(root)
  await store.open()
  await mkdir(dir)
  t.after(async()=>{store.db.close();await rm(root,{force:true,recursive:true})})
  const jobs=new Map(),index=new Map()
  const keys=['boom-100-studioband-01-1080','boom-100-studioband-02-1080','boom-542-studioband-01-1080','ok-1234-1-480']
  for(const [i,key] of keys.entries()) {
    const title=['Повелитель II','Повелитель II','Повелитель III','Банши'][i]
    const row={key,status:'ready',title:title+' · Серия '+(i===1?2:1),size:i+4,season:[2,2,3,1][i],number:i===1?2:1}
    await writeFile(join(dir,key+'.json'),JSON.stringify(row))
    await writeFile(join(dir,key+'.mp4'),Buffer.alloc(row.size))
  }
  const scan=()=>scanSaved(dir,jobs,index)
  scan()
  const selected=keys.map(key=>({key,revision:index.get(key).revision}))
  const remove=items=>removeSaved(dir,jobs,index,store,items)
  return {root,dir,store,keys,jobs,index,selected,scan,remove}
}

test('Старые и новые серии группируются независимо от номера сезона, озвучки и качества',async t=>{
  const {index,store}=await setup(t)
  const rows=[...index.values()]
  const third=classify({key:'anime-123-2-480',catalogTitle:'Повелитель',catalogId:'повелитель',season:3,
    title:'Повелитель · S03E02',number:2,studio:'Другая студия',quality:480})
  assert.equal(rows.filter(r=>r.group===third.group).length,3)
  assert.equal(rows.reduce((n,x)=>n+x.bytes,0),(await store.snapshot()).library)
  assert.deepEqual(classify({key:'anime-26-1.5-480',title:'Пример · Серия 1.5'}),
    {group:'series:пример',title:'Пример',episode:1.5,season:1})
  assert.equal(classify({key:'rt-123',catalogTitle:'Пример II',title:'Пример II',season:1,number:1}).season,undefined)
  const local=key=>classify({key,title:'Повелитель II · Серия 1'})
  assert.notEqual(local('local-1').group,local('local-2').group)
  assert.equal(local('local-1').season,undefined)
})

for(const [what,n] of [['серию',1],['сезон',2],['тайтл',3]]) {
  test('Удалить '+what+' вместе с карточками, сохранив соседние файлы',async t=>{
    const {dir,keys,store,jobs,index,scan,selected,remove}=await setup(t)
    const before=(await store.snapshot()).used
    const chosen=selected.slice(0,n)
    const amount=chosen.reduce((sum,x)=>sum+index.get(x.key).bytes,0)
    remove(chosen)
    scan()
    assert.equal((await store.snapshot()).used,before-amount)
    assert.deepEqual([...jobs.keys()].sort(),keys.slice(n).sort())
    assert.deepEqual((await readdir(dir)).sort(),keys.slice(n).flatMap(k=>[k+'.json',k+'.mp4']).sort())
    assert.throws(()=>remove(chosen))
  })
}
test('Проверяем всю выборку до удаления, включая замену файлом того же размера',async t=>{
  const {dir,keys,scan,selected,remove}=await setup(t)
  await writeFile(join(dir,'new'),Buffer.alloc(5))
  await rename(join(dir,'new'),join(dir,keys[1]+'.mp4'))
  assert.throws(()=>remove(selected),/изменилась/)
  scan()
  assert.throws(()=>remove(selected),/изменилась/)
  assert.equal((await readdir(dir)).length,8)
})
test('Игнорировать ссылки, отклонять поддельные ключи, дубли и незаконченные задания',async t=>{
  const {dir,root,keys,jobs,store,index,selected,scan,remove}=await setup(t)
  for(const bad of [null,[],[null],[selected[0],selected[0]],[{...selected[0],key:'../file'}]])assert.throws(()=>remove(bad))
  const unlock=store.lock()
  assert.throws(()=>remove(selected),/обработки/)
  unlock()
  const external=join(root,'original')
  await writeFile(external,'keep')
  const media=join(dir,keys[0]+'.mp4')
  await rm(media)
  if(process.platform==='win32')await symlink(root,media,'junction')
  else await symlink(external,media)
  assert.throws(()=>remove(selected))
  jobs.get(keys[1]).status='active'
  assert.throws(()=>remove([selected[1]]))
  scan()
  assert(!index.has(keys[0]))
  assert(!jobs.has(keys[0]))
  assert.equal(jobs.get(keys[1]).status,'active')
  assert.equal(await readFile(external,'utf8'),'keep')
})
