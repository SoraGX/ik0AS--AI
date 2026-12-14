# ikoAS AI - Auto Stock Footage Hunter (v1)

Website statis (HTML, CSS, JavaScript) untuk mencari stock footage legal dari narasi atau kata kunci. Tanpa API key, tanpa backend, tanpa biaya.

## Cara kerja
1. Teks dipecah menjadi adegan (narasi: per kalimat, minimal 8 kata per adegan, maksimal 12 adegan; daftar kata kunci dengan koma: satu adegan per kata).
2. Kata kunci diambil dengan aturan: buang kata umum Indonesia/Inggris, terjemahkan kata benda visual Indonesia ke Inggris lewat kamus bawaan (sekitar 200 entri), pakai kata lain apa adanya.
3. Tiap adegan dicari ke Wikimedia Commons dan Internet Archive, dengan query bertahap (2 kata, lalu 1 kata) sampai ada hasil.
4. Kartu hasil menampilkan preview, sumber, lisensi (tautan), kreator, durasi, ukuran, tombol Buka sumber dan Unduh. Tersedia ekspor kredit JSON.

## Pasang di GitHub Pages
1. Buat repository baru di GitHub (misal `ikoas-ai`), public.
2. Upload `index.html`, `style.css`, `core.js`, `app.js`.
3. Settings > Pages > Source: Deploy from a branch > branch `main`, folder `/ (root)` > Save.
4. Buka `https://USERNAME.github.io/ikoas-ai/` setelah 1-2 menit.

Uji lokal: `python3 -m http.server 8000` lalu buka http://localhost:8000 (sebaiknya jangan lewat file://).
Uji logika: `node test.js` (data tiruan, hanya untuk logika).

## Keterbatasan (jujur)
- Belum diuji ke server asli. Lingkungan pembuatan tidak punya akses ke Wikimedia/Internet Archive. Logika diuji dengan data tiruan berformat API asli; panggilan sungguhan baru bisa dipastikan di browser Anda. Kalau ada yang gagal, pesan error akan tampil per sumber (bukan hasil palsu). Kirim pesan error/screenshot-nya, nanti saya perbaiki.
- Pexels tidak dimasukkan. Pexels tidak punya pencarian publik tanpa API key, dan scraping halamannya melanggar ketentuan serta diblokir CORS di browser. Ada API key Pexels gratis; bila Anda mau, bisa ditambahkan sebagai opsi (key disimpan di browser Anda sendiri).
- Pemahaman topik berbasis aturan dan kamus, bukan AI. Kata Indonesia di luar kamus dipakai apa adanya, jadi hasil bisa kurang relevan; ubah kolom kata kunci per adegan lalu klik "Cari ulang". Versi AI sungguhan butuh backend/layanan LLM (gratis: Cloudflare Workers AI atau Hugging Face Spaces, dengan batas pemakaian).
- Stok video di Commons/Archive terbatas dan tidak seluas Pexels; tema umum (alam, kota) biasanya lebih banyak hasil daripada tema spesifik.
- Lisensi Internet Archive adalah pernyataan pengunggah. Hanya item berlisensi CC/domain publik yang ditampilkan, tetapi tetap periksa halaman sumber. Opsi "hanya lisensi komersial" membuang lisensi NC.
- Unduh langsung memakai fetch ke file sumber. Jika browser/server menolak (CORS) atau file >150 MB, video dibuka di tab baru untuk disimpan manual.
- Video Commons berformat WebM/OGV; OGV tidak bisa diputar di Safari (preview gagal, tapi tombol sumber tetap berfungsi).

## Backend (hanya jika nanti dibutuhkan)
Alasan: AI pemecah adegan, sumber yang memerlukan API key rahasia, atau cache. Hosting gratis: Cloudflare Workers, Render (free tier), Hugging Face Spaces, Vercel hobby.
