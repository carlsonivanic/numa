package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.security.Permission;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Transaction rows and detail. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NumaTransactions {

    public record Source(String type, UUID id, String number) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Row(UUID id, String number, LocalDate date, String description, String status, String direction,
                      BigDecimal amount, String accountName, String categoryName, Source source, boolean hasDocuments) {}

    public record Filter(String q, LocalDate from, LocalDate to, UUID accountId, UUID categoryId, String status,
                         String direction) {}

    public record Summary(BigDecimal in, BigDecimal out) {}

    public record Result(List<Row> items, int page, int size, long total, Summary summary) {}

    public record Line(UUID accountId, String code, String name, BigDecimal debit, BigDecimal credit) {}

    public record DocumentRef(UUID id, String name, String contentType, long size) {}

    public record VoidInfo(String reason, LocalDateTime at, String by) {}

    public record BankMatch(UUID reconciliationId, boolean matched) {}

    public record Extra(String notes, String referenceNumber, String createdBy, LocalDateTime createdAt,
                        String postedBy, LocalDateTime postedAt) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Detail(@JsonUnwrapped Row row, @JsonUnwrapped Extra extra, List<Line> lines,
                         List<DocumentRef> documents, @com.fasterxml.jackson.annotation.JsonProperty("void") VoidInfo voided,
                         BankMatch bankMatch, boolean canEdit, boolean canVoid) {}

    /**
     * One row per transaction. A transfer has cash on both sides. amount is the cash movement for IN and
     * OUT and the transaction amount otherwise.
     */
    private static final String ROWS = """
            WITH rows AS (
                SELECT t.id, t.transaction_number AS number, t.transaction_date AS date, t.description, t.status,
                       t.created_at,
                       CASE WHEN l.cash_dr > 0 AND l.cash_cr > 0 THEN 'TRANSFER'
                            WHEN l.cash_dr > 0 THEN 'IN' WHEN l.cash_cr > 0 THEN 'OUT' ELSE 'NONE' END AS direction,
                       CASE WHEN (l.cash_dr > 0) <> (l.cash_cr > 0) THEN l.cash_dr + l.cash_cr ELSE t.amount END AS amount,
                       CASE WHEN l.cash_dr > 0 AND l.cash_cr > 0 THEN l.cash_from ELSE l.cash_name END AS account_name,
                       CASE WHEN l.cash_dr > 0 AND l.cash_cr > 0 THEN l.cash_to
                            WHEN l.lines > 0 THEN l.other_name ELSE m.other_name END AS category_name,
                       COALESCE(i.id, b.id) AS source_id,
                       CASE WHEN i.id IS NOT NULL THEN 'INVOICE' WHEN b.id IS NOT NULL THEN 'BILL' END AS source_type,
                       COALESCE(i.invoice_number, b.bill_number) AS source_number,
                       EXISTS (SELECT 1 FROM documents d WHERE d.id_transaction = t.id AND d.deleted_at IS NULL)
                           AS has_documents
                FROM transactions t
                CROSS JOIN LATERAL (
                    SELECT COUNT(*) AS lines,
                           COALESCE(SUM(je.debit_amount) FILTER (WHERE a.is_cash_bank), 0) AS cash_dr,
                           COALESCE(SUM(je.credit_amount) FILTER (WHERE a.is_cash_bank), 0) AS cash_cr,
                           (array_agg(a.account_name ORDER BY je.debit_amount + je.credit_amount DESC)
                               FILTER (WHERE a.is_cash_bank))[1] AS cash_name,
                           (array_agg(a.account_name ORDER BY je.line_order)
                               FILTER (WHERE a.is_cash_bank AND je.credit_amount > 0))[1] AS cash_from,
                           (array_agg(a.account_name ORDER BY je.line_order)
                               FILTER (WHERE a.is_cash_bank AND je.debit_amount > 0))[1] AS cash_to,
                           (array_agg(a.account_name ORDER BY je.debit_amount + je.credit_amount DESC)
                               FILTER (WHERE NOT a.is_cash_bank))[1] AS other_name
                    FROM journal_entries je JOIN chart_of_accounts a ON a.id = je.id_account
                    WHERE je.id_transaction = t.id AND je.deleted_at IS NULL AND NOT je.is_reversal
                ) l
                -- A draft has no journal lines yet: its chosen accounts give the category
                LEFT JOIN LATERAL (
                    SELECT a.account_name AS other_name
                    FROM transaction_account_mappings tam JOIN chart_of_accounts a ON a.id = tam.id_account
                    WHERE tam.id_transaction = t.id AND NOT a.is_cash_bank
                    ORDER BY (a.account_type IN ('REVENUE', 'EXPENSE')) DESC, a.account_code
                    LIMIT 1
                ) m ON true
                LEFT JOIN LATERAL (
                    SELECT x.id, x.invoice_number FROM invoices x
                    WHERE (t.source_document_type IN ('INVOICE', 'INVOICE_PAYMENT') AND x.id = t.source_document_id)
                       OR x.id_transaction = t.id
                    LIMIT 1
                ) i ON true
                LEFT JOIN LATERAL (
                    SELECT x.id, x.bill_number FROM bills x
                    WHERE (t.source_document_type IN ('BILL', 'BILL_PAYMENT') AND x.id = t.source_document_id)
                       OR x.id_transaction = t.id
                    LIMIT 1
                ) b ON true
                WHERE t.deleted_at IS NULL AND (t.amount <> 0 OR l.lines > 0)
            )""";

    private final JdbcClient jdbc;

    public Result list(Filter filter, int page, int size) {
        NumaSql.Where where = new NumaSql.Where()
                .add(filter.q() == null || filter.q().isBlank() ? null : NumaSql.like(filter.q()), "q",
                        "(r.description ILIKE :q OR r.number ILIKE :q OR r.category_name ILIKE :q OR r.source_number ILIKE :q)")
                .add(filter.from(), "from", "r.date >= :from")
                .add(filter.to(), "to", "r.date <= :to")
                .add(filter.accountId(), "account", "EXISTS (SELECT 1 FROM journal_entries je WHERE je.id_transaction = r.id"
                        + " AND je.deleted_at IS NULL AND je.id_account = :account)")
                .add(filter.categoryId(), "category", "EXISTS (SELECT 1 FROM journal_entries je WHERE je.id_transaction = r.id"
                        + " AND je.deleted_at IS NULL AND je.id_account = :category)")
                .add(filter.status(), "status", "r.status = :status")
                .add(filter.direction(), "direction", "r.direction = :direction");
        int limit = NumaSql.size(size);
        int offset = Math.max(page, 0) * limit;
        List<Row> items = jdbc.sql(ROWS + " SELECT * FROM rows r" + where
                        + " ORDER BY r.date DESC, r.created_at DESC, r.id LIMIT " + limit + " OFFSET " + offset)
                .params(where.params).query((rs, n) -> row(rs)).list();
        record Totals(long total, BigDecimal moneyIn, BigDecimal moneyOut) {}
        Totals totals = jdbc.sql(ROWS + """
                         SELECT COUNT(*) AS total,
                           COALESCE(SUM(r.amount) FILTER (WHERE r.direction = 'IN' AND r.status = 'POSTED'), 0) AS money_in,
                           COALESCE(SUM(r.amount) FILTER (WHERE r.direction = 'OUT' AND r.status = 'POSTED'), 0) AS money_out
                         FROM rows r""" + where)
                .params(where.params).query(Totals.class).single();
        return new Result(items, Math.max(page, 0), limit, totals.total(),
                new Summary(totals.moneyIn(), totals.moneyOut()));
    }

    public List<Row> recent(int count) {
        return jdbc.sql(ROWS + " SELECT * FROM rows r ORDER BY r.date DESC, r.created_at DESC, r.id LIMIT " + count)
                .query((rs, n) -> row(rs)).list();
    }

    Map<UUID, Source> sources(List<UUID> ids) {
        Map<UUID, Source> sources = new HashMap<>();
        if (!ids.isEmpty()) {
            jdbc.sql(ROWS + " SELECT * FROM rows r WHERE r.id IN (:ids) AND r.source_id IS NOT NULL")
                    .param("ids", ids).query((rs, n) -> row(rs)).list()
                    .forEach(r -> sources.put(r.id(), r.source()));
        }
        return sources;
    }

    public Row row(UUID id) {
        return jdbc.sql(ROWS + " SELECT * FROM rows r WHERE r.id = :id").param("id", id)
                .query((rs, n) -> row(rs)).optional()
                .orElseThrow(() -> new EntityNotFoundException("Transaction not found: " + id));
    }

    private static Row row(ResultSet rs) throws SQLException {
        UUID sourceId = rs.getObject("source_id", UUID.class);
        return new Row(rs.getObject("id", UUID.class), rs.getString("number"), rs.getObject("date", LocalDate.class),
                rs.getString("description"), rs.getString("status"), rs.getString("direction"),
                rs.getBigDecimal("amount"), rs.getString("account_name"), rs.getString("category_name"),
                sourceId == null ? null
                        : new Source(rs.getString("source_type"), sourceId, rs.getString("source_number")),
                rs.getBoolean("has_documents"));
    }

    public Detail detail(UUID id) {
        Row row = row(id);
        Extra extra = jdbc.sql("""
                        SELECT notes, reference_number, created_by, created_at, posted_by, posted_at
                        FROM transactions WHERE id = :id""")
                .param("id", id).query(Extra.class).single();
        List<Line> lines = jdbc.sql("""
                        SELECT a.id AS account_id, a.account_code AS code, a.account_name AS name,
                               je.debit_amount AS debit, je.credit_amount AS credit
                        FROM journal_entries je JOIN chart_of_accounts a ON a.id = je.id_account
                        WHERE je.id_transaction = :id AND je.deleted_at IS NULL AND NOT je.is_reversal
                        ORDER BY je.line_order""")
                .param("id", id).query(Line.class).list();
        VoidInfo voided = !"VOID".equals(row.status()) ? null : jdbc.sql("""
                        SELECT COALESCE(NULLIF(void_notes, ''), void_reason) AS reason, voided_at AS at, voided_by AS by
                        FROM transactions WHERE id = :id""")
                .param("id", id).query(VoidInfo.class).single();
        BankMatch bankMatch = jdbc.sql("""
                        SELECT id_reconciliation AS reconciliation_id, TRUE AS matched FROM reconciliation_items
                        WHERE id_transaction = :id AND match_status = 'MATCHED' LIMIT 1""")
                .param("id", id).query(BankMatch.class).optional().orElse(null);
        record State(boolean payment, boolean manual) {}
        State state = jdbc.sql("""
                        SELECT EXISTS (SELECT 1 FROM invoice_payments WHERE id_transaction = t.id)
                            OR EXISTS (SELECT 1 FROM bill_payments WHERE id_transaction = t.id) AS payment,
                               t.source_document_type IS NULL AND j.template_name = 'Jurnal Manual' AS manual
                        FROM transactions t JOIN journal_templates j ON j.id = t.id_journal_template WHERE t.id = :id""")
                .param("id", id).query(State.class).single();
        boolean canEdit = "DRAFT".equals(row.status()) && state.manual() && lines.size() == 2
                && NumaAccess.can(Permission.TRANSACTION_CREATE);
        boolean canVoid = "POSTED".equals(row.status()) && !state.payment()
                && NumaAccess.can(Permission.TRANSACTION_VOID);
        return new Detail(row, extra, lines, documents(List.of(id)), voided, bankMatch, canEdit, canVoid);
    }

    List<DocumentRef> documents(List<UUID> transactionIds) {
        if (transactionIds.isEmpty()) {
            return List.of();
        }
        return jdbc.sql("""
                        SELECT id, original_filename AS name, content_type, file_size AS size FROM documents
                        WHERE deleted_at IS NULL AND id_transaction IN (:ids) ORDER BY uploaded_at""")
                .param("ids", transactionIds).query(DocumentRef.class).list();
    }
}
