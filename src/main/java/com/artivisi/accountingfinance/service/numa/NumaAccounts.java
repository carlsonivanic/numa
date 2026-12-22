package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.security.Permission;
import com.artivisi.accountingfinance.service.CompanyConfigService;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Accounts and Explore. Amounts carry the sign of the account's normal balance: positive is normal.
 * Revenue and expense ignore closing entries (L1).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NumaAccounts {

    public enum Grain { DAY, WEEK, MONTH }

    public record Account(UUID id, String code, String name, String type, UUID parentId, boolean isHeader,
                          boolean active, boolean isCashBank, String normalBalance, BigDecimal balance,
                          List<BigDecimal> balance12m, String role, LocalDate lastEntryDate) {}

    public record Info(UUID id, String code, String name, String type, UUID parentId, boolean isHeader,
                       boolean active, boolean isCashBank, String normalBalance) {}

    public record Point(LocalDate date, BigDecimal balance, BigDecimal increase, BigDecimal decrease) {}

    public record Share(String kind, UUID id, String label, BigDecimal amount, long count) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Overview(Info account, LocalDate from, LocalDate to, BigDecimal opening, BigDecimal closing,
                           BigDecimal increase, BigDecimal decrease, List<Point> series, List<Share> breakdown,
                           List<Share> parties, long entryCount) {}

    public record Source(String type, UUID id, String number) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Entry(UUID entryId, UUID transactionId, LocalDate date, String number, String description,
                        BigDecimal increase, BigDecimal decrease, BigDecimal runningBalance,
                        List<String> counterAccounts, Source source) {}

    private final JdbcClient jdbc;
    private final CompanyConfigService companyConfigService;
    private final NumaTransactions transactions;
    private final NumaDocuments documents;

    private List<Info> infos() {
        return jdbc.sql("""
                        SELECT id, account_code AS code, account_name AS name, account_type AS type,
                               id_parent AS parent_id, is_header, active, is_cash_bank, normal_balance
                        FROM chart_of_accounts WHERE deleted_at IS NULL ORDER BY account_code""")
                .query(Info.class).list();
    }

    private static boolean profitAndLoss(String type) {
        return "REVENUE".equals(type) || "EXPENSE".equals(type);
    }

    private static BigDecimal sign(Info account) {
        return "DEBIT".equals(account.normalBalance()) ? BigDecimal.ONE : BigDecimal.ONE.negate();
    }

    private Map<UUID, String> roles() {
        var config = companyConfigService.getConfig();
        Map<UUID, String> roles = new HashMap<>();
        roles.put(config.getReceivableAccountId(), "RECEIVABLE");
        roles.put(config.getPayableAccountId(), "PAYABLE");
        roles.put(config.getOutputTaxAccountId(), "OUTPUT_TAX");
        roles.put(config.getInputTaxAccountId(), "INPUT_TAX");
        roles.remove(null);
        return roles;
    }

    /** Balances are left out for users without REPORT_VIEW: they need the list to choose an account. */
    public List<Account> list(LocalDate asOf) {
        LocalDate date = asOf == null ? NumaSql.today() : asOf;
        List<Info> infos = infos();
        record Movement(UUID acc, LocalDate month, boolean closing, BigDecimal net, LocalDate last) {}
        List<Movement> movements = jdbc.sql("WITH " + NumaSql.POSTED + """
                         SELECT acc, date_trunc('month', d)::date AS month, closing, SUM(dr - cr) AS net, MAX(d) AS last
                         FROM posted WHERE d <= :asOf GROUP BY 1, 2, 3""")
                .param("asOf", date).query(Movement.class).list();

        YearMonth end = YearMonth.from(date);
        Map<UUID, Info> byId = new LinkedHashMap<>();
        infos.forEach(i -> byId.put(i.id(), i));
        Map<UUID, BigDecimal[]> raw = new HashMap<>();
        Map<UUID, LocalDate> last = new HashMap<>();
        for (Movement m : movements) {
            // Add to the account and to every header above it.
            for (Info a = byId.get(m.acc()); a != null; a = byId.get(a.parentId())) {
                last.merge(a.id(), m.last(), (x, y) -> x.isAfter(y) ? x : y);
                Info leaf = byId.get(m.acc());
                boolean yearly = profitAndLoss(leaf.type());
                if (yearly && m.closing()) {
                    continue;
                }
                BigDecimal[] months = raw.computeIfAbsent(a.id(), k -> zeros());
                for (int i = 0; i < 12; i++) {
                    YearMonth at = end.minusMonths(11L - i);
                    YearMonth moved = YearMonth.from(m.month());
                    if (!moved.isAfter(at) && (!yearly || moved.getYear() == at.getYear())) {
                        months[i] = months[i].add(m.net());
                    }
                }
            }
        }

        boolean balances = NumaAccess.can(Permission.REPORT_VIEW);
        Map<UUID, String> roles = roles();
        return infos.stream().map(a -> {
            BigDecimal sign = sign(a);
            List<BigDecimal> series = Arrays.stream(raw.getOrDefault(a.id(), zeros())).map(sign::multiply).toList();
            return new Account(a.id(), a.code(), a.name(), a.type(), a.parentId(), a.isHeader(), a.active(),
                    a.isCashBank(), a.normalBalance(), balances ? series.get(11) : null, balances ? series : null,
                    roles.get(a.id()), balances ? last.get(a.id()) : null);
        }).toList();
    }

    private static BigDecimal[] zeros() {
        BigDecimal[] months = new BigDecimal[12];
        Arrays.fill(months, BigDecimal.ZERO);
        return months;
    }

    /** The account and everything under it. */
    private record Scope(Info account, Set<UUID> ids) {}

    private Scope scope(UUID id) {
        List<Info> infos = infos();
        Info account = infos.stream().filter(a -> a.id().equals(id)).findFirst()
                .orElseThrow(() -> new EntityNotFoundException("Account not found: " + id));
        Set<UUID> ids = new HashSet<>(List.of(id));
        boolean grew = true;
        while (grew) {
            grew = false;
            for (Info a : infos) {
                grew |= a.parentId() != null && ids.contains(a.parentId()) && ids.add(a.id());
            }
        }
        return new Scope(account, ids);
    }

    public Overview overview(UUID id, LocalDate from, LocalDate to, Grain grain) {
        Scope scope = scope(id);
        Info account = scope.account();
        LocalDate end = to == null ? NumaSql.today() : to;
        LocalDate start = from == null ? end.minusMonths(12).plusDays(1) : from;
        if (start.isAfter(end)) {
            throw new IllegalArgumentException("The start date is after the end date.");
        }
        long days = end.toEpochDay() - start.toEpochDay();
        Grain step = grain != null ? grain : days <= 62 ? Grain.DAY : days <= 200 ? Grain.WEEK : Grain.MONTH;
        if (step == Grain.DAY && days > 1100) {
            throw new IllegalArgumentException("Choose a shorter range for a daily chart.");
        }
        boolean yearly = profitAndLoss(account.type());
        BigDecimal sign = sign(account);
        String closing = yearly ? " AND NOT closing" : "";

        BigDecimal opening = yearly ? BigDecimal.ZERO : sign.multiply(jdbc.sql("WITH " + NumaSql.POSTED
                        + " SELECT COALESCE(SUM(dr - cr), 0) FROM posted WHERE acc IN (:ids) AND d < :from")
                .param("ids", scope.ids()).param("from", start).query(BigDecimal.class).single());

        record Day(LocalDate d, BigDecimal dr, BigDecimal cr) {}
        List<Day> dayRows = jdbc.sql("WITH " + NumaSql.POSTED
                        + " SELECT d, SUM(dr) AS dr, SUM(cr) AS cr FROM posted WHERE acc IN (:ids)"
                        + " AND d BETWEEN :from AND :to" + closing + " GROUP BY d ORDER BY d")
                .param("ids", scope.ids()).param("from", start).param("to", end).query(Day.class).list();

        boolean debitNormal = sign.signum() > 0;
        List<Point> series = new ArrayList<>();
        BigDecimal balance = opening;
        BigDecimal increase = BigDecimal.ZERO;
        BigDecimal decrease = BigDecimal.ZERO;
        int next = 0;
        for (LocalDate bucket = start; !bucket.isAfter(end); ) {
            LocalDate last = switch (step) {
                case DAY -> bucket;
                case WEEK -> bucket.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY));
                case MONTH -> bucket.with(TemporalAdjusters.lastDayOfMonth());
            };
            if (last.isAfter(end)) {
                last = end;
            }
            BigDecimal up = BigDecimal.ZERO;
            BigDecimal down = BigDecimal.ZERO;
            for (; next < dayRows.size() && !dayRows.get(next).d().isAfter(last); next++) {
                up = up.add(debitNormal ? dayRows.get(next).dr() : dayRows.get(next).cr());
                down = down.add(debitNormal ? dayRows.get(next).cr() : dayRows.get(next).dr());
            }
            balance = balance.add(up).subtract(down);
            increase = increase.add(up);
            decrease = decrease.add(down);
            series.add(new Point(last, balance, up, down));
            bucket = last.plusDays(1);
        }

        // Counter-accounts: the other lines of the same transactions.
        List<Share> breakdown = jdbc.sql("WITH " + NumaSql.POSTED + """
                        , mine AS (SELECT DISTINCT tx FROM posted WHERE acc IN (:ids) AND d BETWEEN :from AND :to%s)
                        SELECT 'ACCOUNT' AS kind, a.id, a.account_name AS label, :sign * SUM(p.cr - p.dr) AS amount,
                               COUNT(DISTINCT p.tx) AS count
                        FROM posted p JOIN mine USING (tx) JOIN chart_of_accounts a ON a.id = p.acc
                        WHERE p.acc NOT IN (:ids)
                        GROUP BY a.id, a.account_name ORDER BY ABS(SUM(p.cr - p.dr)) DESC""".formatted(closing))
                .param("ids", scope.ids()).param("from", start).param("to", end).param("sign", sign)
                .query(Share.class).list();

        String role = roles().get(id);
        List<Share> parties = null;
        if ("RECEIVABLE".equals(role) || "PAYABLE".equals(role)) {
            boolean receivable = "RECEIVABLE".equals(role);
            parties = documents.openItems(receivable, end).parties().stream()
                    .map(p -> new Share(receivable ? "CLIENT" : "VENDOR", p.id(), p.name(), p.total(), p.documents().size()))
                    .toList();
        }

        long entryCount = jdbc.sql("WITH " + NumaSql.POSTED
                        + " SELECT COUNT(DISTINCT tx) FROM posted WHERE acc IN (:ids) AND d BETWEEN :from AND :to" + closing)
                .param("ids", scope.ids()).param("from", start).param("to", end).query(Long.class).single();

        return new Overview(account, start, end, opening, balance, increase, decrease, series, breakdown, parties,
                entryCount);
    }

    public NumaPage<Entry> entries(UUID id, LocalDate from, LocalDate to, String q, UUID counterAccountId,
                                   int page, int size) {
        Scope scope = scope(id);
        boolean debitNormal = sign(scope.account()).signum() > 0;
        boolean yearly = profitAndLoss(scope.account().type());
        // Revenue and expense have no life-long balance: the running balance starts at "from".
        String start = yearly && from != null ? " AND d >= :from" : "";
        String cte = "WITH " + NumaSql.POSTED + """
                , mine AS (
                    SELECT tx, d, created_at, SUM(%s) AS increase, SUM(%s) AS decrease
                    FROM posted WHERE acc IN (:ids)%s%s GROUP BY tx, d, created_at
                ), running AS (
                    SELECT mine.*, SUM(increase - decrease) OVER (ORDER BY d, created_at, tx) AS balance FROM mine
                )""".formatted(debitNormal ? "dr" : "cr", debitNormal ? "cr" : "dr",
                yearly ? " AND NOT closing" : "", start);
        NumaSql.Where where = new NumaSql.Where()
                .add(from, "from", "r.d >= :from")
                .add(to, "to", "r.d <= :to")
                .add(q == null || q.isBlank() ? null : NumaSql.like(q), "q",
                        "(t.description ILIKE :q OR t.transaction_number ILIKE :q)")
                .add(counterAccountId, "counter", "EXISTS (SELECT 1 FROM posted p WHERE p.tx = r.tx AND p.acc = :counter)");
        int limit = NumaSql.size(size);
        int offset = Math.max(page, 0) * limit;
        String body = " FROM running r JOIN transactions t ON t.id = r.tx" + where;

        record Raw(UUID tx, LocalDate d, String number, String description, BigDecimal increase, BigDecimal decrease,
                   BigDecimal balance, String counters) {}
        List<Raw> rows = jdbc.sql(cte + """
                         SELECT r.tx, r.d, t.transaction_number AS number, t.description, r.increase, r.decrease, r.balance,
                           (SELECT string_agg(DISTINCT a.account_name, E'\\n') FROM posted p
                            JOIN chart_of_accounts a ON a.id = p.acc WHERE p.tx = r.tx AND p.acc NOT IN (:ids)) AS counters
                        """ + body + " ORDER BY r.d DESC, r.created_at DESC, r.tx DESC LIMIT " + limit + " OFFSET " + offset)
                .param("ids", scope.ids()).params(where.params).query(Raw.class).list();
        long total = jdbc.sql(cte + " SELECT COUNT(*)" + body)
                .param("ids", scope.ids()).params(where.params).query(Long.class).single();

        Map<UUID, NumaTransactions.Source> sources = transactions.sources(rows.stream().map(Raw::tx).toList());
        List<Entry> items = rows.stream().map(r -> {
            NumaTransactions.Source s = sources.get(r.tx());
            return new Entry(r.tx(), r.tx(), r.d(), r.number(), r.description(), r.increase(), r.decrease(), r.balance(),
                    r.counters() == null ? List.of() : List.of(r.counters().split("\n")),
                    s == null ? null : new Source(s.type(), s.id(), s.number()));
        }).toList();
        return new NumaPage<>(items, Math.max(page, 0), limit, total);
    }
}
