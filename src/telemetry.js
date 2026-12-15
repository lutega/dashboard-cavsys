const TOPIC = 'cavitation/v1/device/esp32-01/telemetry'
const DEMO = {
  schema: 'cavitation.telemetry.v1',
  device_id: 'esp32-01',
  ts: '2026-12-15T12:47:00Z',
  temperature_c: 25.31,
  tds_ppm: 60.35,
  flow_l_min: 0.0,
  pressure_gauge_pa: 124.0,
  dht_humidity_pct: 79.6,
  run_status: 'STOPPED'
}
const parameters = [
  ['temperature_c','temperatureC','Suhu air','°C','temp','#009a7e',2,[24.9,24.92,25.12,25.09,25.05,25.09,25.24,25.22,25.18,25.25,25.34,25.35,25.32,25.25,25.2,25.24,25.36,25.41,25.34,25.31]],
  ['tds_ppm','tdsPpm','Kadar TDS','ppm','drop','#3784ee',2,[58.2,58.7,58.55,58.53,59.1,59.7,59.5,59.1,59.17,59.53,59.6,59.55,59.81,60.73,60.54,60.14,60.18,60.41,60.05,60.35]],
  ['flow_l_min','flow1LMin','Debit air','L/menit','flow','#8a62df',1,[.9,.9,.87,.92,.9,.9,.89,.92,.9,.9,0,0,0,0,0,0,0,0,0,0]],
  ['pressure_gauge_pa','pressureGaugePa','Tekanan gauge','Pa','gauge','#e98b33',0,[119,120,120,122,122,121,123,124,122,121,122,125,126,123,123,124,126,125,124,124]],
  ['dht_humidity_pct','dhtHumidityPct','Kelembapan udara','%','humidity','#089fba',1,[81,80.9,80.62,80.3,80.6,80.75,80.62,80.35,79.8,79.72,79.91,80.2,80.46,80.2,79.9,79.88,79.98,79.67,79.4,79.6]],
  ['flow_total_liters','flow1TotalLiters','Volume total','L','flow','#8a62df',1],
  ['pressure_absolute_pa','pressureAbsolutePa','Tekanan absolut','Pa','gauge','#e98b33',0],
  ['dht_temperature_c','dhtTemperatureC','Suhu udara','°C','temp','#009a7e',2],
  ['run_status','runStatus','Status alat','','pulse','#008163'],
  ['mode','mode','Mode operasi','','chip','#008163'],
  ['relay_on','relayOn','Relay servo','','chip','#008163'],
  ['servo_angle','servoAngle','Sudut katup servo','°','gauge','#008163',0]
].map(([key,camel,label,unit,symbol,color,precision,points])=>({key,camel,label,unit,symbol,color,precision,points}))
const esc = value => String(value).replace(/[&<>"']/g, a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]))
function formatTime(value, options) {
  return new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',...options}).format(new Date(value))
}
const clock = value => formatTime(value,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).replace(':','.')
const day = (value,month='long') => formatTime(value,{day:'numeric',month,year:'numeric'})
const localISO = value => new Date(new Date(value).getTime()+7*3600000).toISOString().replace(/(\.000)?Z$/,'+07:00')
function readPayload(payload) {
  if (!payload || typeof payload!=='object' || Array.isArray(payload)) throw Error('Masukkan satu objek JSON telemetri.')
  if ((payload.schema && payload.schema!==DEMO.schema)||(payload.device_id && payload.device_id!==DEMO.device_id))
    throw Error('Gunakan skema cavitation.telemetry.v1 untuk esp32-01.')
  let stamp = payload.ts ?? payload.rtcTimestamp
  if (!payload.ts && typeof stamp==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(stamp)) stamp+='+07:00'
  if (typeof stamp!=='string'||!/^\d{4}-\d\d-\d\dT.+(Z|[+-]\d\d:\d\d)$/.test(stamp)||!Number.isFinite(Date.parse(stamp))) throw Error('Sertakan ts (UTC dengan Z) atau rtcTimestamp (WIB) dalam format ISO-8601.')
  const data={schema:DEMO.schema,device_id:DEMO.device_id,ts:new Date(stamp).toISOString().replace('.000Z','Z')}
  for (const p of parameters) {
    const v=payload[p.key]??payload[p.camel]
    if(v==null) continue
    const ok=p.key==='run_status'?['RUNNING','STOPPED'].includes(v):p.key==='mode'?['PID','MANUAL'].includes(v):p.key==='relay_on'?typeof v==='boolean':Number.isFinite(v)
    if(!ok || (p.key==='dht_humidity_pct' && (v<0 || v>100))) throw Error('Nilai '+p.key+' tidak valid.')
    data[p.key]=v
  }
  if(Object.keys(data).length===3) throw Error('Sertakan minimal satu parameter yang dikenal.')
  return data
}
function valueOfSensor(data,index) {
  const p=parameters[index],v=data[p.key]
  if(v==null) return '—'
  if(typeof v==='boolean') return v?'ON':'OFF'
  if(typeof v==='string') return v
  return v.toLocaleString('id-ID',{minimumFractionDigits:p.precision,maximumFractionDigits:4})
}
function reading(data,n){
  return data[parameters[n].key]==null?'belum tersedia':valueOfSensor(data,n)+(parameters[n].unit?' '+parameters[n].unit:'')
}
function demoReply(question,d) {
  const q=question.toLowerCase().replaceAll('_',' '), val=n=>reading(d,n)
  const mark=n=>d[parameters[n].key]==null?val(n):'**'+val(n)+'**'
  const status=d.run_status==='STOPPED'?'Alat sedang **berhenti**':d.run_status==='RUNNING'?'Alat sedang **beroperasi**':'Status alat belum tersedia'
  const initial='Suhu air tercatat '+mark(0)+' dengan kadar TDS '+mark(1)+'. '+status+' dan debit air '+mark(2)+'.'
  const at='Pembacaan terakhir pada '+day(d.ts)+' pukul **'+clock(d.ts)+' WIB**.'
  if(/tanah|soil|lembap tanah|kering|lahan|sirami|penyiraman|tanaman|irigasi|siram/.test(q)) {
    return 'Kondisi tanah **belum dapat ditentukan**. '+(d.dht_humidity_pct==null?'Tidak ada data kelembapan tanah.':'Angka '+mark(4)+' menunjukkan kelembapan udara di sekitar alat. Sesuai data yang diterima, belum ada pengukuran kelembapan tanah.')+'\n\nUntuk menilai kebutuhan penyiraman, tambahkan pembacaan kelembapan tanah di area akar dan informasi jenis tanaman.'
  }
  if(/tren|naik|turun|grafik|riwayat|rata-rata|kemarin|jam terakhir|banding/.test(q)) return 'Hanya ada **satu pembacaan** pada '+clock(d.ts)+' WIB. '+(/tds/.test(q)?'TDS '+mark(1):/debit|aliran/.test(q)?'Debit air '+mark(2):/tekanan/.test(q)?'Tekanan gauge '+mark(3):'Suhu air '+mark(0))+'.\n\nSaya perlu data dari beberapa waktu untuk menghitung perubahan. Grafik simulasi tidak digunakan dalam jawaban.'
  if(/kenapa|penyebab|mengapa|rusak|error|masalah|mati|gangguan|fault/.test(q))return status+' dan debit air '+mark(2)+'. **Penyebabnya belum diketahui.** Periksa riwayat perintah dan log perangkat di waktu yang sama.'
  if(/jalankan|hidupkan|matikan|nyalakan|ubah mode|buka katup|tutup katup|hentikan/.test(q)) return 'Asisten ini hanya dapat membaca data. Tidak ada perintah yang dikirim ke perangkat. '+status+'.'
  if(/aman|layak|minum|bahaya|sehat|normal|ideal|bagus|sesuai/.test(q))return 'Nilai sensor saja belum cukup untuk menyimpulkan kelayakan air atau batas operasi yang sesuai. Perlu acuan berdasarkan penggunaan dan pengujian terkait.\n\n'+initial
  if(/semua|ringkas|keseluruhan/.test(q))return at+'\n\n'+parameters.map((p,i)=>p.label+' • '+mark(i)).join('\n')
  const replies=[]
  if(/suhu udara|suhu lingkungan|dht|kelembap|kelembab|lingkungan|humid|sekitar/.test(q))replies.push('Kelembapan udara '+mark(4)+'. Suhu udara '+mark(7)+'.')
  if(/tekanan|pressure|gauge|absolut/.test(q))replies.push('Tekanan gauge '+mark(3)+'. Tekanan absolut '+mark(6)+'.'+(d.pressure_absolute_pa==null?' Untuk menghitung tekanan absolut dari tekanan gauge diperlukan tekanan atmosfer setempat.':''))
  if(/debit|flow|alir|volume|liter/.test(q))replies.push('Debit air '+mark(2)+'. Volume total '+mark(5)+'. '+status+'.')
  if(/status|mode|alat|servo|katup|relay|pid|mesin|perangkat|sistem/.test(q))replies.push(status+' ('+val(8)+'). Mode operasi '+mark(9)+', relay servo '+mark(10)+', dan sudut katup '+mark(11)+'.')
  if(/tds|padatan|ppm/.test(q))replies.push('Kadar padatan terlarut (TDS) '+mark(1)+'.')
  if(/suhu air|temperatur air/.test(q)||(/suhu|temperatu|panas|dingin/.test(q)&&!/udara|lingkungan|dht|sekitar/.test(q)))replies.push('Suhu air '+mark(0)+'.')
  if(/waktu|timestamp|terakhir|kapan|jam berapa/.test(q))replies.push(at+' Waktu UTC pada payload adalah '+d.ts+'.')
  if(replies.length)return replies.join('\n\n')
  if(/kondisi air|kualitas air|bagaimana air|air saat|data air|keadaan air|kabar air/.test(q)&&d.temperature_c!=null&&d.tds_ppm!=null) return 'Pada pukul '+clock(d.ts)+' WIB, suhu air tercatat '+mark(0)+' dan kadar TDS '+mark(1)+'.\n\n'+status+'. Debit air '+mark(2)+' dan tekanan gauge '+mark(3)+'.'
  if(/kondisi air|kualitas air|bagaimana air|air saat|data air/.test(q))return 'Suhu air '+mark(0)+'. Kadar TDS '+mark(1)+'. Debit air '+mark(2)+'.'
  return 'Dalam mode demo, saya bisa menjelaskan data suhu, TDS, debit, tekanan, kelembapan udara, dan status alat. Untuk topik lain, hubungkan asisten ke basis pengetahuan melalui pengaturan n8n.'
}
