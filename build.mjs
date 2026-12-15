import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { Script } from 'node:vm'
const get = file => readFileSync(new URL('./src/' + file, import.meta.url), 'utf8')

// Configuration: .env (not committed) < environment variables. See .env.example.
const env = {}
const envFile = new URL('./.env', import.meta.url)
if (existsSync(envFile)) for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
  if (m && !line.trim().startsWith('#')) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
}
const pick = (key, def = '') => process.env[key] ?? env[key] ?? def
const CONFIG = {
  appName: pick('APP_NAME', 'Lingka'),
  // Placeholder until the Learning Agent workflow is active; a URL containing <...> counts as "not set" (demo mode).
  n8nChatUrl: pick('N8N_CHAT_URL', 'https://n8n.amarmsd.my.id/webhook/1882a79d-9732-4f4a-86b4-92778599db27/chat'),
  // Public, read-only Firebase Realtime Database (no token). Set to an empty value to force demo data.
  firebaseDbUrl: pick('FIREBASE_DB_URL', 'https://ufb-dwc-default-rtdb.asia-southeast1.firebasedatabase.app').replace(/\/+$/, ''),
  cavitationPath: pick('CAVITATION_PATH', 'experiments/cavitation').replace(/^\/+|\/+$/g, ''),
  airApiUrl: pick('AIR_API_URL', 'https://api-n8n.amarmsd.my.id').replace(/\/+$/, ''),
  peatApiUrl: pick('PEAT_API_URL'),
  peatApiKey: pick('PEAT_API_KEY'),
  cavRefreshSeconds: Number(pick('CAV_REFRESH_SECONDS', '15')) || 15,
  refreshSeconds: Number(pick('REFRESH_SECONDS', '300')) || 300
}
if (CONFIG.peatApiKey) console.warn('! PEAT_API_KEY is embedded in dist/index.html and visible to anyone who opens the page. Use a key protected by RLS (Supabase anon key) or a proxy.')

// The air-quality API sends no CORS headers, so the browser usually cannot call it directly.
// Embed a snapshot taken at build time (AIR_SNAPSHOT=0 to skip); the page still tries the live API first.
async function airSnapshot() {
  if (!CONFIG.airApiUrl || pick('AIR_SNAPSHOT', '1') === '0') return null
  const get = async path => { const r = await fetch(CONFIG.airApiUrl + path, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw Error('HTTP ' + r.status + ' ' + path); return r.json() }
  try {
    const names = await get('/kecamatan')
    const items = (await Promise.all(names.map(n => get('/konteks?kecamatan=' + encodeURIComponent(n)).catch(() => null)))).filter(Boolean)
      .map(({ id, text, metadata }) => ({ id, text, metadata }))
    return { fetchedAt: new Date().toISOString(), items }
  } catch (err) { console.warn('! Snapshot kualitas udara gagal (' + err.message + '); halaman memakai API live atau data contoh.'); return null }
}
const snapshot = await airSnapshot()
const scripts = ['const CONFIG = ' + JSON.stringify(CONFIG) + ';\nconst AIR_SNAPSHOT = ' + JSON.stringify(snapshot).replace(/</g, '\\u003c') + ';', ...['icons.js','data.js','app.js'].map(file => {
  const js = get(file)
  new Script(js,{filename:file})
  return js
})]
const font = readFileSync(new URL('./src/Inter.woff2', import.meta.url)).toString('base64')
const escHtml = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const html = get('template.html')
  .replaceAll('{{APP_NAME}}', () => escHtml(CONFIG.appName))
  .replace('/* FONT-LICENSE */', () => '/*\n' + get('OFL.txt') + '\n*/')
  .replace('/* STYLES */', () => get('style.css').replace('Inter.woff2', 'data:font/woff2;base64,'+font))
  .replace('<!-- PANORAMA -->', () => get('panorama.svg'))
  .replace('/* JAVASCRIPT */', () => scripts.join('\n;\n'))
mkdirSync(new URL('./dist/',import.meta.url),{recursive:true})
writeFileSync(new URL('./dist/index.html',import.meta.url),html)
const on = v => v && !/[<>]/.test(v) ? 'diatur' : 'demo'
console.log('Built ' + CONFIG.appName + ' · ' + Buffer.byteLength(html) + ' bytes · n8n: ' + on(CONFIG.n8nChatUrl) + ' · kavitasi: ' + on(CONFIG.firebaseDbUrl) + ' · udara: ' + (snapshot ? 'snapshot ' + snapshot.items.length + ' kecamatan + live' : on(CONFIG.airApiUrl)) + ' · gambut: ' + on(CONFIG.peatApiUrl))
