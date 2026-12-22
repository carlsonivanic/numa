package com.artivisi.accountingfinance.search;

import java.math.BigDecimal;
import java.sql.Date;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.artivisi.accountingfinance.search.SearchResponse.Group;
import com.artivisi.accountingfinance.search.SearchResponse.Item;
import com.artivisi.accountingfinance.search.SearchScorer.Candidate;
import com.artivisi.accountingfinance.search.SearchScorer.Scored;

import lombok.RequiredArgsConstructor;

/**
 * Cmd+K search: static pages/actions plus one trigram query per entity type, re-ranked by
 * {@link SearchScorer}. Every type is only queried when the caller holds its VIEW authority.
 */
@Service
@RequiredArgsConstructor
public class GlobalSearchService {

    private static final int DB_LIMIT = 20;
    private static final int GROUP_LIMIT = 5;
    private static final int STATIC_GROUP_LIMIT = 6;
    private static final int TOTAL_LIMIT = 30;
    private static final int EMPTY_QUERY_ACTIONS = 5;

    private static final Map<String, String> LABELS = Map.ofEntries(
            Map.entry("PAGE", "Pages"), Map.entry("ACTION", "Quick actions"), Map.entry("ACCOUNT", "Accounts"),
            Map.entry("TRANSACTION", "Entries"), Map.entry("INVOICE", "Invoices"), Map.entry("BILL", "Bills"),
            Map.entry("CLIENT", "Customers"), Map.entry("VENDOR", "Vendors"), Map.entry("PRODUCT", "Products"),
            Map.entry("EMPLOYEE", "People"), Map.entry("ASSET", "Equipment"), Map.entry("PROJECT", "Projects"),
            Map.entry("TEMPLATE", "Entry templates"));

    /** What people call a record of this type, so "invoice budi" and "transaksi tokopedia" match on both words. */
    private static final Map<String, String> TYPE_WORDS = Map.ofEntries(
            Map.entry("ACCOUNT", "akun account"), Map.entry("TRANSACTION", "transaksi transaction pembayaran payment"),
            Map.entry("INVOICE", "invoice faktur tagihan"), Map.entry("BILL", "bill tagihan"),
            Map.entry("CLIENT", "pelanggan klien customer client"), Map.entry("VENDOR", "vendor pemasok supplier"),
            Map.entry("PRODUCT", "produk product barang"), Map.entry("EMPLOYEE", "karyawan pegawai employee"),
            Map.entry("ASSET", "aset asset equipment"), Map.entry("PROJECT", "proyek project"),
            Map.entry("TEMPLATE", "template jurnal"));

    /** One row of a provider query. */
    private record Row(String id, String code, String name, String sec, BigDecimal amount, LocalDate date,
                       String status, double sim) {
    }

    /**
     * An entity type: SQL fragments (constants, never user input) and how to render a row.
     * {@code code}/{@code name}/{@code sec} are SQL expressions; code and name are primary text, sec secondary.
     */
    private record Provider(String type, String authority, String from, String id, String code, String name,
                            String sec, String amount, String date, String status, String where,
                            Function<Row, String> title, Function<Row, String> subtitle, Function<Row, String> url) {

        List<String> matchColumns() {
            List<String> cols = new ArrayList<>();
            for (String c : new String[] {code, name, sec}) {
                if (c != null) {
                    cols.add(c);
                }
            }
            return cols;
        }
    }

    private static final List<Provider> PROVIDERS = List.of(
            new Provider("ACCOUNT", "ACCOUNT_VIEW", "chart_of_accounts a", "a.id", "a.account_code", "a.account_name", null,
                    null, null, null, null,
                    r -> r.code() + " " + r.name(), r -> "Akun", r -> "/accounts"),
            new Provider("TRANSACTION", "TRANSACTION_VIEW", "transactions t", "t.id", "t.transaction_number", "t.description",
                    "t.reference_number", "t.amount", "t.transaction_date", "t.status", null,
                    r -> r.name(), r -> join(r.code(), r.date() == null ? null : r.date().toString(), rupiah(r.amount())),
                    r -> "/transactions/" + r.id()),
            new Provider("INVOICE", "INVOICE_VIEW", "invoices i JOIN clients ic ON ic.id = i.id_client", "i.id",
                    "i.invoice_number", null, "ic.name", "i.amount", "i.invoice_date", "i.status", null,
                    r -> r.code(), r -> join(r.sec(), rupiah(r.amount()), r.status()), r -> "/invoices/" + r.code()),
            new Provider("BILL", "BILL_VIEW", "bills b JOIN vendors bv ON bv.id = b.id_vendor", "b.id", "b.bill_number",
                    "b.vendor_invoice_number", "bv.name", "b.amount", "b.bill_date", "b.status", null,
                    r -> r.code(), r -> join(r.sec(), rupiah(r.amount()), r.status()), r -> "/bills/" + r.code()),
            new Provider("CLIENT", "CLIENT_VIEW", "clients c", "c.id", "c.code", "c.name", null, null, null, null, null,
                    r -> r.name(), r -> r.code(), r -> "/clients/" + r.code()),
            new Provider("VENDOR", "VENDOR_VIEW", "vendors v", "v.id", "v.code", "v.name", null, null, null, null, null,
                    r -> r.name(), r -> r.code(), r -> "/vendors/" + r.code()),
            new Provider("PRODUCT", "PRODUCT_VIEW", "products p", "p.id", "p.code", "p.name", null, null, null, null, null,
                    r -> r.name(), r -> r.code(), r -> "/products/" + r.id()),
            // employees: only plain columns (employee_id, name, job_title); npwp/nik/bank/bpjs are encrypted and never read
            new Provider("EMPLOYEE", "EMPLOYEE_VIEW", "employees e", "e.id", "e.employee_id", "e.name", null, null, null,
                    null, null, r -> r.name(), r -> r.code(), r -> "/employees/" + r.code()),
            new Provider("ASSET", "ASSET_VIEW", "fixed_assets fa", "fa.id", "fa.asset_code", "fa.name", null, null, null,
                    null, null, r -> r.name(), r -> r.code(), r -> "/assets/" + r.id()),
            new Provider("PROJECT", "PROJECT_VIEW", "projects pj", "pj.id", "pj.code", "pj.name", null, null, null, null,
                    null, r -> r.name(), r -> r.code(), r -> "/projects/" + r.code()),
            new Provider("TEMPLATE", "TEMPLATE_VIEW", "journal_templates jt", "jt.id", null, "jt.template_name",
                    "CAST(jt.category AS text)", null, null, null, "jt.is_current_version",
                    r -> r.name(), r -> r.sec(), r -> "/templates/" + r.id()));

    private final NamedParameterJdbcTemplate jdbc;

    /** A scored item plus the date used for tie-breaking (newer first). */
    private record Hit(Item item, LocalDate date) {
    }

    @Transactional(readOnly = true)
    public SearchResponse search(String rawQuery, Set<String> authorities) {
        long start = System.nanoTime();
        SearchQuery q = SearchQuery.parse(rawQuery);
        List<Hit> all = new ArrayList<>();
        if (q.normalized().isEmpty()) {
            all.addAll(emptyQueryActions(authorities));
        } else if (!q.isEmpty()) {
            all.addAll(staticMatches(q, authorities));
            // transaction-local: lowers the <% (word_similarity) threshold so typos still reach the re-ranker
            jdbc.getJdbcTemplate().queryForObject("SELECT set_config('pg_trgm.word_similarity_threshold', '0.3', true)",
                    String.class);
            for (Provider p : PROVIDERS) {
                if (authorities.contains(p.authority())) {
                    all.addAll(query(p, q, authorities));
                }
            }
        }
        long tookMs = (System.nanoTime() - start) / 1_000_000;
        return new SearchResponse(q.normalized(), group(all, !q.normalized().isEmpty()), tookMs);
    }

    private static List<Group> group(List<Hit> hits, boolean rank) {
        Comparator<Hit> order = Comparator.<Hit>comparingDouble(h -> h.item().score()).reversed()
                .thenComparing(Hit::date, Comparator.nullsFirst(Comparator.reverseOrder()))
                .thenComparingInt(h -> h.item().title().length());
        Map<String, List<Hit>> byType = new LinkedHashMap<>();
        (rank ? hits.stream().sorted(order) : hits.stream()).forEach(h -> byType.computeIfAbsent(h.item().type(), k -> new ArrayList<>()).add(h));
        List<Group> groups = new ArrayList<>();
        int total = 0;
        // groups come out ordered by their best item because hits are globally sorted first
        for (Map.Entry<String, List<Hit>> e : byType.entrySet()) {
            boolean isStatic = "PAGE".equals(e.getKey()) || "ACTION".equals(e.getKey());
            int cap = Math.min(isStatic ? STATIC_GROUP_LIMIT : GROUP_LIMIT, TOTAL_LIMIT - total);
            List<Item> items = e.getValue().stream().limit(cap).map(Hit::item).toList();
            if (!items.isEmpty()) {
                groups.add(new Group(e.getKey(), LABELS.get(e.getKey()), items));
                total += items.size();
            }
        }
        return groups;
    }

    private static List<Hit> emptyQueryActions(Set<String> authorities) {
        return SearchPageRegistry.ENTRIES.stream()
                .filter(e -> "ACTION".equals(e.type()) && allowed(e, authorities))
                .limit(EMPTY_QUERY_ACTIONS)
                .map(e -> new Hit(new Item(e.type(), e.id(), e.title(), e.group(), e.url(), 1.0, List.of()), null))
                .toList();
    }

    private static List<Hit> staticMatches(SearchQuery q, Set<String> authorities) {
        List<Hit> out = new ArrayList<>();
        LocalDate today = LocalDate.now();
        for (SearchPageRegistry.Entry e : SearchPageRegistry.ENTRIES) {
            if (!allowed(e, authorities)) {
                continue;
            }
            // keywords weigh like the title: "gaji" must find Penggajian
            Candidate c = new Candidate(e.type(), List.of(e.title(), e.keywords()), List.of(), List.of(e.group()), 0,
                    null, null, null);
            Scored s = SearchScorer.score(q, c, today);
            if (s != null) {
                out.add(new Hit(new Item(e.type(), e.id(), e.title(), e.group(), e.url(), s.score(), s.matched()), null));
            }
        }
        return out;
    }

    private static boolean allowed(SearchPageRegistry.Entry e, Set<String> authorities) {
        return e.authority() == null || authorities.contains(e.authority());
    }

    private List<Hit> query(Provider p, SearchQuery q, Set<String> authorities) {
        MapSqlParameterSource params = new MapSqlParameterSource("qn", q.normalized());
        List<String> cols = p.matchColumns();
        List<String> conditions = new ArrayList<>();
        List<String> terms = q.terms();
        for (int i = 0; i < terms.size(); i++) {
            params.addValue("t" + i, "%" + escapeLike(terms.get(i)) + "%");
            params.addValue("w" + i, terms.get(i));
            for (String col : cols) {
                conditions.add("CAST(" + col + " AS text) ILIKE :t" + i + " ESCAPE '\\'");
                if (terms.get(i).length() >= 4) {
                    conditions.add("CAST(:w" + i + " AS text) <% CAST(" + col + " AS text)");
                }
            }
        }
        if (q.amount() != null && p.amount() != null) {
            params.addValue("lo", q.amount().multiply(new BigDecimal("0.99")));
            params.addValue("hi", q.amount().multiply(new BigDecimal("1.01")));
            conditions.add(p.amount() + " BETWEEN :lo AND :hi");
        }
        StringBuilder sim = new StringBuilder("GREATEST(0");
        for (String col : new String[] {p.code(), p.name()}) {
            if (col != null) {
                sim.append(", word_similarity(CAST(:qn AS text), CAST(").append(col).append(" AS text))");
            }
        }
        sim.append(')');
        String sql = "SELECT CAST(" + p.id() + " AS text) AS id, "
                + select(p.code()) + " AS code, " + select(p.name()) + " AS name, " + select(p.sec()) + " AS sec, "
                + (p.amount() == null ? "CAST(NULL AS numeric)" : p.amount()) + " AS amount, "
                + (p.date() == null ? "CAST(NULL AS date)" : p.date()) + " AS dt, "
                + select(p.status()) + " AS status, " + sim + " AS sim"
                + " FROM " + p.from()
                + " WHERE (" + String.join(" OR ", conditions) + ")"
                + (p.where() == null ? "" : " AND " + p.where())
                + " ORDER BY sim DESC LIMIT " + DB_LIMIT;

        List<Row> rows = jdbc.query(sql, params, (rs, n) -> {
            Date d = rs.getDate("dt");
            return new Row(rs.getString("id"), rs.getString("code"), rs.getString("name"), rs.getString("sec"),
                    rs.getBigDecimal("amount"), d == null ? null : d.toLocalDate(), rs.getString("status"),
                    rs.getDouble("sim"));
        });
        LocalDate today = LocalDate.now();
        List<Hit> out = new ArrayList<>();
        for (Row r : rows) {
            List<String> primary = new ArrayList<>();
            List<String> codes = new ArrayList<>();
            if (r.code() != null) {
                primary.add(r.code());
                codes.add(r.code());
            }
            if (r.name() != null) {
                primary.add(r.name());
            }
            Candidate c = new Candidate(p.type(), primary, codes,
                    r.sec() == null ? List.of(TYPE_WORDS.get(p.type())) : List.of(r.sec(), TYPE_WORDS.get(p.type())),
                    r.sim(), r.amount(), r.date(), r.status());
            Scored s = SearchScorer.score(q, c, today);
            if (s != null) {
                // accounts have no detail page: the ledger of the account when the caller may read it
                String url = "ACCOUNT".equals(p.type()) && authorities.contains("JOURNAL_VIEW")
                        ? "/journals?accountId=" + r.id() : p.url().apply(r);
                out.add(new Hit(new Item(p.type(), r.id(), p.title().apply(r), p.subtitle().apply(r), url, s.score(),
                        s.matched()), r.date()));
            }
        }
        return out;
    }

    private static String select(String expr) {
        return expr == null ? "CAST(NULL AS text)" : "CAST(" + expr + " AS text)";
    }

    /** Escapes LIKE wildcards (\\, %, _) so user input is matched literally. */
    static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static String join(String... parts) {
        List<String> kept = new ArrayList<>();
        for (String s : parts) {
            if (s != null && !s.isBlank()) {
                kept.add(s);
            }
        }
        return String.join(" \u00b7 ", kept);
    }

    private static String rupiah(BigDecimal amount) {
        if (amount == null) {
            return null;
        }
        return "Rp " + NumberFormat.getIntegerInstance(Locale.forLanguageTag("id-ID")).format(amount);
    }
}
