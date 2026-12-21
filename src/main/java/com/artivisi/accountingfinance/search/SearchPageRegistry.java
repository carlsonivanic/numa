package com.artivisi.accountingfinance.search;

import java.util.List;

/**
 * Static registry of sidebar pages (desktop sidebar of layouts/main.html) and quick actions.
 * {@code authority} is the same authority the sidebar link / form controller requires;
 * null means any authenticated user (the sidebar uses isAuthenticated() for those).
 */
final class SearchPageRegistry {

    record Entry(String type, String id, String title, String group, String url, String authority, String keywords) {
    }

    static final List<Entry> ENTRIES = List.of(
            page("nav-dashboard", "Dashboard", "Utama", "/dashboard", "DASHBOARD_VIEW", "beranda ringkasan home"),
            page("nav-self-payslips", "Slip Gaji Saya", "Layanan Mandiri", "/self-service/payslips", "OWN_PAYSLIP_VIEW", "gaji payslip slip"),
            page("nav-self-bukti-potong", "Bukti Potong PPh 21", "Layanan Mandiri", "/self-service/bukti-potong", "OWN_PAYSLIP_VIEW", "pajak 1721 a1"),
            page("nav-self-profile", "Profil Saya", "Layanan Mandiri", "/self-service/profile", "OWN_PROFILE_VIEW", "akun data diri"),
            page("nav-transaksi", "Transaksi", "Akuntansi", "/transactions", "TRANSACTION_VIEW", "transaction jurnal pencatatan"),
            page("nav-drafts", "Draft Struk", "Akuntansi", "/drafts", "DRAFT_VIEW", "draft receipt nota ocr"),
            page("nav-jurnal", "Buku Besar", "Akuntansi", "/journals", "JOURNAL_VIEW", "ledger jurnal general"),
            page("nav-amortization", "Amortisasi", "Akuntansi", "/amortization", "AMORTIZATION_VIEW", "amortization cicilan"),
            page("nav-assets", "Aset Tetap", "Akuntansi", "/assets", "ASSET_VIEW", "asset aktiva harta penyusutan"),
            page("nav-asset-verification", "Verifikasi Aset", "Akuntansi", "/assets/verification", "ASSET_VIEW", "asset opname cek"),
            page("nav-asset-disposals", "Pelepasan Aset", "Akuntansi", "/assets/disposals", "ASSET_VIEW", "disposal jual aset"),
            page("nav-bank-recon", "Rekonsiliasi Bank", "Akuntansi", "/bank-reconciliation", "BANK_RECONCILIATION_VIEW", "bank reconciliation rekening koran mutasi"),
            page("nav-evidence-missing", "Kelengkapan Bukti", "Akuntansi", "/evidence/missing", "EVIDENCE_VIEW", "evidence bukti dokumen"),
            page("nav-contracts", "Register Kontrak", "Akuntansi", "/contracts", "EVIDENCE_VIEW", "contract kontrak perjanjian"),
            page("nav-bank-statements", "Arsip Rekening Koran", "Akuntansi", "/evidence/bank-statements", "EVIDENCE_VIEW", "bank statement mutasi"),
            page("nav-recurring", "Transaksi Berulang", "Akuntansi", "/recurring", "RECURRING_VIEW", "recurring otomatis jadwal"),
            page("nav-laporan", "Laporan Keuangan", "Laporan", "/reports", "REPORT_VIEW", "report neraca laba rugi arus kas trial balance"),
            page("nav-tax-export", "Export Pajak", "Laporan", "/reports/tax-export", "TAX_EXPORT", "pajak tax export coretax"),
            page("nav-tax-detail-bulk", "Input Detail Pajak", "Laporan", "/transactions/tax-details/bulk", "TAX_EXPORT", "pajak tax detail faktur"),
            page("nav-spt-checklist", "SPT Tahunan", "Laporan", "/reports/spt-checklist", "TAX_REPORT_VIEW", "pajak tax spt tahunan badan"),
            page("nav-aging-receivables", "Umur Piutang", "Laporan", "/reports/aging/receivables", "REPORT_VIEW", "piutang receivable aging tagihan klien"),
            page("nav-aging-payables", "Umur Hutang", "Laporan", "/reports/aging/payables", "REPORT_VIEW", "hutang utang payable aging vendor"),
            page("nav-shareholder-statement", "Rekening Koran Pemegang Saham", "Laporan", "/statements/shareholder", "REPORT_VIEW", "pemegang saham shareholder statement"),
            page("nav-analysis-reports", "Analisis AI", "Laporan", "/analysis-reports", "ANALYSIS_REPORT_VIEW", "analisis analysis ai insight"),
            page("nav-alerts", "Peringatan", "Laporan", "/alerts", "ALERT_VIEW", "alert notifikasi warning"),
            page("nav-audit-pack", "Paket Audit", "Laporan", "/evidence/audit-pack", "REPORT_EXPORT", "audit zip bukti"),
            page("nav-proyek", "Daftar Proyek", "Proyek", "/projects", "PROJECT_VIEW", "project proyek"),
            page("nav-klien", "Klien", "Proyek", "/clients", "CLIENT_VIEW", "client pelanggan customer"),
            page("nav-quotations", "Penawaran", "Proyek", "/quotations", "INVOICE_VIEW", "penawaran quotation surat penawaran harga"),
            page("nav-invoices", "Faktur", "Proyek", "/invoices", "INVOICE_VIEW", "invoice tagihan penjualan piutang"),
            page("nav-vendors", "Vendor", "Pembelian", "/vendors", "VENDOR_VIEW", "pemasok supplier"),
            page("nav-bills", "Tagihan", "Pembelian", "/bills", "BILL_VIEW", "bill hutang utang pembelian"),
            page("nav-withholding", "Pemotongan PPh", "Pembelian", "/withholding", "TAX_REPORT_VIEW", "pajak withholding pph 21 23 26 bupot"),
            page("nav-sales-tax-chain", "Rantai Pajak Penjualan", "Pembelian", "/sales-tax-chain", "TAX_REPORT_VIEW", "pajak ppn faktur pajak bupot penjualan"),
            page("nav-self-test", "Uji Mandiri Pajak", "Pembelian", "/reports/self-test", "TAX_REPORT_VIEW", "pajak self test"),
            page("nav-tax-check", "Pemeriksaan Pajak Bulanan", "Pembelian", "/reports/tax-check", "TAX_REPORT_VIEW", "pajak bulanan check"),
            page("nav-tax-audit", "Ruang Pemeriksaan Pajak", "Pembelian", "/tax-audit", "TAX_AUDIT_VIEW", "pajak audit pemeriksaan"),
            page("nav-document-archive", "Arsip Dokumen Pajak", "Pembelian", "/tax-audit/archive", "TAX_AUDIT_VIEW", "pajak arsip dokumen"),
            page("nav-decisions", "Permintaan Keputusan", "Pembelian", "/decisions", "DECISION_VIEW", "decision keputusan konsultan"),
            page("nav-products", "Produk", "Inventori", "/products", "PRODUCT_VIEW", "product barang item"),
            page("nav-inventory", "Transaksi Stok", "Inventori", "/inventory/transactions", "INVENTORY_VIEW", "stok stock inventory persediaan"),
            page("nav-stock", "Stok Barang", "Inventori", "/inventory/stock", "INVENTORY_VIEW", "stok stock saldo persediaan"),
            page("nav-inventory-reports", "Laporan Persediaan", "Inventori", "/inventory/reports", "INVENTORY_VIEW", "stok stock inventory laporan"),
            page("nav-bom", "Bill of Materials", "Inventori", "/inventory/bom", "INVENTORY_VIEW", "bom resep komponen produksi"),
            page("nav-production", "Produksi", "Inventori", "/inventory/production", "INVENTORY_VIEW", "production manufaktur"),
            page("nav-employees", "Karyawan", "Payroll", "/employees", "EMPLOYEE_VIEW", "pegawai employee staff sdm"),
            page("nav-payroll", "Penggajian", "Payroll", "/payroll", "PAYROLL_VIEW", "gaji payroll salary upah slip thr"),
            page("nav-payroll-reconciliation", "Rekonsiliasi Gaji", "Payroll", "/payroll/reconciliation", "PAYROLL_VIEW", "gaji payroll rekonsiliasi jurnal"),
            page("nav-coa", "Bagan Akun", "Master Data", "/accounts", "ACCOUNT_VIEW", "akun coa chart of accounts"),
            page("nav-templates", "Template Jurnal", "Master Data", "/templates", "TEMPLATE_VIEW", "template jurnal cetakan"),
            page("nav-tags", "Label Transaksi", "Master Data", "/tags/types", "TAG_VIEW", "tag label"),
            page("nav-fiscal-periods", "Periode Fiskal", "Master Data", "/fiscal-periods", "FISCAL_PERIOD_VIEW", "tutup buku closing periode fiscal"),
            page("nav-evidence-requirements", "Aturan Bukti", "Master Data", "/evidence/requirements", "EVIDENCE_VIEW", "evidence bukti aturan"),
            page("nav-settings", "Perusahaan", "Pengaturan", "/settings", "SETTINGS_VIEW", "pengaturan settings company perusahaan"),
            page("nav-tax-profile", "Profil Pajak", "Pengaturan", "/tax-profile", "SETTINGS_VIEW", "pajak npwp pkp"),
            page("nav-users", "Pengguna", "Pengaturan", "/users", "USER_VIEW", "user akun login"),
            page("nav-roles", "Peran", "Pengaturan", "/roles", "ROLE_VIEW", "role hak akses permission"),
            page("nav-security-settings", "Keamanan", "Pengaturan", "/settings/security", "SECURITY_SETTINGS_VIEW", "security password"),
            page("nav-mfa", "Verifikasi Dua Langkah", "Pengaturan", "/settings/mfa", null, "mfa 2fa otp keamanan"),
            page("nav-devices", "Perangkat API", "Pengaturan", "/settings/devices", "SETTINGS_VIEW", "api device token"),
            page("nav-api-clients", "API Klien", "Pengaturan", "/settings/api-clients", "SETTINGS_EDIT", "api client oauth"),
            page("nav-data-import", "Import Data", "Pengaturan", "/settings/import", "SETTINGS_VIEW", "import impor data"),
            page("nav-data-subjects", "Subjek Data", "Pengaturan", "/settings/data-subjects", "DATA_SUBJECT_VIEW", "data pribadi privasi"),
            page("nav-audit-log", "Log Audit", "Pengaturan", "/audit-log", "AUDIT_LOG_VIEW", "audit log riwayat"),
            page("nav-account-password", "Ubah Password", "Pengaturan", "/account/password", null, "kata sandi password"),
            // quick actions: authority = the *_CREATE authority of the form's controller
            action("act-transaction", "Transaksi baru", "/transactions/new", "TRANSACTION_CREATE", "tambah buat catat transaction"),
            action("act-journal-entry", "Jurnal umum baru", "/transactions/journal-entry/new", "TRANSACTION_CREATE", "tambah buat journal entry"),
            action("act-quotation", "Penawaran baru", "/quotations/new", "INVOICE_CREATE", "tambah buat penawaran quotation harga"),
            action("act-invoice", "Faktur baru", "/invoices/new", "INVOICE_CREATE", "tambah buat invoice tagihan penjualan"),
            action("act-bill", "Tagihan baru", "/bills/new", "BILL_CREATE", "tambah buat bill hutang pembelian"),
            action("act-client", "Klien baru", "/clients/new", "CLIENT_CREATE", "tambah buat client pelanggan"),
            action("act-vendor", "Vendor baru", "/vendors/new", "VENDOR_CREATE", "tambah buat pemasok supplier"),
            action("act-product", "Produk baru", "/products/new", "PRODUCT_CREATE", "tambah buat product barang"),
            action("act-employee", "Karyawan baru", "/employees/new", "EMPLOYEE_CREATE", "tambah buat pegawai employee"),
            action("act-payroll", "Proses penggajian baru", "/payroll/new", "PAYROLL_CREATE", "tambah buat gaji payroll"),
            action("act-project", "Proyek baru", "/projects/new", "PROJECT_CREATE", "tambah buat project"),
            action("act-asset", "Aset tetap baru", "/assets/new", "ASSET_CREATE", "tambah buat asset aktiva"),
            action("act-account", "Akun baru", "/accounts/new", "ACCOUNT_CREATE", "tambah buat account coa"),
            action("act-template", "Template jurnal baru", "/templates/new", "TEMPLATE_CREATE", "tambah buat template"));

    private SearchPageRegistry() {
    }

    private static Entry page(String id, String title, String group, String url, String authority, String keywords) {
        return new Entry("PAGE", id, title, group, url, authority, keywords);
    }

    private static Entry action(String id, String title, String url, String authority, String keywords) {
        return new Entry("ACTION", id, title, "Aksi cepat", url, authority, keywords);
    }
}
