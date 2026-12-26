# Gmail Cleaner

Dashboard lokal buat memilih email mana yang dibersihkan, sebelum Claude mengerjakannya di Gmail.

1. `npm run dev`, lalu buka http://localhost:3000/prompt dan salin prompt-nya.
2. Tempel di session Claude Code baru di folder ini. Claude membaca Gmail dan menulis `data/scan.json`.
3. Pilih di http://localhost:3000, lalu simpan. Hasilnya masuk ke `data/decisions.json`.
4. Ketik "gas" di session itu. Claude mengerjakan pilihan lu dan menulis `data/report.json`.
5. Kalau ada yang dicentang hapus, Claude menunjukkan daftarnya dulu dan baru memindahkannya ke Trash setelah lu ketik "hapus".

## Hapus sendiri di Gmail

Kelompoknya urut dari yang terlama. Klik Buka di Gmail, hapus semua hasilnya di sana, lalu klik Udah dihapus. Yang nggak mau dihapus tinggal dilepas centangnya di "Pilih dari … pengirim". Progresnya disimpan di `data/progress.json`, dan Claude nggak memakainya.

## Catatan

Dashboard ini nggak tersambung ke Gmail dan nggak bisa mengubah email. Yang mengubah cuma lu sendiri, atau Claude di langkah 4 dan 5.

Isi `data/` adalah data email pribadi. Folder itu sudah masuk `.gitignore`, dan server cuma bisa dibuka dari laptop ini. Jangan di-deploy.

`npm run check` mengecek isi `data/`. `npm test` menjalankan test aturan datanya.
