import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { Script } from 'node:vm'
const get = file => readFileSync(new URL('./src/' + file, import.meta.url), 'utf8')
const scripts = ['icons.js','telemetry.js','app.js'].map(file => {
  const js = get(file)
  new Script(js,{filename:file})
  return js
})
const font = readFileSync(new URL('./src/Inter.woff2', import.meta.url)).toString('base64')
const html = get('template.html')
  .replace('/* FONT-LICENSE */', () => '/*\n' + get('OFL.txt') + '\n*/')
  .replace('/* STYLES */', () => get('style.css').replace('Inter.woff2', 'data:font/woff2;base64,'+font))
  .replace('<!-- PANORAMA -->', () => get('panorama.svg'))
  .replace('/* JAVASCRIPT */', () => scripts.join('\n;\n'))
mkdirSync(new URL('./dist/',import.meta.url),{recursive:true})
writeFileSync(new URL('./dist/index.html',import.meta.url),html)
console.log('Built Cavita · ' + Buffer.byteLength(html) + ' bytes')

