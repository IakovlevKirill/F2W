import {routedFetch} from './network.js'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {createWriteStream} from 'node:fs'
import {pipeline} from 'node:stream/promises'
import {mkdir,mkdtemp,readdir,realpath,rename,rm,access} from 'node:fs/promises'

const run=promisify(execFile)
export const windows=process.platform==='win32'
export const prefix=process.arch==='arm64'?'/opt/homebrew':'/usr/local'
const packages={
  clamav:['Cisco-Talos/clamav/releases/download/clamav-1.5.5/clamav-1.5.5.win.x64.zip',
    '90169f5e551010bfbd0208b50d9b2fa8988ef396cccbd46b0cc8cae03e22a4a4','clamscan.exe'],
  ffmpeg:['GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip',
    'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd','ffmpeg.exe']
}
const tools=resolve('tools')
const bundle=name=>join(tools,name+'-'+packages[name][1].slice(0,12))
export function executable(name) {
  if(!windows)return realpath(join(prefix,'bin',name))
  return realpath(join(bundle(name.startsWith('ff')?'ffmpeg':'clamav'),name+'.exe'))
}
export async function install(name) {
  await mkdir(tools,{recursive:true})
  const [release,checksum,exe]=packages[name]
  const target=bundle(name)
  try {await access(join(target,exe));return} catch {}
  const tmp=await mkdtemp(join(tools,'setup-'))
  try {
    const file=join(tmp,'tools.zip'),dest=join(tmp,'extracted')
    const response=await routedFetch('https://github.com/'+release,{signal:AbortSignal.timeout(600000)})
    if(!response.ok)throw Error('HTTP '+response.status)
    const hash=createHash('sha256')
    let length=0
    await pipeline(response.body,async function* (stream) {
      for await(const chunk of stream) {
        length+=chunk.length
        if(length>300*1024**2)throw Error('Archive too large')
        hash.update(chunk)
        yield chunk
      }
    },createWriteStream(file,{flags:'wx'}))
    if(hash.digest('hex')!==checksum)throw Error('SHA-256 mismatch')
    await run(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory($env:F2W_ZIP,$env:F2W_OUT)"],
      {env:{...process.env,F2W_ZIP:file,F2W_OUT:dest},windowsHide:true})
    const entry=(await readdir(dest,{recursive:true,withFileTypes:true})).find(f=>f.name===exe&&f.isFile())
    if(!entry)throw Error('Missing '+exe)
    await rename(entry.parentPath,target)
  } finally {await rm(tmp,{recursive:true,force:true})}
}

export async function prepare() {
  if(windows) {
    await mkdir(tools,{recursive:true})
    for(const name of Object.keys(packages))await install(name)
  }
  const db=resolve('.data/db')
  await mkdir(db,{recursive:true})
  const conf=fileURLToPath(new URL('../freshclam.conf',import.meta.url))
  for(const name of ['clamscan','ffprobe','ffmpeg'])await executable(name)
  await run(await executable('freshclam'),['--config-file='+conf,'--datadir='+db,'--quiet'],
    {timeout:900000,windowsHide:true})
}

export async function removeTools() {
  if(!windows)return
  const {lstat,rmdir}=await import('node:fs/promises')
  try {
    if(!(await lstat(tools)).isDirectory())throw Error('Unexpected tools path')
    for(const name of Object.keys(packages)) {
      const dir=bundle(name)
      const info=await lstat(dir).catch(e=>{if(e.code!=='ENOENT')throw e})
      if(!info)continue
      if(!info.isDirectory())throw Error('Unexpected tool directory')
      await rm(dir,{recursive:true})
    }
    await rmdir(tools).catch(e=>{if(e.code!=='ENOTEMPTY')throw e})
  }catch(e){if(e.code!=='ENOENT')throw e}
}
