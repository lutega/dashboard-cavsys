const $ = id => document.getElementById(id)
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon,el.dataset.size||20))
const APP = CONFIG.appName
function getSaved(storage,key,def){
  try{return JSON.parse(window[storage].getItem('lingka.'+key))??def}catch{return def}
}
function save(storage,key,value){
  try{window[storage].setItem('lingka.'+key,JSON.stringify(value));return true}catch{return false}
}
const idGen=()=>globalThis.crypto?.randomUUID?.() || 'chat-'+Date.now()+'-'+Math.random().toString(36).slice(2)
const last = arr => arr[arr.length-1]
const stampNow = ()=>new Date().toISOString()
const wait = (ms,signal)=>new Promise((resolve,reject)=>{const t=setTimeout(resolve,ms);signal?.addEventListener('abort',()=>{clearTimeout(t);reject(Error('cancel'))})})

// ---------- Connection (n8n Chat Trigger) ----------
// Default URL comes from the build (N8N_CHAT_URL). A placeholder such as .../webhook/<WEBHOOK_ID>/chat
// counts as "not set". The settings dialog can override the URL for this tab only.
const usable=u=>u&&!/[<>]/.test(u)?u:''
const DEFAULT_HOOK=usable(CONFIG.n8nChatUrl)
let hookOverride=getSaved('sessionStorage','hook',null)
const endpoint=()=>hookOverride??DEFAULT_HOOK
const serverKey=()=>{try{return endpoint()?new URL(endpoint()).href:''}catch{return 'invalid'}}
let threads=getSaved('localStorage','threads',[])
if(!Array.isArray(threads))threads=[]
threads=threads.filter(t=>t&&typeof t.id==='string'&&Array.isArray(t.messages)&&t.messages.length)
const newThread=()=>({id:idGen(),server:serverKey(),messages:[]})
const compatible=t=>t.server===serverKey()
let active=threads.find(t=>t.id===getSaved('sessionStorage','active',''))||newThread()
if(!compatible(active))active=newThread()
let page='chat', busy=null, noteTimer, dialogContext
let tab=getSaved('sessionStorage','tab','air')
if(!DOMAINS[tab])tab='air'

// ---------- Data ----------
const state={air:{},peat:{},cav:{}}
const loaders={air:loadAir,peat:loadPeat,cav:loadCav}
async function refresh(keys=Object.keys(loaders)){
  await Promise.all(keys.map(async k=>{
    try{state[k]={...await loaders[k](),loadedAt:stampNow()}}
    catch(err){state[k]={...state[k],fallback:err.message,loadedAt:stampNow()}}
  }))
  renderData()
}
function renderData(){
  renderMonitor()
  if(page==='sensors')renderSensors()
}
function sourceLine(k){
  const s=state[k]
  if(!s.loadedAt)return 'Memuat data…'
  const why=s.fallback?' · live gagal: '+s.fallback:''
  if(k==='cav'){
    const demo=Object.values(s.devices||{}).filter(d=>d.demo).length
    if(s.mode==='live')return 'Live · Firebase · diperbarui '+clock(s.loadedAt)+' WIB'+(demo?' · '+s.fallback+' (perangkat itu memakai data contoh)':'')
    return 'Data contoh'+(CONFIG.firebaseDbUrl?why:' (Firebase belum diatur)')
  }
  if(s.mode==='live')return 'Live · proxy n8n · diperbarui '+clock(s.loadedAt)+' WIB'+(s.filled?' · '+s.filled+' kecamatan dari snapshot build':'')
  if(s.mode==='snapshot')return 'Snapshot API saat build · '+stamp(s.at)+why
  return 'Data contoh'+((k==='peat'?CONFIG.peatProxyUrl:CONFIG.airProxyUrl)?why:' (proxy n8n belum diatur)')
}
const sourceClass=k=>(state[k].mode||'demo')+(state[k].fallback?' warn':'')

// ---------- Common UI ----------
function persist(){
  if(!save('localStorage','threads',threads))notify('Riwayat hanya tersimpan di halaman ini.')
  save('sessionStorage','active',active.id)
}
function notify(message){
  clearTimeout(noteTimer)
  $('toast').textContent=message
  $('toast').classList.add('visible')
  noteTimer=setTimeout(()=>$('toast').classList.remove('visible'),3100)
}
function go(target){
  page=target
  for(const key of ['chat','history','sensors'])$(key).hidden=key!==target
  document.querySelectorAll('[data-page]').forEach(el=>el.dataset.page===target?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current'))
  $('monitor').hidden=target==='sensors'
  document.querySelector('main').classList.toggle('full',target==='sensors')
  if(target==='sensors')renderSensors()
  if(target==='history')renderHistory()
  if(target==='chat')renderChat()
  window.scrollTo(0,0)
}
function configView(){
  $('mode').innerHTML=icon(endpoint()?'link':'flask',16)+(endpoint()?'n8n terhubung':'Mode demo')
  $('mode').title='Atur koneksi chatbot'
  $('disclaimer').textContent=endpoint()?'Pesan dikirim ke n8n Chat Trigger. Jawaban dibuat AI dan bisa keliru.':'Mode demo: jawaban lokal dari data di panel. Hubungkan n8n di pengaturan.'
}
function openDialog(title,body){
  $('modal-title').textContent=title
  $('modal-body').innerHTML=body
  if(!$('modal').open)$('modal').showModal()
  $('modal').scrollTop=0
}
const tabs=wide=>'<div class="tabs'+(wide?' wide':'')+'" role="tablist" aria-label="Topik data">'+Object.values(DOMAINS).map(d=>'<button role="tab" data-act="tab" data-tab="'+d.key+'" aria-selected="'+(tab===d.key)+'">'+icon(d.icon,16)+'<span>'+(wide?d.label:d.short)+'</span></button>').join('')+'</div>'
const cat=(name,color)=>'<span class="cat" style="--c:'+color+'"><i></i>'+esc(name||'—')+'</span>'
const statusBadge=s=>'<span class="badge '+(s==='RUNNING'?'on':'')+'"><b></b>'+esc(s||'Tanpa status')+'</span>'
const domainIcon=(k,size=23)=>'<span class="metric-icon" style="--accent:'+DOMAINS[k].color+'">'+icon(DOMAINS[k].icon,size)+'</span>'
const askBtn=q=>'<button class="icon-btn ask" data-act="ask-about" data-q="'+esc(q)+'" title="Tanyakan ke asisten" aria-label="Tanyakan ke asisten">'+icon('chat',17)+'</button>'
const period=a=>(a.from||'—')+(a.to&&a.to!==a.from?' s.d. '+a.to:'')
function deviceNotes(d){
  const r=d.raw,h=hoursAgo(d.at),out=[]
  if(d.demo&&d.error)out.push(['alert','Live gagal ('+d.error+'), menampilkan data contoh'])
  else if(d.demo)out.push(['flask','Data contoh'])
  if(r.sensorFault===true)out.push(['alert','sensorFault aktif: nilai sensor disembunyikan'])
  if(r.dataValid===false)out.push(['info','dataValid = false: alat belum merekam data eksperimen yang valid'])
  if(!d.demo&&h!=null&&h>0.25)out.push(['clock','Tidak ada pembaruan sejak '+stamp(d.at)])
  return out
}

// ---------- Monitor (right column) ----------
function monitorBody(){
  const s=state[tab]
  if(!s.loadedAt)return '<p class="empty-state">Memuat data…</p>'
  if(tab==='air'){
    const items=[...(s.items||[])].sort((a,b)=>(b.pm25??-1)-(a.pm25??-1)).slice(0,6)
    if(!items.length)return '<p class="empty-state">Data kualitas udara belum tersedia.</p>'
    return '<p class="sub">PM2.5 rata-rata tertinggi lebih dulu</p>'+items.map(a=>'<button class="row" data-act="ask-about" data-q="'+esc('Bagaimana kualitas udara di '+a.kecamatan+'?')+'"><span class="row-main"><strong>'+esc(a.kecamatan)+'</strong><small>PM2.5 '+num(a.pm25)+' µg/m³ · HI '+num(a.heatIndex)+' °C</small></span>'+cat(a.category,catColor(ISPU,a.category))+'</button>').join('')
  }
  if(tab==='peat'){
    if(!(s.items||[]).length)return '<p class="empty-state">Data lahan gambut belum tersedia.</p>'
    return s.items.map(p=>{const h=hoursAgo(p.at);return '<button class="row" data-act="ask-about" data-q="'+esc('Bagaimana kondisi lahan gambut di '+(p.lokasi||p.id)+'?')+'"><span class="row-main"><strong>'+esc(p.id)+(p.lokasi?' · '+esc(p.lokasi):'')+'</strong><small>Kelembaban '+num(p.moisture)+' % · pH '+num(p.ph)+' · '+num(p.temperature)+' °C</small><small class="'+(h>24?'stale':'')+'">'+(h>24?icon('alert',13):'')+stamp(p.at)+'</small>'+(p.day?'<small>24 jam: '+(p.day.warning??0)+' warning · '+(p.day.critical??0)+' critical</small>':'')+'</span>'+cat(p.status,PEAT_STATUS[p.status]||'#6b7d79')+'</button>'}).join('')
  }
  return CAV_DEVICES.map(([dev])=>{
    const d=s.devices?.[dev]
    if(!d?.raw)return ''
    const r=d.raw,v=k=>cavValue(r,k),p=cavPressure(r)
    const cell=(label,val,extra)=>'<span><small>'+label+'</small><b class="'+(val.ok?'':'muted')+'">'+esc(val.text)+'</b>'+(extra?'<small>'+extra+'</small>':'')+'</span>'
    return '<button class="dev-mini" data-act="ask-about" data-q="'+esc('Bagaimana status '+d.label+' sekarang?')+'"><span class="dev-head"><span><strong>'+esc(d.label)+(d.demo?' <em>demo</em>':'')+'</strong><small>'+stamp(d.at)+'</small></span>'+statusBadge(r.runStatus)+'</span>'+(r.sensorFault===true?'<span class="fault">'+icon('alert',14)+'sensorFault aktif</span>':'')+'<span class="mini-grid">'+cell('Suhu air',v('temperatureC'))+cell('Kadar TDS',v('tdsPpm'))+cell('Debit air',v('flow1LMin'))+cell('Tekanan gauge',p?{ok:true,text:num(p.bar,4)+' bar'}:v('pressureGaugePa'),'target '+v('targetPressureGaugeBar').text)+'</span></button>'
  }).join('')
}
function renderMonitor(){
  $('monitor').innerHTML='<div class="monitor-title"><h2>'+icon('pulse',23)+'Ringkasan data</h2><button class="icon-btn" aria-label="Tentang data" title="Tentang data" data-act="about">'+icon('info',19)+'</button></div>'+tabs()+
  '<div class="monitor-body">'+monitorBody()+'</div>'+
  '<div class="monitor-end"><span class="src '+sourceClass(tab)+'" title="'+esc(sourceLine(tab))+'"><b></b>'+esc(sourceLine(tab))+'</span><button data-act="sensors" class="all">'+icon('grid',17)+'Lihat semua data</button></div>'
}

// ---------- Data page ----------
function airPage(s){
  const items=[...(s.items||[])].sort((a,b)=>(b.pm25??-1)-(a.pm25??-1))
  if(!items.length)return '<p class="empty-state">Data kualitas udara belum tersedia.</p>'
  const max=Math.max(60,...items.map(a=>a.pm25??0))
  return '<div class="legend"><span>Kategori ISPU</span>'+ISPU.map(([n,c])=>cat(n,c)).join('')+'</div>'+
  '<div class="aq-table" role="table" aria-label="Kualitas udara per kecamatan"><div class="aq-row head" role="row"><span>Kecamatan</span><span>PM2.5 rata-rata · ISPU paling sering</span><span>PM10</span><span>Heat index · kategori paling sering</span><span></span></div>'+
  items.map(a=>'<div class="aq-row" role="row"><span class="aq-name"><strong>'+esc(a.kecamatan)+'</strong><small>'+(a.kota?esc(a.kota)+' · ':'')+(a.n??'—')+' bacaan · '+esc(period(a))+'</small></span><span class="aq-ispu"><span class="bar"><i style="width:'+Math.min(100,(a.pm25??0)/max*100).toFixed(1)+'%;--c:'+catColor(ISPU,a.category)+'"></i></span><span class="aq-val">'+num(a.pm25)+' <small>µg/m³</small></span>'+cat(a.category,catColor(ISPU,a.category))+'</span><span class="aq-num"><small>PM10 </small>'+num(a.pm10)+' <small>µg/m³</small></span><span class="aq-num"><small>Heat index </small>'+num(a.heatIndex)+' <small>°C</small> '+cat(a.heatCategory,catColor(HEAT,a.heatCategory))+'</span>'+askBtn('Bagaimana kualitas udara di '+a.kecamatan+'?')+'</div>').join('')+'</div>'
}
// 24-hour summary (summary24h from the proxy): range of moisture/pH and how many readings were warning/critical.
function peatDay(d){
  if(!d)return ''
  const pct=v=>d.n?' ('+num(v/d.n*100,0)+' %)':''
  return '<div class="day"><small>24 jam terakhir · '+(d.n??'—')+' bacaan</small><dl>'+
    '<div><dt>Kelembaban</dt><dd>'+num(d.moistureMin)+'–'+num(d.moistureMax)+' %<small>rata-rata '+num(d.moistureAvg)+'</small></dd></div>'+
    '<div><dt>pH</dt><dd>'+num(d.phMin)+'–'+num(d.phMax)+'<small>rata-rata '+num(d.phAvg)+'</small></dd></div>'+
    '<div><dt>Warning</dt><dd class="'+(d.warning?'warn':'')+'">'+(d.warning??'—')+'<small>'+pct(d.warning)+'</small></dd></div>'+
    '<div><dt>Critical</dt><dd class="'+(d.critical?'crit':'')+'">'+(d.critical??'—')+'<small>'+pct(d.critical)+'</small></dd></div></dl></div>'
}
function peatPage(s){
  const items=s.items||[]
  if(!items.length)return '<p class="empty-state">Data lahan gambut belum tersedia.</p>'
  return '<div class="cards">'+items.map(p=>{const h=hoursAgo(p.at),c=PEAT_STATUS[p.status]||'#6b7d79'
    return '<article class="card" style="--c:'+c+'"><header><span><strong>'+esc(p.id)+'</strong><small>'+icon('pin',14)+esc(p.lokasi||'Lokasi tidak diketahui')+'</small></span>'+cat(p.status,c)+'</header>'+
    '<div class="big"><small>Kelembaban tanah</small><strong>'+num(p.moisture)+' <small>%</small></strong><span class="bar"><i style="width:'+Math.max(0,Math.min(100,p.moisture??0))+'%;--c:'+c+'"></i></span></div>'+
    '<dl><div><dt>pH</dt><dd>'+num(p.ph)+'</dd></div><div><dt>Suhu</dt><dd>'+num(p.temperature)+' °C</dd></div>'+(p.latitude!=null?'<div><dt>Koordinat</dt><dd>'+num(p.latitude,4)+', '+num(p.longitude,4)+'</dd></div>':'')+'</dl>'+
    (p.reason?'<p class="reason">'+esc(p.reason)+'</p>':'')+peatDay(p.day)+
    '<footer><small class="'+(h>24?'stale':'')+'">'+(h>24?icon('alert',14)+'Lebih dari 24 jam lalu · ':'')+stamp(p.at)+'</small><button class="secondary" data-act="ask-about" data-q="'+esc('Bagaimana kondisi lahan gambut di '+(p.lokasi||p.id)+'?')+'">'+icon('chat',16)+'Tanya</button></footer></article>'}).join('')+'</div>'
}
function cavPage(s){
  const groups=[['Air dan aliran',['temperatureC','tdsPpm','flow1LMin','flow1TotalLiters']],['Tekanan',['pressureGaugePa','pressureAbsolutePa','targetPressureGaugeBar','cavitationNumber']],['Udara sekitar (DHT)',['dhtTemperatureC','dhtHumidityPct']],['Kontrol',['runStatus','mode','experimentRunning','targetReached','relayOn','relayOnInterlockReason','servoAngle','pid']]]
  return '<div class="devices">'+CAV_DEVICES.map(([dev])=>{
    const d=s.devices?.[dev]
    if(!d?.raw)return ''
    const r=d.raw,p=cavPressure(r)
    const row=key=>{
      if(key==='pid'){const t=['Kp','Ki','Kd'].map(k=>k+' '+cavValue(r,k).text).join(' · ');return '<div class="row-static"><span class="metric-icon" style="--accent:#008163">'+icon('trend',21)+'</span><span>Parameter PID<small>Kp, Ki, Kd</small></span><b>'+esc(t)+'</b></div>'}
      const f=cavField(key),v=cavValue(r,key)
      return '<button data-act="ask-about" data-q="'+esc('Berapa '+f.label.toLowerCase()+' '+d.label+'?')+'"><span class="metric-icon" style="--accent:'+f.color+'">'+icon(f.symbol,21)+'</span><span>'+f.label+'<small>'+f.key+'</small></span><b class="'+(v.ok?'':v.why==='missing'?'empty':'invalid')+'">'+(v.ok||v.why==='missing'?'':icon('alert',14))+esc(v.text)+(key==='pressureGaugePa'&&p?'<small>= '+num(p.bar,4)+' bar</small>':key==='targetPressureGaugeBar'&&v.ok&&typeof v.value==='number'?'<small>= '+num(v.value*1e5,0)+' Pa</small>':'')+'</b></button>'
    }
    return '<article class="device-card"><header><span class="chip">'+icon('chip',25)+'</span><span><strong>'+esc(d.label)+'</strong><small>rtcTimestamp '+esc(r.rtcTimestamp??'—')+' WIB</small></span>'+statusBadge(r.runStatus)+'</header>'+
      deviceNotes(d).map(([ic,t])=>'<p class="note-line">'+icon(ic,16)+'<span>'+esc(t)+'</span></p>').join('')+
      (p?'<div class="compare"><span><small>Tekanan gauge vs target</small><strong>'+num(p.bar,4)+' / '+num(p.target,2)+' bar</strong></span><span class="bar"><i style="width:'+Math.min(100,Math.max(0,p.pct??0)).toFixed(1)+'%;--c:#e98b33"></i></span><small>'+(p.diff>=0?'+':'')+num(p.diff,4)+' bar · '+num(p.pct,1)+' % dari target (hasil hitungan, 1 bar = 100.000 Pa)</small></div>':'')+
      groups.map(([title,keys])=>'<section class="group"><h3>'+title+'</h3>'+keys.map(row).join('')+'</section>').join('')+
      '<div class="actions"><button class="secondary" data-act="payload" data-dev="'+dev+'">'+icon('db',17)+'Payload JSON</button></div></article>'
  }).join('')+'</div>'
}
function renderSensors(){
  const s=state[tab]
  const body=!s.loadedAt?'<p class="empty-state">Memuat data…</p>':tab==='air'?airPage(s):tab==='peat'?peatPage(s):cavPage(s)
  const note={air:'Rata-rata bacaan sensor bergerak pada periode yang tercantum; kategori dihitung dari bacaan sesaat, bukan ISPU 24 jam resmi. Untuk kondisi per lokasi dan saran, tanyakan ke asisten.',peat:'Status dan alasan ditampilkan apa adanya dari sensor_logs (RPC Supabase lewat proxy n8n). Diperbarui otomatis setiap '+CONFIG.peatRefreshSeconds+' detik; riwayat lebih panjang tersedia lewat asisten.',cav:'Nilai dengan flag ...Valid = false atau saat sensorFault aktif tidak ditampilkan. Tekanan alat dalam Pa, target dalam bar. Data diperbarui otomatis setiap '+CONFIG.cavRefreshSeconds+' detik.'}[tab]
  $('sensors').innerHTML='<div class="page-header"><h1>Data lingkungan</h1><button class="secondary" data-act="refresh">'+icon('refresh',17)+'Muat ulang</button></div>'+tabs(true)+
    '<div class="domain-head">'+domainIcon(tab)+'<span><strong>'+DOMAINS[tab].label+'</strong><small>'+DOMAINS[tab].desc+'</small></span><span class="src '+sourceClass(tab)+'"><b></b>'+esc(sourceLine(tab))+'</span></div>'+
    body+'<p class="caption">'+icon('info',18)+'<span>'+note+'</span></p>'
}
function showPayload(dev){
  const d=state.cav.devices?.[dev]
  if(!d)return
  dialogContext=d.raw
  openDialog('Payload '+d.label,'<p>'+(d.demo?'Contoh payload (demo) dengan format Firebase latest.json.'+(d.error?' Live gagal: '+esc(d.error)+'.':''):'Data live dari Firebase Realtime Database (read-only).')+'</p>'+(d.url?'<div class="label">Endpoint</div><code>'+esc(d.url)+'</code>':'')+'<div class="label">rtcTimestamp (WIB)</div><code>'+esc(d.raw?.rtcTimestamp??'—')+'</code><div class="label">JSON</div><pre>'+esc(JSON.stringify(d.raw,null,2))+'</pre><div class="actions"><button class="secondary" data-act="copy-json">'+icon('copy',17)+'Salin JSON</button></div>')
}

// ---------- History ----------
function renderHistory(){
  const q=$('find').value.trim().toLowerCase()
  const items=threads.filter(t=>t.messages.some(m=>m.text.toLowerCase().includes(q)))
  $('threads').innerHTML=items.length?items.map(t=>{const title=t.messages.find(m=>m.who==='user')?.text||'Percakapan';return '<div class="thread"><button data-act="open-thread" data-id="'+esc(t.id)+'">'+icon('message',22)+'<span><strong>'+esc(title)+'</strong><small>'+day(last(t.messages).at,'short')+' · '+clock(last(t.messages).at)+' WIB · '+(t.server?'n8n':'Demo')+' · '+t.messages.filter(m=>m.who==='user').length+' pertanyaan</small></span></button><button data-act="remove" class="icon-btn" aria-label="Hapus percakapan" data-id="'+esc(t.id)+'">'+icon('trash',18)+'</button></div>'}).join(''):'<p class="empty-state">'+(q?'Percakapan tidak ditemukan.':'Belum ada percakapan.')+'</p>'
}
function startNew(){
  if(busy)return notify('Tunggu jawaban atau hentikan permintaan terlebih dahulu.')
  active=newThread()
  $('question').value=''
  sizeInput()
  go('chat')
  $('question').focus()
}

// ---------- Chat ----------
const FEEDBACK_LINE=/\n*[ \t]*[_*]*ketik\s+\/puas\s+atau\s+\/tidak[^\n]*\s*$/i
const BULLET=/^\s*([-*•]|\d+[.)])\s+/
function formatted(text){
  const inline=s=>esc(s).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`\n]+)`/g,'<code class="inline">$1</code>')
  const line=l=>/^#{1,4}\s+/.test(l)?'<strong>'+inline(l.replace(/^#{1,4}\s+/,''))+'</strong>':inline(l)
  return text.replace(FEEDBACK_LINE,'').trim().split(/\n{2,}/).map(block=>{
    const lines=block.split('\n'), start=lines.findIndex(l=>BULLET.test(l))
    if(start>=0&&lines.slice(start).every(l=>BULLET.test(l)))return (start?'<p>'+lines.slice(0,start).map(line).join('<br>')+'</p>':'')+'<ul>'+lines.slice(start).map(l=>'<li>'+inline(l.replace(BULLET,''))+'</li>').join('')+'</ul>'
    return '<p>'+lines.map(line).join('<br>')+'</p>'
  }).join('')
}
// Feedback (/puas, /tidak) is stored by n8n on the LAST interaction of the session,
// so only the latest answer that invites feedback can be rated.
function rateableIndex(t){
  for(let i=t.messages.length-1;i>=0;i--){
    const m=t.messages[i]
    if(m.who==='assistant')return (m.kind==='n8n'||m.kind==='demo')&&/\/puas/.test(m.text)?i:-1
  }
  return -1
}
function botHeader(time,server) {
  return '<div class="ai-by"><span class="avatar">'+icon('spark',21)+'</span><strong>'+esc(APP)+' AI</strong>'+(server?'<small>n8n</small>':'')+(time?'<time>'+clock(time)+'</time>':'')+'</div>'
}
const chipIcon={air:'wind',peat:'plant',cav:'gauge',mix:'layers'}
function renderChat(){
  const log=$('stream'), messages=active.messages, waiting=busy?.id===active.id, rate=rateableIndex(active)
  let html='', prev=''
  messages.forEach((m,i)=>{
    const date=day(m.at)
    if(date!==prev){html+='<div class="date">'+date+'</div>';prev=date}
    if(m.who==='user'){
      html+='<div class="user-line"><div class="bubble"><span>'+esc(m.text)+'</span><time>'+clock(m.at)+' '+icon('checks',16)+'</time></div></div>'
    }else if(m.who==='note'){
      html+='<div class="fb-note">'+icon(m.vote==='puas'?'upvote':'downvote',15)+'<span><strong>Penilaian: '+(m.vote==='puas'?'puas':'tidak puas')+'</strong> · '+esc(m.text)+'</span><time>'+clock(m.at)+'</time></div>'
    }else{
      let actions
      if(m.kind==='error')actions='<button class="source retry" data-act="retry" data-n="'+(i-1)+'">'+icon('refresh',14)+'Coba lagi</button>'
      else{
        actions='<button class="icon-btn" data-act="copy" data-n="'+i+'" title="Salin jawaban" aria-label="Salin jawaban">'+icon('copy',16)+'</button>'
        if(i===rate)actions+='<span class="separator"></span><span class="rate-label">Nilai jawaban:</span><button class="vote" data-act="vote" data-vote="puas" aria-pressed="'+(m.vote==='puas')+'" '+(waiting?'disabled':'')+'>'+icon('upvote',15)+'Puas</button><button class="vote" data-act="vote" data-vote="tidak" aria-pressed="'+(m.vote==='tidak')+'" '+(waiting?'disabled':'')+'>'+icon('downvote',15)+'Tidak puas</button>'
        else if(m.vote)actions+='<span class="separator"></span><span class="rate-label">Dinilai '+(m.vote==='puas'?'puas':'tidak puas')+'</span>'
      }
      html+='<article class="reply'+(m.kind==='error'?' failed':'')+'">'+botHeader(m.at,m.kind==='n8n')+'<div class="reply-body">'+formatted(m.text)+'</div><div class="reply-actions">'+actions+'</div></article>'
    }
  })
  if(!messages.length)html='<div class="welcome"><div class="avatar">'+icon('spark',27)+'</div><h2>Apa yang ingin Anda ketahui?</h2><p>Satu percakapan bisa membahas ketiga topik sekaligus. Pilih contoh atau tulis pertanyaan Anda.</p><div class="domain-cards">'+Object.values(DOMAINS).map(d=>'<section>'+domainIcon(d.key,20)+'<h3>'+d.label+'</h3>'+EXAMPLES[d.key].slice(0,2).map(([,q])=>'<button data-act="prompt" data-q="'+esc(q)+'">'+esc(q)+'</button>').join('')+'</section>').join('')+'</div></div>'
  if(waiting)html+='<article class="reply pending">'+botHeader(null,!!endpoint())+'<div class="typing"><i></i><i></i><i></i>'+(busy.feedback?'<span>Mengirim penilaian…</span>':'')+'</div></article>'
  log.innerHTML=html
  const asked=new Set(messages.filter(m=>m.who==='user').map(m=>m.text))
  $('prompts').innerHTML=['air','peat','cav','mix'].map(k=>{const [label,q]=EXAMPLES[k].find(([,q])=>!asked.has(q))||EXAMPLES[k][0];return '<button data-act="prompt" data-q="'+esc(q)+'" title="'+esc(q)+'">'+icon(chipIcon[k],17)+esc(label)+'</button>'}).join('')
  $('prompts').hidden=!!waiting||!messages.length
  $('send').innerHTML=icon(waiting?'close':'send',22)
  $('send').title=waiting?'Hentikan permintaan':'Kirim pertanyaan'
  $('send').setAttribute('aria-label',$('send').title)
  $('question').required=!waiting
  requestAnimationFrame(()=>{
    if(messages.length>2||waiting){
      log.scrollTop=log.scrollHeight
      // A new answer that does not fit: show it from its question down instead of from its last line,
      // so the reader starts at the beginning rather than mid-text at the top edge of the stream.
      const last=messages[messages.length-1], q=[...log.querySelectorAll('.user-line')].pop()
      if(!waiting&&last?.who==='assistant'&&q){
        const top=q.getBoundingClientRect().top-log.getBoundingClientRect().top+log.scrollTop-12
        if(top<log.scrollTop)log.scrollTop=Math.max(0,top)
      }
    }else log.scrollTop=0
  })
}
function sizeInput(){
  const el=$('question')
  el.setCustomValidity('')
  el.style.height='auto'
  el.style.height=Math.min(Math.max(el.scrollHeight,24),100)+'px'
}
function validateEndpoint(raw){
  if(/[<>]/.test(raw))throw Error('url')
  const url=new URL(raw)
  const local=/^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[\w-]+\.local)$/.test(url.hostname)
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&local))throw Error('url')
  if(url.username||url.password||url.hash)throw Error('url')
  return url.href
}
// n8n Chat Trigger: POST {action:'sendMessage', sessionId, chatInput}; the reply is the last node's
// JSON ({output}) or, with streaming enabled, newline-delimited {type:'item', content} chunks.
function parseChatReply(raw){
  let parsed
  try{parsed=JSON.parse(raw)}catch{
    const chunks=raw.split('\n').map(l=>{try{return JSON.parse(l)}catch{return null}}).filter(o=>o&&typeof o==='object')
    if(chunks.some(o=>o.type==='item'))parsed=chunks.filter(o=>o.type==='item').map(o=>o.content??'').join('')
    else if(/^\s*</.test(raw))throw Error('format')
    else parsed=raw
  }
  if(Array.isArray(parsed))parsed=parsed[0]
  const reply=typeof parsed==='string'?parsed:parsed?.output??parsed?.text??parsed?.answer??parsed?.response??parsed?.message
  if(typeof reply!=='string'||!reply.trim()||reply.length>60000)throw Error('format')
  return reply.trim()
}
async function chatRequest(url,sessionId,chatInput,signal){
  const res=await fetch(validateEndpoint(url),{
    method:'POST',signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json','Accept':'application/json, text/plain'},
    body:JSON.stringify({action:'sendMessage',sessionId,chatInput})
  })
  if(!res.ok)throw Error('HTTP '+res.status)
  return parseChatReply(await res.text())
}
function failure(err,ctl){
  if(ctl.signal.aborted)return ctl.signal.reason==='timeout'?'Waktu tunggu n8n habis.':'Permintaan dihentikan.'
  if(err.message==='format')return 'Format jawaban n8n tidak dikenali. Pastikan node terakhir mengirim field output.'
  if(err.message==='url')return 'URL Chat Trigger tidak valid. Gunakan HTTPS (atau HTTP untuk localhost/jaringan lokal) tanpa kredensial.'
  return 'Tidak dapat menerima jawaban n8n'+(/^HTTP \d+$/.test(err.message)?' ('+err.message+')':'')+'. Periksa URL Chat Trigger, workflow aktif, dan Allowed Origins (CORS).'
}
async function ask(raw){
  const text=raw.trim()
  if(!text||busy)return
  const fb=text.toLowerCase().match(/^\/(puas|tidak)$/)
  if(fb)return sendFeedback(fb[1])
  if(!compatible(active)){active=newThread();notify('Chat baru dibuat untuk koneksi yang aktif.')}
  const t=active, url=endpoint(), ctl=new AbortController()
  let timer
  busy={id:t.id,ctl}
  t.messages.push({who:'user',at:stampNow(),text})
  threads=[t,...threads.filter(o=>o.id!==t.id)]
  $('question').value='';sizeInput();persist();go('chat')
  try{
    let answer
    if(url){
      timer=setTimeout(()=>ctl.abort('timeout'),90000)
      answer=await chatRequest(url,t.id,text,ctl.signal)
    }else{
      await wait(450,ctl.signal)
      answer=demoReply(text,state).text
    }
    t.messages.push({who:'assistant',text:answer,kind:url?'n8n':'demo',at:stampNow()})
  }catch(err){
    t.messages.push({who:'assistant',text:failure(err,ctl),kind:'error',at:stampNow()})
  }finally{
    clearTimeout(timer);busy=null;persist()
    if(page==='chat')renderChat()
    if(page==='history')renderHistory()
  }
}
async function sendFeedback(vote){
  if(busy)return notify('Tunggu jawaban selesai sebelum memberi penilaian.')
  const t=active, i=rateableIndex(t)
  if(i<0)return notify('Belum ada jawaban yang bisa dinilai di chat ini.')
  if(!compatible(t))return notify('Koneksi berubah. Penilaian hanya bisa dikirim ke server asal chat ini.')
  const url=endpoint(), ctl=new AbortController()
  let timer
  busy={id:t.id,ctl,feedback:true}
  $('question').value='';sizeInput();renderChat()
  try{
    let reply
    if(url){
      timer=setTimeout(()=>ctl.abort('timeout'),30000)
      reply=await chatRequest(url,t.id,'/'+vote,ctl.signal)
    }else{
      await wait(250,ctl.signal)
      reply='Terima kasih, penilaianmu sudah dicatat. (Mode demo: tidak dikirim ke server.)'
    }
    t.messages[i].vote=vote
    t.messages.push({who:'note',kind:'feedback',vote,text:reply,at:stampNow()})
    notify('Penilaian terkirim.')
  }catch(err){
    notify('Penilaian gagal dikirim. '+failure(err,ctl))
  }finally{
    clearTimeout(timer);busy=null;persist()
    if(page==='chat')renderChat()
  }
}

// ---------- Dialogs ----------
function settings(){
  const sources=Object.values(DOMAINS).map(d=>'<li>'+icon(d.icon,16)+'<span><strong>'+d.label+'</strong><small>'+esc(sourceLine(d.key))+'</small></span></li>').join('')
  openDialog('Pengaturan asisten','<form id="config"><label class="radio"><input type="radio" name="connection" value="demo" '+(!endpoint()?'checked':'')+'><span><strong>Mode demo</strong><small>Jawaban lokal dari data di panel. Tidak ada pesan yang dikirim ke server.</small></span></label><label class="radio"><input type="radio" name="connection" value="server" '+(endpoint()?'checked':'')+'><span><strong>n8n Chat Trigger (Learning Agent)</strong><small>Pertanyaan dan penilaian /puas atau /tidak dikirim ke workflow A dengan sessionId per percakapan.</small></span></label><label for="hook" class="label">URL Chat Trigger n8n</label><input id="hook" type="url" value="'+esc(endpoint())+'" autocomplete="off" spellcheck="false" placeholder="'+esc(CONFIG.n8nChatUrl||'https://n8n-anda/webhook/<WEBHOOK_ID>/chat')+'"><p>Bawaan build (N8N_CHAT_URL): <code class="inline">'+esc(CONFIG.n8nChatUrl||'belum diatur')+'</code>'+(CONFIG.n8nChatUrl&&!DEFAULT_HOOK?' (masih placeholder, jadi mode demo)':'')+'. Perubahan di sini hanya berlaku di tab ini dan membuka chat baru.</p><details><summary>Format integrasi</summary><p>Chat Trigger: <em>Make Chat Publicly Available</em> aktif, Authentication <em>None</em>, Allowed Origins (CORS) mencakup asal halaman ini, Response Mode <em>When Last Node Finishes</em>. Jawaban dibaca dari field <code class="inline">output</code>.</p><pre>'+esc(JSON.stringify({action:'sendMessage',sessionId:active.id,chatInput:EXAMPLES.air[0][1]},null,2))+'</pre></details><div class="label">Sumber data dasbor</div><ul class="sources">'+sources+'</ul><p>Diatur saat build lewat file .env (lihat README).</p><p class="error" role="alert" id="error"></p><div class="actions">'+(hookOverride!=null?'<button type="button" class="secondary" data-act="hook-default">Pakai bawaan</button>':'')+'<button type="button" class="secondary" data-act="close">Batal</button><button class="primary" type="submit">Simpan</button></div></form>')
  const form=$('config')
  $('hook').oninput=()=>form.elements.connection.value='server'
  form.onsubmit=e=>{
    e.preventDefault()
    let target=''
    if(form.elements.connection.value==='server'){
      try{target=validateEndpoint($('hook').value.trim())}
      catch{$('error').textContent='Masukkan URL lengkap (ganti <WEBHOOK_ID>) dengan HTTPS, atau HTTP untuk localhost/jaringan lokal, tanpa kredensial.';return}
    }
    applyEndpoint(target===DEFAULT_HOOK?null:target)
  }
}
function applyEndpoint(override){
  if(busy){$('error').textContent='Tunggu jawaban sebelum mengubah koneksi.';return}
  const before=endpoint()
  hookOverride=override
  save('sessionStorage','hook',override)
  $('modal').close()
  configView()
  if(endpoint()!==before)startNew()
  notify(endpoint()?'Terhubung ke n8n. Koneksi dicoba saat mengirim pesan.':'Mode demo aktif.')
}
function examples(){
  openDialog('Contoh pertanyaan','<p>Pilih contoh untuk dimasukkan ke kolom pesan. Anda dapat mengeditnya sebelum mengirim.</p>'+['air','peat','cav','mix'].map(k=>'<div class="label">'+(DOMAINS[k]?.label||'Gabungan')+'</div><div class="choice">'+EXAMPLES[k].map(([,q])=>'<button data-act="pick" data-q="'+esc(q)+'">'+icon(chipIcon[k],18)+esc(q)+'</button>').join('')+'</div>').join(''))
}
async function copyText(text,el){
  try{
    await navigator.clipboard.writeText(text)
  }catch{
    const field=document.createElement('textarea')
    field.value=text;field.style.position='fixed';field.style.opacity=0
    ;($('modal').open?$('modal-body'):document.body).append(field)
    field.select()
    const copied=document.execCommand('copy')
    field.remove()
    if(!copied){openDialog('Salin secara manual','<pre>'+esc(text)+'</pre>');return}
  }
  const old=el.innerHTML
  el.innerHTML=icon('check',17)+(el.dataset.act==='copy-json'?'Tersalin':'')
  setTimeout(()=>el.innerHTML=old,1500)
}
function prefill(q){
  $('modal').close()
  if(!compatible(active)&&!busy)active=newThread()
  go('chat')
  $('question').value=q
  sizeInput();$('question').focus()
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]')
  if(!el||el.disabled)return
  const action=el.dataset.act,n=Number(el.dataset.n),id=el.dataset.id
  const msg=active.messages[n]
  switch(action){
    case 'history':$('find').value='';go('history');break
    case 'chat':case 'sensors':go(action);break
    case 'close':$('modal').close();break
    case 'settings':settings();break
    case 'hook-default':applyEndpoint(null);break
    case 'profile':openDialog('Profil lokal','<div class="detail-value"><span class="profile">LD</span><strong>Pengguna lokal</strong></div><p>Zona waktu Asia/Jakarta (WIB). Riwayat chat tersimpan di browser ini; sessionId setiap percakapan dikirim ke n8n agar memori dan penilaian tetap pada sesi yang sama.</p><div class="actions"><button data-act="settings" class="secondary">'+icon('gear',17)+'Pengaturan asisten</button></div>');break
    case 'new':startNew();break
    case 'insert':examples();break
    case 'prompt':ask(el.dataset.q);break
    case 'pick':case 'ask-about':prefill(el.dataset.q);break
    case 'tab':
      tab=el.dataset.tab;save('sessionStorage','tab',tab);renderMonitor()
      if(page==='sensors')renderSensors()
      ;(page==='sensors'?$('sensors'):$('monitor')).querySelector('[data-tab="'+tab+'"]')?.focus();break
    case 'refresh':refresh().then(()=>notify('Data dimuat ulang.'));break
    case 'payload':showPayload(el.dataset.dev);break
    case 'copy-json':copyText(JSON.stringify(dialogContext,null,2),el);break
    case 'about':openDialog('Tentang '+APP,'<p>'+esc(APP)+' adalah antarmuka chatbot Learning Agent (n8n) untuk tiga topik: kualitas udara Kota Bandung, lahan gambut (PG-001 s.d. PG-003), dan alat kavitasi ESP32-01/02. Satu percakapan dapat membahas beberapa topik sekaligus.</p><p>Panel data membaca sumber yang sama dengan tool agen: kualitas udara dan lahan gambut lewat proxy n8n (API kualitas udara dan RPC Supabase sensor_latest dan ringkasan 24 jam), serta Firebase Realtime Database untuk kavitasi (read-only). Bila sumber tidak bisa dimuat, snapshot atau data contoh ditampilkan.</p><p>Nilai jawaban dengan tombol Puas atau Tidak puas (setara mengetik /puas atau /tidak). Penilaian disimpan pada jawaban terakhir di sesi yang sama dan dipakai Learning Element.</p><p>Waktu ditampilkan dalam WIB (UTC+7).</p>');break
    case 'retry':
      if(busy)break
      if(compatible(active)&&n===active.messages.length-2&&active.messages[n+1].kind==='error')active.messages.splice(n,2)
      ask(msg.text);break
    case 'copy':copyText(msg.text.replace(FEEDBACK_LINE,'').replaceAll('**',''),el);break
    case 'vote':sendFeedback(el.dataset.vote);break
    case 'open-thread':{
      if(busy&&busy.id!==id)return notify('Tunggu jawaban sebelum berpindah chat.')
      active=threads.find(t=>t.id===id)
      save('sessionStorage','active',id)
      $('question').value='';go('chat');sizeInput()
      if(!compatible(active))notify('Koneksi berbeda. Pesan berikutnya akan membuka chat baru.')
      break
    }
    case 'remove':
      if(busy?.id===id)return notify('Tunggu jawaban sebelum menghapus chat ini.')
      openDialog('Hapus percakapan?','<p>Chat ini akan dihapus dari riwayat browser. Data di n8n/Supabase tidak ikut terhapus.</p><div class="actions"><button class="secondary" data-act="close">Batal</button><button class="primary danger" data-act="confirm-remove" data-id="'+esc(id)+'">Hapus chat</button></div>');break
    case 'confirm-remove':
      threads=threads.filter(t=>t.id!==id)
      if(active.id===id)active=newThread()
      persist();$('modal').close();renderHistory();break
  }
})
$('find').oninput=renderHistory
$('modal').addEventListener('click',e=>{
  if(e.target!==$('modal'))return
  const r=$('modal').getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('modal').close()
})
$('question').oninput=sizeInput
$('question').oninvalid=e=>e.target.setCustomValidity('Tulis pertanyaan terlebih dahulu.')
$('question').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
    e.preventDefault()
    if(!busy)ask($('question').value)
  }
}
$('ask').onsubmit=e=>{
  e.preventDefault()
  if(busy)busy.ctl.abort('cancel')
  else ask($('question').value)
}
configView()
go('chat')
refresh()
// Polling: cavitation (Firebase) often, peat every minute, air rarely (historical data).
const poll=(key,on,seconds,min)=>{if(on)setInterval(()=>{if(!document.hidden)refresh([key])},Math.max(min,seconds)*1000)}
poll('cav',CONFIG.firebaseDbUrl,CONFIG.cavRefreshSeconds,5)
poll('peat',CONFIG.peatProxyUrl,CONFIG.peatRefreshSeconds,15)
poll('air',CONFIG.airProxyUrl,CONFIG.airRefreshSeconds,60)
