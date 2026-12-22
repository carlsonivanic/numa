package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.entity.Vendor;
import com.artivisi.accountingfinance.repository.VendorRepository;
import com.artivisi.accountingfinance.security.DataMaskingUtil;
import com.artivisi.accountingfinance.security.Permission;
import com.artivisi.accountingfinance.service.CompanyConfigService;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.UriUtils;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;

/** Read side of quotes, invoices, bills, open items and customer or vendor pages. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NumaDocuments {

    private static final String INVOICE = "INVOICE";
    private static final String QUOTE = "QUOTE";

    // ---------- types ----------

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SalesRow(String kind, UUID id, String number, UUID clientId, String clientName, String title,
                           LocalDate date, LocalDate due, LocalDate validUntil, BigDecimal total, BigDecimal balance,
                           String stage, String linkedQuoteNumber, String linkedInvoiceNumber) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record BillRow(UUID id, String number, String vendorInvoiceNumber, UUID vendorId, String vendorName,
                          String title, LocalDate date, LocalDate due, BigDecimal total, BigDecimal balance,
                          String stage) {}

    public record Totals(BigDecimal open, BigDecimal overdue, BigDecimal paidThisMonth) {}

    public record Listing<T>(List<T> items, int page, int size, long total, Map<String, Long> counts, Totals totals) {}

    public record Filter(String group, String q, UUID partyId, LocalDate from, LocalDate to) {}

    public record Party(UUID id, String code, String name, String contactPerson, String email, String phone,
                        String address, String notes, String npwp, String nitku, String nik, String idType,
                        boolean active) {}

    public record Line(String description, BigDecimal quantity, BigDecimal unitPrice, BigDecimal taxRate,
                       BigDecimal taxAmount, BigDecimal amount, UUID productId, UUID incomeAccountId,
                       UUID expenseAccountId) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Payment(UUID id, LocalDate date, BigDecimal amount, BigDecimal pph23Withheld, String method,
                          String reference, UUID transactionId) {}

    public record EntryRef(UUID transactionId, String number, String status, LocalDate date, BigDecimal amount) {}

    public record Event(LocalDateTime at, String type, String text) {}

    public record Faktur(String number, LocalDate date) {}

    public record Extra(String notes, String terms, String signerName, String signerTitle, UUID projectId) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SalesDetail(@JsonUnwrapped SalesRow row, Party client, List<Line> lines, BigDecimal subtotal,
                              BigDecimal tax, @JsonUnwrapped Extra extra, List<Payment> payments,
                              List<EntryRef> entries, List<NumaTransactions.DocumentRef> documents,
                              List<Event> timeline, Faktur faktur, String printUrl, List<String> actions) {}

    public record BillDetail(@JsonUnwrapped BillRow row, Party vendor, List<Line> lines, BigDecimal subtotal,
                             BigDecimal tax, String notes, List<Payment> payments, List<EntryRef> entries,
                             List<NumaTransactions.DocumentRef> documents, List<Event> timeline,
                             List<String> actions) {}

    public record Buckets(BigDecimal current, BigDecimal d1_30, BigDecimal d31_60, BigDecimal d61_90,
                          BigDecimal over90) {}

    public record OpenDocument(UUID id, String number, LocalDate date, LocalDate due, BigDecimal total, BigDecimal paid,
                               BigDecimal balance, long daysOverdue, String status) {}

    public record OpenParty(UUID id, String code, String name, BigDecimal total, BigDecimal overdue,
                            LocalDate oldestDue, Buckets buckets, List<OpenDocument> documents) {}

    public record OpenItems(BigDecimal total, Buckets buckets, BigDecimal ledgerBalance, BigDecimal difference,
                            List<OpenParty> parties) {}

    public record Month(String month, BigDecimal billed, BigDecimal paid) {}

    public record PartyOverview<T>(@JsonInclude(JsonInclude.Include.NON_NULL) Party client,
                                   @JsonInclude(JsonInclude.Include.NON_NULL) Party vendor,
                                   BigDecimal billed, BigDecimal paid, BigDecimal open, BigDecimal overdue,
                                   Long avgDaysToPay, List<Month> months, List<T> documents) {}

    private final JdbcClient jdbc;
    private final NumaTransactions transactions;
    private final CompanyConfigService companyConfigService;
    private final VendorRepository vendorRepository;

    // ---------- sales ----------

    private static final String SALES_ROWS = """
            WITH rows AS (
                SELECT 'INVOICE' AS kind, i.id, i.invoice_number AS number, c.id AS client_id, c.name AS client_name,
                       (SELECT l.description FROM invoice_lines l WHERE l.id_invoice = i.id ORDER BY l.line_order LIMIT 1) AS title,
                       i.invoice_date AS date, i.due_date AS due, CAST(NULL AS date) AS valid_until,
                       i.amount + i.tax_amount AS total,
                       CASE WHEN i.status IN ('SENT', 'PARTIAL', 'OVERDUE') THEN i.amount + i.tax_amount - p.paid ELSE 0 END AS balance,
                       CASE WHEN i.status = 'DRAFT' THEN 'INVOICE_DRAFT'
                            WHEN i.status IN ('CANCELLED', 'PAID') THEN i.status
                            WHEN i.due_date < :today THEN 'OVERDUE'
                            WHEN p.paid > 0 THEN 'PARTLY_PAID' ELSE 'INVOICE_SENT' END AS stage,
                       q.quotation_number AS linked_quote_number, CAST(NULL AS varchar) AS linked_invoice_number
                FROM invoices i
                JOIN clients c ON c.id = i.id_client
                LEFT JOIN quotations q ON q.id_invoice = i.id
                CROSS JOIN LATERAL (SELECT COALESCE(SUM(amount), 0) AS paid FROM invoice_payments WHERE id_invoice = i.id) p
                UNION ALL
                SELECT 'QUOTE', q.id, q.quotation_number, c.id, c.name,
                       COALESCE(NULLIF(q.subject, ''),
                           (SELECT l.description FROM quotation_lines l WHERE l.id_quotation = q.id ORDER BY l.line_order LIMIT 1)),
                       q.quotation_date, CAST(NULL AS date), q.valid_until, q.amount + q.tax_amount, 0,
                       CASE WHEN q.status = 'SENT' AND q.valid_until < :today THEN 'QUOTE_EXPIRED'
                            ELSE 'QUOTE_' || q.status END,
                       CAST(NULL AS varchar), i.invoice_number
                FROM quotations q
                JOIN clients c ON c.id = q.id_client
                LEFT JOIN invoices i ON i.id = q.id_invoice
            )""";

    private static final Map<String, String> SALES_GROUPS = groups(Map.of(
            "ALL", "linked_invoice_number IS NULL",
            "QUOTES", "kind = 'QUOTE'",
            "TO_PAY", "balance > 0",
            "OVERDUE", "stage = 'OVERDUE'",
            "PAID", "stage = 'PAID'",
            "DRAFTS", "stage IN ('INVOICE_DRAFT', 'QUOTE_DRAFT')"));

    private static final Map<String, String> BILL_GROUPS = groups(Map.of(
            "ALL", "true",
            "DRAFTS", "stage = 'DRAFT'",
            "TO_PAY", "balance > 0",
            "OVERDUE", "stage = 'OVERDUE'",
            "PAID", "stage = 'PAID'"));

    private static Map<String, String> groups(Map<String, String> conditions) {
        Map<String, String> ordered = new LinkedHashMap<>();
        for (String name : List.of("ALL", "QUOTES", "TO_PAY", "OVERDUE", "PAID", "DRAFTS")) {
            if (conditions.containsKey(name)) {
                ordered.put(name, conditions.get(name));
            }
        }
        return ordered;
    }

    /** {@code paidFrom} and {@code paidTo} keep the invoices with a payment in that range. */
    public Listing<SalesRow> sales(Filter filter, LocalDate paidFrom, LocalDate paidTo, int page, int size) {
        NumaSql.Where where = where(filter, "client_name", "client_id");
        if (paidFrom != null || paidTo != null) {
            where.and("id IN (SELECT id_invoice FROM invoice_payments WHERE payment_date BETWEEN :paidFrom AND :paidTo)");
            where.params.put("paidFrom", paidFrom != null ? paidFrom : LocalDate.of(1900, 1, 1));
            where.params.put("paidTo", paidTo != null ? paidTo : LocalDate.of(9999, 12, 31));
        }
        return listing(SALES_ROWS, where, SALES_GROUPS, filter.group(), page, size, NumaDocuments::salesRow,
                paidThisMonth("invoice_payments p JOIN invoices d ON d.id = p.id_invoice", "d.id_client", filter.partyId()));
    }

    public record PartySummary(UUID id, String code, String name, String contactPerson, String email, String phone,
                               boolean active, LocalDate lastDocumentDate, BigDecimal open, BigDecimal overdue) {}

    /** Customers or vendors with their document figures. No encrypted column is read. */
    public NumaPage<PartySummary> parties(boolean customers, String q, Boolean active, int page, int size) {
        String table = customers ? "clients" : "vendors";
        String figures = (customers ? SALES_ROWS : BILL_ROWS) + """
                , figures AS (
                    SELECT %s AS party, MAX(date) FILTER (WHERE stage <> 'CANCELLED') AS last_date,
                           SUM(balance) AS open, SUM(balance) FILTER (WHERE stage = 'OVERDUE') AS overdue
                    FROM rows GROUP BY 1
                )""".formatted(customers ? "client_id" : "vendor_id");
        NumaSql.Where where = new NumaSql.Where()
                .add(q == null || q.isBlank() ? null : NumaSql.like(q), "q", "(c.name ILIKE :q OR c.code ILIKE :q OR c.contact_person ILIKE :q OR c.email ILIKE :q)")
                .add(active, "active", "c.active = :active");
        where.params.put("today", NumaSql.today());
        int limit = NumaSql.size(size);
        int offset = Math.max(page, 0) * limit;
        List<PartySummary> items = jdbc.sql(figures + """
                         SELECT c.id, c.code, c.name, c.contact_person, c.email, c.phone, c.active,
                                f.last_date AS last_document_date, COALESCE(f.open, 0) AS open,
                                COALESCE(f.overdue, 0) AS overdue
                         FROM %s c LEFT JOIN figures f ON f.party = c.id""".formatted(table) + where
                        + " ORDER BY c.active DESC, overdue DESC, open DESC, c.name, c.id LIMIT " + limit + " OFFSET " + offset)
                .params(where.params).query(PartySummary.class).list();
        long total = jdbc.sql("SELECT COUNT(*) FROM " + table + " c" + where).params(where.params)
                .query(Long.class).single();
        return new NumaPage<>(items, Math.max(page, 0), limit, total);
    }

    private static NumaSql.Where where(Filter filter, String partyName, String partyId) {
        NumaSql.Where where = new NumaSql.Where()
                .add(filter.q() == null || filter.q().isBlank() ? null : NumaSql.like(filter.q()), "q",
                        "(number ILIKE :q OR " + partyName + " ILIKE :q OR title ILIKE :q)")
                .add(filter.partyId(), "party", partyId + " = :party")
                .add(filter.from(), "from", "date >= :from")
                .add(filter.to(), "to", "date <= :to");
        where.params.put("today", NumaSql.today());
        return where;
    }

    private interface RowReader<T> {
        T read(ResultSet rs) throws SQLException;
    }

    private <T> Listing<T> listing(String rows, NumaSql.Where where, Map<String, String> groups, String group,
                                   int page, int size, RowReader<T> reader, BigDecimal paidThisMonth) {
        String selected = group == null || group.isBlank() ? "ALL" : group;
        String condition = groups.get(selected);
        if (condition == null) {
            throw new IllegalArgumentException("Unknown group: " + selected);
        }
        int limit = NumaSql.size(size);
        int offset = Math.max(page, 0) * limit;
        List<T> items = jdbc.sql(rows + " SELECT * FROM rows" + where + " AND " + condition
                        + " ORDER BY date DESC, number DESC LIMIT " + limit + " OFFSET " + offset)
                .params(where.params).query((rs, n) -> reader.read(rs)).list();

        StringBuilder sql = new StringBuilder(rows).append(" SELECT ");
        groups.forEach((name, c) -> sql.append("COUNT(*) FILTER (WHERE ").append(c).append(") AS \"").append(name).append("\", "));
        sql.append("COALESCE(SUM(balance), 0) AS sum_open, COALESCE(SUM(balance) FILTER (WHERE stage = 'OVERDUE'), 0) AS sum_overdue"
                + " FROM rows").append(where);
        Map<String, Object> sums = jdbc.sql(sql.toString()).params(where.params).query().singleRow();
        Map<String, Long> counts = new LinkedHashMap<>();
        groups.keySet().forEach(name -> counts.put(name, ((Number) sums.get(name)).longValue()));
        return new Listing<>(items, Math.max(page, 0), limit, counts.get(selected), counts,
                new Totals((BigDecimal) sums.get("sum_open"), (BigDecimal) sums.get("sum_overdue"), paidThisMonth));
    }

    private BigDecimal paidThisMonth(String from, String partyColumn, UUID partyId) {
        NumaSql.Where where = new NumaSql.Where()
                .add(YearMonth.from(NumaSql.today()).atDay(1), "start", "p.payment_date >= :start")
                .add(partyId, "party", partyColumn + " = :party");
        return jdbc.sql("SELECT COALESCE(SUM(p.amount), 0) FROM " + from + where)
                .params(where.params).query(BigDecimal.class).single();
    }

    private static SalesRow salesRow(ResultSet rs) throws SQLException {
        return new SalesRow(rs.getString("kind"), rs.getObject("id", UUID.class), rs.getString("number"),
                rs.getObject("client_id", UUID.class), rs.getString("client_name"), rs.getString("title"),
                rs.getObject("date", LocalDate.class), rs.getObject("due", LocalDate.class),
                rs.getObject("valid_until", LocalDate.class), rs.getBigDecimal("total"), rs.getBigDecimal("balance"),
                rs.getString("stage"), rs.getString("linked_quote_number"), rs.getString("linked_invoice_number"));
    }

    public SalesDetail salesDetail(String kind, UUID id) {
        boolean invoice = INVOICE.equals(kind);
        if (!invoice && !QUOTE.equals(kind)) {
            throw new IllegalArgumentException("Unknown kind: " + kind);
        }
        SalesRow row = jdbc.sql(SALES_ROWS + " SELECT * FROM rows WHERE kind = :kind AND id = :id")
                .param("today", NumaSql.today()).param("kind", kind).param("id", id)
                .query((rs, n) -> salesRow(rs)).optional()
                .orElseThrow(() -> new EntityNotFoundException((invoice ? "Invoice" : "Quote") + " not found: " + id));
        Extra extra = jdbc.sql(invoice
                        ? "SELECT notes, CAST(NULL AS text) AS terms, signer_name, signer_title, id_project AS project_id FROM invoices WHERE id = :id"
                        : "SELECT notes, terms, signer_name, signer_title, id_project AS project_id FROM quotations WHERE id = :id")
                .param("id", id).query(Extra.class).single();
        List<Line> lines = jdbc.sql("""
                        SELECT description, quantity, unit_price, tax_rate, tax_amount, amount, id_product AS product_id,
                               id_income_account AS income_account_id, CAST(NULL AS uuid) AS expense_account_id
                        FROM %s WHERE %s = :id ORDER BY line_order"""
                        .formatted(invoice ? "invoice_lines" : "quotation_lines", invoice ? "id_invoice" : "id_quotation"))
                .param("id", id).query(Line.class).list();
        BigDecimal subtotal = lines.stream().map(Line::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal tax = lines.stream().map(Line::taxAmount).reduce(BigDecimal.ZERO, BigDecimal::add);

        List<Payment> payments = invoice ? payments("invoice_payments", "id_invoice", "pph23_withheld", id) : List.of();
        List<EntryRef> entries = invoice ? entries("INVOICE", "INVOICE_PAYMENT", "invoices", id) : List.of();
        List<NumaTransactions.DocumentRef> documents = new ArrayList<>();
        if (invoice) {
            documents.addAll(jdbc.sql("""
                            SELECT id, original_filename AS name, content_type, file_size AS size FROM documents
                            WHERE deleted_at IS NULL AND id_invoice = :id ORDER BY uploaded_at""")
                    .param("id", id).query(NumaTransactions.DocumentRef.class).list());
            documents.addAll(transactions.documents(entries.stream().map(EntryRef::transactionId).toList()));
        }
        Faktur faktur = !invoice || entries.isEmpty() ? null : jdbc.sql("""
                        SELECT faktur_number AS number, faktur_date AS date FROM tax_transaction_details
                        WHERE tax_type = 'PPN_KELUARAN' AND faktur_number IS NOT NULL AND faktur_number <> ''
                          AND id_transaction IN (:ids) LIMIT 1""")
                .param("ids", entries.stream().map(EntryRef::transactionId).toList())
                .query(Faktur.class).optional().orElse(null);

        String printUrl = invoice
                ? "/invoices/print?number=" + UriUtils.encode(row.number(), StandardCharsets.UTF_8)
                : "/quotations/print?number=" + UriUtils.encode(row.number(), StandardCharsets.UTF_8);
        return new SalesDetail(row, party("clients", row.clientId()), lines, subtotal, tax, extra, payments, entries,
                documents, invoice ? invoiceTimeline(id, payments) : quoteTimeline(id), faktur, printUrl,
                invoice ? invoiceActions(row, payments) : quoteActions(row));
    }

    /** Vendor NPWP and NIK are encrypted columns: read them through the entity and mask them. */
    private Party party(String table, UUID id) {
        if ("vendors".equals(table)) {
            Vendor v = vendorRepository.findById(id)
                    .orElseThrow(() -> new EntityNotFoundException("Not found: " + id));
            return new Party(v.getId(), v.getCode(), v.getName(), v.getContactPerson(), v.getEmail(), v.getPhone(),
                    v.getAddress(), v.getNotes(), DataMaskingUtil.maskTail(v.getNpwp()), v.getNitku(),
                    DataMaskingUtil.maskTail(v.getNik()), v.getIdType(), v.isActive());
        }
        return jdbc.sql("""
                        SELECT id, code, name, contact_person, email, phone, address, notes, npwp, nitku, nik, id_type, active
                        FROM %s WHERE id = :id""".formatted(table))
                .param("id", id).query(Party.class).optional()
                .orElseThrow(() -> new EntityNotFoundException("Not found: " + id));
    }

    private List<Payment> payments(String table, String column, String withheld, UUID id) {
        return jdbc.sql("""
                        SELECT id, payment_date AS date, amount, %s AS pph23_withheld, payment_method AS method,
                               reference_number AS reference, id_transaction AS transaction_id
                        FROM %s WHERE %s = :id ORDER BY payment_date, created_at""".formatted(withheld, table, column))
                .param("id", id).query(Payment.class).list();
    }

    /** Entries of the document and of its payments, plus an entry linked by hand. */
    private List<EntryRef> entries(String type, String paymentType, String table, UUID id) {
        return jdbc.sql("""
                        SELECT t.id AS transaction_id, t.transaction_number AS number, t.status, t.transaction_date AS date, t.amount
                        FROM transactions t
                        WHERE t.deleted_at IS NULL AND ((t.source_document_type IN (:types) AND t.source_document_id = :id)
                           OR t.id = (SELECT id_transaction FROM %s WHERE id = :id))
                        ORDER BY t.transaction_date, t.created_at""".formatted(table))
                .param("types", List.of(type, paymentType)).param("id", id).query(EntryRef.class).list();
    }

    /** By day, then in the order the steps happen: a payment has a date only and must not come before "made". */
    static final Comparator<Event> TIMELINE = Comparator.<Event, LocalDate>comparing(e -> e.at().toLocalDate())
            .thenComparingInt(e -> List.of("CREATED", "APPROVED", "SENT", "ACCEPTED", "REJECTED", "PAYMENT", "PAID",
                    "CANCELLED").indexOf(e.type()))
            .thenComparing(Event::at);

    private static void event(List<Event> events, LocalDateTime at, String type, String text) {
        if (at != null) {
            events.add(new Event(at, type, text));
        }
    }

    private List<Event> invoiceTimeline(UUID id, List<Payment> payments) {
        record At(LocalDateTime createdAt, LocalDateTime sentAt, LocalDateTime paidAt, LocalDateTime cancelledAt) {}
        At at = jdbc.sql("""
                        SELECT created_at, sent_at, paid_at, CASE WHEN status = 'CANCELLED' THEN updated_at END AS cancelled_at
                        FROM invoices WHERE id = :id""").param("id", id).query(At.class).single();
        List<Event> events = new ArrayList<>();
        event(events, at.createdAt(), "CREATED", "Invoice made");
        event(events, at.sentAt(), "SENT", "Marked as sent");
        payments.forEach(p -> event(events, p.date().atStartOfDay(), "PAYMENT", "Payment recorded"));
        event(events, at.paidAt(), "PAID", "Paid in full");
        event(events, at.cancelledAt(), "CANCELLED", "Cancelled");
        events.sort(TIMELINE);
        return events;
    }

    private List<Event> quoteTimeline(UUID id) {
        record At(LocalDateTime createdAt, LocalDateTime sentAt, LocalDateTime acceptedAt, LocalDateTime rejectedAt) {}
        At at = jdbc.sql("SELECT created_at, sent_at, accepted_at, rejected_at FROM quotations WHERE id = :id")
                .param("id", id).query(At.class).single();
        List<Event> events = new ArrayList<>();
        event(events, at.createdAt(), "CREATED", "Quote made");
        event(events, at.sentAt(), "SENT", "Marked as sent");
        event(events, at.acceptedAt(), "ACCEPTED", "Accepted");
        event(events, at.rejectedAt(), "REJECTED", "Rejected");
        events.sort(TIMELINE);
        return events;
    }

    private static List<String> allowed(Map<String, String> actions, Predicate<String> offered) {
        return actions.entrySet().stream()
                .filter(e -> offered.test(e.getKey()) && NumaAccess.can(e.getValue()))
                .map(Map.Entry::getKey)
                .toList();
    }

    private static List<String> invoiceActions(SalesRow row, List<Payment> payments) {
        Map<String, String> actions = new LinkedHashMap<>();
        actions.put("EDIT", Permission.INVOICE_EDIT);
        actions.put("SEND", Permission.INVOICE_SEND);
        actions.put("RECORD_PAYMENT", Permission.INVOICE_MARK_PAID);
        actions.put("CANCEL", Permission.INVOICE_EDIT);
        actions.put("DELETE", Permission.INVOICE_EDIT);
        String stage = row.stage();
        List<String> names = switch (stage) {
            case "INVOICE_DRAFT" -> List.of("EDIT", "SEND", "CANCEL", "DELETE");
            case "CANCELLED" -> List.of("DELETE");
            case "PAID" -> List.of();
            default -> payments.isEmpty() ? List.of("RECORD_PAYMENT", "CANCEL") : List.of("RECORD_PAYMENT");
        };
        return allowed(actions, names::contains);
    }

    private static List<String> quoteActions(SalesRow row) {
        Map<String, String> actions = new LinkedHashMap<>();
        actions.put("EDIT", Permission.INVOICE_EDIT);
        actions.put("SEND", Permission.INVOICE_SEND);
        actions.put("ACCEPT", Permission.INVOICE_EDIT);
        actions.put("REJECT", Permission.INVOICE_EDIT);
        actions.put("CONVERT", Permission.INVOICE_CREATE);
        actions.put("DUPLICATE", Permission.INVOICE_EDIT);
        actions.put("DELETE", Permission.INVOICE_EDIT);
        List<String> names = new ArrayList<>(List.of("DUPLICATE"));
        if (row.linkedInvoiceNumber() == null) {
            switch (row.stage()) {
                case "QUOTE_DRAFT" -> names.addAll(List.of("EDIT", "SEND", "DELETE"));
                case "QUOTE_SENT", "QUOTE_EXPIRED" -> names.addAll(List.of("ACCEPT", "REJECT", "CONVERT"));
                case "QUOTE_ACCEPTED" -> names.add("CONVERT");
                default -> { /* rejected: duplicate only */ }
            }
        }
        return allowed(actions, names::contains);
    }

    // ---------- bills ----------

    private static final String BILL_ROWS = """
            WITH rows AS (
                SELECT b.id, b.bill_number AS number, b.vendor_invoice_number, v.id AS vendor_id, v.name AS vendor_name,
                       (SELECT l.description FROM bill_lines l WHERE l.id_bill = b.id ORDER BY l.line_order LIMIT 1) AS title,
                       b.bill_date AS date, b.due_date AS due, b.amount + b.tax_amount AS total,
                       CASE WHEN b.status IN ('APPROVED', 'PARTIAL', 'OVERDUE') THEN b.amount + b.tax_amount - p.paid ELSE 0 END AS balance,
                       CASE WHEN b.status IN ('DRAFT', 'CANCELLED', 'PAID') THEN b.status
                            WHEN b.due_date < :today THEN 'OVERDUE'
                            WHEN p.paid > 0 THEN 'PARTLY_PAID' ELSE 'TO_PAY' END AS stage
                FROM bills b
                JOIN vendors v ON v.id = b.id_vendor
                CROSS JOIN LATERAL (SELECT COALESCE(SUM(amount), 0) AS paid FROM bill_payments WHERE id_bill = b.id) p
            )""";

    public Listing<BillRow> bills(Filter filter, int page, int size) {
        NumaSql.Where where = where(filter, "vendor_name", "vendor_id");
        return listing(BILL_ROWS, where, BILL_GROUPS, filter.group(), page, size, NumaDocuments::billRow,
                paidThisMonth("bill_payments p JOIN bills d ON d.id = p.id_bill", "d.id_vendor", filter.partyId()));
    }

    private static BillRow billRow(ResultSet rs) throws SQLException {
        return new BillRow(rs.getObject("id", UUID.class), rs.getString("number"), rs.getString("vendor_invoice_number"),
                rs.getObject("vendor_id", UUID.class), rs.getString("vendor_name"), rs.getString("title"),
                rs.getObject("date", LocalDate.class), rs.getObject("due", LocalDate.class), rs.getBigDecimal("total"),
                rs.getBigDecimal("balance"), rs.getString("stage"));
    }

    public BillDetail billDetail(UUID id) {
        BillRow row = jdbc.sql(BILL_ROWS + " SELECT * FROM rows WHERE id = :id")
                .param("today", NumaSql.today()).param("id", id).query((rs, n) -> billRow(rs)).optional()
                .orElseThrow(() -> new EntityNotFoundException("Bill not found: " + id));
        String notes = (String) jdbc.sql("SELECT notes FROM bills WHERE id = :id").param("id", id)
                .query().singleRow().get("notes");
        List<Line> lines = jdbc.sql("""
                        SELECT description, quantity, unit_price, tax_rate, tax_amount, amount, id_product AS product_id,
                               CAST(NULL AS uuid) AS income_account_id, id_expense_account AS expense_account_id
                        FROM bill_lines WHERE id_bill = :id ORDER BY line_order""")
                .param("id", id).query(Line.class).list();
        List<Payment> payments = payments("bill_payments", "id_bill", "0", id);
        List<EntryRef> entries = entries("BILL", "BILL_PAYMENT", "bills", id);

        record At(LocalDateTime createdAt, LocalDateTime approvedAt, LocalDateTime paidAt, LocalDateTime cancelledAt) {}
        At at = jdbc.sql("""
                        SELECT created_at, approved_at, paid_at, CASE WHEN status = 'CANCELLED' THEN updated_at END AS cancelled_at
                        FROM bills WHERE id = :id""").param("id", id).query(At.class).single();
        List<Event> events = new ArrayList<>();
        event(events, at.createdAt(), "CREATED", "Bill made");
        event(events, at.approvedAt(), "APPROVED", "Approved");
        payments.forEach(p -> event(events, p.date().atStartOfDay(), "PAYMENT", "Payment recorded"));
        event(events, at.paidAt(), "PAID", "Paid in full");
        event(events, at.cancelledAt(), "CANCELLED", "Cancelled");
        events.sort(TIMELINE);

        Map<String, String> actions = new LinkedHashMap<>();
        actions.put("EDIT", Permission.BILL_EDIT);
        actions.put("APPROVE", Permission.BILL_APPROVE);
        actions.put("RECORD_PAYMENT", Permission.BILL_MARK_PAID);
        actions.put("CANCEL", Permission.BILL_EDIT);
        actions.put("DELETE", Permission.BILL_EDIT);
        List<String> names = switch (row.stage()) {
            case "DRAFT" -> List.of("EDIT", "APPROVE", "CANCEL", "DELETE");
            case "CANCELLED" -> List.of("DELETE");
            case "PAID" -> List.of();
            default -> payments.isEmpty() ? List.of("RECORD_PAYMENT", "CANCEL") : List.of("RECORD_PAYMENT");
        };

        BigDecimal subtotal = lines.stream().map(Line::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal tax = lines.stream().map(Line::taxAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<NumaTransactions.DocumentRef> documents = new ArrayList<>(jdbc.sql("""
                        SELECT id, original_filename AS name, content_type, file_size AS size FROM documents
                        WHERE deleted_at IS NULL AND id_bill = :id ORDER BY uploaded_at""")
                .param("id", id).query(NumaTransactions.DocumentRef.class).list());
        documents.addAll(transactions.documents(entries.stream().map(EntryRef::transactionId).toList()));
        return new BillDetail(row, party("vendors", row.vendorId()), lines, subtotal, tax, notes, payments, entries,
                documents, events,
                allowed(actions, names::contains));
    }

    // ---------- open items ----------

    /** What customers owe (receivable) or what the company owes vendors, as of a date. */
    public OpenItems openItems(boolean receivable, LocalDate asOf) {
        LocalDate date = asOf == null ? NumaSql.today() : asOf;
        String sql = """
                SELECT d.id, d.%1$s_number AS number, d.%1$s_date AS date, d.due_date AS due, d.amount + d.tax_amount AS total,
                       p.paid, d.status, x.id AS party_id, x.code, x.name
                FROM %1$ss d
                JOIN %2$ss x ON x.id = d.id_%2$s
                CROSS JOIN LATERAL (SELECT COALESCE(SUM(amount), 0) AS paid FROM %1$s_payments
                                    WHERE id_%1$s = d.id AND payment_date <= :asOf) p
                WHERE d.%1$s_date <= :asOf AND d.amount + d.tax_amount > p.paid
                  AND (d.status IN (%3$s) OR (d.status = 'PAID' AND CAST(d.paid_at AS date) > :asOf))
                ORDER BY d.due_date, d.%1$s_number""".formatted(receivable ? "invoice" : "bill",
                receivable ? "client" : "vendor",
                receivable ? "'SENT', 'PARTIAL', 'OVERDUE'" : "'APPROVED', 'PARTIAL', 'OVERDUE'");

        record Raw(UUID id, String number, LocalDate date, LocalDate due, BigDecimal total, BigDecimal paid,
                   String status, UUID partyId, String code, String name) {}
        Map<UUID, List<Raw>> byParty = new LinkedHashMap<>();
        jdbc.sql(sql).param("asOf", date).query(Raw.class).list()
                .forEach(r -> byParty.computeIfAbsent(r.partyId(), k -> new ArrayList<>()).add(r));

        List<OpenParty> parties = new ArrayList<>();
        for (List<Raw> rows : byParty.values()) {
            List<OpenDocument> documents = rows.stream().map(r -> {
                long late = Math.max(0, ChronoUnit.DAYS.between(r.due(), date));
                String status = late > 0 ? "OVERDUE" : r.paid().signum() > 0 ? "PARTLY_PAID"
                        : receivable ? "INVOICE_SENT" : "TO_PAY";
                return new OpenDocument(r.id(), r.number(), r.date(), r.due(), r.total(), r.paid(),
                        r.total().subtract(r.paid()), late, status);
            }).toList();
            Buckets buckets = buckets(documents);
            parties.add(new OpenParty(rows.getFirst().partyId(), rows.getFirst().code(), rows.getFirst().name(),
                    sum(documents, d -> true), sum(documents, d -> d.daysOverdue() > 0),
                    documents.stream().map(OpenDocument::due).min(Comparator.naturalOrder()).orElse(null),
                    buckets, documents));
        }
        parties.sort(Comparator.comparing(OpenParty::overdue).thenComparing(OpenParty::total).reversed());
        List<OpenDocument> all = parties.stream().flatMap(p -> p.documents().stream()).toList();
        BigDecimal total = sum(all, d -> true);
        BigDecimal ledger = ledgerBalance(receivable, date);
        return new OpenItems(total, buckets(all), ledger, ledger == null ? null : ledger.subtract(total), parties);
    }

    private static BigDecimal sum(List<OpenDocument> documents, Predicate<OpenDocument> filter) {
        return documents.stream().filter(filter).map(OpenDocument::balance).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static Buckets buckets(List<OpenDocument> documents) {
        return new Buckets(
                sum(documents, d -> d.daysOverdue() == 0),
                sum(documents, d -> d.daysOverdue() >= 1 && d.daysOverdue() <= 30),
                sum(documents, d -> d.daysOverdue() >= 31 && d.daysOverdue() <= 60),
                sum(documents, d -> d.daysOverdue() >= 61 && d.daysOverdue() <= 90),
                sum(documents, d -> d.daysOverdue() > 90));
    }

    private BigDecimal ledgerBalance(boolean receivable, LocalDate asOf) {
        var config = companyConfigService.getConfig();
        UUID account = receivable ? config.getReceivableAccountId() : config.getPayableAccountId();
        if (account == null) {
            return null;
        }
        return jdbc.sql("WITH " + NumaSql.POSTED + " SELECT COALESCE(SUM(" + (receivable ? "dr - cr" : "cr - dr")
                        + "), 0) FROM posted WHERE acc = :acc AND d <= :asOf")
                .param("acc", account).param("asOf", asOf).query(BigDecimal.class).single();
    }

    // ---------- customer and vendor pages ----------

    public PartyOverview<SalesRow> client(UUID id) {
        List<SalesRow> documents = jdbc.sql(SALES_ROWS + " SELECT * FROM rows WHERE client_id = :id ORDER BY date DESC, number DESC")
                .param("today", NumaSql.today()).param("id", id).query((rs, n) -> salesRow(rs)).list();
        return overview("client", "clients", "invoice", id, documents,
                documents.stream().filter(d -> INVOICE.equals(d.kind()))
                        .map(d -> new Sum(d.stage(), d.total(), d.balance())).toList());
    }

    public PartyOverview<BillRow> vendor(UUID id) {
        List<BillRow> documents = jdbc.sql(BILL_ROWS + " SELECT * FROM rows WHERE vendor_id = :id ORDER BY date DESC, number DESC")
                .param("today", NumaSql.today()).param("id", id).query((rs, n) -> billRow(rs)).list();
        return overview("vendor", "vendors", "bill", id, documents,
                documents.stream().map(d -> new Sum(d.stage(), d.total(), d.balance())).toList());
    }

    private record Sum(String stage, BigDecimal total, BigDecimal balance) {}

    private <T> PartyOverview<T> overview(String role, String table, String document, UUID id, List<T> documents,
                                          List<Sum> sums) {
        Party party = party(table, id);
        BigDecimal billed = sums.stream()
                .filter(s -> !s.stage().endsWith("DRAFT") && !"CANCELLED".equals(s.stage()))
                .map(Sum::total).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal open = sums.stream().map(Sum::balance).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal overdue = sums.stream().filter(s -> "OVERDUE".equals(s.stage()))
                .map(Sum::balance).reduce(BigDecimal.ZERO, BigDecimal::add);
        String join = "%1$s_payments p JOIN %1$ss d ON d.id = p.id_%1$s WHERE d.id_%2$s = :id".formatted(document, role);
        BigDecimal paid = jdbc.sql("SELECT COALESCE(SUM(p.amount), 0) FROM " + join)
                .param("id", id).query(BigDecimal.class).single();
        // Days from the document date to its last payment.
        Number days = (Number) jdbc.sql("""
                        SELECT ROUND(AVG(last - issued)) AS days FROM (
                            SELECT MAX(p.payment_date) AS last, d.%s_date AS issued FROM %s AND d.status = 'PAID'
                            GROUP BY d.id) x""".formatted(document, join))
                .param("id", id).query().singleRow().get("days");

        record M(String month, BigDecimal billed, BigDecimal paid) {}
        YearMonth end = YearMonth.from(NumaSql.today());
        Map<String, Month> months = new LinkedHashMap<>();
        for (int i = 11; i >= 0; i--) {
            String month = end.minusMonths(i).toString();
            months.put(month, new Month(month, BigDecimal.ZERO, BigDecimal.ZERO));
        }
        jdbc.sql("""
                        SELECT month, SUM(billed) AS billed, SUM(paid) AS paid FROM (
                            SELECT to_char(%1$s_date, 'YYYY-MM') AS month, amount + tax_amount AS billed, 0 AS paid
                            FROM %1$ss WHERE id_%2$s = :id AND status NOT IN ('DRAFT', 'CANCELLED')
                            UNION ALL
                            SELECT to_char(p.payment_date, 'YYYY-MM'), 0, p.amount FROM %3$s
                        ) x GROUP BY month""".formatted(document, role, join))
                .param("id", id).query(M.class).list()
                .forEach(m -> months.computeIfPresent(m.month(), (k, v) -> new Month(k, m.billed(), m.paid())));

        return new PartyOverview<>("client".equals(role) ? party : null,
                "vendor".equals(role) ? party : null, billed, paid, open, overdue,
                days == null ? null : days.longValue(), List.copyOf(months.values()), documents);
    }
}
