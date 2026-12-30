import {routedFetch} from './network.js'
// Standalone process. Update checks don't hold the desktop IPC queue or use
// media providers, account credentials, the media directory or the video cache.
import {createHash} from 'node:crypto'
import {createWriteStream} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pipeline} from 'node:stream/promises'
import pkg from '../package.json' with {type:'json'}

const project='IakovlevKirill/F2W'
const latest='https://api.github.com/repos/'+project+'/releases/latest'
const packages=new Map([['mac','macOS-Universal.dmg'],['setup','Windows-x64-Setup.exe'],['portable','Windows-x64.zip']])
const fail=()=>{throw Error('Invalid F2W release')}
function parse(v) {
  if(typeof v!=='string'||!/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/.test(v))fail()
  return v.split('.').map(Number)
}
export function selectRelease(release,platform,current=pkg.version) {
  if(!packages.has(platform)||release?.prerelease!==false||release.draft!==false||
     typeof release.tag_name!=='string'||!release.tag_name.startsWith('v'))fail()
  const version=release.tag_name.slice(1)
  const next=parse(version),installed=parse(current)
  const i=next.findIndex((n,k)=>n!==installed[k])
  if(i<0||next[i]<installed[i])return null
  const name='F2W-'+version+'-'+packages.get(platform)
  const url='https://github.com/'+project+'/releases/download/v'+version+'/'+name
  const matches=release.assets.filter(x=>x.name===name)
  if(matches.length!==1)fail()
  const {size,digest,state,browser_download_url}=matches[0]
  if(!Number.isSafeInteger(size)||size<=0||size>512*1024**2||state!=='uploaded'||
     typeof digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(digest)||browser_download_url!==url)fail()
  return {version,name,url,size,digest}
}

async function request(url,timeout,fetcher) {
  const signal=AbortSignal.timeout(timeout)
  for(let n=0;n<4;n++){
    const response=await fetcher(url,{headers:{'User-Agent':'F2W/'+pkg.version,'Accept-Encoding':'identity'},redirect:'manual',signal})
    if(response.status===200 && response.body)return response
    await response.body?.cancel()
    if(![301,302,303,307,308].includes(response.status))throw Error('GitHub HTTP '+response.status)
    const target=new URL(response.headers.get('location'),url)
    if(target.protocol!=='https:'||target.username||target.password||target.port||
       !['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(target.hostname))fail()
    url=target.href
  }
  fail()
}
export async function check(platform,fetcher=routedFetch) {
  const result=await request(latest,15000,fetcher)
  const chunks=[]
  let total=0
  for await(const chunk of result.body){
    total+=chunk.length
    if(total>2*1024**2)fail()
    chunks.push(chunk)
  }
  return selectRelease(JSON.parse(Buffer.concat(chunks).toString('utf8')),platform)
}
export async function downloadUpdate(asset,fetcher=routedFetch,root=tmpdir()) {
  const folder=await mkdtemp(join(root,'F2W-update-'))
  try {
    const file=join(folder,asset.name)
    const response=await request(asset.url,360000,fetcher)
    const hash=createHash('sha256')
    let length=0
    await pipeline(response.body,async function* (stream) {
      for await(const chunk of stream){
        length+=chunk.byteLength
        if(length>asset.size)fail()
        hash.update(chunk)
        yield chunk
      }
    },createWriteStream(file,{flags:'wx',mode:0o600}))
    if(length!==asset.size||'sha256:'+hash.digest('hex')!==asset.digest)fail()
    return file
  } catch(e) {
    await rm(folder,{recursive:true,force:true})
    throw e
  }
}

export async function update(platform,expectedVersion,digest,fetcher=routedFetch) {
  const asset=await check(platform,fetcher)
  if(expectedVersion===undefined)return asset||{}
  if(!asset||asset.version!==expectedVersion||asset.digest!==digest)fail()
  return {...asset,file:await downloadUpdate(asset,fetcher)}
}

if(import.meta.main) {
  const [platform,version,digest]=process.argv.slice(2)
  try {console.log(JSON.stringify(await update(platform,version,digest)))}
  catch(e){console.error(e.message);process.exitCode=1}
}
