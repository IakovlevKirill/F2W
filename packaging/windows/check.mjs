import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import assert from 'node:assert/strict'

const run=promisify(execFile)
const lib=pathToFileURL(join(process.cwd(),'.local','windows','engine','lib')+'/')
const dir=await mkdtemp(join(tmpdir(),'f2w-check-'))
const cwd=process.cwd()
process.chdir(dir)
try {
  const {install,executable}=await import(new URL('tools.js',lib))
  for(const name of ['clamav','ffmpeg'])await install(name)
  for(const name of ['clamscan','freshclam','ffmpeg','ffprobe']){
    const result=await run(await executable(name),[name.startsWith('ff')?'-version':'--version'])
    console.log(result.stdout.split('\n')[0])
  }
  // An offline fixture, never shipped and never installed into a real profile.
  await mkdir('.data/db',{recursive:true})
  await writeFile('.data/db/test.ndb','F2W.Synthetic.Marker:0:*:4642572d544553542d4f4e4c592d4d41524b4552\n')
  const file=join(dir,'input.mp4')
  await run(await executable('ffmpeg'),['-f','lavfi','-i','testsrc2=size=640x360:rate=25','-f','lavfi','-i','anullsrc','-t','4','-c:v','libx264','-c:a','aac',file])
  const {verify}=await import(new URL('verify.js',lib))
  const result=await verify(file,dir,'mp4',4,console.log,undefined,undefined,360,128*1024**2)
  assert(result.size>0)
} finally {
  process.chdir(cwd)
  await rm(dir,{recursive:true,force:true})
}
