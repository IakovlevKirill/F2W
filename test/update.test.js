import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtemp,readdir,readFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {selectRelease,update,check,downloadUpdate} from '../lib/update.js'
const digest='sha256:'+createHash('sha256').update('data').digest('hex')
function release(v='0.10.0'){
  return {tag_name:'v'+v,prerelease:false,draft:false,
    assets:['macOS-Universal.dmg','Windows-x64-Setup.exe','Windows-x64.zip'].map(end=>{
      const name='F2W-'+v+'-'+end
      return {name,size:4,state:'uploaded',digest,browser_download_url:'https://github.com/IakovlevKirill/F2W/releases/download/v'+v+'/'+name}
    })}
}
test('Сравниваем версии по числам, не предлагаем ту же версию и откат',()=>{
  assert.equal(selectRelease(release(),'mac','0.9.9').version,'0.10.0')
  for(const current of ['1.0.0','0.10.0','0.10.1'])assert.equal(selectRelease(release(),'mac',current),null)
  for(const tag of ['0.11.0-beta','9.1','9.0.00','9.0.1/../','9.0.1\n'])assert.throws(()=>selectRelease(release(tag),'mac'))
})
test('Каждый клиент получает только свой пакет, черновики и тестовые релизы отклоняются',()=>{
  for(const [type,ending] of [['setup','Setup.exe'],['portable','x64.zip'],['mac','Universal.dmg']]){
    assert(selectRelease(release(),type,'0.1.0').name.endsWith(ending))
  }
  for(const key of ['prerelease','draft'])assert.throws(()=>selectRelease({...release(),[key]:true},'mac'))
  for(const patch of [{size:-1},{size:2**30},{digest:null},{state:'open'},{browser_download_url:'https://example.com/app'}]) {
    const r=release()
    Object.assign(r.assets[0],patch)
    assert.throws(()=>selectRelease(r,'mac'))
  }
})
test('При смене релиза после подтверждения загрузка отменяется',async()=>{
  let requests=0
  await assert.rejects(update('mac','0.9.9',digest,async()=>{requests++;return Response.json(release())}))
  assert.equal(requests,1)
  await assert.rejects(check('setup',async()=>new Response('bad',{status:403})))
})
test('Проверяем размер, хеш и источник перенаправления до передачи установщику',async t=>{
  const root=await mkdtemp(join(tmpdir(),'f2w-update-test-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const asset=selectRelease(release(),'portable','0.1.0')
  for(const text of ['dat','data2','xxxx'])await assert.rejects(downloadUpdate(asset,async()=>new Response(text),root))
  for(const dest of ['http://github.com/a','https://github.com.evil.example/a','https://user@github.com/a']){
    let calls=0
    await assert.rejects(downloadUpdate(asset,async()=>{calls++;return Response.redirect(dest)},root))
    assert.equal(calls,1)
  }
  assert.deepEqual(await readdir(root),[])
  const file=await downloadUpdate(asset,async url=>url===asset.url?Response.redirect('https://release-assets.githubusercontent.com/test'):new Response('data'),root)
  assert.equal(await readFile(file,'utf8'),'data')
})
