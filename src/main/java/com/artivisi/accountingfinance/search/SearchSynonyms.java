package com.artivisi.accountingfinance.search;

import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/** Indonesian/English synonym dictionary. Symmetric: every pair works in both directions. */
final class SearchSynonyms {

    private static final String[][] GROUPS = {
        {"gaji", "payroll", "penggajian", "salary"},
        {"hutang", "utang", "payable", "bill", "tagihan"},
        {"piutang", "receivable", "invoice"},
        {"faktur", "invoice", "tagihan"},
        {"pajak", "tax", "ppn", "pph"},
        {"stok", "inventory", "persediaan", "stock"},
        {"karyawan", "pegawai", "employee", "staff"},
        {"beban", "expense", "biaya"},
        {"pendapatan", "revenue", "penjualan", "income"},
        {"aset", "asset", "aktiva", "harta"},
        {"penyusutan", "depreciation"},
        {"bank", "rekening", "kas"},
        {"jurnal", "journal", "entry"},
        {"laporan", "report"},
        {"neraca", "balance", "sheet"},
        {"laba", "rugi", "profit", "loss", "pnl"},
        {"pemasok", "vendor", "supplier"},
        {"pelanggan", "klien", "client", "customer"},
        {"transaksi", "transaction"},
        {"proyek", "project"},
        {"pengguna", "user"},
        {"pengaturan", "settings", "setting"},
        {"produk", "product", "barang"},
        {"akun", "account", "coa"},
        {"template", "cetakan"},
        {"produksi", "production"},
        {"kontrak", "contract"},
        {"bukti", "evidence"},
        {"utang", "hutang"},
        {"upah", "gaji", "wage"},
        {"thr", "bonus"},
        {"cicilan", "amortisasi", "amortization"},
    };

    private static final Map<String, Set<String>> MAP = new HashMap<>();

    static {
        for (String[] group : GROUPS) {
            for (String a : group) {
                for (String b : group) {
                    if (!a.equals(b)) {
                        MAP.computeIfAbsent(a, k -> new LinkedHashSet<>()).add(b);
                    }
                }
            }
        }
    }

    private SearchSynonyms() {
    }

    /** Synonyms of a normalized token (empty when none). */
    static Set<String> of(String token) {
        return MAP.getOrDefault(token, Set.of());
    }
}
