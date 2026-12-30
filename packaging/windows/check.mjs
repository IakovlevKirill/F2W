import {mkdtemp,rm,mkdir,copyFile,writeFile} from 'node:fs/promises'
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
  const {install,executable,prepare}=await import(new URL('tools.js',lib))
  for(const name of ['clamav','ffmpeg'])await install(name)
  for(const name of ['clamscan','ffmpeg','ffprobe']){
    const result=await run(await executable(name),[name.startsWith('ff')?'-version':'--version'])
    console.log(result.stdout.split('\n')[0])
  }
  await prepare()
  const file=join(dir,'input.mp4')
  await run(await executable('ffmpeg'),['-f','lavfi','-i','testsrc2=size=640x360:rate=25','-f','lavfi','-i','anullsrc','-map','0:v','-map','1:a','-map','1:a','-metadata:s:a:0','language=rus','-metadata:s:a:1','language=eng','-t','4','-c:v','libx264','-c:a','aac',file])
  const {verify,selectAudio}=await import(new URL('verify.js',lib))
  const result=await verify(file,dir,'mp4',4,console.log,undefined,undefined,360,128*1024**2)
  assert(result.size>0)
  assert.equal(result.tracks.length,2)
  const copy=await selectAudio(result.path,dir,1,4,128*1024**2)
  const {stdout}=await run(await executable('ffprobe'),['-v','error','-select_streams','a','-show_entries','stream_tags=language','-of','json',copy])
  const streams=JSON.parse(stdout).streams
  assert.equal(streams.length,1)
  assert.equal(streams[0].tags.language,'eng')
  console.log('Verified secondary audio stream')
  if(process.env.GITHUB_ACTIONS==='true'){
    const folder=join(cwd,'.local','player-test','F2W Data','.data','library')
    await mkdir(folder,{recursive:true})
    await copyFile(result.path,join(folder,'sample.mp4'))
    await writeFile(join(folder,'sample.json'),JSON.stringify({
      key:'sample',title:'Sample',status:'ready',tracks:result.tracks,duration:result.duration,size:result.size
    }))
  }
} finally {
  process.chdir(cwd)
  await rm(dir,{recursive:true,force:true})
}
