# KasKita One

Platform pengelolaan kas multi-ruang untuk kelas, angkatan, organisasi, UKM, kepanitiaan, komunitas, dan kelompok lainnya.

## Menjalankan di Windows
1. Ekstrak folder `KasKita_One`.
2. Buka folder tersebut di VS Code.
3. Jalankan `START_KASKITA.bat`, atau lewat terminal:
   ```powershell
   py -3.14 -m pip install -r requirements.txt
   py -3.14 main.py
   ```
4. Buka `http://127.0.0.1:5051`.

Database SQLite akan dibuat otomatis di `data/kaskita.db`. Jangan hapus file database jika ingin mempertahankan akun, ruang, anggota, dan transaksi.

## Akun demo
- Bendahara: `bendahara` / `admin123`
- Anggota: `anggota` / `mhs123`
- Ruang demo: **Kelas TI A**
- Kode undangan: `KASKITA1`

## Mulai menggunakan
- Buat akun baru, lalu buat ruang kas pertama. Pembuat ruang otomatis menjadi Bendahara.
- Bagikan kode undangan dari kartu pengaturan ruang kepada anggota.
- Anggota mendaftar akun sendiri lalu masuk menggunakan kode undangan.
- Satu akun dapat bergabung ke banyak ruang kas dan memilih ruang aktif dari panel kiri.
- Bendahara dapat menambah akun anggota langsung dari menu Anggota.

## Fitur
- Autentikasi dengan hash password.
- Banyak ruang kas per akun.
- Jenis ruang fleksibel: Kelas, Angkatan, Organisasi, UKM, Kepanitiaan, Komunitas, Lainnya.
- Keanggotaan dan peran Bendahara/Anggota per ruang.
- Isolasi anggota, tagihan, transaksi, verifikasi, dan laporan berdasarkan ruang kas.
- Tagihan, pengajuan pembayaran, verifikasi/penolakan, pengeluaran, dan laporan saldo.
- SQLite dengan foreign key.

## Catatan
Versi ini adalah aplikasi lokal/demo untuk tugas dan pengembangan. Pembayaran hanya berupa pencatatan dan verifikasi manual, bukan pemrosesan transfer atau payment gateway. Untuk deployment publik, gunakan secret key tetap dari environment, HTTPS, CSRF protection, backup database, dan kebijakan pengelolaan akun yang lebih lengkap.
