# Surat Penawaran (Quotation) - Spec

Modul penawaran harga untuk klien. Penawaran **bukan dokumen akuntansi**: tidak pernah membuat jurnal. Setelah klien setuju, penawaran diubah jadi invoice DRAFT dengan satu klik.

## 0. Keputusan terkunci

- Bahasa UI: Indonesia, sama dengan seluruh app. Istilah di UI: "Penawaran" (menu, judul), "Surat Penawaran" (cetak), judul PDF **"PENAWARAN HARGA"**.
- Nomor otomatis `QUO-YYYYMM-NNNN` (pola sama dengan `INV-YYYYMM-NNNN` di `InvoiceService.generateInvoiceNumber`). Boleh diisi manual, harus unik.
- Status (`QuotationStatus`): `DRAFT` Draf, `SENT` Terkirim, `ACCEPTED` Diterima, `REJECTED` Ditolak, `EXPIRED` Kedaluwarsa.
- Penawaran yang sudah dijadikan invoice tetap `ACCEPTED` dan menyimpan `id_invoice`. Satu penawaran maksimal satu invoice.
- Hak akses: **pakai permission invoice yang sudah ada**, tidak ada permission baru. VIEW = `INVOICE_VIEW`, buat = `INVOICE_CREATE`, ubah/hapus/terima/tolak/salin = `INVOICE_EDIT`, kirim = `INVOICE_SEND`, jadikan invoice = `INVOICE_CREATE`.
- API memakai scope yang ada: `invoices:read` dan `invoices:write`.
- Baris penawaran memakai `DocumentLine` (produk opsional, deskripsi, qty, harga satuan, tarif pajak %, jumlah) persis seperti `InvoiceLine`.
- Masa berlaku default dan syarat & ketentuan default disimpan di `company_config` dan bisa diubah di Pengaturan > Perusahaan.
- Migrasi baru: `V031__quotations.sql`. Jangan ubah migrasi lama.
- Alpine CSP build: komponen di `static/js/alpine-components.js`, `<script>` inline wajib `th:attr="nonce=${cspNonce}"`. Ikuti pola form invoice yang sudah ada.

## 1. Data

### Tabel `quotations`

| Kolom | Tipe | Catatan |
|---|---|---|
| id | UUID PK | dari `TimestampedEntity` (ikuti kolom audit seperti `invoices`) |
| quotation_number | VARCHAR(50) NOT NULL UNIQUE | `QUO-YYYYMM-NNNN` |
| id_client | UUID NOT NULL FK clients | |
| id_project | UUID NULL FK projects | opsional |
| quotation_date | DATE NOT NULL | default hari ini |
| valid_until | DATE NOT NULL | default `quotation_date + company_config.quotation_validity_days`; harus >= quotation_date |
| subject | VARCHAR(255) NULL | "Perihal" |
| intro | TEXT NULL | paragraf pembuka surat; default "Dengan hormat, bersama ini kami sampaikan penawaran harga sebagai berikut:" |
| terms | TEXT NULL | syarat & ketentuan; default dari `company_config.quotation_default_terms` |
| notes | TEXT NULL | catatan internal, **tidak** dicetak |
| amount | NUMERIC(19,2) NOT NULL | subtotal dari baris |
| tax_amount | NUMERIC(19,2) NOT NULL DEFAULT 0 | |
| status | VARCHAR(20) NOT NULL DEFAULT 'DRAFT' | |
| sent_at, accepted_at, rejected_at | TIMESTAMP NULL | |
| rejection_reason | TEXT NULL | |
| id_invoice | UUID NULL UNIQUE FK invoices ON DELETE SET NULL | invoice hasil konversi |

Index: client, status, valid_until.

### Tabel `quotation_lines`
Kolom sama dengan `invoice_lines` (lihat V002), FK `id_quotation` ON DELETE CASCADE.

### `company_config` tambahan
- `quotation_validity_days INT NOT NULL DEFAULT 30`
- `quotation_default_terms TEXT NULL`

## 2. Aturan bisnis (di service, bukan hanya di UI)

| Aksi | Boleh dari status | Hasil |
|---|---|---|
| Ubah, hapus | DRAFT | - |
| Kirim (tandai terkirim) | DRAFT, minimal 1 baris | SENT, `sent_at` |
| Terima | SENT, EXPIRED | ACCEPTED, `accepted_at` |
| Tolak (alasan opsional) | SENT, EXPIRED | REJECTED, `rejected_at`, `rejection_reason` |
| Jadikan invoice | SENT, ACCEPTED, EXPIRED; `id_invoice` masih kosong | invoice DRAFT baru; penawaran jadi ACCEPTED (+`accepted_at` bila kosong) dan `id_invoice` terisi |
| Salin (revisi) | semua status | penawaran DRAFT baru, nomor baru, tanggal hari ini, valid_until dihitung ulang, baris disalin |
| Kedaluwarsa | SENT dengan `valid_until < hari ini` | EXPIRED, oleh scheduler harian |

- Jadikan invoice: salin klien, proyek, semua baris (produk, deskripsi, qty, harga, tarif pajak, urutan) dan totalnya. `invoice_date` = hari ini, `due_date` = hari ini + 30 hari (ikuti default form invoice bila ada), `notes` = "Dari penawaran QUO-...". Pakai `InvoiceService.create(invoice, lines)` supaya nomor invoice dan validasinya sama. Tidak ada jurnal (invoice DRAFT memang belum menjurnal).
- Konversi dan perubahan status lain harus aman dari klik ganda: cek status di dalam transaksi; konversi kedua ditolak dengan pesan jelas.
- Entity punya `isExpiredNow()` (SENT dan `valid_until` sudah lewat) supaya UI benar sebelum scheduler jalan.
- Scheduler: `QuotationExpiryScheduler`, cron `${app.quotation.expiry-schedule:0 15 0 * * *}`, ikuti pola `scheduler/AlertEvaluationScheduler`.
- Invoice yang berasal dari penawaran: detail invoice menampilkan tautan "Dari penawaran QUO-..." (query `findByInvoiceId`).

## 3. Layar (web, Thymeleaf)

| URL | Isi |
|---|---|
| `GET /quotations` | daftar: nomor, tanggal, klien, perihal, berlaku sampai, total, status. Filter status + klien, paging. Tombol "Penawaran Baru". |
| `GET/POST /quotations/new` | form: klien (combobox seperti invoice), proyek, tanggal, berlaku sampai (otomatis dari tanggal + hari default, bisa diubah), perihal, pembuka, baris item (sama dengan form invoice: produk, deskripsi, qty, harga, pajak, total langsung terhitung), syarat & ketentuan, catatan internal. `?client=<id>` mengisi klien. |
| `GET /quotations/{number}` | detail: header, status badge, tabel baris, total, syarat. Aksi sesuai status: Ubah, Kirim, Terima, Tolak (dialog alasan), Jadikan Invoice, Salin, Cetak, Hapus. Bila sudah jadi invoice: tautan ke invoice. |
| `GET/POST /quotations/{number}/edit` | form yang sama, hanya DRAFT |
| `POST /quotations/{number}/{send,accept,reject,convert,duplicate,delete}` | aksi, redirect + flash message |
| `GET /quotations/{number}/print` | halaman cetak A4 (lihat bagian 4) |

Lainnya:
- Sidebar (desktop dan mobile di `layouts/main.html`): menu "Penawaran" tepat di atas "Invoice", `currentPage = 'quotations'`.
- `SearchPageRegistry`: halaman "Penawaran" dan aksi "Penawaran baru"; `GlobalSearchService`: tipe record QUOTATION bila pola provider memungkinkan tanpa refactor (nomor, nama klien, perihal).
- Detail klien: bagian "Penawaran" (5 terbaru + tombol "Buat Penawaran").
- Pengaturan > Perusahaan: field "Masa berlaku penawaran (hari)" dan "Syarat & ketentuan default penawaran".

## 4. Cetak "PENAWARAN HARGA"

Turunan `invoices/print.html` (gaya, kop perusahaan, logo sama). Isi:
1. Kop perusahaan (nama, alamat, telp, email, NPWP) seperti invoice.
2. Judul "PENAWARAN HARGA", nomor, tanggal, **Berlaku sampai**. **Tanpa** badge status.
3. "Kepada Yth." + data klien. "Perihal: ..." bila ada.
4. Paragraf pembuka.
5. Tabel item: No, Deskripsi, Qty, Harga Satuan, Pajak, Jumlah. Subtotal, Pajak, Total. Terbilang total (pakai util terbilang bila sudah ada di repo, kalau tidak ada lewati).
6. Syarat & ketentuan (pertahankan baris baru).
7. Penutup "Demikian penawaran ini kami sampaikan. Atas perhatian dan kerja samanya kami ucapkan terima kasih."
8. Blok tanda tangan kanan: "Hormat kami," nama perusahaan, ruang tanda tangan, `signingOfficerName` dan `signingOfficerTitle`.
9. Catatan internal (`notes`) tidak dicetak.

Simpan PDF lewat dialog print browser (sama dengan invoice). Tidak menambah library PDF.

## 5. API (`/api/quotations`)

Ikuti `controller/api/InvoiceApiController` (gaya, `@Tag`, error, paging, DTO).
- `GET /api/quotations` (filter status, clientId; paging), `GET /api/quotations/{number}`: `invoices:read`.
- `POST /api/quotations`, `PUT /api/quotations/{number}` (DRAFT), `DELETE /api/quotations/{number}` (DRAFT), `POST /api/quotations/{number}/send|accept|reject|convert|duplicate`: `invoices:write`.
- Respons konversi berisi nomor invoice baru.

## 6. "Tidak pernah"

- Penawaran tidak pernah membuat atau mengubah jurnal/transaksi.
- Aturan status tidak hanya dicek di UI: service menolak aksi yang tidak sah (`IllegalStateException` dengan pesan Indonesia), controller menampilkannya sebagai flash error / 409 di API.
- Catatan internal tidak pernah tercetak dan tidak tampil di PDF.
- Jangan ubah perilaku invoice yang ada (kecuali tautan "Dari penawaran" di detail invoice).

## 7. Di luar cakupan v1

Kirim email langsung dari app, tanda tangan digital/e-meterai, versi revisi berantai (pakai "Salin"), diskon per baris, multi mata uang, konversi sebagian, laporan win-rate.

## 8. Log keputusan

- 2026-12-21: permission & scope invoice dipakai ulang (tidak menambah role matrix). Alasan: penawaran adalah bagian alur penjualan yang sama.
- 2026-12-21: status "sudah jadi invoice" tidak dijadikan status sendiri; cukup ACCEPTED + `id_invoice`. Alasan: daftar status sesuai permintaan Carlson.
- 2026-12-21: dikerjakan di worktree `~/local/balaka-quotation`, branch `feat/quotation` dari `feat/smart-search` (versi yang live).
