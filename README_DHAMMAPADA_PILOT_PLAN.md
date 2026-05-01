# Dhammapada Pilot Plan

Dokumen ini adalah rencana pilot launch 3 hari untuk modul Dhammapada PTIJS di environment staging/internal. Fokusnya bukan menambah fitur baru, tetapi memastikan modul benar-benar dipakai oleh user internal dan memberi insight awal yang berguna.

## 1. Overview Pilot

Target pilot:
- 3 sampai 10 user internal
- bisa terdiri dari pengurus, admin, atau umat terdekat yang siap memberi feedback cepat

Durasi:
- 3 hari

Fokus pilot:
- membaca Dhammapada harian
- menulis komentar
- menulis refleksi
- mencoba opsi anonim
- melihat apakah streak dan badge cukup memotivasi

Tujuan utama:
- melihat apakah user paham flow utamanya
- melihat apakah user kembali keesokan hari
- menemukan friction UX yang nyata
- mengumpulkan insight awal dari perilaku user

## 2. Setup Sebelum Day 1

Pastikan hal berikut sudah siap:

- minimal ada 1 sampai 2 post Dhammapada yang sudah di-schedule
- admin siap melakukan moderasi jika diperlukan
- user pilot sudah punya akun login yang aktif
- environment staging/internal stabil
- backend, frontend, dan database sehat
- smoke test minimum sudah lolos

Checklist cepat:
- `GET /api/health` sukses
- `/dhammapada/daily` bisa dibuka
- admin bisa membuka library Dhammapada
- member bisa login
- gamification endpoint berjalan

Hal operasional yang disarankan:
- siapkan daftar nama user pilot
- siapkan satu grup chat kecil untuk koordinasi dan feedback cepat
- tentukan siapa admin/operator yang berjaga selama 3 hari pilot

## 3. Day 1 – First Touch

Tujuan:
- user pertama kali melihat dan mencoba fitur

Langkah:
1. Minta user login ke staging/internal
2. Minta user membuka `/dhammapada/daily`
3. Minta user membaca ayat dan cerita
4. Minta user melakukan salah satu:
   - menulis komentar
   - membuat refleksi
   - mencoba refleksi anonim jika nyaman

Hal yang perlu diamati:
- apakah user bingung harus klik apa
- apakah user paham bahwa fokus utama ada di halaman harian
- apakah user tahu di mana menulis komentar
- apakah user tahu di mana menulis refleksi
- apakah user nyaman dengan opsi anonim
- apakah CTA cukup jelas

Checklist observasi Day 1:
- user berhasil membuka daily
- user membaca konten tanpa bingung
- user menemukan area komentar/refleksi
- user berhasil submit komentar atau refleksi
- tidak ada error besar atau blank page

Catatan yang perlu ditulis:
- kalimat user saat bingung
- bagian halaman yang mereka cari-cari
- apakah mereka lebih tertarik komentar atau refleksi
- apakah mereka merasa pengalaman baca nyaman

## 4. Day 2 – Return Behavior

Tujuan:
- melihat apakah user kembali tanpa dipaksa

Langkah:
1. Schedule post baru untuk hari ke-2
2. Biarkan user kembali sendiri jika memungkinkan
3. Jika perlu, kirim pengingat ringan satu kali saja
4. Lihat apakah user:
   - membuka daily lagi
   - membaca lagi
   - komentar lagi
   - refleksi lagi

Hal yang perlu diamati:
- siapa yang kembali
- siapa yang tidak kembali
- apakah streak naik
- apakah badge mulai muncul
- apakah badge memberi dorongan untuk lanjut

Checklist observasi Day 2:
- ada user yang kembali tanpa dibimbing
- daily hari ke-2 tampil benar
- read activity tercatat
- streak bertambah untuk user yang kembali
- setidaknya sebagian user mencoba interaksi lagi

Catatan yang perlu ditulis:
- jumlah user yang kembali
- apakah mereka kembali karena tertarik atau karena diingatkan
- apakah mereka menyadari streak/badge
- apakah ada friction baru di hari ke-2

## 5. Day 3 – Engagement Depth

Tujuan:
- melihat kedalaman penggunaan, bukan sekadar buka lalu keluar

Langkah:
1. Schedule post baru untuk hari ke-3
2. Biarkan user memakai sistem dengan lebih natural
3. Amati apakah user mulai:
   - menulis refleksi lebih panjang
   - mencoba anonim
   - membaca komentar atau refleksi yang ada
   - mulai merasa ada ritme harian

Hal yang perlu diamati:
- apakah refleksi mulai lebih dalam
- apakah user mulai lebih nyaman dengan sistem
- apakah ada user yang mulai rutin
- apakah user mulai paham perbedaan daily, chapter, dan verse

Checklist observasi Day 3:
- ada minimal sebagian user yang kembali lagi
- ada interaksi lebih dari satu hari
- ada user yang mulai menulis lebih panjang
- tidak ada kebingungan besar yang berulang

Catatan yang perlu ditulis:
- contoh perilaku yang menunjukkan user mulai nyaman
- titik yang masih membuat user ragu
- bagian yang ternyata tidak terlalu dipakai

## 6. Success Metrics

Indikator keberhasilan minimum:
- minimal 50% user kembali di hari ke-2
- minimal 30% user menulis refleksi
- user mendapatkan minimal 1 badge
- tidak ada error besar atau crash
- user tidak bingung dengan flow utama

Indikator positif tambahan:
- ada user yang kembali sampai hari ke-3
- ada user yang menulis lebih dari satu refleksi
- ada user yang mencoba opsi anonim
- admin tidak kewalahan dengan moderasi

## 7. Hal yang Harus Dicatat Secara Manual

Catat hal-hal berikut selama pilot:
- feedback user langsung
- bagian UI yang membingungkan
- bagian yang terasa enak dipakai
- bagian yang tidak dipakai
- bagian yang paling sering dipakai
- kalimat user yang menunjukkan kebingungan atau kenyamanan
- apakah user memahami fungsi badge/streak
- apakah user memahami beda daily, chapter, dan verse

Format catatan yang disarankan:
- nama user atau kode user
- hari ke berapa
- aksi yang dilakukan
- hambatan yang muncul
- komentar singkat user
- tindak lanjut yang disarankan

## 8. Red Flags

Anggap pilot perlu perhatian serius jika muncul hal berikut:
- user tidak tahu harus ngapain
- user membuka halaman tetapi tidak menulis apa pun
- user tidak kembali hari berikutnya
- user bingung antara daily, chapter, dan verse
- user tidak sadar area komentar atau refleksi
- admin sering menemukan error operasional
- daily post tidak muncul konsisten

Jika red flag muncul berulang:
- jangan langsung tambah fitur
- identifikasi dulu apakah masalahnya ada di copy, CTA, posisi UI, atau alur navigasi

## 9. Output Setelah 3 Hari

Di akhir pilot, buat ringkasan sederhana:

### Penggunaan
- jumlah comment
- jumlah reflection
- jumlah user aktif
- jumlah user yang kembali di hari ke-2
- jumlah user yang kembali di hari ke-3
- jumlah badge yang didapat user

### Insight
- apa yang bekerja
- apa yang tidak bekerja
- bagian mana yang paling mudah dipahami
- bagian mana yang paling sering membuat user ragu

### Rekomendasi
- perbaikan UX kecil yang paling mendesak
- copy atau CTA yang perlu diperjelas
- fitur berikutnya hanya jika benar-benar diperlukan

## 10. Template Ringkasan Harian

Gunakan template singkat ini setiap hari:

### Day X Summary
- jumlah user yang login:
- jumlah user yang membuka daily:
- jumlah comment:
- jumlah reflection:
- jumlah user yang mendapat badge:
- masalah utama hari ini:
- feedback paling sering muncul:
- keputusan tindak lanjut besok:

## 11. Final Decision Setelah Pilot

Setelah 3 hari, tentukan salah satu:

- lanjut ke internal rollout yang lebih luas
- tahan dulu dan perbaiki friction UX kecil
- tahan dulu jika red flag masih dominan

Keputusan sebaiknya berbasis:
- data penggunaan
- catatan observasi
- feedback user
- stabilitas operasional

## 12. Prinsip Selama Pilot

Selama 3 hari ini:
- jangan tambah fitur baru
- jangan refactor besar
- jangan ubah alur inti yang sudah lolos smoke test kecuali ada bug penting
- fokus pada observasi penggunaan nyata
- utamakan catatan sederhana yang bisa langsung dipakai untuk keputusan berikutnya
