# dashboard-cavsys

Cavita, dasbor asisten kavitasi (chat AI + ringkasan sensor esp32-01).

## Build dan jalankan

Butuh Node.js 18+; tidak ada dependensi npm.

```sh
node build.mjs          # menghasilkan dist/index.html (satu file, font & skrip tertanam)
```

Buka `dist/index.html` langsung di browser (file://), atau sajikan dengan server statis apa pun,
misalnya `npx serve dist`.

## Struktur

- `src/template.html` – kerangka halaman; penanda `/* STYLES */`, `/* JAVASCRIPT */`, dll. diisi oleh `build.mjs`
- `src/style.css` – semua gaya
- `src/telemetry.js` – contoh payload (`DEMO`), daftar parameter sensor, validasi JSON, jawaban mode demo
- `src/app.js` – UI: halaman Asisten AI, Data Sensor, Riwayat, dialog, integrasi webhook n8n
- `src/icons.js` – ikon SVG
- `src/panorama.svg`, `src/Inter.woff2` (+ `OFL.txt`) – aset

## Sumber data

- Default: mode demo dengan payload contoh di `src/telemetry.js` (grafik 1 jam = simulasi).
- Data Sensor → *Muat JSON*: tempel satu payload `cavitation.telemetry.v1`.
- Pengaturan (ikon gir) → *RAG melalui n8n*: setiap pertanyaan dikirim (POST JSON) ke URL webhook n8n.
