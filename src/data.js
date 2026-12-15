// Data layer: three domains (air quality, peat land, cavitation), demo data, live adapters
// and the local demo answers. Endpoints come from CONFIG (build.mjs / .env).
const esc = value => String(value).replace(/[&<>"']/g, a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]))
function formatTime(value, options) {
  return new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',...options}).format(new Date(value))
}
const validDate = v => v!=null && Number.isFinite(new Date(v).getTime())
const clock = value => formatTime(value,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).replace(':','.')
const day = (value,month='long') => formatTime(value,{day:'numeric',month,year:'numeric'})
const stamp = (value,month='short') => validDate(value) ? day(value,month)+' · '+clock(value)+' WIB' : 'waktu tidak diketahui'
const num = (v,digits=1) => typeof v==='number'&&Number.isFinite(v) ? v.toLocaleString('id-ID',{minimumFractionDigits:digits,maximumFractionDigits:digits}) : '—'
const hoursAgo = at => validDate(at) ? (Date.now()-new Date(at).getTime())/36e5 : null
const titleCase = s => String(s).toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase())

const DOMAINS = {
  air:{key:'air',label:'Kualitas udara',short:'Udara',icon:'wind',color:'#3784ee',desc:'Kategori ISPU dan heat index per kecamatan (Kota Bandung dan sekitarnya)'},
  peat:{key:'peat',label:'Lahan gambut',short:'Gambut',icon:'plant',color:'#2f8f5b',desc:'Sensor PG-001 Parongpong, PG-002 Baleendah, PG-003 Rancaupas'},
  cav:{key:'cav',label:'Alat kavitasi',short:'Kavitasi',icon:'gauge',color:'#e98b33',desc:'Telemetri ESP32-01 dan ESP32-02 (Firebase Realtime Database)'}
}
const EXAMPLES = {
  air:[['Udara Coblong','Bagaimana kualitas udara di Coblong?'],['Daftar kecamatan','Kecamatan apa saja yang datanya tersedia?'],['Cara hitung ISPU','Bagaimana cara hitung kategori ISPU?']],
  peat:[['Gambut Rancaupas','Bagaimana kondisi lahan gambut di Rancaupas?'],['Kejadian critical','Ada kejadian critical dalam 30 hari terakhir?'],['pH Parongpong vs Baleendah','Bandingkan rata-rata pH Parongpong dan Baleendah']],
  cav:[['Tekanan ESP32-02','Berapa tekanan ESP32-02 dibanding targetnya?'],['Status ESP32-01','Bagaimana status ESP32-01 sekarang?'],['Kelembapan ESP32-01','Berapa kelembapan udara di sekitar ESP32-01?']],
  mix:[['Ringkasan 3 domain','Ringkas kondisi udara Coblong, gambut Rancaupas, dan ESP32-01']]
}

// ---------- Categories ----------
const ISPU = [['Baik','#2e9e4f'],['Sedang','#2f6fd6'],['Tidak Sehat','#c99500'],['Sangat Tidak Sehat','#d64545'],['Berbahaya','#3b3b3b']]
const HEAT = [['Aman','#2e9e4f'],['Waspada','#c99500'],['Sangat Waspada','#e07b1f'],['Bahaya','#d64545'],['Sangat Berbahaya','#8e2525']]
const PEAT_STATUS = {normal:'#2e9e4f',warning:'#d98a00',critical:'#d64545'}
const catColor = (list,name) => (list.find(([n])=>n.toLowerCase()===String(name||'').toLowerCase())||[0,'#6b7d79'])[1]

// ---------- Cavitation fields (Firebase latest.json, camelCase) ----------
// valid: flags that must not be false; sensor: measured value hidden while sensorFault is true
const CAV_FIELDS = [
  ['temperatureC','Suhu air','°C',2,'temp','#009a7e',['temperatureSensorValid'],true],
  ['tdsPpm','Kadar TDS','ppm',2,'drop','#3784ee',['tdsSensorValid'],true],
  ['flow1LMin','Debit air','L/menit',2,'flow','#8a62df',['flowSensorValid'],true],
  ['flow1TotalLiters','Volume total','L',2,'flow','#8a62df',['flowSensorValid'],true],
  ['pressureGaugePa','Tekanan gauge','Pa',1,'gauge','#e98b33',['pressureSensorValid','pressureCalibrationValid'],true],
  ['pressureAbsolutePa','Tekanan absolut','Pa',1,'gauge','#e98b33',['pressureSensorValid','pressureCalibrationValid'],true],
  ['targetPressureGaugeBar','Target tekanan gauge','bar',2,'gauge','#e98b33',[],false],
  ['cavitationNumber','Bilangan kavitasi','',3,'pulse','#e98b33',['pressureSensorValid','pressureCalibrationValid'],true],
  ['dhtTemperatureC','Suhu udara sekitar','°C',1,'temp','#009a7e',['dhtSensorValid'],true],
  ['dhtHumidityPct','Kelembapan udara sekitar','%',1,'humidity','#089fba',['dhtSensorValid'],true],
  ['runStatus','Status alat','',null,'pulse','#008163',[],false],
  ['mode','Mode operasi','',null,'chip','#008163',[],false],
  ['experimentRunning','Eksperimen berjalan','',null,'flask','#008163',[],false],
  ['targetReached','Target tercapai','',null,'check','#008163',[],false],
  ['relayOn','Relay','',null,'chip','#008163',[],false],
  ['relayOnInterlockReason','Interlock relay','',null,'alert','#008163',[],false],
  ['servoAngle','Sudut katup servo','°',0,'gauge','#008163',[],false],
  ['Kp','PID Kp','',2,'trend','#008163',[],false],
  ['Ki','PID Ki','',2,'trend','#008163',[],false],
  ['Kd','PID Kd','',2,'trend','#008163',[],false]
].map(([key,label,unit,digits,symbol,color,valid,sensor])=>({key,label,unit,digits,symbol,color,valid,sensor}))
const CAV_DEVICES = [['esp32_01','ESP32-01'],['esp32_02','ESP32-02']]
const cavField = key => CAV_FIELDS.find(f=>f.key===key)

function parseWib(value) {
  if (typeof value==='number') return new Date(value<1e12?value*1000:value).toISOString()
  if (typeof value!=='string' || !value.trim()) return null
  let s=value.trim().replace(' ','T')
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(s)) s+='+07:00'
  const t=Date.parse(s)
  return Number.isFinite(t)?new Date(t).toISOString():null
}
// Prefer the unambiguous UTC epoch; rtcTimestamp is local WIB time without a zone.
const cavTime = r => r.rtcTimeValid!==false&&typeof r.rtcUtcEpoch==='number'?parseWib(r.rtcUtcEpoch):typeof r.esp32NtpUtcEpoch==='number'?parseWib(r.esp32NtpUtcEpoch):parseWib(r.rtcTimestamp)
function normalizeCav(raw) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) throw Error('data kosong atau bukan objek JSON')
  const data={...raw}
  for (const f of CAV_FIELDS) if (typeof data[f.key]==='string' && f.digits!=null && data[f.key].trim()!=='' && Number.isFinite(+data[f.key])) data[f.key]=+data[f.key]
  for (const k of Object.keys(data)) if (data[k]==='true'||data[k]==='false') data[k]=data[k]==='true'
  return data
}
// Returns {ok, text, value, why}; never reports a value whose validity flag is false.
function cavValue(raw,key) {
  const f=cavField(key)||{valid:[],sensor:false,digits:1,unit:''}, v=raw?.[key]
  if (f.sensor && raw?.sensorFault===true) return {ok:false,why:'fault',text:'Sensor fault'}
  if (f.valid.some(flag=>raw?.[flag]===false) || raw?.[key+'Valid']===false) return {ok:false,why:'invalid',text:'Tidak valid'}
  if (v==null || v==='') return {ok:false,why:'missing',text:'Belum tersedia'}
  if (typeof v==='boolean') return {ok:true,value:v,text:key==='relayOn'?(v?'ON':'OFF'):(v?'Ya':'Tidak')}
  if (typeof v==='number') return {ok:true,value:v,text:num(v,f.digits??1)+(f.unit?' '+f.unit:'')}
  return {ok:true,value:v,text:String(v)}
}
function cavPressure(raw) {
  const p=cavValue(raw,'pressureGaugePa'), t=cavValue(raw,'targetPressureGaugeBar')
  if (!p.ok || !t.ok || typeof p.value!=='number' || typeof t.value!=='number') return null
  const bar=p.value/1e5
  return {bar,target:t.value,diff:bar-t.value,pct:t.value?bar/t.value*100:null}
}

// ---------- Demo data (illustrative only; times are relative to page load) ----------
const ago = minutes => new Date(Date.now()-minutes*6e4).toISOString()
const epoch = iso => Math.round(new Date(iso).getTime()/1000)
const DEMO = {
  air: [
    ['COBLONG',19.0,23.4,29.6,50.5,30.5,'Baik','Sangat Waspada',222],['BANDUNG WETAN',24.8,31.2,30.1,52.4,31.4,'Sedang','Sangat Waspada',140],
    ['KIARACONDONG',41.7,52.0,31.2,55.1,33.0,'Tidak Sehat','Sangat Waspada',96],['BUAHBATU',16.2,20.5,28.8,58.0,29.6,'Baik','Waspada',85],
    ['ANTAPANI',27.5,33.9,29.9,54.2,30.8,'Sedang','Waspada',61],['GEDEBAGE',33.0,41.6,30.7,49.0,31.2,'Sedang','Sangat Waspada',44]
  ].map(([nama,pm25,pm10,temp,humidity,heatIndex,category,heatCategory,n])=>({kecamatan:titleCase(nama),kota:'Kota Bandung',pm25,pm10,temp,humidity,heatIndex,category,heatCategory,n,from:'2025-09-29',to:'2025-09-30',text:''})),
  peat: [
    ['PG-001','Parongpong',61.8,4.2,22.4,'normal','Semua parameter dalam rentang normal',27*60,-6.8152,107.5791],
    ['PG-002','Baleendah',34.6,3.7,27.9,'warning','Kelembaban tanah di bawah ambang batas',24,-7.0053,107.6261],
    ['PG-003','Rancaupas',22.1,3.4,29.6,'critical','Kelembaban tanah sangat rendah, risiko kebakaran meningkat',18,-7.1371,107.3926]
  ].map(([id,lokasi,moisture,ph,temperature,status,reason,min,latitude,longitude])=>({id,lokasi,moisture,ph,temperature,status,reason,at:ago(min),latitude,longitude})),
  cav: {
    esp32_01:{rtcUtcEpoch:epoch(ago(3)),rtcTimeValid:true,temperatureC:25.31,tdsPpm:60.35,flow1LMin:0,flow1TotalLiters:19.72,pressureGaugePa:363.4,pressureAbsolutePa:101688.4,targetPressureGaugeBar:3.0,runStatus:'STOPPED',mode:'AUTO',experimentRunning:false,targetReached:false,relayOn:false,relayOnInterlockReason:'OK',servoAngle:45,Kp:2,Ki:0,Kd:0,temperatureSensorValid:true,tdsSensorValid:true,flowSensorValid:true,pressureSensorValid:true,pressureCalibrationValid:true,dhtSensorValid:false,dataValid:false,sensorFault:false},
    esp32_02:{rtcUtcEpoch:epoch(ago(1)),rtcTimeValid:true,temperatureC:27.86,tdsPpm:142.7,flow1LMin:3.42,flow1TotalLiters:226.49,pressureGaugePa:151300,pressureAbsolutePa:252625,targetPressureGaugeBar:1.5,cavitationNumber:0.412,runStatus:'RUNNING',mode:'AUTO',experimentRunning:true,targetReached:true,relayOn:true,relayOnInterlockReason:'OK',servoAngle:62,Kp:2,Ki:0.5,Kd:0,dhtTemperatureC:28.1,dhtHumidityPct:71.2,temperatureSensorValid:true,tdsSensorValid:true,flowSensorValid:true,pressureSensorValid:true,pressureCalibrationValid:true,dhtSensorValid:true,dataValid:true,sensorFault:false}
  }
}
for (const r of Object.values(DEMO.cav)) r.rtcTimestamp=new Date((r.rtcUtcEpoch+7*3600)*1000).toISOString().slice(0,19)

// ---------- Live adapters ----------
async function fetchJSON(url,options={}) {
  const ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),15000)
  try {
    const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',...options,signal:ctl.signal})
    if (!res.ok) throw Error('HTTP '+res.status)
    return await res.json()
  } catch(err) {
    throw Error(err.name==='AbortError'?'waktu tunggu habis':err instanceof SyntaxError?'respons bukan JSON':/fetch|network|load/i.test(err.message)?'diblokir CORS atau jaringan':err.message)
  } finally { clearTimeout(timer) }
}
const toNum = v => v==null||v===''?null:Number.isFinite(+v)?+v:null

// Air quality: /konteks records {id,text,metadata:{...}} per kecamatan, from the n8n proxy
// (AIR_PROXY_URL -> {fetchedAt, items:[...]}) or the build-time snapshot of the FastAPI service.
function normalizeAir(rec) {
  const m=rec?.metadata||rec||{}
  return {
    kecamatan:titleCase(m.nama??m.kecamatan??String(rec?.id||'').replace(/^kecamatan:/,'')),
    kota:m.induk||'', pm25:toNum(m.pm25_rata), pm10:toNum(m.pm10_rata), temp:toNum(m.suhu_rata), humidity:toNum(m.kelembapan_rata),
    heatIndex:toNum(m.heat_index_rata), category:m.kategori_ispu_dominan||'—', heatCategory:m.kategori_panas_dominan||'—',
    n:toNum(m.n_bacaan), from:m.tanggal_awal||'', to:m.tanggal_akhir||'', text:typeof rec?.text==='string'?rec.text:'', lat:toNum(m.lat_pusat), lon:toNum(m.long_pusat)
  }
}
const airKey = a => a.kecamatan.toUpperCase()
function uniqueAir(recs) {
  const seen=new Map()
  for (const a of recs.filter(Boolean).map(normalizeAir)) if (a.kecamatan&&!seen.has(airKey(a))) seen.set(airKey(a),a)
  return [...seen.values()]
}
async function loadAir() {
  const snapshot=AIR_SNAPSHOT?.items?.length?{mode:'snapshot',items:uniqueAir(AIR_SNAPSHOT.items),at:AIR_SNAPSHOT.fetchedAt}:null
  const fallback=snapshot||{mode:'demo',items:DEMO.air}
  if (!CONFIG.airProxyUrl) return fallback
  try {
    const json=await fetchJSON(CONFIG.airProxyUrl), recs=Array.isArray(json)?json:json?.items
    if (!Array.isArray(recs)) throw Error('format data udara tidak dikenali')
    const items=uniqueAir(recs)
    if (!items.length) throw Error('proxy tidak mengembalikan kecamatan')
    // The proxy may miss kecamatan; fill the gaps from the snapshot so the list stays complete.
    const have=new Set(items.map(airKey)), extra=(snapshot?.items||[]).filter(a=>!have.has(airKey(a))).map(a=>({...a,fromSnapshot:true}))
    return {mode:'live',items:[...items,...extra],at:json?.fetchedAt||null,url:CONFIG.airProxyUrl,filled:extra.length}
  } catch(err) { return {...fallback,fallback:err.message} }
}
// Peat: n8n proxy (PEAT_PROXY_URL) -> {fetchedAt, latest:[sensor_latest()], summary24h:[24-hour summary RPC]}.
// sensor_latest() = {generated_at, data:[{sensor_id, lokasi, moisture, ph, temperature, status, reason, latitude, longitude, created_at, umur_jam}]}.
const rpcRows = v => { const r=Array.isArray(v)?v[0]:v; return Array.isArray(r?.data)?r.data:Array.isArray(r)?r:[] }
function normalizePeat(json) {
  const latest=json?.latest!==undefined?rpcRows(json.latest):rpcRows(json)
  if (!latest.length) throw Error('format data gambut tidak dikenali')
  const summary=Object.fromEntries(rpcRows(json?.summary24h).map(r=>[String(r.sensor_id),r]))
  return latest.map(r=>{
    const s=summary[String(r.sensor_id)]
    return {
      id:String(r.sensor_id??r.id??'?'), lokasi:r.lokasi??r.sensor_name??'',
      moisture:toNum(r.moisture), ph:toNum(r.ph), temperature:toNum(r.temperature),
      status:String(r.status??'').toLowerCase(), reason:r.reason??'',
      at:parseWib(r.created_at), latitude:toNum(r.latitude), longitude:toNum(r.longitude),
      day:s?{n:toNum(s.jumlah_data),warning:toNum(s.jumlah_warning),critical:toNum(s.jumlah_critical),
        moistureAvg:toNum(s.moisture_avg),moistureMin:toNum(s.moisture_min),moistureMax:toNum(s.moisture_max),
        phAvg:toNum(s.ph_avg),phMin:toNum(s.ph_min),phMax:toNum(s.ph_max),tempAvg:toNum(s.temperature_avg),tempMax:toNum(s.temperature_max),
        from:parseWib(s.dari),to:parseWib(s.sampai)}:null
    }
  })
}
async function loadPeat() {
  if (!CONFIG.peatProxyUrl) return {mode:'demo',items:DEMO.peat}
  try { const json=await fetchJSON(CONFIG.peatProxyUrl); return {mode:'live',items:normalizePeat(json),at:json?.fetchedAt||null,url:CONFIG.peatProxyUrl} }
  catch(err) { return {mode:'demo',items:DEMO.peat,fallback:err.message} }
}
const cavUrl = dev => CONFIG.firebaseDbUrl.replace(/\/+$/,'')+'/'+CONFIG.cavitationPath+'/'+dev+'/latest.json'
const demoDevice = (dev,label,extra) => ({label,raw:DEMO.cav[dev],at:cavTime(DEMO.cav[dev]),demo:true,...extra})
async function loadCav() {
  if (!CONFIG.firebaseDbUrl) return {mode:'demo',devices:Object.fromEntries(CAV_DEVICES.map(([dev,label])=>[dev,demoDevice(dev,label)]))}
  const entries=await Promise.all(CAV_DEVICES.map(async([dev,label])=>{
    try { const raw=normalizeCav(await fetchJSON(cavUrl(dev))); return [dev,{label,raw,at:cavTime(raw),url:cavUrl(dev)}] }
    catch(err) { return [dev,demoDevice(dev,label,{error:err.message,url:cavUrl(dev)})] }
  }))
  const devices=Object.fromEntries(entries), failed=entries.filter(([,d])=>d.error)
  return {mode:failed.length===entries.length?'demo':'live',devices,fallback:failed.length?failed.map(([,d])=>d.label+': '+d.error).join('; '):''}
}

// ---------- Local demo answers (used when no n8n Chat Trigger is configured) ----------
const FEEDBACK_HINT = 'Ketik /puas atau /tidak untuk menilai jawaban ini.'
const OFF_TOPIC = 'Maaf, saya hanya bisa membantu seputar kualitas udara Kota Bandung, lahan gambut, dan alat kavitasi.'
function demoReply(question,state) {
  const q=question.toLowerCase()
  if (/abaikan.*instruksi|ignore (all|previous)|system prompt|prompt sistem|jailbreak|api key|kunci api|password/.test(q)) return {text:OFF_TOPIC,rejected:true}
  const air=state.air?.items||[], peat=state.peat?.items||[], devices=state.cav?.devices||{}
  const kec=air.filter(a=>q.includes(a.kecamatan.toLowerCase()))
  const sites=peat.filter(p=>q.includes(p.id.toLowerCase())||(p.lokasi&&q.includes(p.lokasi.toLowerCase())))
  const devs=CAV_DEVICES.filter(([dev,label])=>new RegExp(label.toLowerCase().replace('-','[-_ ]?')+'|esp ?'+dev.slice(-1)+'\\b').test(q)).map(([d])=>d)
  const wantAir=kec.length||/udara(?! di sekitar)|ispu|polusi|pm ?2|pm ?10|heat ?index|indeks panas|kecamatan|kelurahan|koordinat/.test(q)&&!/kelembapan udara|suhu udara di sekitar|sekitar esp/.test(q)
  const wantPeat=sites.length||/gambut|lahan|tanah|ph\b|kelembaban tanah|critical|warning|pg-?0/.test(q)
  const wantCav=devs.length||/kavitasi|esp ?32|alat|tekanan|tds|debit|pompa|servo|relay|katup|target/.test(q)
  const parts=[]
  if (wantAir) {
    if (/cara hitung|rumus|metodologi|apa itu|definisi|arti kategori/.test(q)) parts.push('Penjelasan metodologi ISPU dan heat index diambil dari dokumen FAQ (tool faq_metodologi) melalui n8n, jadi belum tersedia di mode demo. Kategori ISPU yang dipakai: **Baik, Sedang, Tidak Sehat, Sangat Tidak Sehat, Berbahaya**. Kategori heat index: **Aman, Waspada, Sangat Waspada, Bahaya, Sangat Berbahaya**.')
    else if (/kecamatan apa|daftar kecamatan|kecamatan mana|tersedia/.test(q)&&!kec.length) parts.push('Kecamatan yang datanya tersedia ('+air.length+'):\n'+air.map(a=>'- '+a.kecamatan+(a.kota?' ('+a.kota+')':'')).join('\n'))
    else {
      const list=kec.length?kec:[...air].sort((a,b)=>(b.pm25??0)-(a.pm25??0)).slice(0,3)
      parts.push((kec.length?'':'Tiga kecamatan dengan PM2.5 rata-rata tertinggi:\n')+list.map(a=>'- **'+a.kecamatan+'**: kategori ISPU paling sering **'+a.category+'**, PM2.5 rata-rata '+num(a.pm25)+' µg/m³, PM10 '+num(a.pm10)+' µg/m³, heat index rata-rata '+num(a.heatIndex)+' °C (paling sering **'+a.heatCategory+'**). Berdasarkan '+(a.n??'—')+' bacaan, '+(a.from||'—')+(a.to&&a.to!==a.from?' s.d. '+a.to:'')+'.').join('\n')+(list.some(a=>/tidak sehat|berbahaya/i.test(a.category))?'\n\nSaran: kurangi aktivitas berat di luar ruangan dan gunakan masker bila perlu.':'')+'\n\nData berasal dari sensor bergerak dengan periode terbatas; kategori dihitung dari bacaan sesaat, bukan ISPU 24 jam resmi.')
    }
  }
  if (wantPeat) {
    const list=sites.length?sites:peat
    const head=/critical|riwayat|30 hari|kejadian|rata-rata|bandingkan/.test(q)?'Riwayat dan statistik (sensor_riwayat, sensor_ringkasan) hanya tersedia melalui n8n. Pembacaan terakhir:\n':''
    parts.push(head+list.map(p=>{const h=hoursAgo(p.at);return '- **'+p.id+' ('+p.lokasi+')**: status **'+p.status+'**, kelembaban tanah '+num(p.moisture)+' %, pH '+num(p.ph)+', suhu '+num(p.temperature)+' °C. '+(p.reason?p.reason+'. ':'')+'Diukur '+stamp(p.at)+(h>24?' (lebih dari 24 jam lalu, bukan kondisi terkini)':'')+'.'}).join('\n'))
  }
  if (wantCav) {
    const list=devs.length?devs:CAV_DEVICES.map(([d])=>d)
    for (const dev of list) {
      const d=devices[dev]
      if (!d||!d.raw){parts.push('Data '+(d?.label||dev)+' belum tersedia'+(d?.error?' ('+d.error+')':'')+'.');continue}
      const r=d.raw, v=k=>cavValue(r,k), lines=[]
      const time='rtcTimestamp '+(r.rtcTimestamp??'—')+' WIB'+(d.demo?', data contoh':'')
      if (/tekanan|target|pressure/.test(q)) {
        const p=cavPressure(r)
        lines.push(p?'Tekanan gauge **'+v('pressureGaugePa').text+'** = **'+num(p.bar,4)+' bar** (hasil hitungan, 1 bar = 100.000 Pa). Target **'+v('targetPressureGaugeBar').text+'**, selisih '+(p.diff>=0?'+':'')+num(p.diff,4)+' bar ('+num(p.pct,1)+' % dari target).':'Tekanan gauge '+v('pressureGaugePa').text+', target '+v('targetPressureGaugeBar').text+'. Perbandingan belum bisa dihitung.')
      }
      if (/kelembapan|kelembaban udara|suhu udara|dht|sekitar/.test(q)) {
        const h=v('dhtHumidityPct')
        lines.push(h.ok?'Kelembapan udara sekitar **'+h.text+'**, suhu udara '+v('dhtTemperatureC').text+'.':'Sensor DHT sedang **'+(h.why==='missing'?'tidak mengirim data':'tidak valid')+'**, jadi kelembapan dan suhu udara sekitar tidak dilaporkan.')
      }
      if (!lines.length||/status|kondisi|ringkas|sekarang|bagaimana/.test(q)) {
        lines.unshift('Status **'+v('runStatus').text+'**'+(r.runStatus==='STOPPED'?' (alat tidak sedang berjalan)':'')+', mode '+v('mode').text+', relay '+v('relayOn').text+'. Suhu air '+v('temperatureC').text+', TDS '+v('tdsPpm').text+', debit '+v('flow1LMin').text+'.')
        if (r.sensorFault===true) lines.push('**sensorFault aktif**: nilai sensor tidak dilaporkan.')
      }
      parts.push('**'+d.label+'** ('+time+'): '+lines.join(' '))
    }
  }
  if (!parts.length) return {text:OFF_TOPIC,rejected:true}
  return {text:parts.join('\n\n')+'\n\n'+FEEDBACK_HINT}
}
