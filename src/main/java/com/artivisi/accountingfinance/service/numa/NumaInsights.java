package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.entity.TaxDeadlineCompletion;
import com.artivisi.accountingfinance.search.GlobalSearchService;
import com.artivisi.accountingfinance.service.TaxDeadlineService;
import com.artivisi.accountingfinance.service.TaxReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Insights, bank matching list, tax overview and search. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NumaInsights {

    public record Month(String month, BigDecimal income, BigDecimal expense, BigDecimal profit) {}

    public record Top(UUID id, String name, BigDecimal amount, long count) {}

    public record TopProduct(UUID id, String name, BigDecimal quantity, BigDecimal amount) {}

    public record Overview(LocalDate from, LocalDate to, BigDecimal income, BigDecimal expense, BigDecimal profit,
                           List<Month> months, List<Top> topCustomers, List<Top> topExpenseCategories,
                           List<TopProduct> topProducts) {}

    public record Statement(UUID id, LocalDate from, LocalDate to, String filename, LocalDateTime importedAt,
                            long items, long unmatched, UUID reconciliationId, String status) {}

    public record BankMatching(UUID bankAccountId, UUID glAccountId, String bankName, String accountName, long unmatched,
                               List<Statement> statements) {}

    public record Deadline(UUID deadlineId, String name, int year, int month, LocalDate dueDate, boolean completed,
                           boolean overdue, boolean dueSoon, UUID completionId, LocalDate completedDate,
                           String referenceNumber) {}

    public record TaxMonth(String month, BigDecimal bookedPphFinal, BigDecimal invoicePaymentsReceived,
                           BigDecimal ppnOut, BigDecimal ppnIn, BigDecimal ppnNet) {}

    public record Taxes(int year, List<Deadline> deadlines, List<TaxMonth> months) {}

    public record Hit(String type, UUID id, String title, String subtitle, String url) {}

    private final JdbcClient jdbc;
    private final TaxDeadlineService taxDeadlineService;
    private final TaxReportService taxReportService;
    private final GlobalSearchService searchService;

    public Overview overview(LocalDate from, LocalDate to) {
        if (to.isBefore(from) || from.plusYears(10).isBefore(to)) {
            throw new IllegalArgumentException("Choose a period of at most 10 years.");
        }
        record Sums(String month, BigDecimal income, BigDecimal expense) {}
        Map<String, Sums> sums = new LinkedHashMap<>();
        jdbc.sql("WITH " + NumaSql.POSTED + """
                         SELECT to_char(p.d, 'YYYY-MM') AS month,
                                COALESCE(SUM(p.cr - p.dr) FILTER (WHERE a.account_type = 'REVENUE'), 0) AS income,
                                COALESCE(SUM(p.dr - p.cr) FILTER (WHERE a.account_type = 'EXPENSE'), 0) AS expense
                         FROM posted p JOIN chart_of_accounts a ON a.id = p.acc
                         WHERE NOT p.closing AND p.d BETWEEN :from AND :to
                         GROUP BY 1""")
                .param("from", from).param("to", to).query(Sums.class).list().forEach(s -> sums.put(s.month(), s));
        List<Month> months = new ArrayList<>();
        BigDecimal income = BigDecimal.ZERO;
        BigDecimal expense = BigDecimal.ZERO;
        for (YearMonth m = YearMonth.from(from); !m.isAfter(YearMonth.from(to)); m = m.plusMonths(1)) {
            Sums s = sums.getOrDefault(m.toString(), new Sums(m.toString(), BigDecimal.ZERO, BigDecimal.ZERO));
            months.add(new Month(s.month(), s.income(), s.expense(), s.income().subtract(s.expense())));
            income = income.add(s.income());
            expense = expense.add(s.expense());
        }
        List<Top> customers = jdbc.sql("""
                        SELECT c.id, c.name, SUM(i.amount + i.tax_amount) AS amount, COUNT(*) AS count
                        FROM invoices i JOIN clients c ON c.id = i.id_client
                        WHERE i.status NOT IN ('DRAFT', 'CANCELLED') AND i.invoice_date BETWEEN :from AND :to
                        GROUP BY c.id, c.name ORDER BY amount DESC LIMIT 5""")
                .param("from", from).param("to", to).query(Top.class).list();
        List<Top> categories = jdbc.sql("WITH " + NumaSql.POSTED + """
                         SELECT a.id, a.account_name AS name, SUM(p.dr - p.cr) AS amount, COUNT(DISTINCT p.tx) AS count
                         FROM posted p JOIN chart_of_accounts a ON a.id = p.acc
                         WHERE a.account_type = 'EXPENSE' AND NOT p.closing AND p.d BETWEEN :from AND :to
                         GROUP BY a.id, a.account_name HAVING SUM(p.dr - p.cr) > 0 ORDER BY amount DESC LIMIT 5""")
                .param("from", from).param("to", to).query(Top.class).list();
        List<TopProduct> products = jdbc.sql("""
                        SELECT p.id, p.name, SUM(l.quantity) AS quantity, SUM(l.amount) AS amount
                        FROM invoice_lines l JOIN invoices i ON i.id = l.id_invoice JOIN products p ON p.id = l.id_product
                        WHERE i.status NOT IN ('DRAFT', 'CANCELLED') AND i.invoice_date BETWEEN :from AND :to
                        GROUP BY p.id, p.name ORDER BY amount DESC LIMIT 5""")
                .param("from", from).param("to", to).query(TopProduct.class).list();
        return new Overview(from, to, income, expense, income.subtract(expense), months, customers, categories, products);
    }

    public List<BankMatching> bankMatching() {
        record Raw(UUID bankAccountId, UUID glAccountId, String bankName, String accountName, UUID id, LocalDate from, LocalDate to,
                   String filename, LocalDateTime importedAt, long items, long unmatched, UUID reconciliationId,
                   String status) {}
        List<Raw> rows = jdbc.sql("""
                        SELECT b.id AS bank_account_id, b.id_gl_account AS gl_account_id, b.bank_name, b.account_name, s.id,
                               s.statement_period_start AS "from", s.statement_period_end AS "to",
                               s.original_filename AS filename, s.imported_at,
                               (SELECT COUNT(*) FROM bank_statement_items i WHERE i.id_bank_statement = s.id) AS items,
                               (SELECT COUNT(*) FROM bank_statement_items i
                                WHERE i.id_bank_statement = s.id AND i.match_status = 'UNMATCHED') AS unmatched,
                               r.id AS reconciliation_id, r.status
                        FROM company_bank_accounts b
                        LEFT JOIN bank_statements s ON s.id_bank_account = b.id AND s.deleted_at IS NULL
                        LEFT JOIN LATERAL (SELECT id, status FROM bank_reconciliations
                                           WHERE id_bank_statement = s.id AND deleted_at IS NULL
                                           ORDER BY created_at DESC LIMIT 1) r ON TRUE
                        WHERE b.active OR s.id IS NOT NULL
                        ORDER BY b.bank_name, b.id, s.statement_period_end DESC""")
                .query(Raw.class).list();
        Map<UUID, List<Raw>> byAccount = new LinkedHashMap<>();
        rows.forEach(r -> byAccount.computeIfAbsent(r.bankAccountId(), k -> new ArrayList<>()).add(r));
        return byAccount.values().stream().map(group -> {
            List<Statement> statements = group.stream().filter(r -> r.id() != null)
                    .map(r -> new Statement(r.id(), r.from(), r.to(), r.filename(), r.importedAt(), r.items(),
                            r.unmatched(), r.reconciliationId(), r.status()))
                    .toList();
            Raw first = group.getFirst();
            return new BankMatching(first.bankAccountId(), first.glAccountId(), first.bankName(), first.accountName(),
                    statements.stream().mapToLong(Statement::unmatched).sum(), statements);
        }).toList();
    }

    public Taxes taxes(int year) {
        if (year < 2000 || year > 2100) {
            throw new IllegalArgumentException("Choose a year from 2000 to 2100.");
        }
        // Dates for last month's tax period (due now) and this month's (due next).
        YearMonth now = YearMonth.from(NumaSql.today());
        List<Deadline> deadlines = new ArrayList<>();
        for (YearMonth period : List.of(now.minusMonths(1), now)) {
            taxDeadlineService.getDeadlineStatusForPeriod(period.getYear(), period.getMonthValue()).forEach(s -> {
                TaxDeadlineCompletion c = s.completion();
                deadlines.add(new Deadline(s.deadline().getId(), s.deadline().getName(), s.year(), s.month(),
                        s.dueDate(), s.isCompleted(), s.isOverdue(), s.isDueSoon(), c == null ? null : c.getId(),
                        c == null ? null : c.getCompletedDate(), c == null ? null : c.getReferenceNumber()));
            });
        }
        deadlines.sort(java.util.Comparator.comparing(Deadline::dueDate));

        record Amount(int month, BigDecimal amount) {}
        Map<Integer, BigDecimal> booked = new LinkedHashMap<>();
        jdbc.sql("WITH " + NumaSql.POSTED + """
                         SELECT CAST(EXTRACT(MONTH FROM p.d) AS int) AS month, SUM(p.dr - p.cr) AS amount
                         FROM posted p JOIN chart_of_accounts a ON a.id = p.acc
                         WHERE a.account_type = 'EXPENSE' AND a.account_name ILIKE '%PPh Final%'
                           AND NOT p.closing AND EXTRACT(YEAR FROM p.d) = :year
                         GROUP BY 1""")
                .param("year", year).query(Amount.class).list().forEach(a -> booked.put(a.month(), a.amount()));
        Map<Integer, BigDecimal> received = new LinkedHashMap<>();
        jdbc.sql("""
                        SELECT CAST(EXTRACT(MONTH FROM p.payment_date) AS int) AS month, SUM(p.amount) AS amount
                        FROM invoice_payments p WHERE EXTRACT(YEAR FROM p.payment_date) = :year GROUP BY 1""")
                .param("year", year).query(Amount.class).list().forEach(a -> received.put(a.month(), a.amount()));
        List<TaxMonth> months = new ArrayList<>();
        for (int m = 1; m <= 12; m++) {
            YearMonth period = YearMonth.of(year, m);
            TaxReportService.PPNSummaryReport ppn =
                    taxReportService.generatePPNSummary(period.atDay(1), period.atEndOfMonth());
            months.add(new TaxMonth(period.toString(), booked.getOrDefault(m, BigDecimal.ZERO),
                    received.getOrDefault(m, BigDecimal.ZERO), ppn.ppnKeluaran(), ppn.ppnMasukan(), ppn.netPPN()));
        }
        return new Taxes(year, deadlines, months);
    }

    /** Records only: the pages and actions of the old search are in Indonesian and lead to old pages. */
    public List<Hit> search(String q, Set<String> authorities) {
        return searchService.search(q, authorities).groups().stream()
                .filter(g -> !"PAGE".equals(g.type()) && !"ACTION".equals(g.type()))
                .flatMap(g -> g.items().stream())
                .map(i -> new Hit(i.type(), UUID.fromString(i.id()), i.title(), i.subtitle(), url(i.type(), i.url())))
                .toList();
    }

    /** A server page URL only for records that the web app has no screen for. */
    static String url(String type, String url) {
        return Set.of("ASSET", "TEMPLATE").contains(type) ? url : null;
    }
}
