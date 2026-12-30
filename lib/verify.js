import {quotaError} from './storage.js'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, lstat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const exec = promisify(execFile)
import {windows,prefix,executable} from './tools.js'

async function isolated(name, args, input, tmp, signal, audio=input,maxOutput=2*1024**3) {
  const tool = await executable(name).catch(()=>{throw Error('Настройте проверку файлов в настройках')})
  const params = { TOOL:tool, INPUT:input, AUDIO:audio, TMP:tmp, DB:resolve('.data/db'), CELLAR:prefix + '/Cellar' }
  const flags = Object.entries(params).flatMap(([k,v]) => ['-D', k + '=' + v])
  try {
    if(windows) {
      // The Windows port runs child processes under the current user.
      // Keep local-only FFmpeg protocols, never pass arguments to cmd.exe.
      if(name==='ffmpeg') {
        const pos=args.indexOf('-movflags')
        args.splice(pos,0,'-fs',String(maxOutput))
      }
      const result=await exec(tool,args,{cwd:tmp,windowsHide:true,timeout:1800000,signal,
        env:{SystemRoot:process.env.SystemRoot,TEMP:tmp,TMP:tmp,LANG:'C',LC_ALL:'C'}})
      return result.stdout.replaceAll('\r','')
    }
    const command=['/usr/bin/sandbox-exec',...flags,'-f',fileURLToPath(new URL('../media.sb',import.meta.url)),tool,...args]
    // macOS /bin/sh uses 1024-byte blocks. Only positional arguments carry data.
    const capped=name==='ffmpeg' && maxOutput<2*1024**3
    const [bin,...argv]=capped?['/bin/sh','-c','ulimit -f "$1" || exit 70; shift; exec "$@"','f2w',String(Math.floor(maxOutput/1024)),...command]:command
    const result = await exec(bin,argv, {
      env:{ LC_ALL:'C', TMPDIR:tmp, HOME:tmp }, timeout:1800000, killSignal:'SIGKILL', signal
    })
    return result.stdout
  } catch (e) {
    if(e.signal==='SIGXFSZ'||/File too large/.test(e.stderr||''))throw quotaError()
    console.error(name, e.code, e.stderr?.slice(-500))
    if (name === 'clamscan') {
      if (e.code === 1) throw Error('ClamAV отклонил файл или превышен лимит проверки')
      throw Error('Настройте проверку файлов в настройках')
    }
    throw Error('Ошибка обработки видео · ' + name)
  }
}

export async function scan(input, tmp, signal,maxOutput=2*1024**3) {
  const result = await isolated('clamscan', [
    '--database=' + resolve('.data/db'), '--tempdir=' + tmp, '--max-filesize=1024M',
    '--max-scansize='+Math.min(1536,Math.floor(maxOutput/1024**2))+'M', '--alert-exceeds-max', '--fail-if-cvd-older-than=7',input
  ],input,tmp,signal)
  if (!/^Scanned files: 1$/m.test(result) || !/^Infected files: 0$/m.test(result) ||
      !/^Known viruses: [1-9]/m.test(result) || !/^Data scanned: [1-9]/m.test(result)) {
    throw Error('ClamAV пропустил файл')
  }
}

async function probe(input, type, tmp, signal) {
  const result = await isolated('ffprobe', ['-v','error','-protocol_whitelist','file','-f',type,
    '-show_entries','stream=codec_type,width,height,codec_name,channels:stream_tags=language,title,handler_name:format=duration','-of','json',input],input,tmp,signal)
  const { streams, format } = JSON.parse(result)
  const v = streams.find(s => s.codec_type === 'video')
  const a = streams.find(s => s.codec_type === 'audio')
  if (!v || !a || !(v.width > 0 && v.height > 0 && v.width <= 4096 && v.height <= 2160)) {
    throw Error('Не найдены подходящие видео и звук')
  }
  const tracks = streams.filter(s=>s.codec_type === 'audio').map((s,i)=>{
    const tags=s.tags || {}
    const lang=/^[a-z]{3}$/.test(tags.language) ? tags.language : 'und'
    const title=String(tags.title || tags.handler_name || '').replace(/[^\p{L}\p{N} ()+.,_-]/gu,'').trim().slice(0,72)
    return { lang, title:!title || title === 'SoundHandler' ? 'Дорожка '+(i+1) : title }
  })
  if (tracks.length > 12) throw Error('Больше 12 аудиодорожек')
  return { duration:Number(format.duration), height:v.height, video:v.codec_name, audio:a.codec_name, tracks }
}

export async function verify(input, folder, kind, expected, stage, signal, trim, quality,maxOutput) {
  const tmp = folder + '/scan'
  const out = folder + '/encode'
  await mkdir(tmp)
  await mkdir(out)
  stage('Антивирусная проверка')
  await scan(input,tmp,signal,maxOutput)
  stage('Проверка дорожек')
  const type = kind === 'hls' ? 'mpegts' : kind === 'mkv' ? 'matroska' : 'mov'
  const original = await probe(input,type,tmp,signal)
  const target = trim?.duration || expected || original.duration
  if (!(target > 1 && target < 21600)) throw Error('Некорректная длительность')
  stage('Обработка видео и звука')
  // Only decoded frames and audio samples go into the new file.
  const path = out + '/clean.mp4'
  await isolated('ffmpeg', ['-nostdin','-v','error','-xerror','-protocol_whitelist','file',
    '-f',type,'-threads','3','-i',input,
    ...(trim ? ['-ss',String(trim.start),'-t',String(trim.duration)] : []),
    '-map','0:v:0','-map','0:a','-sn','-dn',
    '-map_metadata','-1','-map_metadata:s','-1','-map_chapters','-1',
    ...original.tracks.flatMap(({lang,title},i)=>['-metadata:s:a:'+i,'language='+lang,'-metadata:s:a:'+i,'handler_name='+title]),
    '-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-threads','4','-crf','20',
    '-c:a','aac','-ac','2','-b:a','160k','-fs','2147483648','-movflags','+faststart',path],input,out,signal,input,maxOutput)
  const stat = await lstat(path)
  if(windows && stat.size>=maxOutput)throw quotaError()
  if (!stat.isFile() || stat.nlink !== 1 || stat.size >= 2147483648) throw Error('Недопустимый результат конвертации')
  const result = await probe(path,'mov',tmp,signal)
  if (quality && result.height!==quality) throw Error("Качество не совпадает")
  if (result.tracks.length !== original.tracks.length || result.video !== 'h264' || result.audio !== 'aac' ||
      !(Math.abs(result.duration - target) < Math.max(2,target * 0.01))) throw Error('Неполная запись серии')
  return { path, duration:result.duration, size:stat.size, tracks:result.tracks }
}

// Separate CMAF audio and video. Preserve the compressed tracks and explicitly
// decode all packets to a second, null output. Reject partial decodes.
export async function verifyPair(folder, expected, quality, studio, stage, signal,maxOutput) {
  const tmp=folder+'/check'
  const out=folder+'/output'
  const picture=folder+'/picture.part', sound=folder+'/sound.part'
  await mkdir(tmp)
  await mkdir(out)
  stage('Антивирусная проверка')
  for(const path of [sound,picture]) {
    const stat=await lstat(path)
    if (!stat.isFile() || stat.nlink!==1 || stat.size>=1024**3)throw Error('Неверный тип или размер потока')
    await scan(path,tmp,signal,maxOutput)
  }
  stage('Проверка всех кадров и сборка MP4')
  const path=out+'/clean.mp4'
  const args=f=>['-threads','4','-protocol_whitelist','file','-f','mov','-i',f]
  const tracks=['-map','0:v:0','-map','1:a:0','-sn','-dn']
  await isolated('ffmpeg',['-nostdin','-v','error','-xerror',...args(picture),...args(sound),
    ...tracks,'-c','copy','-map_metadata','-1','-map_metadata:s','-1','-map_chapters','-1',
    '-metadata:s:a:0','language=rus','-metadata:s:a:0','handler_name='+studio,
    '-movflags','+faststart',path,...tracks,'-threads','2','-f','null','-'],picture,out,signal,sound,maxOutput)
  const stat=await lstat(path)
  if(windows && stat.size>=maxOutput)throw quotaError()
  if(!stat.isFile()||stat.nlink!==1||stat.size>2*1024**3)throw Error('Неверный выходной файл')
  const probeArgs=['-v','error','-protocol_whitelist','file','-f','mov','-show_entries',
    'stream=codec_type,codec_name,start_time,duration,width,height:stream_tags=language,handler_name','-of','json',path]
  const {streams}=JSON.parse(await isolated('ffprobe',probeArgs,path,tmp,signal))
  const v=streams.find(s=>s.codec_type==='video')
  const a=streams.find(s=>s.codec_type==='audio')
  if(streams.length!==2 || v?.codec_name!=='h264'||a?.codec_name!=='aac'||v.height!==quality||
     !(Math.abs(+a.start_time - +v.start_time)<0.3 && Math.abs(+a.duration- +v.duration)<1 &&
       Math.abs(+v.duration-expected)<1) || a.tags?.handler_name!==studio)throw Error('Ошибка дорожек, качества или синхронизации')
  return {path,size:stat.size,duration:+v.duration,tracks:[{lang:'rus',title:studio}]}
}

// WPF cannot select an embedded audio stream. Make a playback-only copy
// from a verified library file, without transcoding or replacing the original.
export async function selectAudio(input,folder,index,expected,maxOutput){
  const out=folder+'/output'
  await mkdir(out)
  const path=out+'/clean.mp4'
  await isolated('ffmpeg',['-nostdin','-v','error','-xerror','-protocol_whitelist','file',
    '-f','mov','-i',input,'-map','0:v:0','-map','0:a:'+index,'-c','copy',
    '-disposition:a:0','default','-movflags','+faststart',path],input,out,undefined,input,maxOutput)
  const stat=await lstat(path)
  if(!stat.isFile()||stat.size>=maxOutput)throw quotaError()
  const info=await probe(path,'mov',out)
  if(info.tracks.length!==1||Math.abs(info.duration-expected)>1)throw Error('Ошибка дорожек, качества или синхронизации')
  return path
}
