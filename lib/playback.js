// Storage deliberately groups all versions together. Autoplay needs a stricter
// identity, while the version picker can show every copy of the same episode.
export function playbackIndex(jobs,saved){
  const result=new Map(),episodes=new Map()
  for(const job of jobs.values()){
    const s=saved.get(job.key)
    if(job.status!=='ready'||!s)continue
    const scope=JSON.stringify([s.group,s.season??null])
    const version=job.collection||JSON.stringify([job.studio||job.source,job.quality])
    const id=scope+'#'+(s.episode??'film')
    if(!episodes.has(id))episodes.set(id,[])
    episodes.get(id).push({key:job.key,version,quality:job.quality,studio:job.studio})
    result.set(job.key,{scope,id,version,episode:s.episode})
  }
  for(const [key,{scope,id,version,episode}] of result){
    const job=jobs.get(key)
    const next=Number.isInteger(episode)?episodes.get(scope+'#'+(episode+1)):null
    const match=next?.find(v=>v.version===version && v.quality===job.quality && v.studio===job.studio)
    result.set(key,{nextKey:match?.key,skipScope:scope,versions:episodes.get(id).map(v=>v.key)})
  }
  return result
}
