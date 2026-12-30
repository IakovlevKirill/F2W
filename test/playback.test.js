import test from 'node:test'
import assert from 'node:assert/strict'
import {playbackIndex} from '../lib/playback.js'
const jobs=new Map(),saved=new Map()
function add(key,episode,season=1,studio='A',quality=1080,status='ready'){
  jobs.set(key,{key,studio,quality,status,collection:studio+quality})
  saved.set(key,{group:'series:demo',episode,season})
}
add('first',1)
add('other',2,1,'B')
add('low',2,1,'A',720)
add('later',4)
add('differentSeason',2,2)
add('busy',2,1,'A',1080,'active')
test('Автопереход не пропускает серию и не меняет сезон, студию или качество',()=>{
  const map=playbackIndex(jobs,saved)
  assert.equal(map.get('first').nextKey,undefined)
  assert.equal(map.get('other').nextKey,undefined)
  for(const key of ['first','other','low','later','differentSeason'])assert.equal(map.get(key).previousKey,undefined)
  assert.deepEqual(map.get('low').versions,['other','low'])
  assert.notEqual(map.get('first').skipScope,map.get('differentSeason').skipScope)
  assert.equal(map.has('busy'),false)
})
test('Следующая серия выбирается только после завершения загрузки',()=>{
  const more=new Map(jobs)
  more.set('busy',{...jobs.get('busy'),status:'ready'})
  const map=playbackIndex(more,saved)
  assert.equal(map.get('first').nextKey,'busy')
  assert.equal(map.get('busy').previousKey,'first')
  assert.equal(map.get('busy').nextKey,undefined)
  assert.equal(map.get('later').previousKey,undefined)
  assert.equal(map.get('busy').skipScope,map.get('first').skipScope)
  assert.deepEqual(map.get('busy').versions,['other','low','busy'])
})

test('Переходы по трём сериям двусторонние, не зависят от порядка загрузки и исчезают при удалении',()=>{
  const ready=new Map(),index=new Map()
  for(const i of [3,1,2]){
    const key='ep'+i
    ready.set(key,{key,status:'ready',studio:'A',quality:1080})
    index.set(key,{group:'series:other',episode:i,season:2})
  }
  let map=playbackIndex(ready,index)
  assert.equal(map.get('ep2').previousKey,'ep1')
  assert.equal(map.get('ep2').nextKey,'ep3')
  assert.equal(map.get('ep3').previousKey,'ep2')
  ready.delete('ep2')
  map=playbackIndex(ready,index)
  assert.equal(map.get('ep1').nextKey,undefined)
  assert.equal(map.get('ep3').previousKey,undefined)
})
