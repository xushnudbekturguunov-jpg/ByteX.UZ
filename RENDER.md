# Render’da ishga tushirish

Bu loyiha bitta Node.js Web Service sifatida ishlaydi: Render bir manzilda frontend sahifalarini ham, `/api` serverini ham beradi. Netlify kerak emas.

## Render sozlamalari

1. Loyiha kodini GitHub repository’ga joylang va Render’da **New → Web Service** orqali shu repository’ni ulang.
2. Build command: `npm install`
3. Start command: `npm start`
4. Health check path: `/api/health`
5. Environment variables qo‘shing:
   - `ADMIN_PASSWORD` — yangi, kuchli admin paroli.
   - `NODE_ENV` — `production`.
   - `DATA_DIR` — `/var/data/data`.
   - `UPLOAD_DIR` — `/var/data/uploads`.
6. Render’da persistent disk ulang va mount path’ini `/var/data` qiling. Loyihalar, ZIP fayllar va skrinshotlar shu diskda saqlanadi.

Persistent disk ulanmagan bo‘lsa, dastur ishlaydi, lekin admin orqali keyinroq saqlangan fayllar Render qayta ishga tushganda yoki deploy bo‘lganda yo‘qolishi mumkin. Render persistent diskni pullik Web Service’larda beradi.

Admin paneldagi **Drive’ga o‘tkazish** tugmasi mavjud dastur loyihasiga ommaviy Drive havolasini biriktiradi; serverdagi eski nusxa o‘z joyida qoladi va xohlasangiz **Server nusxasiga qaytish** orqali yana undan foydalanasiz. Havolani almashtirish uchun Drive’da **“Anyone with the link” → “Viewer”** ruxsatini yoqing. Mehmon faylni saytingiz manzili orqali oladi; brauzerda Drive havolasi ko‘rinmaydi. Drive ulashish ruxsati o‘zgarsa yoki Google yuklab olishni cheklasa, fayl yuklanmaydi. **O‘chirish** tugmasi loyiha yozuvi, skrinshotlari va server nusxasini o‘chiradi; Google Drive’dagi asl fayl o‘z joyida qoladi. Rasmiy Drive API orqali fayl yuklab olish OAuth ruxsatini talab qiladi; bu loyiha ommaviy ulashilgan fayl havolasidan foydalanadi. [Drive fayllarini yuklab olish bo‘yicha rasmiy hujjat](https://developers.google.com/workspace/drive/api/guides/manage-downloads), [Google Drive ulashish yo‘riqnomasi](https://support.google.com/drive/answer/7166529?hl=en)

## GitHub’ga joylash

`.env`, `data/projects.json` va `uploads/` `.gitignore` ichida qoladi. `.env`ni repository’ga qo‘shmang. Hozirgi `program.zip` taxminan 271 MB bo‘lgani uchun uni GitHub’ga oddiy fayl qilib yuborib bo‘lmaydi. Avval serverni chiqarib, keyin `https://RENDER-DOMAIN/projects.html` sahifasidagi Admin paneldan ZIP va skrinshotlarni yuklang. Ular `/var/data` diskida saqlanadi.

Sayt domeni aniqlangach, `index.html`, `projects.html`, `robots.txt` va `sitemap.xml` domenni so‘rovdan avtomatik oladi. Maxsus domen ishlatsangiz, Render’da `PUBLIC_SITE_URL` qiymatini `https://sizning-domeningiz` qilib belgilang.
