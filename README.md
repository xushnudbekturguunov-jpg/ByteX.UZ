# ByteX.UZ

Saytning frontend va Node.js backend qismi bitta Render Web Service sifatida ishlaydi.

## Render sozlamalari

- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/api/health`
- Environment variables: `NODE_ENV=production`, `ADMIN_PASSWORD`, `DATA_DIR=/var/data/data`, `UPLOAD_DIR=/var/data/uploads`
- Persistent disk mount path: `/var/data`

Batafsil ko‘rsatmalar [RENDER.md](RENDER.md) faylida. Render persistent diskiga loyiha va yuklamalar saqlanadi. Maxfiy `.env` GitHub’ga kiritilmaydi.

## Lokal ishga tushirish

Windows’da Node.js 20+ o‘rnating va `start-server.bat` faylini ishga tushiring. Birinchi ishga tushishda kerakli paketlar o‘rnatiladi va lokal admin paroli yaratiladi.
