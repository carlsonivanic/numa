# Surat Penawaran - Work Packages

## Aturan umum (semua WP)

- Kerja HANYA di worktree `/home/campbell/local/balaka-quotation` (branch `feat/quotation`). Jangan sentuh `/home/campbell/local/balaka` (dipakai sesi lain), `~/apps/balaka`, atau container live. Jangan `pkill`/`killall`; hentikan hanya PID yang kamu jalankan.
- Baca `CLAUDE.md`, `docs/quotation/SPEC.md`, dan `docs/developer-guide/extending/05-testing.md`. Ikuti pola modul invoice: `entity/Invoice*.java`, `service/InvoiceService.java`, `controller/InvoiceController.java`, `controller/api/InvoiceApiController.java`, `templates/invoices/*`.
- Jangan jalankan full test suite (60-90 menit). Jalankan hanya test yang relevan: `./mvnw -q test -Dtest=<Kelas1>,<Kelas2>`. Kompilasi dulu: `./mvnw -q -DskipTests compile`.
- RAM terbatas: maksimal satu proses Maven/Playwright sekaligus darimu. Bungkus perintah Maven dengan `flock /tmp/balaka-quotation-mvn.lock ./mvnw ...` (builder lain memakai lock yang sama).
- Pesan error untuk pengguna dalam bahasa Indonesia. Jangan over-engineer.
- Commit lokal hanya file milikmu (lihat "Milik" tiap WP) dengan pesan Conventional Commit; akhiri pesan dengan baris atribusi dari harness. Jangan push, jangan `git stash`/`reset`/`checkout`.
- Update baris WP-mu di `docs/quotation/PROGRESS.md` (status, catatan, keputusan kecil).
- Laporan akhir maksimal 25 baris: yang dibuat, hasil test (angka), path screenshot, keputusan, yang belum.

## WP-01 Backend inti

Milik: `db/migration/V031__quotations.sql`, `enums/QuotationStatus.java`, `entity/Quotation*.java`, `repository/Quotation*.java`, `dto/Quotation*.java` (bila perlu untuk WP-02/03), `service/QuotationService.java`, `scheduler/QuotationExpiryScheduler.java`, `entity/CompanyConfig.java` (2 field baru), test baru.

- Migrasi V031 (SPEC §1), enum, entity `Quotation` + `QuotationLine extends DocumentLine`, repository dengan `findByFilters(status, clientId, pageable)`, `findByClientId`, `findTop5ByClient...`, `findByInvoiceId`, `existsByQuotationNumber`.
- `QuotationService`: findByNumber, findByFilters, create(q, lines), update(number, q, lines), delete, send, accept, reject(reason), convertToInvoice (pakai `InvoiceService.create`), duplicate, expireOverdue(today) -> int, defaults (validity days, terms, intro dari `CompanyConfigService`).
- Semua aturan SPEC §2 di service. Scheduler harian.
- Bila test integrasi memakai data V9xx, tambahkan data penawaran lewat test-nya sendiri, bukan migrasi test baru, kecuali pola repo mewajibkan.
- Test: unit/integration untuk penomoran, transisi status (sah dan tidak sah), konversi (baris & total tersalin, invoice DRAFT, konversi kedua ditolak, tidak ada jurnal), salin, kedaluwarsa.
- Selesai bila: compile hijau, test baru hijau, migrasi jalan di Testcontainers.

## WP-02 Web UI + cetak (setelah WP-01)

Milik: `controller/QuotationController.java`, `templates/quotations/*`, `layouts/main.html` (menu), `templates/clients/detail.html` + controller klien (bagian Penawaran), `templates/invoices/detail.html` + `InvoiceController` (tautan "Dari penawaran"), `templates/settings/company.html` + controller/form settings (2 field), `search/SearchPageRegistry.java` (+ `GlobalSearchService` bila sederhana), `static/js/alpine-components.js` (hanya bila perlu komponen baru), functional test baru.

- Layar SPEC §3 dan cetak SPEC §4. Form baris item pakai ulang mekanisme form invoice (jangan menulis ulang kalkulator bila bisa dibagi).
- Functional test Playwright `QuotationControllerFunctionalTest`: buat penawaran 2 baris -> kirim -> jadikan invoice -> invoice DRAFT terbuka dengan baris sama; tolak; cetak menampilkan "PENAWARAN HARGA", "Berlaku sampai", syarat, tanpa catatan internal.
- Screenshot (lihat sendiri dan perbaiki bila berantakan) ke `docs/quotation/screenshots/`: `list.png`, `form.png` (desktop 1280), `form-390.png`, `detail-sent.png`, `detail-accepted.png`, `print.png`.
- Selesai bila: test baru + `InvoiceControllerFunctionalTest` + `CommandPaletteTest` hijau.

## WP-03 REST API + dokumentasi (setelah WP-01, boleh paralel dengan WP-02)

Milik: `controller/api/QuotationApiController.java`, DTO API baru, test API baru, `docs/user-manual/16-faktur-tagihan.md` (bagian baru "Surat Penawaran"), dokumen API di `docs/developer-guide/api/` (file baru), `CLAUDE.md` (satu baris status).

- Endpoint SPEC §5, scope `invoices:read`/`invoices:write`, error 409 untuk transisi tidak sah, 404 untuk nomor tidak ada.
- Test `QuotationApiTest` mengikuti `InvoiceApiTest`.
- Manual pengguna: cara buat, kirim/cetak PDF, terima/tolak, jadikan invoice, atur default di Pengaturan > Perusahaan.

## WP-04 Deploy live (orchestrator)

Backup DB, build image dari clone bersih branch `feat/quotation` (build Docker gagal di worktree), simpan image lama sebagai `balaka:pre-quotation`, migrasi bootstrap, restart app, smoke test. Push branch ke fork.
