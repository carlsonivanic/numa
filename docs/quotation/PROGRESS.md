# Surat Penawaran - Progress

| WP | Status | Catatan |
|---|---|---|
| WP-01 Backend inti | done | V031, entity/repo/service/scheduler, `QuotationServiceTest` 7 hijau, `InvoiceServiceTest` 45 hijau |
| WP-02 Web UI + cetak | done | `QuotationController`, `templates/quotations/*`, menu, pencarian, detail klien, tautan di invoice, settings; `QuotationControllerFunctionalTest` 6 hijau, `InvoiceControllerFunctionalTest` 13, `CommandPaletteTest` 4, `ServiceInvoiceTest` 14, `SettingsPersistenceTest` 11 hijau; screenshot di `docs/quotation/screenshots/` |
| WP-03 REST API + dokumentasi | done | `QuotationApiController`, DTO `Quotation{Request,Response,RejectRequest}`, `QuotationApiTest` 4 hijau (tahun 2213), `docs/developer-guide/api/23-quotations.md`, manual bagian "Surat Penawaran", CLAUDE.md |
| WP-04 Deploy live | done | 2026-12-21: backup `~/apps/balaka/backups/before-quotation-20261221.dump`, rollback image `balaka:pre-quotation`, V031 applied on live, image built from clean clone at 0ce74701. Logged-in smoke on a DB copy (MFA off): create, send, print, convert to INV DRAFT, no 5xx. Print fixed after smoke: Indonesian month names and 1.000.000 format, empty phone/email hidden, NPWP falls back to `company_config.npwp`. Branch not pushed. |

## Cara menjalankan

- Compile: `flock /tmp/balaka-quotation-mvn.lock ./mvnw -q -DskipTests compile`
- Test tertentu: `flock /tmp/balaka-quotation-mvn.lock ./mvnw -q test -Dtest=Kelas`

## Keputusan

- WP-01: aksi service dialamatkan lewat **nomor penawaran** (kunci URL), bukan UUID. Aksi status memakai row lock (`findByQuotationNumberForUpdate`) di dalam transaksi, jadi klik ganda aman.
- Tidak ada bean cycle; `InvoiceService` dipakai langsung tanpa `@Lazy`.
- `Quotation.invoice` adalah relasi `Invoice` (kolom `id_invoice`). Konversi: `due_date` = hari ini + 30, catatan "Dari penawaran QUO-...".
- Validasi: klien wajib, `valid_until >= quotation_date` (IllegalArgumentException); nomor manual harus unik. `create` selalu memaksa status DRAFT.
- `update` dengan `updated.getProject()==null` mengosongkan proyek; `lines` null/kosong mengosongkan baris.
- `CompanyConfig` punya `quotationValidityDays` (default 30, 1..3650) dan `quotationDefaultTerms`. **`CompanyConfigService.update()` menyalin field satu per satu dan BELUM menyalin 2 field ini: WP-02 harus menambahkannya** bersama form settings.
- Scheduler `QuotationExpiryScheduler` (`app.quotation.expiry-schedule`, default `0 15 0 * * *`) memanggil `expireOverdue(today)`.

### API `QuotationService` (package `...service`, semua by nomor kecuali dicatat)

```java
public static final String DEFAULT_INTRO;
Quotation findByNumber(String number);            // EntityNotFoundException
Quotation findById(UUID id);
Page<Quotation> findByFilters(QuotationStatus status, UUID clientId, Pageable pageable); // null = semua
List<Quotation> findByClientId(UUID clientId);
List<Quotation> findRecentByClientId(UUID clientId);   // 5 terbaru, detail klien
Optional<Quotation> findByInvoiceId(UUID invoiceId);   // tautan "Dari penawaran" di invoice
LocalDate defaultValidUntil(LocalDate quotationDate);
Quotation newDraftWithDefaults(UUID clientId);          // belum disimpan; clientId boleh null
Quotation create(Quotation q, List<QuotationLine> lines);          // nomor kosong = otomatis
Quotation update(String number, Quotation updated, List<QuotationLine> lines); // hanya DRAFT
void delete(String number);                                         // hanya DRAFT
Quotation send(String number);                                      // DRAFT + >=1 baris
Quotation accept(String number);                                    // SENT, EXPIRED
Quotation reject(String number, String reason);                     // SENT, EXPIRED; reason boleh null
Invoice convertToInvoice(String number);                            // SENT/ACCEPTED/EXPIRED, belum ada invoice
Quotation duplicate(String number);                                 // semua status -> DRAFT baru
int expireOverdue(LocalDate today);
```

Error: `EntityNotFoundException` (404), `IllegalStateException` (409, pesan Indonesia), `IllegalArgumentException` (400). Entity: `isExpiredNow()`, `getTotalAmount()`, `getClientLabel()`; repository `QuotationRepository` punya `findTop5ByClientId...`, `findByInvoiceId`, `existsByQuotationNumber`.

- WP-03: API by nomor (bukan UUID). Scope `invoices:read/write` + permission per aksi sesuai SPEC §0 (kirim INVOICE_SEND, convert/create INVOICE_CREATE, sisanya INVOICE_EDIT). Convert: 201 `{quotationNumber, invoiceId, invoiceNumber}`. `validUntil` opsional (default `defaultValidUntil`). Body baris memakai `InvoiceLineRequest`. PUT mengosongkan proyek (API tidak mengekspos proyek), sama dengan invoice. `QuotationService` tidak diubah. Test year 2213 didaftarkan di `05-testing.md`.

- WP-02: kalkulator baris dibagi lewat `lineItemsState(existingLines)` di `alpine-components.js`; form invoice sekarang memakainya (perilaku sama, tes invoice hijau). `CompanyConfigService.update()` kini menyalin 2 field penawaran; form settings mewajibkan hari 1..3650.
- WP-02: SENT lewat `valid_until` tampil "Kedaluwarsa" (`isExpiredNow`) di badge; Terima/Tolak tetap tersedia. Badge = fragment `quotations/status-badge`. Tolak memakai dialog (`toggleState`), konfirmasi lewat `data-confirm`.
- WP-02: tidak mengubah `QuotationService`. `GlobalSearchService` (tipe record QUOTATION) tidak dikerjakan; hanya `SearchPageRegistry` (halaman + aksi). "Berlaku sampai" otomatis hanya di form baru sampai diedit manual.

## Belum dikerjakan
