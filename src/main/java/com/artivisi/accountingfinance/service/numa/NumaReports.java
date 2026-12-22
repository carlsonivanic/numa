package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.service.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

/**
 * Reports with a comparison column. Signed sums over all accounts, so contra accounts are negative and the
 * balance sheet always balances. Profit and loss leaves closing entries out.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NumaReports {

    public enum Compare { NONE, PREVIOUS, LAST_YEAR }

    public record Period(LocalDate from, LocalDate to) {}

    public record ComparePeriod(Compare mode, LocalDate from, LocalDate to) {}

    public record Row(UUID accountId, String code, String name, int level, boolean isTotal, BigDecimal amount,
                      BigDecimal compareAmount, BigDecimal debit, BigDecimal credit) {}

    public record Section(String key, String label, List<Row> rows, BigDecimal total, BigDecimal compareTotal) {}

    public record Total(String key, String label, BigDecimal amount, BigDecimal compareAmount) {}

    public record Exports(String pdf, String excel) {}

    public record Report(String type, LocalDate from, LocalDate to, ComparePeriod compare, List<Section> sections,
                         List<Total> totals, Boolean balanced, Exports exports) {}

    /** dr minus cr of one account for the report period and the comparison period. */
    record Account(UUID id, UUID parentId, String code, String name, String type, boolean header,
                   BigDecimal net, BigDecimal compareNet) {}

    private static final LocalDate BEGINNING = LocalDate.of(1900, 1, 1);

    private final JdbcClient jdbc;
    private final ReportService reportService;

    public Report profitLoss(LocalDate from, LocalDate to, Compare mode) {
        check(from, to);
        Period other = comparePeriod(from, to, mode);
        List<Account> accounts = accounts(from, to, other, true);
        Section income = section("income", "Income", accounts, "REVENUE", other != null);
        Section expense = section("expense", "Expenses", accounts, "EXPENSE", other != null);
        List<Total> totals = List.of(
                total("income", "Total income", income.total(), income.compareTotal()),
                total("expense", "Total expenses", expense.total(), expense.compareTotal()),
                total("profit", "Profit", income.total().subtract(expense.total()),
                        subtract(income.compareTotal(), expense.compareTotal())));
        String query = "?startDate=" + from + "&endDate=" + to + "&excludeClosing=true";
        return new Report("profit-loss", from, to, compare(mode, other), List.of(income, expense), totals, null,
                exports("income-statement", query));
    }

    public Report balanceSheet(LocalDate asOf, Compare mode) {
        Period other = mode == Compare.NONE ? null : new Period(BEGINNING, compareDate(asOf, mode));
        List<Account> accounts = accounts(BEGINNING, asOf, other, false);
        boolean comparing = other != null;
        Section assets = section("assets", "What you own", accounts, "ASSET", comparing);
        Section liabilities = section("liabilities", "What you owe", accounts, "LIABILITY", comparing);
        Section equity = section("equity", "Equity", accounts, "EQUITY", comparing);

        // Profit that no closing entry moved into an equity account yet.
        LocalDate yearStart = asOf.withDayOfYear(1);
        BigDecimal earlier = earnings(BEGINNING, yearStart.minusDays(1));
        BigDecimal current = earnings(yearStart, asOf);
        BigDecimal earlierCompare = comparing ? earnings(BEGINNING, other.to().withDayOfYear(1).minusDays(1)) : null;
        BigDecimal currentCompare = comparing ? earnings(other.to().withDayOfYear(1), other.to()) : null;
        List<Row> rows = new ArrayList<>(equity.rows());
        addEarnings(rows, "Profit of earlier years", earlier, earlierCompare);
        addEarnings(rows, "Profit of this year", current, currentCompare);
        equity = new Section("equity", "Equity", rows, equity.total().add(earlier).add(current),
                comparing ? equity.compareTotal().add(earlierCompare).add(currentCompare) : null);

        BigDecimal right = liabilities.total().add(equity.total());
        BigDecimal rightCompare = comparing ? liabilities.compareTotal().add(equity.compareTotal()) : null;
        List<Total> totals = List.of(
                total("assets", "Total you own", assets.total(), assets.compareTotal()),
                total("liabilities", "Total you owe", liabilities.total(), liabilities.compareTotal()),
                total("equity", "Total equity", equity.total(), equity.compareTotal()),
                total("liabilitiesAndEquity", "Total you owe and equity", right, rightCompare));
        return new Report("balance-sheet", null, asOf, compare(mode, other), List.of(assets, liabilities, equity),
                totals, assets.total().compareTo(right) == 0, exports("balance-sheet", "?asOfDate=" + asOf));
    }

    public Report trialBalance(LocalDate asOf, Compare mode) {
        Period other = mode == Compare.NONE ? null : new Period(BEGINNING, compareDate(asOf, mode));
        List<Account> accounts = accounts(BEGINNING, asOf, other, false);
        List<Row> rows = tree(accounts, other != null, a -> true, true);
        BigDecimal debit = BigDecimal.ZERO;
        BigDecimal credit = BigDecimal.ZERO;
        for (Row row : rows) {
            if (!row.isTotal()) {
                debit = debit.add(row.debit());
                credit = credit.add(row.credit());
            }
        }
        BigDecimal compareDebit = other == null ? null : accounts.stream().map(Account::compareNet)
                .filter(n -> n.signum() > 0).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal compareCredit = other == null ? null : accounts.stream().map(Account::compareNet)
                .filter(n -> n.signum() < 0).reduce(BigDecimal.ZERO, BigDecimal::add).negate();
        List<Total> totals = List.of(total("debit", "Total debit", debit, compareDebit),
                total("credit", "Total credit", credit, compareCredit));
        return new Report("trial-balance", null, asOf, compare(mode, other),
                List.of(new Section("accounts", "Accounts", rows, debit, compareDebit)), totals,
                debit.compareTo(credit) == 0, exports("trial-balance", "?asOfDate=" + asOf));
    }

    public Report cashFlow(LocalDate from, LocalDate to, Compare mode) {
        check(from, to);
        Period other = comparePeriod(from, to, mode);
        ReportService.CashFlowReport now = reportService.generateCashFlowStatement(from, to);
        ReportService.CashFlowReport then = other == null ? null
                : reportService.generateCashFlowStatement(other.from(), other.to());
        List<Section> sections = List.of(
                flow("operating", "Daily business", now.operatingItems(), then == null ? null : then.operatingItems()),
                flow("investing", "Investing", now.investingItems(), then == null ? null : then.investingItems()),
                flow("financing", "Loans and capital", now.financingItems(), then == null ? null : then.financingItems()));
        List<Total> totals = List.of(
                total("opening", "Cash at the start", now.beginningCashBalance(),
                        then == null ? null : then.beginningCashBalance()),
                total("netChange", "Change in cash", now.netCashChange(), then == null ? null : then.netCashChange()),
                total("closing", "Cash at the end", now.endingCashBalance(),
                        then == null ? null : then.endingCashBalance()));
        return new Report("cash-flow", from, to, compare(mode, other), sections, totals, null,
                exports("cash-flow", "?startDate=" + from + "&endDate=" + to));
    }

    // ---------- periods ----------

    static Period comparePeriod(LocalDate from, LocalDate to, Compare mode) {
        if (mode == Compare.NONE) {
            return null;
        }
        if (mode == Compare.LAST_YEAR) {
            return new Period(from.minusYears(1), shift(to, 12));
        }
        if (from.getDayOfMonth() == 1) {
            long months = ChronoUnit.MONTHS.between(from, to.withDayOfMonth(1)) + 1;
            return new Period(from.minusMonths(months), shift(to, months));
        }
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        return new Period(from.minusDays(days), to.minusDays(days));
    }

    static LocalDate compareDate(LocalDate asOf, Compare mode) {
        return shift(asOf, mode == Compare.LAST_YEAR ? 12 : 1);
    }

    /** Months back; the last day of a month stays the last day of a month. */
    private static LocalDate shift(LocalDate date, long months) {
        LocalDate shifted = date.minusMonths(months);
        return date.getDayOfMonth() == date.lengthOfMonth() ? shifted.withDayOfMonth(shifted.lengthOfMonth()) : shifted;
    }

    // ---------- rows ----------

    static BigDecimal signed(String type, BigDecimal net) {
        return "ASSET".equals(type) || "EXPENSE".equals(type) ? net : net.negate();
    }

    static Section section(String key, String label, List<Account> accounts, String type, boolean comparing) {
        List<Row> rows = tree(accounts, comparing, a -> a.type().equals(type), false);
        BigDecimal total = BigDecimal.ZERO;
        BigDecimal compareTotal = BigDecimal.ZERO;
        for (Account account : accounts) {
            if (account.type().equals(type)) {
                total = total.add(signed(type, account.net()));
                compareTotal = compareTotal.add(signed(type, account.compareNet()));
            }
        }
        return new Section(key, label, rows, total, comparing ? compareTotal : null);
    }

    /** Pre-order rows. A row with children is a total of them; rows that are zero in both columns are left out. */
    static List<Row> tree(List<Account> accounts, boolean comparing, Function<Account, Boolean> wanted, boolean trial) {
        Map<UUID, Account> byId = new HashMap<>();
        accounts.stream().filter(wanted::apply).forEach(a -> byId.put(a.id(), a));
        Map<UUID, List<Account>> children = new LinkedHashMap<>();
        for (Account account : accounts) {
            if (byId.containsKey(account.id())) {
                UUID parent = byId.containsKey(account.parentId()) ? account.parentId() : null;
                children.computeIfAbsent(parent, k -> new ArrayList<>()).add(account);
            }
        }
        List<Row> rows = new ArrayList<>();
        for (Account root : children.getOrDefault(null, List.of())) {
            add(rows, root, children, 0, comparing, trial);
        }
        return rows;
    }

    private static BigDecimal[] add(List<Row> rows, Account account, Map<UUID, List<Account>> children, int level,
                                    boolean comparing, boolean trial) {
        BigDecimal net = account.net();
        BigDecimal compareNet = account.compareNet();
        int at = rows.size();
        BigDecimal debit = net.max(BigDecimal.ZERO);
        BigDecimal credit = net.negate().max(BigDecimal.ZERO);
        List<Account> below = children.getOrDefault(account.id(), List.of());
        for (Account child : below) {
            BigDecimal[] sum = add(rows, child, children, level + 1, comparing, trial);
            net = net.add(sum[0]);
            compareNet = compareNet.add(sum[1]);
            debit = debit.add(sum[2]);
            credit = credit.add(sum[3]);
        }
        boolean used = rows.size() > at || net.signum() != 0 || (comparing && compareNet.signum() != 0);
        if (used) {
            BigDecimal amount = signed(account.type(), net);
            BigDecimal compare = comparing ? signed(account.type(), compareNet) : null;
            rows.add(at, new Row(account.id(), account.code(), account.name(), level,
                    account.header() || !below.isEmpty(), amount, compare, trial ? debit : null, trial ? credit : null));
        }
        return new BigDecimal[]{net, compareNet, debit, credit};
    }

    private static void addEarnings(List<Row> rows, String name, BigDecimal amount, BigDecimal compare) {
        if (amount.signum() != 0 || (compare != null && compare.signum() != 0)) {
            rows.add(new Row(null, null, name, 0, false, amount, compare, null, null));
        }
    }

    private static Section flow(String key, String label, List<ReportService.CashFlowItem> now,
                                List<ReportService.CashFlowItem> then) {
        Map<String, BigDecimal> current = new LinkedHashMap<>();
        now.forEach(i -> current.put(i.description(), i.amount()));
        Map<String, BigDecimal> previous = new LinkedHashMap<>();
        if (then != null) {
            then.forEach(i -> previous.put(i.description(), i.amount()));
            previous.keySet().forEach(name -> current.putIfAbsent(name, BigDecimal.ZERO));
        }
        List<Row> rows = current.entrySet().stream().map(e -> new Row(null, null, e.getKey(), 0, false, e.getValue(),
                then == null ? null : previous.getOrDefault(e.getKey(), BigDecimal.ZERO), null, null)).toList();
        BigDecimal total = current.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal compareTotal = then == null ? null : previous.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Section(key, label, rows, total, compareTotal);
    }

    // ---------- data ----------

    private List<Account> accounts(LocalDate from, LocalDate to, Period other, boolean excludeClosing) {
        Period compare = other == null ? new Period(from, to) : other;
        String closing = excludeClosing ? " AND NOT p.closing" : "";
        return jdbc.sql("WITH " + NumaSql.POSTED + """
                        , sums AS (
                            SELECT p.acc,
                                   COALESCE(SUM(p.dr - p.cr) FILTER (WHERE p.d BETWEEN :from AND :to%1$s), 0) AS net,
                                   COALESCE(SUM(p.dr - p.cr) FILTER (WHERE p.d BETWEEN :cfrom AND :cto%1$s), 0) AS compare_net
                            FROM posted p GROUP BY p.acc
                        )
                        SELECT a.id, a.id_parent AS parent_id, a.account_code AS code, a.account_name AS name,
                               a.account_type AS type, a.is_header AS header,
                               COALESCE(s.net, 0) AS net, COALESCE(s.compare_net, 0) AS compare_net
                        FROM chart_of_accounts a LEFT JOIN sums s ON s.acc = a.id
                        ORDER BY a.account_code""".formatted(closing))
                .param("from", from).param("to", to).param("cfrom", compare.from()).param("cto", compare.to())
                .query(Account.class).list();
    }

    private BigDecimal earnings(LocalDate from, LocalDate to) {
        return jdbc.sql("WITH " + NumaSql.POSTED + """
                         SELECT COALESCE(SUM(p.cr - p.dr), 0) FROM posted p JOIN chart_of_accounts a ON a.id = p.acc
                         WHERE a.account_type IN ('REVENUE', 'EXPENSE') AND p.d BETWEEN :from AND :to""")
                .param("from", from).param("to", to).query(BigDecimal.class).single();
    }

    private static void check(LocalDate from, LocalDate to) {
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("The end date is before the start date.");
        }
    }

    private static ComparePeriod compare(Compare mode, Period other) {
        return other == null ? null
                : new ComparePeriod(mode, BEGINNING.equals(other.from()) ? null : other.from(), other.to());
    }

    private static Exports exports(String report, String query) {
        return new Exports("/reports/" + report + "/export/pdf" + query, "/reports/" + report + "/export/excel" + query);
    }

    private static Total total(String key, String label, BigDecimal amount, BigDecimal compare) {
        return new Total(key, label, amount, compare);
    }

    private static BigDecimal subtract(BigDecimal a, BigDecimal b) {
        return a == null || b == null ? null : a.subtract(b);
    }
}
