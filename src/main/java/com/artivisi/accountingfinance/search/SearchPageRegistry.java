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
            page("nav-dashboard", "Home", "Home", "/dashboard", "DASHBOARD_VIEW", "dashboard beranda ringkasan home"),
            page("nav-self-payslips", "My payslips", "My pay", "/self-service/payslips", "OWN_PAYSLIP_VIEW", "slip gaji saya gaji payslip slip"),
            page("nav-self-bukti-potong", "My Bupot PPh 21", "My pay", "/self-service/bukti-potong", "OWN_PAYSLIP_VIEW", "bukti potong pajak 1721 a1"),
            page("nav-self-profile", "My profile", "My pay", "/self-service/profile", "OWN_PROFILE_VIEW", "profil saya akun data diri"),
            page("nav-transaksi", "Transactions", "Books", "/transactions", "TRANSACTION_VIEW", "transaksi transaction jurnal pencatatan"),
            page("nav-drafts", "Receipt drafts", "Books", "/drafts", "DRAFT_VIEW", "draft struk draft receipt nota ocr"),
            page("nav-jurnal", "Journal list", "Books", "/journals", "JOURNAL_VIEW", "buku besar ledger jurnal general"),
            page("nav-amortization", "Amortisation", "Books", "/amortization", "AMORTIZATION_VIEW", "amortisasi amortization cicilan"),
            page("nav-assets", "Equipment", "Books", "/assets", "ASSET_VIEW", "aset tetap asset aktiva harta penyusutan"),
            page("nav-asset-verification", "Equipment check", "Books", "/assets/verification", "ASSET_VIEW", "verifikasi aset asset opname cek"),
            page("nav-asset-disposals", "Equipment disposal", "Books", "/assets/disposals", "ASSET_VIEW", "pelepasan aset disposal jual aset"),
            page("nav-bank-recon", "Bank reconciliation", "Books", "/bank-reconciliation", "BANK_RECONCILIATION_VIEW", "rekonsiliasi bank bank reconciliation rekening koran mutasi"),
            page("nav-evidence-missing", "Missing proof", "Books", "/evidence/missing", "EVIDENCE_VIEW", "kelengkapan bukti evidence bukti dokumen"),
            page("nav-contracts", "Contracts", "Books", "/contracts", "EVIDENCE_VIEW", "register kontrak contract kontrak perjanjian"),
            page("nav-bank-statements", "Bank statement archive", "Books", "/evidence/bank-statements", "EVIDENCE_VIEW", "arsip rekening koran bank statement mutasi"),
            page("nav-recurring", "Repeating entries", "Books", "/recurring", "RECURRING_VIEW", "transaksi berulang recurring otomatis jadwal"),
            page("nav-laporan", "All reports", "Reports", "/reports", "REPORT_VIEW", "laporan keuangan report neraca laba rugi arus kas trial balance"),
            page("nav-tax-export", "Tax export", "Reports", "/reports/tax-export", "TAX_EXPORT", "export pajak pajak tax export coretax"),
            page("nav-tax-detail-bulk", "Bulk tax details", "Reports", "/transactions/tax-details/bulk", "TAX_EXPORT", "input detail pajak pajak tax detail faktur"),
            page("nav-spt-checklist", "SPT checklist", "Reports", "/reports/spt-checklist", "TAX_REPORT_VIEW", "pajak tax spt tahunan badan"),
            page("nav-aging-receivables", "Customers who pay late", "Reports", "/reports/aging/receivables", "REPORT_VIEW", "umur piutang piutang receivable aging tagihan klien"),
            page("nav-aging-payables", "Bills you pay late", "Reports", "/reports/aging/payables", "REPORT_VIEW", "umur hutang hutang utang payable aging vendor"),
            page("nav-shareholder-statement", "Shareholder statement", "Reports", "/statements/shareholder", "REPORT_VIEW", "rekening koran pemegang saham pemegang saham shareholder statement"),
            page("nav-analysis-reports", "Analysis reports", "Reports", "/analysis-reports", "ANALYSIS_REPORT_VIEW", "analisis ai analisis analysis ai insight"),
            page("nav-alerts", "Alerts", "Reports", "/alerts", "ALERT_VIEW", "peringatan alert notifikasi warning"),
            page("nav-audit-pack", "Audit pack", "Reports", "/evidence/audit-pack", "REPORT_EXPORT", "paket audit audit zip bukti"),
            page("nav-proyek", "Projects", "Projects", "/projects", "PROJECT_VIEW", "daftar proyek project proyek"),
            page("nav-klien", "Customers", "Projects", "/clients", "CLIENT_VIEW", "klien client pelanggan customer"),
            page("nav-quotations", "Quotes", "Projects", "/quotations", "INVOICE_VIEW", "penawaran quotation surat penawaran harga"),
            page("nav-invoices", "Invoices", "Projects", "/invoices", "INVOICE_VIEW", "faktur invoice tagihan penjualan piutang"),
            page("nav-vendors", "Vendors", "Purchases", "/vendors", "VENDOR_VIEW", "vendor pemasok supplier"),
            page("nav-bills", "Bills", "Purchases", "/bills", "BILL_VIEW", "tagihan bill hutang utang pembelian"),
            page("nav-withholding", "Withholding", "Purchases", "/withholding", "TAX_REPORT_VIEW", "pemotongan pph pajak withholding pph 21 23 26 bupot"),
            page("nav-sales-tax-chain", "Sales tax chain", "Purchases", "/sales-tax-chain", "TAX_REPORT_VIEW", "rantai pajak penjualan pajak ppn faktur pajak bupot penjualan"),
            page("nav-self-test", "Tax self-test", "Purchases", "/reports/self-test", "TAX_REPORT_VIEW", "uji mandiri pajak pajak self test"),
            page("nav-tax-check", "Monthly tax check", "Purchases", "/reports/tax-check", "TAX_REPORT_VIEW", "pemeriksaan pajak bulanan pajak bulanan check"),
            page("nav-tax-audit", "Tax audit workspace", "Purchases", "/tax-audit", "TAX_AUDIT_VIEW", "ruang pemeriksaan pajak pajak audit pemeriksaan"),
            page("nav-document-archive", "Tax document archive", "Purchases", "/tax-audit/archive", "TAX_AUDIT_VIEW", "arsip dokumen pajak pajak arsip dokumen"),
            page("nav-decisions", "Decisions", "Purchases", "/decisions", "DECISION_VIEW", "permintaan keputusan decision keputusan konsultan"),
            page("nav-products", "Products", "Stock", "/products", "PRODUCT_VIEW", "produk product barang item"),
            page("nav-inventory", "Stock movements", "Stock", "/inventory/transactions", "INVENTORY_VIEW", "transaksi stok stok stock inventory persediaan"),
            page("nav-stock", "Stock card", "Stock", "/inventory/stock", "INVENTORY_VIEW", "stok barang stok stock saldo persediaan"),
            page("nav-inventory-reports", "Stock reports", "Stock", "/inventory/reports", "INVENTORY_VIEW", "laporan persediaan stok stock inventory laporan"),
            page("nav-bom", "Recipes (BOM)", "Stock", "/inventory/bom", "INVENTORY_VIEW", "bill of materials bom resep komponen produksi"),
            page("nav-production", "Production orders", "Stock", "/inventory/production", "INVENTORY_VIEW", "produksi production manufaktur"),
            page("nav-employees", "People", "Pay", "/employees", "EMPLOYEE_VIEW", "karyawan pegawai employee staff sdm"),
            page("nav-payroll", "Payroll", "Pay", "/payroll", "PAYROLL_VIEW", "penggajian gaji payroll salary upah slip thr"),
            page("nav-payroll-reconciliation", "Payroll reconciliation", "Pay", "/payroll/reconciliation", "PAYROLL_VIEW", "rekonsiliasi gaji gaji payroll rekonsiliasi jurnal"),
            page("nav-coa", "Accounts", "Setup", "/accounts", "ACCOUNT_VIEW", "bagan akun akun coa chart of accounts"),
            page("nav-templates", "Entry templates", "Setup", "/templates", "TEMPLATE_VIEW", "template jurnal cetakan"),
            page("nav-tags", "Tag types", "Setup", "/tags/types", "TAG_VIEW", "label transaksi tag label"),
            page("nav-fiscal-periods", "Close checks", "Setup", "/fiscal-periods", "FISCAL_PERIOD_VIEW", "periode fiskal tutup buku closing periode fiscal"),
            page("nav-evidence-requirements", "Proof rules", "Setup", "/evidence/requirements", "EVIDENCE_VIEW", "aturan bukti evidence bukti aturan"),
            page("nav-settings", "Company", "Settings", "/settings", "SETTINGS_VIEW", "pengaturan settings company perusahaan"),
            page("nav-tax-profile", "Tax profile", "Settings", "/tax-profile", "SETTINGS_VIEW", "profil pajak pajak npwp pkp"),
            page("nav-users", "Users", "Settings", "/users", "USER_VIEW", "pengguna user akun login"),
            page("nav-roles", "Roles", "Settings", "/roles", "ROLE_VIEW", "peran role hak akses permission"),
            page("nav-security-settings", "Security", "Settings", "/settings/security", "SECURITY_SETTINGS_VIEW", "keamanan security password"),
            page("nav-mfa", "Two-step login", "Settings", "/settings/mfa", null, "verifikasi dua langkah mfa 2fa otp keamanan"),
            page("nav-devices", "Devices", "Settings", "/settings/devices", "SETTINGS_VIEW", "perangkat api api device token"),
            page("nav-api-clients", "API clients", "Settings", "/settings/api-clients", "SETTINGS_EDIT", "api klien api client oauth"),
            page("nav-data-import", "Import data", "Settings", "/settings/import", "SETTINGS_VIEW", "import data import impor data"),
            page("nav-data-subjects", "Data subjects", "Settings", "/settings/data-subjects", "DATA_SUBJECT_VIEW", "subjek data data pribadi privasi"),
            page("nav-audit-log", "Audit log", "Settings", "/audit-log", "AUDIT_LOG_VIEW", "log audit audit log riwayat"),
            page("nav-account-password", "Password", "Settings", "/account/password", null, "ubah password kata sandi password"),
            // quick actions: authority = the *_CREATE authority of the form's controller
            action("act-transaction", "New entry", "/transactions/new", "TRANSACTION_CREATE", "transaksi baru tambah buat catat transaction"),
            action("act-journal-entry", "New manual journal", "/transactions/journal-entry/new", "TRANSACTION_CREATE", "jurnal umum baru tambah buat journal entry"),
            action("act-quotation", "New quote", "/quotations/new", "INVOICE_CREATE", "penawaran baru tambah buat penawaran quotation harga"),
            action("act-invoice", "New invoice", "/invoices/new", "INVOICE_CREATE", "faktur baru tambah buat invoice tagihan penjualan"),
            action("act-bill", "New bill", "/bills/new", "BILL_CREATE", "tagihan baru tambah buat bill hutang pembelian"),
            action("act-client", "New customer", "/clients/new", "CLIENT_CREATE", "klien baru tambah buat client pelanggan"),
            action("act-vendor", "New vendor", "/vendors/new", "VENDOR_CREATE", "vendor baru tambah buat pemasok supplier"),
            action("act-product", "New product", "/products/new", "PRODUCT_CREATE", "produk baru tambah buat product barang"),
            action("act-employee", "New person", "/employees/new", "EMPLOYEE_CREATE", "karyawan baru tambah buat pegawai employee"),
            action("act-payroll", "New payroll", "/payroll/new", "PAYROLL_CREATE", "proses penggajian baru tambah buat gaji payroll"),
            action("act-project", "New project", "/projects/new", "PROJECT_CREATE", "proyek baru tambah buat project"),
            action("act-asset", "New equipment", "/assets/new", "ASSET_CREATE", "aset tetap baru tambah buat asset aktiva"),
            action("act-account", "New account", "/accounts/new", "ACCOUNT_CREATE", "akun baru tambah buat account coa"),
            action("act-template", "New entry template", "/templates/new", "TEMPLATE_CREATE", "template jurnal baru tambah buat template"));

    private SearchPageRegistry() {
    }

    private static Entry page(String id, String title, String group, String url, String authority, String keywords) {
        return new Entry("PAGE", id, title, group, url, authority, keywords);
    }

    private static Entry action(String id, String title, String url, String authority, String keywords) {
        return new Entry("ACTION", id, title, "Quick actions", url, authority, keywords);
    }
}
