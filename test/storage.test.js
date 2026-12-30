import {transport} from "../lib/agents.js"
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, mkdir, writeFile, rm, symlink, readFile, readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Storage,GB,budgetFor,quotaError} from '../lib/storage.js'
import {trySources} from '../lib/library.js'
import {fetchPair} from '../lib/boom.js'

async function open(t) {
  const root=await mkdtemp(join(tmpdir(),'f2w-storage-'))
  const store=new Storage(root)
  await store.open()
  t.after(async()=>{store.db.close();await rm(root,{force:true,recursive:true})})
  return store
}
test('30 ГБ по умолчанию, целые ГБ, настройка переживает перезапуск',async t=>{
  const store=await open(t)
  assert.equal(store.limit,30*GB)
  for(const n of [-1,0.5,NaN,'20',100001])assert.throws(()=>store.change(n))
  store.change(20)
  const other=new Storage(store.root)
  await other.open()
  assert.equal(other.limit,20*GB)
  other.change(0)
  assert.equal(store.limit,0)
  other.db.close()
})
test('Считаем служебные данные и вложенную временную папку без перехода по ссылке',async t=>{
  const store=await open(t)
  const data={'art':20,'db':30,'staging/job-2/encode':40,'library':50}
  for(const [name,n] of Object.entries(data)){
    const dir=join(store.root,name)
    await mkdir(dir,{recursive:true})
    await writeFile(join(dir,'file'),Buffer.alloc(n))
  }
  await symlink(join(store.root,'library'),join(store.root,'library','loop'),process.platform==='win32'?'junction':'dir')
  const s=await store.snapshot()
  assert.equal(s.used,140)
  assert.equal(s.library,50)
  assert.equal(s.temporary,40)
  assert.equal(s.service,50)
  assert(s.total>=s.free && s.total>0)
})
test('Во время обработки нельзя параллельно менять квоту или начинать вторую запись',async t=>{
  const store=await open(t)
  const other=new Storage(store.root)
  await other.open()
  const release=store.lock()
  assert.throws(()=>other.lock())
  assert.throws(()=>other.change(1))
  assert.throws(()=>store.change(2))
  release()
  other.change(5)
  assert.equal(store.limit,5*GB)
  other.db.close()
})
test('Превышение лимита блокирует запись, не меняет готовые файлы и не запускает резерв',async t=>{
  const store=await open(t)
  await mkdir(join(store.root,'library'))
  const path=join(store.root,'library','one.mp4')
  await writeFile(path,'ready')
  store.db.exec('UPDATE settings SET maxBytes=3')
  await store.saveArt('a'.repeat(64),'YWJj')
  assert.equal((await store.snapshot()).used,5)
  assert.equal(await readFile(path,'utf8'),'ready')
  let attempts=0
  await assert.rejects(trySources({alternatives:[{}]},new AbortController().signal,async()=>{
    attempts++
    throw quotaError()
  }),{code:'EQUOTA'})
  assert.equal(attempts,1)
})
test('Контроль размера до записи учитывает вторую копию, резерв и свободный диск',()=>{
  const budget=budgetFor({limit:GB,used:700_000_000,free:6*GB})
  budget.checkInput(140_000_000)
  assert.throws(()=>budget.checkInput(150_000_000),{code:'EQUOTA'})
  assert(budget.output(140_000_000)+140_000_000<300_000_000)
  assert.throws(()=>budgetFor({limit:0,used:0,free:GB}),{code:'EDISK'})
  assert.throws(()=>budgetFor({limit:GB,used:2*GB,free:10*GB}),{code:'EQUOTA'})
})
test('Для пары потоков превышение останавливает пакет перед записью',async t=>{
  const store=await open(t)
  const manifest='#EXTM3U\n#EXT-X-MAP:URI="init.m4s"\n#EXTINF:8,\n1.m4s\n#EXT-X-ENDLIST'
  const url='https://demo.ya-low1.site/'
  t.mock.method(transport,'fetch',async value=>new Response(String(value).endsWith('m3u8')?manifest:
    Buffer.from('0000'+(String(value).endsWith('init.m4s')?'ftyp':'moof'))))
  await assert.rejects(fetchPair({video:url+'a.m3u8',audio:url+'b.m3u8',duration:8},store.root,()=>{},undefined,
    n=>{if(n>10)throw quotaError()}),{code:'EQUOTA'})
  const result=await readFile(join(store.root,'sound.part'))
  assert.equal(result.length,0)
  assert(!(await readdir(store.root)).includes('picture.part'))
})
