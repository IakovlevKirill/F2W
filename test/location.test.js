import {test} from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {realpath,mkdtemp,readFile,writeFile,mkdir,rm,readdir,symlink} from 'node:fs/promises'
import {Storage} from '../lib/storage.js'
import {initMedia,mediaRoot,moveMedia,purge} from '../lib/location.js'

async function fixture(t) {
  const temp=await mkdtemp(join(tmpdir(),'f2w-port-'))
  const root=join(temp,'.data'),dest=join(temp,'Диск с пробелами')
  await mkdir(dest)
  const store=new Storage(root)
  await store.open()
  await initMedia(root)
  t.after(async()=>{if(store.db.isOpen)store.db.close();await rm(temp,{recursive:true,force:true})})
  const row={key:'local-001',size:4,title:'Пример',status:'ready'}
  const file=join(root,'library','local-001.mp4')
  await writeFile(file,'test')
  await writeFile(join(root,'library','local-001.json'),JSON.stringify(row))
  return {temp,root,dest,file,store}
}
test('Перенос сохраняет лимит, видео и исходники, настройка переживает перезапуск',async t=>{
  const {store,root,dest,file}=await fixture(t)
  store.change(41)
  const before=await store.snapshot()
  await writeFile(join(dest,'original.mp4'),'original')
  await moveMedia(store,dest)
  const after=await store.snapshot()
  assert.equal(after.limit,41e9)
  assert.equal(after.library,before.library)
  assert.equal(await initMedia(root),join(await realpath(dest),'F2W Media'))
  assert.equal(await readFile(join(after.path,'local-001.mp4'),'utf8'),'test')
  await assert.rejects(readFile(file),{code:'ENOENT'})
  assert.equal(await readFile(join(dest,'original.mp4'),'utf8'),'original')
})
test('Существующая папка, вложенный путь и активная обработка блокируют перенос',async t=>{
  const {store,root,dest,file}=await fixture(t)
  await mkdir(join(dest,'F2W Media'))
  await assert.rejects(moveMedia(store,dest),/уже существует/)
  await assert.rejects(moveMedia(store,root))
  const unlock=store.lock()
  await assert.rejects(moveMedia(store,dest),/обработки/)
  unlock()
  assert.equal(await readFile(file,'utf8'),'test')
  assert.equal(await mediaRoot(root),root)
})
test('Полная очистка после переноса сохраняет посторонние файлы и папку пользователя',async t=>{
  const {store,root,dest}=await fixture(t)
  await moveMedia(store,dest)
  const custom=await mediaRoot(root)
  await writeFile(join(custom,'library','keep.mp4'),'untouched')
  await writeFile(join(dest,'original.mp4'),'original')
  await mkdir(join(root,'art'))
  await writeFile(join(root,'art','a'.repeat(64)),'poster')
  store.db.close()
  await purge(root)
  assert.deepEqual(await readdir(join(custom,'library')),['keep.mp4'])
  assert.deepEqual(await readdir(root).catch(()=>[]),[])
  assert.equal(await readFile(join(dest,'original.mp4'),'utf8'),'original')
})
test('Отказ от очистки при несоответствии метки внешней папки или подмене ссылкой',async t=>{
  const {store,root,dest}=await fixture(t)
  await moveMedia(store,dest)
  store.db.close()
  const custom=await mediaRoot(root)
  await writeFile(join(custom,'.f2w-media'),'changed')
  await assert.rejects(purge(root))
  assert.equal(await readFile(join(custom,'library','local-001.mp4'),'utf8'),'test')
  await symlink(custom,join(dest,'alias'),'junction')
  await assert.rejects(purge(join(dest,'alias')))
})
test('На чистой установке удаляются только данные приложения',async t=>{
  const {store,root,temp}=await fixture(t)
  store.db.close()
  await purge(root)
  assert.deepEqual(await readdir(temp),['Диск с пробелами'])
})
