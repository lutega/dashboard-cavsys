const $ = id => document.getElementById(id)
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon,el.dataset.size||20))
function getSaved(storage,key,def){
  try{return JSON.parse(window[storage].getItem('cavita.'+key))??def}catch{return def}
}
function save(storage,key,value){
  try{window[storage].setItem('cavita.'+key,JSON.stringify(value));return true}catch{return false}
}
const idGen=()=>globalThis.crypto?.randomUUID?.() || 'chat-'+Date.now()+'-'+Math.random().toString(36).slice(2)
const last = arr => arr[arr.length-1]
const stampNow = ()=>new Date().toISOString()
const demoPrompt='Bagaimana kondisi air saat ini?'
const sourceDemo={data:DEMO,demo:true}
let source=getSaved('sessionStorage','source',sourceDemo)
let endpoint=getSaved('sessionStorage','hook','')
let threads=getSaved('localStorage','threads',null)
const newThread=()=>({id:idGen(),messages:[],source,server:endpoint?new URL(endpoint).origin:''})
if(!Array.isArray(threads)){
  const first={id:idGen(),source:sourceDemo,server:'',messages:[
    {who:'user',text:demoPrompt,at:DEMO.ts},
    {who:'assistant',text:demoReply(demoPrompt,DEMO),at:DEMO.ts,kind:'demo'}
  ]}
  threads=[first]
}
let active=threads.find(t=>t.id===getSaved('sessionStorage','active',''))||threads[0]||newThread()
const compatible = t =>JSON.stringify(t.source)===JSON.stringify(source)&&t.server===(endpoint?new URL(endpoint).origin:'')
if(!compatible(active))active=newThread()
let page='chat', busy=null, noteTimer, dialogContext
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
function go(tab){
  page=tab
  for(const key of ['chat','history','sensors'])$(key).hidden=key!==tab
  document.querySelectorAll('[data-page]').forEach(el=>el.dataset.page===tab?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current'))
  $('monitor').hidden=tab==='sensors'
  document.querySelector('main').classList.toggle('full',tab==='sensors')
  if(tab==='sensors') renderSensors()
  if(tab==='history')renderHistory()
  if(tab==='chat')renderChat()
  window.scrollTo(0,0)
}
function configView(){
  $('mode').innerHTML=icon(endpoint?'link':'flask',16)+(endpoint?'Webhook n8n':'Mode demo')
  $('mode').title='Atur sumber jawaban'
  $('disclaimer').textContent=endpoint?'Pesan dan data sensor dikirim ke n8n.':'Jawaban demo berdasarkan '+(source.demo?'contoh telemetri.':'data yang dimuat.')
  renderMonitor()
}
function badge(d) {
  return '<span class="badge '+(d.run_status==='RUNNING'?'on':'')+'"><b></b>'+esc(d.run_status||'Tanpa status')+'</span>'
}
function sensorIcon(p){
  return '<span class="metric-icon" style="--accent:'+p.color+'">'+icon(p.symbol,23)+'</span>'
}
function spark(p,n,big=false) {
  const points=p.points, min=Math.min(...points), range=Math.max(...points)-min
  const w=big?500:118, h=big?130:42
  const id='grad'+n+(big?'large':'small')
  const coords=points.map((v,i)=>[+(3+(w-7)*i/(points.length-1)).toFixed(1),+(range?h-6-(h-12)*(v-min)/range:h/2).toFixed(1)])
  let line='M'+coords[0].join(' ')
  for(let i=1;i<coords.length;i++){
    const [x,y]=coords[i], [x0,y0]=coords[i-1],mid=(x+x0)/2
    line+=' C'+mid+' '+y0+' '+mid+' '+y+' '+x+' '+y
  }
  return '<svg class="'+(big?'big-chart':'spark')+'" viewBox="0 0 '+w+' '+h+'" aria-label="Tren simulasi '+p.label+'" role="img" style="color:'+p.color+'" preserveAspectRatio="none"><defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/></linearGradient></defs><path d="'+line+' L'+(w-4)+' '+h+'L3 '+h+'Z" fill="url(#'+id+')"/><path d="'+line+'" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="'+(big?2.5:1.9)+'" vector-effect="non-scaling-stroke"/><circle cx="'+last(coords)[0]+'" cy="'+last(coords)[1]+'" r="'+(big?3.8:2.9)+'" fill="currentColor"/></svg>'
}
function renderMonitor(){
  const d=source.data
  $('monitor').innerHTML='<div class="monitor-title"><h2>'+icon('pulse',23)+'Ringkasan sensor</h2><button class="icon-btn" aria-label="Informasi telemetri" title="Informasi telemetri" data-act="about">'+icon('info',19)+'</button></div>'+
  '<button class="device" data-act="payload"><span class="chip">'+icon('chip',24)+'</span><span><strong>'+esc(d.device_id)+'</strong><small>'+day(d.ts,'short')+' · '+clock(d.ts)+' WIB</small></span>'+badge(d)+'</button>'+
  '<div class="metrics">'+parameters.slice(0,5).map((p,i)=>'<button class="metric" data-act="detail" data-n="'+i+'">'+sensorIcon(p)+'<span class="measure"><span>'+p.label+'</span><strong>'+valueOfSensor(d,i)+' <small>'+(d[p.key]!=null?p.unit:'')+'</small></strong></span>'+(source.demo?spark(p,i):'')+'</button>').join('')+'</div>'+
  '<div class="monitor-end">'+(source.demo?'<button class="sim" data-act="about">'+icon('trend',15)+'Tren simulasi · 1 jam terakhir</button>':'<small>Satu pembacaan dari JSON</small>')+'<button data-act="sensors" class="all">'+icon('grid',17)+'Lihat semua sensor</button></div>'
}
function renderSensors() {
  const d=source.data,missing=parameters.filter(p=>d[p.key]==null).length
  const group=(title,nums)=>'<section class="group"><h3>'+title+'</h3>'+nums.map(i=>{
    const p=parameters[i]
    return '<button data-act="detail" data-n="'+i+'">'+sensorIcon(p)+'<span>'+p.label+'<small>'+p.camel+'</small></span><b class="'+(d[p.key]==null?'empty':'')+'">'+(d[p.key]==null?'Belum tersedia':esc(reading(d,i)))+'</b></button>'
  }).join('')+'</section>'
  $('sensors').innerHTML='<div class="page-header"><h1>Data sensor</h1><button class="secondary" data-act="payload">'+icon('db',17)+'Payload JSON</button></div>'+
    '<div class="device device-wide"><span class="chip">'+icon('chip',25)+'</span><span><strong>'+esc(d.device_id)+'</strong><small>'+day(d.ts)+' · '+clock(d.ts)+' WIB</small></span>'+badge(d)+'<button class="primary" data-act="load">'+icon('edit',16)+'Muat JSON</button></div>'+
    '<div class="groups">'+group('Air dan aliran',[0,1,2,5,3,6])+'<div>'+group('Lingkungan',[7,4])+group('Perangkat dan aktuator',[8,9,10,11])+'</div></div>'+
    '<p class="caption">'+icon('info',18)+'<span>'+(source.demo?'Data contoh':'Data dari JSON')+' · '+(12-missing)+' dari 12 parameter diterima. Data kelembapan tanah tidak tercantum dalam skema ini.</span></p>'
}
function openDialog(title,body){
  $('modal-title').textContent=title
  $('modal-body').innerHTML=body
  if(!$('modal').open)$('modal').showModal()
  $('modal').scrollTop=0
}
function showPayload(s=source) {
  const d=s.data
  dialogContext=s
  openDialog('Sumber telemetri','<p>'+(s.demo?'Contoh payload MQTT':'Data JSON yang dimuat')+' · '+esc(d.device_id)+'</p><div class="label">Topik MQTT</div><code>'+TOPIC+'</code><div class="label">rtcTimestamp · WIB</div><code>'+localISO(d.ts)+'</code><div class="label">Payload · UTC</div><pre>'+esc(JSON.stringify(d,null,2))+'</pre><div class="actions"><button class="secondary" data-act="copy-json">'+icon('copy',17)+'Salin JSON</button><button class="primary" data-act="load">Muat JSON</button></div>')
}
function showDetail(i) {
  const d=source.data,p=parameters[i],chart=source.demo&&p.points
  const details=chart?'<div class="chart-area"><strong>Tren simulasi · 1 jam</strong>'+spark(p,i,true)+'<div class="chart-time"><span>'+clock(Date.parse(d.ts)-36e5)+'</span><span>'+clock(Date.parse(d.ts)-18e5)+'</span><span>'+clock(d.ts)+' WIB</span></div></div><p>Hanya nilai terakhir yang berasal dari contoh payload. Titik sebelumnya merupakan ilustrasi.</p>':'<p>'+(d[p.key]!=null?'Tersedia satu pembacaan.':'Parameter ini tidak dikirim pada pembacaan tersebut.')+'</p>'
  openDialog(p.label,'<div class="detail-value">'+sensorIcon(p)+'<strong>'+esc(reading(d,i))+'</strong></div><p>'+esc(d.device_id)+' · '+day(d.ts)+' · '+clock(d.ts)+' WIB</p><code>'+p.camel+' · '+p.key+'</code>'+details+'<div class="actions"><button class="secondary" data-act="payload">Lihat JSON</button><button class="primary" data-act="pick" data-n="'+i+'">'+icon('chat',17)+'Tanya Cavita</button></div>')
}
function renderHistory(){
  const q=$('find').value.trim().toLowerCase()
  const items=threads.filter(t=>t.messages.some(m=>m.text.toLowerCase().includes(q)))
  $('threads').innerHTML=items.length?items.map(t=>'<div class="thread"><button data-act="open-thread" data-id="'+t.id+'">'+icon('message',22)+'<span><strong>'+esc(t.messages[0].text)+'</strong><small>'+day(last(t.messages).at,'short')+' · '+clock(last(t.messages).at)+' WIB · '+(t.server?'n8n':'Demo')+'</small></span></button><button data-act="remove" class="icon-btn" aria-label="Hapus percakapan" data-id="'+t.id+'">'+icon('trash',18)+'</button></div>').join(''):'<p class="empty-state">'+(q?'Percakapan tidak ditemukan.':'Belum ada percakapan.')+'</p>'
}
function startNew(){
  if(busy)return notify('Tunggu jawaban atau hentikan permintaan terlebih dahulu.')
  active=newThread()
  $('question').value=''
  sizeInput()
  go('chat')
  $('question').focus()
}
function formatted(text){
  return esc(text).replace(/\*\*([^*\n]+)\*\*/g,(_,body)=>/^[-\d.,]+ (°C|%|Pa|ppm|L|L\/menit|°)$/.test(body)?'<strong class="metric-unit">'+body+'</strong>':'<strong>'+body+'</strong>').replace(/\n\n/g,'</p><p>').replace(/\n/g,'<br>')
}
const presets=[
  ['plant','Kondisi tanah','Bagaimana kondisi tanah saat ini?'],
  ['drop','Kualitas air','Bagaimana kualitas air saat ini?'],
  ['gauge','Tekanan air','Berapa tekanan gauge dan tekanan absolut?'],
  ['chip','Status alat','Bagaimana status alat dan mode operasinya?'],
  ['flow','Debit air','Berapa debit air dan volume totalnya?'],
  ['humidity','Kelembapan udara','Berapa kelembapan dan suhu udara di sekitar alat?']
]
function botHeader(time,server) {
  return '<div class="ai-by"><span class="avatar">'+icon('spark',21)+'</span><strong>Cavita AI</strong>'+(server?'<small>n8n</small>':'')+(time?'<time>'+clock(time)+'</time>':'')+'</div>'
}
function renderChat(){
  const log=$('stream'), messages=active.messages, waiting=busy?.id===active.id
  let html='', prev=''
  messages.forEach((m,i)=>{
    const date=day(m.at)
    if(date!==prev){html+='<div class="date">'+date+'</div>';prev=date}
    if(m.who==='user'){
      html+='<div class="user-line"><div class="bubble"><span>'+esc(m.text)+'</span><time>'+clock(m.at)+' '+icon('checks',16)+'</time></div></div>'
    }else{
      const feedback=(type,title)=>'<button class="icon-btn" data-act="'+type+'" data-n="'+i+'" aria-label="'+title+'" title="'+title+'" aria-pressed="'+(m.vote===type)+'">'+icon(type,16)+'</button>'
      html+='<article class="reply">'+botHeader(m.at,m.kind==='n8n')+'<div class="reply-body"><p>'+formatted(m.text)+'</p></div><div class="reply-actions">'+(m.kind==='error'?'<button class="source retry" data-act="retry" data-n="'+(i-1)+'">Coba lagi</button>':'<button class="source" data-act="message-source" title="Lihat konteks sensor">'+icon('db',14)+(m.kind==='n8n'?'Konteks':'Telemetri')+' '+esc(active.source.data.device_id)+icon('down',14)+'</button><span class="separator"></span><button class="icon-btn" data-act="copy" data-n="'+i+'" title="Salin jawaban" aria-label="Salin jawaban">'+icon('copy',16)+'</button>'+feedback('upvote','Membantu')+feedback('downvote','Kurang membantu'))+'</div></article>'
    }
  })
  if(!messages.length)html='<div class="welcome"><div class="avatar">'+icon('spark',27)+'</div><h2>Apa yang ingin Anda ketahui?</h2><p>Pilih topik di bawah atau tulis pertanyaan Anda.</p></div>'
  if(waiting)html+='<article class="reply pending">'+botHeader(null,!!endpoint)+'<div class="typing"><i></i><i></i><i></i></div></article>'
  log.innerHTML=html
  const ids=messages.length===2&&messages[0].text===demoPrompt?[0,2,3]:[0,1,3,2,4,5].filter(n=>presets[n][2]!==messages.at(-2)?.text).slice(0,3)
  $('prompts').innerHTML=ids.map(n=>'<button data-act="prompt" data-n="'+n+'">'+icon(presets[n][0],17)+presets[n][1]+'</button>').join('')
  $('prompts').hidden=!!waiting
  $('send').innerHTML=icon(waiting?'close':'send',22)
  $('send').title=waiting?'Hentikan permintaan':'Kirim pertanyaan'
  $('send').setAttribute('aria-label',$('send').title)
  $('question').required=!waiting
  requestAnimationFrame(()=>{
    if(messages.length>2||waiting){
      log.scrollTop=log.scrollHeight
      const final=log.lastElementChild
      if(final&&final.offsetHeight>log.clientHeight-16)log.scrollTop-=final.offsetHeight-log.clientHeight+20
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
  const url=new URL(raw)
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw Error()
  if(url.username||url.password||url.hash||url.search)throw Error()
  return url.href
}
async function getRemoteAnswer(url,t,text,signal){
  const res=await fetch(validateEndpoint(url),{
    method:'POST',signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json','Accept':'application/json, text/plain'},
    body:JSON.stringify({action:'sendMessage',sessionId:t.id,chatInput:text,metadata:{device_id:t.source.data.device_id,topic:TOPIC,telemetry:t.source.data,timezone:'Asia/Jakarta',isExample:t.source.demo}})
  })
  if(!res.ok)throw Error('HTTP '+res.status)
  const raw=await res.text()
  let parsed=raw
  try{parsed=JSON.parse(raw)}catch{if(/^\s*</.test(raw))throw Error('format')}
  if(Array.isArray(parsed))parsed=parsed[0]
  const reply=typeof parsed==='string'?parsed:parsed?.output??parsed?.text??parsed?.answer??parsed?.response
  if(typeof reply!=='string'||!reply.trim()||reply.length>60000)throw Error('format')
  return reply.trim()
}
async function ask(raw){
  const text=raw.trim()
  if(!text||busy)return
  if(!compatible(active)){active=newThread();notify('Chat baru dibuat untuk sumber data yang aktif.')}
  const t=active, url=endpoint
  const ctl=new AbortController()
  let timer
  busy={id:t.id,ctl}
  t.messages.push({who:'user',at:stampNow(),text})
  threads=[t,...threads.filter(o=>o.id!==t.id)]
  $('question').value='';sizeInput();persist();go('chat')
  try{
    let answer
    if(url){
      timer=setTimeout(()=>ctl.abort('timeout'),45000)
      answer=await getRemoteAnswer(url,t,text,ctl.signal)
    }else{
      await new Promise(resolve=>setTimeout(resolve,440))
      if(ctl.signal.aborted)throw Error('cancel')
      answer=demoReply(text,t.source.data)
    }
    t.messages.push({who:'assistant',text:answer,kind:url?'n8n':'demo',at:stampNow()})
  }catch(err){
    const why=ctl.signal.aborted?(ctl.signal.reason==='timeout'?'Waktu tunggu n8n habis.':'Permintaan dihentikan.'):err.message==='format'?'Format jawaban webhook tidak dikenali. Gunakan teks atau JSON dengan kolom output.':'Tidak dapat menerima jawaban n8n'+(/^HTTP \d+$/.test(err.message)?' ('+err.message+')':'')+'. Periksa URL webhook, koneksi, dan izin CORS.'
    t.messages.push({who:'assistant',text:why,kind:'error',at:stampNow()})
  }finally{
    clearTimeout(timer);busy=null;persist()
    if(page==='chat')renderChat()
    if(page==='history')renderHistory()
  }
}
function settings(){
  openDialog('Pengaturan asisten','<form id="config"><label class="radio"><input type="radio" name="connection" value="demo" '+(!endpoint?'checked':'')+'><span><strong>Mode demo</strong><small>Jawaban lokal dari data sensor. Tidak ada data yang dikirim ke server.</small></span></label><label class="radio"><input type="radio" name="connection" value="server" '+(endpoint?'checked':'')+'><span><strong>RAG melalui n8n</strong><small>Setiap pertanyaan dan payload sensor dikirim ke server yang Anda pilih.</small></span></label><label for="hook" class="label">URL webhook n8n</label><input id="hook" type="url" value="'+esc(endpoint)+'" autocomplete="off" spellcheck="false" placeholder="https://server-anda/webhook/cavita"><p>Gunakan URL HTTPS tepercaya tanpa kunci API. Pengaturan hanya berlaku di tab ini. Mengubah koneksi akan membuka chat baru.</p><details><summary>Format integrasi</summary><p>Server perlu menerima POST JSON dari asal halaman ini melalui CORS. Untuk autentikasi, gunakan perantara di server Anda. Respons berupa teks atau JSON dengan kolom output.</p><pre>'+esc(JSON.stringify({action:'sendMessage',sessionId:'…',chatInput:demoPrompt,metadata:{device_id:source.data.device_id,topic:TOPIC,telemetry:source.data,timezone:'Asia/Jakarta',isExample:source.demo}},null,2))+'</pre></details><p class="error" role="alert" id="error"></p><div class="actions"><button type="button" class="secondary" data-act="close">Batal</button><button class="primary" type="submit">Simpan pengaturan</button></div></form>')
  const form=$('config')
  $('hook').oninput=()=>form.elements.connection.value='server'
  form.onchange=()=>{$('hook').disabled=form.elements.connection.value==='demo'}
  form.onsubmit=e=>{
    e.preventDefault()
    let target=''
    if(form.elements.connection.value==='server'){
      try{target=validateEndpoint($('hook').value.trim())}
      catch{$('error').textContent='Masukkan URL HTTPS tanpa kredensial, parameter, atau fragmen.';return}
    }
    if(busy){$('error').textContent='Tunggu jawaban sebelum mengubah koneksi.';return}
    $('modal').close()
    if(target!==endpoint){
      endpoint=target;save('sessionStorage','hook',endpoint)
      configView();startNew()
    }
    notify(endpoint?'URL disimpan. Koneksi akan dicoba saat mengirim pesan.':'Mode demo aktif.')
  }
}
function loadJSON(){
  openDialog('Muat telemetri','<form id="import"><p>Tempel satu payload untuk esp32-01. Data diproses di browser dan membuka percakapan baru. Belum ada koneksi MQTT langsung.</p><label for="json" class="label">Payload JSON</label><textarea id="json" rows="11" maxlength="16000" spellcheck="false">'+esc(JSON.stringify(source.data,null,2))+'</textarea><details><summary>Nama parameter yang dikenali</summary><p>Gunakan ts (UTC) atau rtcTimestamp (WIB). Nama tambahan dalam snake_case adalah usulan untuk integrasi.</p><pre>'+parameters.map(p=>p.camel+'  /  '+p.key).join('\n')+'</pre></details><p class="error" id="error" role="alert"></p><div class="actions"><button type="button" class="secondary" data-act="reset">Pakai contoh</button><button class="primary" type="submit">Terapkan JSON</button></div></form>')
  $('import').onsubmit=e=>{
    e.preventDefault()
    try{
      const data=readPayload(JSON.parse($('json').value))
      changeData({data,demo:JSON.stringify(data)===JSON.stringify(DEMO)})
    }catch(err){$('error').textContent=err instanceof SyntaxError?'Format JSON tidak valid. Periksa tanda kutip dan koma.':err.message}
  }
}
function changeData(s){
  if(busy){$('error').textContent='Tunggu jawaban sebelum mengubah telemetri.';return}
  source=s;save('sessionStorage','source',source);$('modal').close()
  configView()
  active=newThread()
  $('question').value='';sizeInput()
  go(page==='sensors'?'sensors':'chat')
  notify(s.demo?'Data contoh dimuat.':'Pembacaan sensor diperbarui.')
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
function quickSelect(){
  openDialog('Pilih parameter','<p>Pilih data untuk menyusun pertanyaan. Anda dapat mengeditnya sebelum mengirim.</p><div class="choice">'+parameters.map((p,i)=>'<button data-act="pick" data-n="'+i+'">'+sensorIcon(p)+p.label+'</button>').join('')+'</div>')
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]')
  if(!el)return
  const action=el.dataset.act,n=Number(el.dataset.n),id=el.dataset.id
  const msg=active.messages[n]
  switch(action){
    case 'history':$('find').value='';go('history');break
    case 'chat':case 'sensors':go(action);break
    case 'close':$('modal').close();break
    case 'settings':settings();break
    case 'profile':openDialog('Profil lokal','<div class="detail-value"><span class="profile">LD</span><strong>Raden</strong></div><p>Zona waktu Asia/Jakarta (WIB). Riwayat dan penilaian chat tersimpan di browser ini. Anda dapat menghapus percakapan dari Riwayat.</p><div class="actions"><button data-act="settings" class="secondary">'+icon('gear',17)+'Pengaturan asisten</button></div>');break
    case 'new':startNew();break
    case 'insert':quickSelect();break
    case 'prompt':ask(presets[n][2]);break
    case 'pick':
      $('modal').close()
      if(!compatible(active)&&!busy)active=newThread()
      go('chat')
      $('question').value=(n===8?'Bagaimana status alat?':n===9?'Apa mode operasi saat ini?':n===10?'Bagaimana status relay servo?':'Berapa '+parameters[n].label.replace(/^./,a=>a.toLowerCase())+' saat ini?')
      sizeInput();$('question').focus();break
    case 'payload':showPayload();break
    case 'message-source':showPayload(active.source);break
    case 'detail':showDetail(n);break
    case 'load':loadJSON();break
    case 'reset':changeData(sourceDemo);break
    case 'about':openDialog('Tentang data sensor','<p>'+(source.demo?'Nilai terakhir berasal dari contoh telemetri esp32-01. Grafik satu jam menggunakan data simulasi untuk memperlihatkan bentuk tren.':'Nilai berasal dari satu payload JSON yang dimuat di browser.')+'</p><p>Waktu sensor ditampilkan dalam WIB (UTC+7). Status RUNNING atau STOPPED menunjukkan kondisi alat pada waktu pembacaan tersebut.</p><p>Kolom yang tidak dikirim ditandai sebagai belum tersedia. Sensor DHT mengukur kelembapan udara di sekitar alat.</p><div class="actions"><button data-act="payload" class="primary">Lihat payload JSON</button></div>');break
    case 'copy-json':copyText(JSON.stringify(dialogContext.data,null,2),el);break
    case 'retry':
      if(busy)break
      if(compatible(active)&&n===active.messages.length-2&&active.messages[n+1].kind==='error')active.messages.splice(n,2)
      ask(msg.text);break
    case 'copy':copyText(msg.text.replaceAll('**',''),el);break
    case 'upvote':case 'downvote':
      msg.vote=msg.vote===action?null:action
      el.parentElement.querySelectorAll('[aria-pressed]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.act===msg.vote))
      persist();notify(msg.vote?'Penilaian disimpan di browser.':'Penilaian dihapus.');break
    case 'open-thread':{
      if(busy&&busy.id!==id)return notify('Tunggu jawaban sebelum berpindah chat.')
      active=threads.find(t=>t.id===id)
      if(JSON.stringify(active.source)!==JSON.stringify(source)){
        source=active.source;save('sessionStorage','source',source);configView()
      }
      save('sessionStorage','active',id)
      $('question').value='';go('chat');sizeInput()
      if(!compatible(active))notify('Koneksi berbeda. Pesan selanjutnya akan membuka chat baru.')
      break
    }
    case 'remove':
      if(busy?.id===id)return notify('Tunggu jawaban sebelum menghapus chat ini.')
      openDialog('Hapus percakapan?','<p>Chat ini akan dihapus dari riwayat browser.</p><div class="actions"><button class="secondary" data-act="close">Batal</button><button class="primary danger" data-act="confirm-remove" data-id="'+id+'">Hapus chat</button></div>');break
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

