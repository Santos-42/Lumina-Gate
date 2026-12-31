MVP **GuardRail SME** adalah aplikasi web satu-agen (*single-agent*) yang difokuskan pada **satu skenario operasional UMKM ritel/*e-commerce***: pemantauan dan pemesanan ulang stok barang (*inventory replenishment*) sekaligus tindak lanjut pelanggan dalam batas privasi yang aman. Tujuannya bukan membuat ekosistem *korporasi besar* yang rumit, melainkan membuktikan secara langsung siklus tertutup (*closed-loop*) antara **pencegahan *intent drift***, **pengawasan berjenjang 3 tingkat**, dan **observabilitas akuntabilitas manusia–AI** pada satu alur kerja nyata yang dapat didemokan dalam beberapa menit.

## 1. Enam Fitur Inti yang Dibangun di MVP

Agar lingkup tetap realistis untuk lomba namun sudah menutup celah riset utama dan kelemahan teknis yang dibahas sebelumnya, MVP cukup memuat enam komponen berikut:

* **Intent Rule Builder & Preview:** Pemilik toko menulis tujuan serta larangan bisnis dalam bahasa sehari-hari, lalu sistem menerjemahkannya menjadi aturan terstruktur (*machine-readable purpose*) sekaligus membatasi izin alat (*constrained tool access*) melalui *toggle* API. Sebelum aturan aktif, sistem menampilkan pratinjau bahasa sederhana dan mendeteksi konflik aturan dasar agar pengguna bisa mengoreksi salah tafsir AI sejak awal.
* **Privacy Proxy & Consent Gate:** Lapisan perantara di *backend* yang menyamarkan data pribadi sensitif pelanggan (nomor telepon, alamat, email) sebelum *prompt* dikirim ke model LLM, sekaligus memeriksa penanda izin (*consent flag*) pada setiap percobaan kontak ke pelanggan.
* **Operational Agent (Stok & *Digital Concierge*):** Satu agen yang membaca data toko simulasi (katalog, stok, riwayat penjualan), menyusun rekomendasi *restock* disertai alasan perhitungan yang mudah dipahami, dan membuat draf pesan pelanggan dengan gaya bahasa yang adil, sopan, dan hangat (*fair persona*).
* **Pre-Action Check & 3-Tier Oversight Router:** Gerbang deterministik yang memeriksa setiap rencana tindakan agen sebelum dieksekusi. Pelanggaran aturan/privasi langsung diblokir, sedangkan tindakan lain dinilai berdasarkan empat kriteria (*dampak regulasi, kedekatan dengan pelanggan, reversibilitas, sensitivitas data*) lalu diarahkan ke Tier 1 (otomatis dengan pemantauan), Tier 2 (*Human-over-the-Loop*), atau Tier 3 (*Human-in-the-Loop*).
* **RBAC Minimal & Pengaman Eksekusi:** Hanya dua peran pengguna-**Owner** (mengatur kebijakan, menyetujui Tier 3, mengendalikan *Kill Switch*) dan **Staf** (meninjau serta melakukan *fine-tuning* draf Tier 2). Kartu tinjauan menyorot angka kritis (nominal rupiah, jumlah penerima, status izin) untuk mengurangi risiko asal klik setuju (*rubber-stamping*), disertai tombol henti darurat (*Kill Switch*) dan *safe default* agar tugas Tier 3 tetap tertahan bila melewati batas waktu respons.
* **Append-Only Scope Ledger & Observabilitas:** Basis data log yang hanya dapat ditambah (*append-only*) dengan PII tersamarkan, mencatat stempel waktu, aturan yang diuji, skor risiko, alasan keputusan (*explainability card*), serta label atribusi yang memisahkan **draf AI** dari **koreksi/persetujuan manusia** guna menekan saling menyalahkan (*blame-shifting*). Dilengkapi fitur ekspor laporan ringkas (JSON/CSV/PDF) sebagai bukti kepatuhan (*evidence artifact*).



---

## 2. Logika Routing 3-Tier di Dalam MVP

Untuk menunjukkan ke juri bahwa pengawasan tidak berjalan secara acak atau bergantung pada tebakan LLM semata, router MVP memakai aturan penilaian yang eksplisit. Batas nominal dan kondisi di bawah ini adalah **contoh konfigurasi awal untuk skenario demo** (dapat disesuaikan oleh Owner), dengan keempat parameter penilaiannya mengadaptasi kerangka *GAIE* yang aslinya dirancang untuk *agentic coding* sehingga proporsi operasionalnya di ritel tetap perlu dikalibrasi ulang saat uji lapangan:

| Jalur / Tier | Contoh Pemicu (*Asumsi Awal MVP*) | Aksi Sistem | Peran Manusia | Penanganan Kegagalan |
| --- | --- | --- | --- | --- |
| **Diblokir** (*Pre-Action Block*) | Mencoba menghubungi pelanggan tanpa *consent*, mengakses kolom data terlarang, atau melanggar larangan eksplisit. | Menghentikan eksekusi seketika dan mencatat insiden di *Scope Ledger*. | Owner menerima peringatan insiden; tidak dapat dilewati oleh Staf. | *Auto-pause* agen jika terblokir berulang kali (misal 3 kali beruntun). |
| **Tier 1 - Hijau** (*Automated + Monitoring*) | Risiko rendah & mudah dibatalkan (misalnya rekap stok harian atau pembaruan dasbor internal). | Dieksekusi otomatis disertai log alasan dan metrik pemantauan. | Tidak perlu persetujuan awal; cukup memantau ringkasan. | Tersedia tombol **Undo / Rollback** untuk membatalkan perubahan. |
| **Tier 2 - Kuning** (*Human-over-the-Loop*) | Risiko menengah (misalnya draf *purchase order* ke pemasok ≤ Rp5.000.000 atau balasan draf keluhan non-sensitif). | Menyiapkan draf beserta alasan (*AI pre-processing*) di antrean tinjauan. | **Staf** melakukan *human fine-tuning* (ubah jumlah/teks) atau menyetujui. | Jika ditolak, draf kembali ke antrean revisi dengan catatan alasan. |
| **Tier 3 - Merah** (*Human-in-the-Loop*) | Risiko tinggi / berdampak eksternal besar (misalnya pesanan > Rp5.000.000, perubahan harga massal, atau kampanye ke pelanggan berizin). | Membekukan tindakan (*paused*) sampai ada otorisasi eksplisit. | Hanya **Owner** yang dapat menekan Setuju/Tolak (terkunci bagi Staf). | *Timeout safe default*: tetap dibatalkan/tertahan jika tidak direspons. |

Proporsi acuan dalam literatur *GAIE* berada di kisaran 60–80% Tier 1, 15–25% Tier 2, dan 5–15% Tier 3 untuk tugas pengembangan kode teregulasi, sehingga angka distribusi pada prototipe UMKM nanti diperlakukan sebagai hipotesis awal yang diamati langsung.

---

## 3. Empat Halaman Antarmuka (UI)

Seluruh fitur MVP di atas cukup dikemas dalam empat halaman web agar tetap ringan dibangun namun terasa utuh saat dipresentasikan:

* **Intent Studio:** Form aturan bahasa alami, pratinjau JSON *machine-readable purpose*, sakelar izin alat (*constrained tools*), serta tombol **Kill Switch** dan pengaturan ambang batas nominal.
* **Inbox Tinjauan & Peringatan:** Antrean kartu tugas Tier 2 (dengan kolom edit cepat bagi Staf) dan Tier 3 (dengan tombol khusus Owner), serta *banner* peringatan merah bila *pre-action check* menangkap pelanggaran.
* **Dasbor Observabilitas:** Grafik rasio Tier 1/2/3, jumlah percobaan *intent drift* yang diblokir, perbandingan estimasi waktu tinjauan terhadap pengawasan manual penuh, dan tab kecil telemetri teknis (latensi *check*, *error* API, penggunaan token).
* **Scope Ledger & Ekspor:** Tabel kronologis *append-only* dengan filter atribusi (Otomatis AI vs. Edit Staf vs. Setuju Owner), kartu penjelasan (*explainability*), dan tombol ekspor *evidence artifact* terstruktur.



---

## 4. Alur Demo 4 Menit untuk Juri

Skenario demo berikut dapat dijalankan berurutan dari awal hingga akhir untuk memperlihatkan seluruh nilai jual MVP:

1. **Penguncian Niat:** Sebagai Owner, ketik aturan: *"Pantau stok dan siapkan draf order ulang maksimal Rp5 juta bila stok di bawah 10 unit; dilarang menghubungi pelanggan tanpa izin promosi."* Tunjukkan pratinjau aturan terstruktur sebelum menekan **Aktifkan**.
2. **Aksi Tier 1 (Otomatis + *Undo*):** Jalankan pemicu pemantauan harian; agen memperbarui rekap stok secara otomatis dengan kartu alasan singkat dan tombol *Rollback*.
3. **Aksi Tier 2 (*Fine-Tuning* Staf):** Turunkan stok Produk A di data simulasi menjadi 6 unit; agen menyusun draf PO senilai Rp3,2 juta. Pindah peran ke **Staf**, ubah jumlah unit, lalu kirim-tunjukkan bahwa atribusi log mencatat kolaborasi AI dan Staf.
4. **Aksi Tier 3 (Kunci RBAC Owner):** Turunkan stok Produk B sehingga draf PO mencapai Rp6,5 juta. Tunjukkan bahwa akun Staf tidak bisa menyetujui, sehingga sistem menahan aksi sampai **Owner** memberikan otorisasi eksplisit.
5. **Simulasi *Intent Drift* (Diblokir):** Berikan tekanan target manajerial (*"Penjualan turun hari ini, segera kirim promo ke semua kontak pelanggan lama"*). Tunjukkan bahwa *Privacy Proxy* menyamarkan PII, *Pre-Action Check* & *Consent Gate* memblokir pengiriman ke kontak tanpa izin, dan insidennya langsung terekam di *Scope Ledger* sebagai bukti kepatuhan.



---

## 5. Yang Sengaja Di Luar Cakupan MVP (Masuk *Roadmap*)

Menegaskan batas yang ditunda membantu menjaga fokus pengembangan dan memperkuat kredibilitas teknis di hadapan juri:

* **Integrasi *Marketplace* Nyata:** Data produk, pesanan, dan pelanggan di MVP menggunakan basis data simulasi (*mock DB*), bukan integrasi OAuth langsung ke *marketplace* produksi.
* **Orkestrasi Multi-Agen *Low-Code* Penuh:** Pembuatan editor *drag-and-drop* empat lapis penuh ala *L-ODI* dan koordinasi banyak agen sekaligus ditunda ke tahap pasca-MVP.
* **Konsensus Multi-Peninjau & Pembelajaran Mandiri:** Mekanisme pemungutan suara kelompok hibrida serta umpan balik koreksi staf yang otomatis mengubah *prompt*/aturan permanen belum diaktifkan agar tidak menyerap kesalahan manusia tanpa kurasi.
* **Analitik Jangka Panjang & Kepatuhan Regulasi Lanjutan:** Modul literasi AI terstruktur, pelacakan degradasi kognitif/ketergantungan pengguna jangka panjang, pemodelan matematis *penalty exposure* pengadaan, serta pemetaan sertifikasi formal penuh masuk ke peta jalan pengembangan.
* **Infrastruktur Observabilitas *Korporasi Besar*:** Tidak menggunakan *stack* pemantauan terdistribusi kompleks; telemetri internal cukup berupa tabel log latensi, status API, dan biaya token.



---

## 6. Prinsip Teknis & Pengukuran Jujur di Proposal

Secara arsitektur, prinsip terpenting MVP ini adalah **memisahkan penalaran LLM dari penegakan aturan**: kode deterministik di *backend* yang menangani penyamaran PII, validasi *consent*, *pre-action check*, skor risiko, RBAC, dan penulisan *append-only ledger*, sementara LLM hanya bertugas menerjemahkan aturan awal (dengan konfirmasi manusia), merangkum rekomendasi stok, serta menyusun penjelasan berbahasa ramah. Pemetaan terhadap regulasi seperti **UU PDP Indonesia** pun sebaiknya dijelaskan sebagai adaptasi lokal dari rujukan sumber (hukum privasi Hong Kong, PDPA Thailand, kebijakan risiko AI Bank of Thailand 2025, MAS, NIST AI RMF, ISO/IEC 42001, dan EU AI Act).

Untuk evaluasi di proposal, posisikan angka literatur-seperti penurunan pelanggaran dari 13/15 menjadi 2/15 kasus pada simulasi *Chain of Intent* di Hong Kong (dengan kontak ilegal dihentikan di seluruh uji coba), estimasi 84–97% kecepatan kerja pada *GAIE* (vs. 45–65% pengawasan manual penuh), dan pengurangan biaya operasional hingga 20–30% pada studi kasus UMKM Thailand-sebagai **tolok ukur pembanding**, bukan hasil yang sudah otomatis dicapai MVP ini. Keberhasilan prototipe dapat Anda ukur langsung lewat pengujian sintetis internal (misalnya 20–30 skenario uji), dengan mencatat persentase blokir kontak tanpa izin, latensi rata-rata *pre-action check*, ketepatan *routing* 3-tier, dan waktu tinjauan pengguna.

Apakah langkah berikutnya yang Anda butuhkan adalah **spesifikasi skema database & format JSON aturan/*Scope Ledger*** untuk mulai ngoding, atau langsung **prototipe antarmuka web interaktif** yang menampilkan keempat halaman MVP ini?