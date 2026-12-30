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
  assert.deepEqual(map.get('low').versions,['other','low'])
  assert.notEqual(map.get('first').skipScope,map.get('differentSeason').skipScope)
  assert.equal(map.has('busy'),false)
})
test('Следующая серия выбирается только после завершения загрузки',()=>{
  const more=new Map(jobs)
  more.set('busy',{...jobs.get('busy'),status:'ready'})
  const map=playbackIndex(more,saved)
  assert.equal(map.get('first').nextKey,'busy')
  assert.equal(map.get('busy').skipScope,map.get('first').skipScope)
  assert.deepEqual(map.get('busy').versions,['other','low','busy'])
})
