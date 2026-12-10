# Race Replay by Nomadiction

Editor Next.js untuk membuat Instagram Story dari rekaman aktivitas FIT dengan rute GPS. [Buka Race Replay](https://nomadiction-replay.vercel.app). Pilih latar tanpa media, satu foto, atau satu video. Racing memakai speedometer melingkar dengan aksen merah. Energy memakai speed bar horizontal, panel metrik ringkas, dan peta mini dengan aksen lime. Futuristic memakai garis HUD oranye dengan indikator kecepatan dan detak jantung di sisi video. Cyber memakai aksen toska, speedometer holografik, dan indikator detak jantung vertikal. Semua template menampilkan data FIT di atas latar yang dipilih. Kemiringan dihitung dari perubahan jarak dan elevasi saat FIT tidak menyertakan nilai kemiringan. Metrik yang tidak tersedia ditandai dengan garis. Logo overlay Siksorogo Lawu Ultra dan Capek Itu Apa dapat diaktifkan terpisah. Footer menampilkan kredit `Created by @nomadiction___` di kiri dan URL situs `https://nomadiction-replay.vercel.app` di kanan.

## Pengembangan lokal

Gunakan Node.js 22.

```sh
npm ci
npm run dev
```

Buka [localhost:3000](http://localhost:3000). Studio sudah berisi contoh dengan data rute ilustratif agar dapat dicoba sebelum mengunggah file. Mode Foto menggunakan foto bawaan SLU sampai kamu memilih gambar sendiri.

## GitHub dan Vercel

Push branch `main` dari folder ini ke [agustyawan-arif/race-replay](https://github.com/agustyawan-arif/race-replay).

```sh
git push -u origin main
```

Impor repositori lewat **Add New → Project** di [Vercel](https://vercel.com/new). Pilih preset **Next.js**, biarkan **Root Directory** di root repositori (`./`), dan gunakan Node.js 22.x. Build memakai `npm run build`. Environment variable, database, dan API key tidak diperlukan.

## File dan hasil ekspor

- FIT aktivitas perlu memuat setidaknya dua titik GPS dengan waktu berbeda. File FIT, foto, dan video diproses di browser. Aplikasi tidak mengirim file itu ke server atau menyimpannya ke penyimpanan persisten. Hasil video tersimpan sebagai unduhan saat kamu mengekspor.
- Video diekspor dalam format Instagram Story 9:16 (1080 × 1920). Replay dengan foto dan tanpa media berdurasi 30 detik. Replay dengan klip mengikuti durasi video hingga 30 detik. Audio klip dibisukan.
- Browser merekam MP4 jika tersedia atau WebM. Biarkan tab tetap aktif saat merekam.
- Geser slider ke momen yang ingin disimpan, lalu klik **Unduh gambar** untuk mengekspor frame tersebut sebagai PNG 1080 × 1920. Judul dan kedua logo bisa ditampilkan atau disembunyikan secara terpisah untuk video maupun gambar.
