import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {Agent,ProxyAgent,transport} from './agents.js'

const run=promisify(execFile)
const helper=process.platform==='darwin'?new URL('../../../MacOS/F2WProxy',import.meta.url):
  process.platform==='win32'?new URL('../../F2W.exe',import.meta.url):null
const lookup=helper && existsSync(helper)?fileURLToPath(helper):null
// Resolve per destination so system exclusions and PAC decisions are respected.
async function systemProxy(origin){
  if(!lookup)return ''
  const args=process.platform==='win32'?['--system-proxy',origin]:[origin]
  const {stdout}=await run(lookup,args,{windowsHide:true,timeout:3000,maxBuffer:4096})
  return stdout.trim()
}

const temporary=new Set([408,451,500,502,503,504,520,521,522,523,524])
function networkError(e){
  const cause=e.cause||e
  const code=cause.code||''
  if(/CERT|TLS|SSL|SELF_SIGNED|VERIFY_LEAF/.test(code)||/407|authentication/i.test(cause.message))return false
  return e.name==='TimeoutError'||/^(E(CONN|HOST|NET|PIPE|AI_|NOTFOUND|TIMEDOUT)|UND_ERR_(CONNECT|SOCKET|HEADERS|BODY|PROXY))/.test(code)||
    /Proxy response \((502|503|504)\)|SOCKS5.*(failed|unreachable|refused)/i.test(cause.message)
}

export function createNetwork({resolve=systemProxy,send=(...args)=>transport.fetch(...args),now=Date.now,
    allowDirect=process.env.F2W_NETWORK!=='system',firstTimeout=5500}={}){
  const decisions=new Map(),agents=new Map(),preference=new Map()
  const direct=new Agent({connectTimeout:10000})
  async function proxyFor(origin,force=false){
    const old=decisions.get(origin)
    if(!force && old?.until>now())return old.pending
    const pending=Promise.resolve().then(()=>resolve(origin)).then(value=>{
      if(!value)return ''
      const url=new URL(value)
      if(!['http:','https:','socks5:','socks:'].includes(url.protocol)||!url.hostname||
        url.username||url.password||url.search||url.hash||(url.pathname && url.pathname!=='/'))throw Error()
      return url.href
    }).catch(()=>{
      if(!allowDirect)throw Error('Не удалось определить системный прокси')
      return ''
    })
    decisions.set(origin,{pending,until:now()+15000})
    if(decisions.size>128)decisions.delete(decisions.keys().next().value)
    return pending
  }
  function dispatcher(proxy){
    if(!proxy)return direct
    if(!agents.has(proxy)){
      if(agents.size>=8){
        const [key,old]=agents.entries().next().value
        agents.delete(key);void old.close().catch(()=>{})
      }
      agents.set(proxy,new ProxyAgent({uri:proxy,proxyTunnel:true,connectTimeout:10000}))
    }
    return agents.get(proxy)
  }
  function remember(origin,proxy){
    preference.set(origin,{proxy,until:now()+90000})
    if(preference.size>128)preference.delete(preference.keys().next().value)
  }
  async function request(input,options={},retryPost=false,headerTimeout=firstTimeout){
    const url=new URL(input),origin=url.origin
    const signal=options.signal
    signal?.throwIfAborted()
    let proxy=await proxyFor(origin)
    const previous=preference.get(origin)
    const directFirst=allowDirect && proxy && previous?.proxy===proxy && previous.until>now()
    const canRetry=['GET','HEAD'].includes(options.method||'GET')||retryPost&&!options.body
    for(let i=0;i<2;i++){
      signal?.throwIfAborted()
      const via=(i===0?!directFirst:directFirst)?proxy:''
      const alternate=canRetry&&i===0&&allowDirect&&!!proxy
      const early=new AbortController()
      const timer=alternate?setTimeout(()=>early.abort(new DOMException('Connection timeout','TimeoutError')),headerTimeout):null
      const combined=alternate&&signal?AbortSignal.any([signal,early.signal]):alternate?early.signal:signal
      try {
        const response=await send(input,{...options,signal:combined,dispatcher:dispatcher(via)})
        clearTimeout(timer)
        if(alternate && temporary.has(response.status)){
          await response.body?.cancel()
          continue
        }
        if(proxy && (response.ok||response.status>=300&&response.status<400)){
          if(via)preference.delete(origin)
          else if(!directFirst || i>0)remember(origin,proxy)
          // Segment/Range callers already retry interrupted bodies. Switch the
          // preferred route for their next attempt without joining partial bytes.
          if(allowDirect)onBrokenBody.set(response,()=>{
            if(via)remember(origin,proxy)
            else preference.delete(origin)
          })
        }
        return response
      }catch(e){
        signal?.throwIfAborted()
        if(!canRetry || i || !networkError(e))throw e
        if(!alternate){
          // A VPN client may have enabled a proxy since the previous lookup.
          if(proxy || !lookup && resolve===systemProxy)throw e
          proxy=await proxyFor(origin,true)
          if(!proxy)throw e
          return send(input,{...options,dispatcher:dispatcher(proxy)})
        }
      }finally{clearTimeout(timer)}
    }
  }
  return {request,configure(enabled){allowDirect=enabled;preference.clear();decisions.clear()},
    async close(){await Promise.all([direct,...agents.values()].map(a=>a.close()))}}
}

const onBrokenBody=new WeakMap()
export function reportBrokenBody(response,error){
  if(networkError(error))onBrokenBody.get(response)?.()
}
const network=createNetwork()
export const routedFetch=network.request
export const configureNetwork=network.configure
