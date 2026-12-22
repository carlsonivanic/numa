package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.security.Permission;
import com.artivisi.accountingfinance.service.TaxDeadlineService;
import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

/** The Home page. Money in and out = movement of cash accounts, transfers between them excluded. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NumaHome {

    public record CashAccount(UUID id, String code, String name, BigDecimal balance) {}

    public record Point(LocalDate date, BigDecimal balance) {}

    public record Cash(BigDecimal total, BigDecimal change30d, List<CashAccount> accounts, List<Point> series) {}

    public record Month(String month, BigDecimal moneyIn, BigDecimal moneyOut, BigDecimal income, BigDecimal expense,
                        BigDecimal profit) {}

    /** {@code total} comes from the open documents, {@code ledgerBalance} from the account in the books. */
    public record Due(BigDecimal total, long count, BigDecimal overdue, long overdueCount, BigDecimal ledgerBalance) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Task(String type, long count, BigDecimal amount, String label, LocalDate dueDate) {}

    public record Home(LocalDate asOf, Cash cash, List<Month> months, Due receivable, Due payable, List<Task> tasks,
                       List<NumaTransactions.Row> recent) {}

    private final JdbcClient jdbc;
    private final NumaDocuments documents;
    private final NumaTransactions transactions;
    private final TaxDeadlineService taxDeadlineService;

    public Home home() {
        LocalDate today = NumaSql.today();
        NumaDocuments.OpenItems receivable = documents.openItems(true, today);
        NumaDocuments.OpenItems payable = documents.openItems(false, today);
        return new Home(today, cash(today), months(today), due(receivable), due(payable),
                tasks(today, receivable, payable),
                NumaAccess.can(Permission.TRANSACTION_VIEW) ? transactions.recent(8) : List.of());
    }

    private Cash cash(LocalDate today) {
        List<CashAccount> accounts = jdbc.sql("WITH " + NumaSql.POSTED + """
                         SELECT a.id, a.account_code AS code, a.account_name AS name, COALESCE(SUM(p.dr - p.cr), 0) AS balance
                         FROM chart_of_accounts a LEFT JOIN posted p ON p.acc = a.id AND p.d <= :today
                         WHERE a.is_cash_bank AND NOT a.is_header AND a.deleted_at IS NULL
                         GROUP BY a.id, a.account_code, a.account_name, a.active
                         HAVING a.active OR COALESCE(SUM(p.dr - p.cr), 0) <> 0
                         ORDER BY a.account_code""")
                .param("today", today).query(CashAccount.class).list();

        record Day(LocalDate d, BigDecimal net) {}
        TreeMap<LocalDate, BigDecimal> net = new TreeMap<>();
        jdbc.sql("WITH " + NumaSql.POSTED + """
                         SELECT p.d, SUM(p.dr - p.cr) AS net FROM posted p JOIN chart_of_accounts a ON a.id = p.acc
                         WHERE a.is_cash_bank AND NOT a.is_header AND a.deleted_at IS NULL AND p.d <= :today
                         GROUP BY p.d""")
                .param("today", today).query(Day.class).list().forEach(day -> net.put(day.d(), day.net()));

        LocalDate start = today.minusMonths(12).plusDays(1);
        BigDecimal balance = net.headMap(start).values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        List<Point> series = new ArrayList<>();
        for (LocalDate day = start; !day.isAfter(today); day = day.plusDays(1)) {
            balance = balance.add(net.getOrDefault(day, BigDecimal.ZERO));
            series.add(new Point(day, balance));
        }
        BigDecimal change = net.tailMap(today.minusDays(30), false).values().stream()
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Cash(balance, change, accounts, series);
    }

    private List<Month> months(LocalDate today) {
        YearMonth end = YearMonth.from(today);
        LocalDate start = end.minusMonths(11).atDay(1);
        record Sums(String month, BigDecimal first, BigDecimal second) {}
        // Signed sums over all accounts, closing entries excluded (L1).
        Map<String, Sums> profit = new LinkedHashMap<>();
        jdbc.sql("WITH " + NumaSql.POSTED + """
                         SELECT to_char(p.d, 'YYYY-MM') AS month,
                                COALESCE(SUM(p.cr - p.dr) FILTER (WHERE a.account_type = 'REVENUE'), 0) AS first,
                                COALESCE(SUM(p.dr - p.cr) FILTER (WHERE a.account_type = 'EXPENSE'), 0) AS second
                         FROM posted p JOIN chart_of_accounts a ON a.id = p.acc
                         WHERE NOT p.closing AND p.d BETWEEN :start AND :end
                         GROUP BY 1""")
                .param("start", start).param("end", end.atEndOfMonth()).query(Sums.class).list()
                .forEach(s -> profit.put(s.month(), s));
        Map<String, Sums> money = new LinkedHashMap<>();
        jdbc.sql("WITH " + NumaSql.POSTED + """
                        , moved AS (
                            SELECT p.tx, p.d, SUM(p.dr - p.cr) AS net FROM posted p
                            JOIN chart_of_accounts a ON a.id = p.acc AND a.is_cash_bank
                            WHERE p.d BETWEEN :start AND :end GROUP BY p.tx, p.d
                        )
                        SELECT to_char(d, 'YYYY-MM') AS month,
                               COALESCE(SUM(net) FILTER (WHERE net > 0), 0) AS first,
                               COALESCE(-SUM(net) FILTER (WHERE net < 0), 0) AS second
                        FROM moved GROUP BY 1""")
                .param("start", start).param("end", end.atEndOfMonth()).query(Sums.class).list()
                .forEach(s -> money.put(s.month(), s));

        List<Month> months = new ArrayList<>();
        for (int i = 11; i >= 0; i--) {
            String month = end.minusMonths(i).toString();
            Sums none = new Sums(month, BigDecimal.ZERO, BigDecimal.ZERO);
            Sums p = profit.getOrDefault(month, none);
            Sums m = money.getOrDefault(month, none);
            months.add(new Month(month, m.first(), m.second(), p.first(), p.second(), p.first().subtract(p.second())));
        }
        return months;
    }

    private static Due due(NumaDocuments.OpenItems items) {
        List<NumaDocuments.OpenDocument> open = items.parties().stream().flatMap(p -> p.documents().stream()).toList();
        List<NumaDocuments.OpenDocument> late = open.stream().filter(d -> d.daysOverdue() > 0).toList();
        return new Due(items.total(), open.size(), total(late), late.size(), items.ledgerBalance());
    }

    private static BigDecimal total(List<NumaDocuments.OpenDocument> documents) {
        return documents.stream().map(NumaDocuments.OpenDocument::balance).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private List<Task> tasks(LocalDate today, NumaDocuments.OpenItems receivable, NumaDocuments.OpenItems payable) {
        List<Task> tasks = new ArrayList<>();
        Due owed = due(receivable);
        add(tasks, "OVERDUE_INVOICES", owed.overdueCount(), owed.overdue(), "Overdue invoices", null);

        List<NumaDocuments.OpenDocument> bills = payable.parties().stream().flatMap(p -> p.documents().stream())
                .filter(d -> !d.due().isAfter(today.plusDays(7))).toList();
        add(tasks, "BILLS_DUE", bills.size(), total(bills), "Bills to pay",
                bills.stream().map(NumaDocuments.OpenDocument::due).min(LocalDate::compareTo).orElse(null));

        add(tasks, "DRAFTS", count("SELECT COUNT(*) FROM transactions WHERE status = 'DRAFT' AND deleted_at IS NULL"),
                null, "Entries not saved to books", null);
        add(tasks, "BANK_MATCHING", count("""
                SELECT COUNT(*) FROM bank_statement_items i JOIN bank_statements s ON s.id = i.id_bank_statement
                WHERE i.match_status = 'UNMATCHED' AND s.deleted_at IS NULL"""), null, "Bank lines to match", null);

        // Last month's tax dates that are late or due within two weeks.
        var deadlines = taxDeadlineService.getUpcomingDeadlines().stream()
                .map(s -> Map.entry(s.deadline().getName(), s.dueDate()))
                .filter(e -> !e.getValue().isAfter(today.plusDays(14)))
                .sorted(Map.Entry.comparingByValue())
                .toList();
        if (!deadlines.isEmpty()) {
            add(tasks, "TAX_DEADLINE", deadlines.size(), null, deadlines.getFirst().getKey(),
                    deadlines.getFirst().getValue());
        }

        add(tasks, "SCHEDULE_ENTRIES", count("""
                SELECT (SELECT COUNT(*) FROM amortization_entries WHERE status = 'PENDING' AND period_end <= CURRENT_DATE)
                     + (SELECT COUNT(*) FROM depreciation_entries WHERE status = 'PENDING' AND period_end <= CURRENT_DATE)"""),
                null, "Scheduled entries that wait", null);
        add(tasks, "ALERTS",
                count("SELECT COUNT(*) FROM alert_events WHERE acknowledged_at IS NULL AND resolved_at IS NULL"),
                null, "Alerts", null);
        return tasks;
    }

    private long count(String sql) {
        return jdbc.sql(sql).query(Long.class).single();
    }

    private static void add(List<Task> tasks, String type, long count, BigDecimal amount, String label, LocalDate due) {
        if (count > 0) {
            tasks.add(new Task(type, count, amount, label, due));
        }
    }
}
