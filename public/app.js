const $ = s => document.querySelector(s)
const el = (tag,text,cls) => {
  const x = document.createElement(tag)
  if (text != null) x.textContent = text
  if (cls) x.className = cls
  return x
}
const button = (label,fn,cls) => {
  const x = el('button',label,cls)
  x.type = 'button'
  x.onclick = async () => {
    x.disabled = true
    try { await fn() } catch (e) { note(e.message) } finally { x.disabled=false }
  }
  return x
}
let timer
function note(msg) {
  $('#note').textContent = msg
  clearTimeout(timer)
  timer = setTimeout(()=>$('#note').textContent='',4500)
}
function row(title,info,...actions) {
  const line = el('div',null,'row')
  const label = el('div',title)
  if (info) label.append(el('small',info))
  const aside = el('div',null,'actions')
  aside.append(...actions)
  line.append(label,aside)
  return line
}
async function api(path,post=false) {
  const r = await fetch('/'+path,post ? {method:'POST',headers:{'X-Reel':'1'}} : {})
  const body = await r.json()
  if (!r.ok) throw Error(body.error || 'Ошибка сервера')
  return body
}
const mb = n => (n/1024**2).toFixed(1)+' МБ'
const quality = f => f.quality ? f.quality+'p' : 'MP4'
const time = s => Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
const video = $('video')
let state = []
function tab(saved) {
  $('#search').hidden = saved
  $('#library').hidden = !saved
  $('#saved').classList.toggle('selected',saved)
  $('#find').classList.toggle('selected',!saved)
  if (!saved) video.pause()
  else refresh().catch(e=>note(e.message))
}
$('#find').onclick=()=>tab(false)
$('#saved').onclick=()=>tab(true)

function play(f) {
  tab(true)
  $('#player').hidden=false
  $('#player h2').textContent=f.title
  video.pause()
  video.src='/media?id='+encodeURIComponent(f.key)
  video.ontimeupdate = () => {
    if (video.currentTime>0) localStorage.setItem(f.key,String(video.currentTime))
  }
  video.onloadedmetadata = () => {
    const pos = Number(localStorage.getItem(f.key))
    if (pos && pos < video.duration-4) video.currentTime = pos
  }
  video.play().catch(()=>note('Нажмите ▶ в плеере'))
  video.scrollIntoView({block:'center'})
}

async function refresh() {
  const jobs = await api('jobs')
  if (JSON.stringify(state) === JSON.stringify(jobs) && $('#jobs').childElementCount) return
  state = jobs
  const active = jobs.filter(j=>['active','queued'].includes(j.status))
  $('#saved').textContent = 'Медиатека'+(active.length?' · '+active.length:'')
  const box = $('#jobs')
  box.replaceChildren()
  if (!jobs.length) box.append(el('p','Пока пусто. Найдите видео и выберите качество для загрузки.'))
  for (const j of jobs.sort((a,b)=>(a.status==='ready')-(b.status==='ready'))) {
    const ready = j.status==='ready'
    const info = [j.source,quality(j),j.filename,ready ? time(j.duration) : j.stage,
      j.stage==='Загрузка' ? (j.progress || 0)+'%' : '', (j.size||j.bytes) ? mb(j.size||j.bytes):''].filter(Boolean)
    const control = ready ? button('▶ Смотреть',()=>play(j),'play') :
      button(j.status==='error'?'Скрыть':'Отменить',async()=>{await api('cancel?id='+j.key,true); await refresh()})
    const line = row(j.title,info.join(' · '),control)
    if (j.status==='error') line.querySelector('small').className='error'
    box.append(line)
  }
}
async function add(f, silent=false) {
  if (state.find(j=>j.key===f.key && j.status==='ready')) {
    if (!silent) play(f)
    return
  }
  await api('download?id='+f.token,true)
  if (!silent) { note('Добавлено в очередь. Прогресс — в медиатеке'); await refresh() }
}

function panel(parent,title,info,label,load) {
  const box = el('div',null,'panel')
  box.hidden = true
  const open = button(label, async()=>{
    if (!box.hidden) { box.hidden=true;open.textContent=label;return }
    open.textContent='Свернуть'
    box.hidden=false
    box.replaceChildren(el('p','Проверяем доступные варианты…'))
    try { box.replaceChildren(...await load()) }
    catch(e) { box.replaceChildren(el('p',e.message,'error')) }
  })
  parent.append(row(title,info,open),box)
}

async function variants(item) {
  const list = await api('files?id='+encodeURIComponent(item.id))
  if (!list.length) return [el('p','Нет доступных MP4 до 1 ГБ с контрольной суммой.')]
  return list.map(f=>row(f.filename,quality(f)+' · '+mb(f.size),button('Скачать',()=>add(f))))
}

async function anime(release) {
  const rows = await api('episodes?id='+release.id)
  const levels = [...new Set(rows.flatMap(e=>e.variants.map(f=>f.quality)))].sort((a,b)=>a-b)
  if (!levels.length) return [el('p','У этого релиза нет доступных HLS-потоков.')]
  const pick = el('select')
  pick.setAttribute('aria-label','Качество серий')
  for (const n of levels) pick.add(new Option(n+'p',n))
  pick.value = levels.includes(720)?'720':levels[0]
  const list = el('div')
  const selected = e => e.variants.find(f=>f.quality===Number(pick.value))
  const all = button('Скачать все',async()=>{
    const chosen = rows.map(selected).filter(Boolean)
    if (!confirm('Добавить в очередь '+chosen.length+' серий в '+pick.value+'p?')) return
    for (const f of chosen) await add(f,true)
    tab(true)
  })
  function render() {
    list.replaceChildren()
    for (const e of rows) {
      const f = selected(e)
      const ready = f && state.find(j=>j.key===f.key && j.status==='ready')
      list.append(row('Серия '+e.number,e.name, f ? button(ready?'▶ Смотреть':'Скачать',()=>add(f),ready?'play':'') : el('small','Нет в этом качестве')))
    }
  }
  pick.onchange=render
  render()
  return [row('Качество',rows.length+' эп. · AniLibria',pick,all), list]
}

async function guide(s,sid) {
  const eps = await api('guide?id='+s.id+'&sid='+sid)
  const box = el('div')
  const seasons = el('select')
  for (const n of new Set(eps.map(e=>e.season))) seasons.add(new Option('Сезон '+n,n))
  const render = () => {
    box.replaceChildren()
    for (const e of eps.filter(e=>e.season===Number(seasons.value))) {
      if (e.item) panel(box,e.number+'. '+e.name,'Совпадение по названию · Internet Archive','Файлы',()=>variants(e.item))
      else box.append(row(e.number+'. '+e.name,e.year,el('small','Только описание')))
    }
  }
  seasons.onchange=render
  render()
  return [row('Список серий',eps.length+' эп. · TVmaze',seasons),box]
}

let sequence=0
async function find(q) {
  const sid=++sequence
  const box=$('#results')
  $('input').value=q
  box.replaceChildren(el('p','Ищем в AniLibria, Internet Archive и TVmaze…'))
  try {
    const r=await api('search?q='+encodeURIComponent(q))
    if (sid!==sequence) return
    box.replaceChildren()
    if (r.terms.length>1) box.append(el('p','Ищем также по названию «'+r.terms[1]+'»'))
    for (const w of r.warnings) box.append(el('p',w,'error'))
    if (r.releases.length) box.append(el('h2','Релизы · AniLibria'))
    for (const a of r.releases) panel(box,a.name,[a.year,a.count?a.count+' эп.':''].filter(Boolean).join(' · '),'Серии',()=>anime(a))
    if (!r.items.length && !r.releases.length) box.append(el('p','Видеофайлов не найдено. Попробуйте оригинальное название.'))
    if (r.series.length) box.append(el('h2','Справочник сериалов · TVmaze'))
    for (const s of r.series) panel(box,s.name,s.year,'Сезоны',()=>guide(s,r.sid))
    if (r.items.length) box.append(el('h2','Видеозаписи · Internet Archive'))
    for (const item of r.items) panel(box,item.title,item.year,'Файлы',()=>variants(item))
  } catch(e) { if(sid===sequence) box.replaceChildren(el('p',e.message,'error')) }
}
$('form').onsubmit=e=>{e.preventDefault();find($('input').value)}
for (const q of ['Она и её кот','Фрирен','Во все тяжкие','Sherlock Holmes']) $('#examples').append(button(q,()=>find(q)))
refresh().catch(()=>note('Локальный сервер недоступен'))
setInterval(()=>refresh().catch(()=>{}),1800)
