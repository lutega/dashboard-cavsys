# dashboard-cavsys — Lingka

Lingka adalah dasbor chat multi-topik untuk n8n **Learning Agent** (KS5203 Sesi 5). Satu percakapan bisa
membahas tiga domain sekaligus:

- **Kualitas udara** Kota Bandung (ISPU & heat index per kecamatan)
- **Lahan gambut** (sensor PG-001 Parongpong, PG-002 Baleendah, PG-003 Rancaupas)
- **Alat kavitasi** (ESP32-01 dan ESP32-02, Firebase Realtime Database)

Halaman yang tersedia: **Asisten AI** (chat + panel ringkasan data), **Data** (tab Udara/Gambut/Kavitasi), dan
**Riwayat** (percakapan disimpan di localStorage browser).

## Build dan jalankan

Butuh Node.js 18+; tidak ada dependensi npm.

```sh
cp .env.example .env    # opsional; semua kunci punya nilai bawaan
node build.mjs          # menghasilkan dist/index.html (satu file, font & skrip tertanam)
```

Buka `dist/index.html` langsung di browser (file://), atau sajikan dengan server statis, misalnya
`npx serve dist`.

`build.mjs` membaca `.env` (di-gitignore) dan variabel lingkungan, lalu menanamkan objek `CONFIG` ke halaman.
Saat build, skrip juga mengambil **snapshot** data udara dari API sebagai cadangan bila proxy n8n tidak bisa
dimuat. Snapshot dilewati jika `AIR_SNAPSHOT=0` atau jaringan tidak tersedia.

## Konfigurasi (`.env`)

| Kunci | Bawaan | Keterangan |
|---|---|---|
| `APP_NAME` | `Lingka` | Nama aplikasi di judul/brand |
| `N8N_CHAT_URL` | `https://n8n.amarmsd.my.id/webhook/1882a79d-9732-4f4a-86b4-92778599db27/chat` | URL Chat Trigger n8n (Learning Agent). Kosong atau berisi `<...>` (mis. `<WEBHOOK_ID>`) = mode demo |
| `FIREBASE_DB_URL` | `https://ufb-dwc-default-rtdb.asia-southeast1.firebasedatabase.app` | Basis Realtime Database (baca publik) |
| `CAVITATION_PATH` | `experiments/cavitation` | Path perangkat; dibaca `<path>/esp32_01/latest.json` dan `esp32_02` |
| `CAV_REFRESH_SECONDS` | `15` | Interval polling Firebase |
| `PEAT_PROXY_URL` | `https://n8n.amarmsd.my.id/webhook/dashboard/peat` | Proxy n8n data gambut (`sensor_latest` + ringkasan 24 jam). Kosong = data contoh |
| `PEAT_REFRESH_SECONDS` | `60` | Interval muat ulang data gambut |
| `AIR_PROXY_URL` | `https://n8n.amarmsd.my.id/webhook/dashboard/air` | Proxy n8n kualitas udara (`/konteks` semua kecamatan). Kosong = snapshot/data contoh |
| `AIR_REFRESH_SECONDS` | `600` | Interval muat ulang data udara (data historis) |
| `AIR_API_URL` | `https://api-n8n.amarmsd.my.id` | API kualitas udara (`/kecamatan`, `/konteks`), hanya dipakai saat build untuk snapshot cadangan |
| `AIR_SNAPSHOT` | `1` | `0` = jangan ambil snapshot saat build |

URL n8n juga bisa diganti sementara dari ikon gir → *Pengaturan asisten*. Pengaturan ini hanya berlaku di tab
browser itu dan membuka chat baru.

## Integrasi n8n (Chat Trigger)

Atur node Chat Trigger di workflow A:

- *Make Chat Publicly Available*: aktif. *Authentication*: None.
- *Allowed Origins (CORS)*: asal halaman ini (mis. `http://localhost:3000`; `null` jika dibuka via file://, atau `*`).
- *Response Mode*: When Last Node Finishes. Jawaban dibaca dari field `output`. Respons streaming NDJSON juga didukung.
- Workflow harus **aktif** (URL produksi `/webhook/<id>/chat`, bukan `/webhook-test/`).

Setiap pesan dikirim dengan POST:

```json
{ "action": "sendMessage", "sessionId": "<id percakapan>", "chatInput": "Bagaimana kualitas udara di Coblong?" }
```

`sessionId` tetap selama satu percakapan, sehingga memori agen dan penilaian berada di sesi yang sama. Tombol
**Puas / Tidak puas** di bawah jawaban terakhir mengirim `/puas` atau `/tidak` ke sesi yang sama. Pengguna juga
bisa mengetik perintah ini langsung. Baris "Ketik /puas atau /tidak…" di akhir jawaban agen disembunyikan dari
tampilan dan diganti tombol tersebut.

## Sumber data panel

| Domain | Sumber | Perilaku |
|---|---|---|
| Kavitasi | Firebase `latest.json` (live, CORS terbuka) | Polling 15 dtk. Nilai dengan flag `...Valid = false` atau `sensorFault = true` ditampilkan "Tidak valid". Tekanan dalam Pa, target dalam bar (1 bar = 100.000 Pa). Jika Firebase gagal, perangkat itu memakai data contoh |
| Udara | Proxy n8n `GET /webhook/dashboard/air` → `{fetchedAt, items:[/konteks per kecamatan]}` | Muat ulang tiap 10 menit (data historis sensor bergerak). Jika proxy gagal, dipakai snapshot API saat build, lalu data contoh. Kecamatan duplikat dibuang, dan yang tidak ada di proxy diisi dari snapshot |
| Gambut | Proxy n8n `GET /webhook/dashboard/peat` → `{fetchedAt, latest:[sensor_latest()], summary24h:[ringkasan 24 jam]}` | Muat ulang tiap 60 detik. Per titik: kelembaban, pH, suhu, status + alasan, waktu ukur, rentang 24 jam, dan jumlah bacaan warning/critical. Jika proxy gagal, dipakai data contoh |

Proxy n8n menyimpan kredensial Supabase di server, sehingga dasbor tidak memerlukan key apa pun. Kedua proxy
mengirim `Access-Control-Allow-Origin: *`, jadi juga bisa dibuka via file://.

Mode demo chat menjawab secara lokal dari data yang tampil di panel. Mode ini juga meniru guardrail (menolak
pertanyaan di luar tiga topik) dan alur `/puas` / `/tidak`.

## Struktur

- `src/template.html` – kerangka halaman. Penanda `/* STYLES */`, `/* JAVASCRIPT */`, `{{APP_NAME}}`, dll. diisi oleh `build.mjs`
- `src/style.css` – semua gaya
- `src/data.js` – domain & contoh pertanyaan, parameter kavitasi + validasi flag, data contoh, adapter udara/gambut/Firebase, jawaban mode demo
- `src/app.js` – UI (Asisten AI, Data, Riwayat, dialog), klien Chat Trigger n8n, polling
- `src/icons.js` – ikon SVG
- `src/panorama.svg`, `src/Inter.woff2` (+ `OFL.txt`) – aset
