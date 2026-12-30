import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createNetwork,reportBrokenBody} from '../lib/network.js'
const proxy='http://127.0.0.1:3128',url='https://example.test/series'
const failed=(code='ECONNRESET')=>Object.assign(Error('test connection'),{code})
function setup(t,actions,options={}){
  const routes=[]
  const net=createNetwork({resolve:()=>proxy,send:async (input,init)=>{
    routes.push(init.dispatcher.constructor.name)
    const result=actions.shift()
    if(result instanceof Error)throw result
    if(typeof result==='function')return result(init)
    return new Response(null,{status:result})
  },...options})
  t.after(()=>net.close())
  return {net,routes}
}
test('Прокси → напрямую → прокси, запоминаем результат для одного домена',async t=>{
  const {net,routes}=setup(t,[failed(),200,200,502,200,200])
  for(const path of [url,'https://different.test/',url,url])await net.request(path)
  assert.deepEqual(routes,['ProxyAgent','Agent','ProxyAgent','Agent','ProxyAgent','ProxyAgent'])
})
test('Обновляем решение системы после смены прокси, исключения остаются прямыми',async t=>{
  let time=0
  const {net,routes}=setup(t,[200,200,200],{now:()=>time,resolve:()=>time===0?'':proxy})
  await net.request(url);time=16000;await net.request(url);time=0
  await net.request('https://exception.test/')
  assert.deepEqual(routes,['Agent','ProxyAgent','Agent'])
})
test('Системный режим не делает прямой запрос при отказе прокси',async t=>{
  const {net,routes}=setup(t,[failed()],{allowDirect:false})
  await assert.rejects(net.request(url))
  assert.deepEqual(routes,['ProxyAgent'])
})
test('После таймаута заголовков повторяем Range, не меняя общий дедлайн',async t=>{
  const {net,routes}=setup(t,[({signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason))),
    ({headers})=>{assert.equal(headers.Range,'bytes=1-20');return new Response(null,{status:206})}],{firstTimeout:20})
  assert.equal((await net.request(url,{headers:{Range:'bytes=1-20'},signal:AbortSignal.timeout(1000)})).status,206)
  assert.deepEqual(routes,['ProxyAgent','Agent'])
})
test('Отмена, сертификат, авторизация, лимит и произвольная запись не запускают повтор',async t=>{
  const {net,routes}=setup(t,[failed('CERT_HAS_EXPIRED'),401,407,429,failed(),failed()])
  await assert.rejects(net.request(url,{signal:AbortSignal.abort()}))
  await assert.rejects(net.request(url))
  for(const status of [401,407,429])assert.equal((await net.request(url)).status,status)
  await assert.rejects(net.request(url,{method:'POST',body:'text'}))
  await assert.rejects(net.request(url,{method:'POST'}))
  assert.deepEqual(routes,Array(6).fill('ProxyAgent'))
})
test('При обрыве сегмента следующий запрос пойдёт другим маршрутом',async t=>{
  const {net,routes}=setup(t,[200,200],{resolve:()=> 'socks5://127.0.0.1:1080'})
  reportBrokenBody(await net.request(url),failed())
  await net.request(url)
  assert.deepEqual(routes,['ProxyAgent','Agent'])
})
