package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.dto.JournalEntryRequest;
import com.artivisi.accountingfinance.dto.JournalEntryRequest.JournalLineRequest;
import com.artivisi.accountingfinance.entity.Bill;
import com.artivisi.accountingfinance.entity.BillPayment;
import com.artivisi.accountingfinance.entity.ChartOfAccount;
import com.artivisi.accountingfinance.entity.Invoice;
import com.artivisi.accountingfinance.entity.InvoicePayment;
import com.artivisi.accountingfinance.entity.JournalEntry;
import com.artivisi.accountingfinance.entity.Transaction;
import com.artivisi.accountingfinance.enums.PaymentMethod;
import com.artivisi.accountingfinance.enums.VoidReason;
import com.artivisi.accountingfinance.repository.BillPaymentRepository;
import com.artivisi.accountingfinance.repository.ChartOfAccountRepository;
import com.artivisi.accountingfinance.repository.InvoicePaymentRepository;
import com.artivisi.accountingfinance.repository.TransactionRepository;
import com.artivisi.accountingfinance.repository.WithholdingPaymentRepository;
import com.artivisi.accountingfinance.security.CurrentUser;
import com.artivisi.accountingfinance.security.Permission;
import com.artivisi.accountingfinance.service.BillService;
import com.artivisi.accountingfinance.service.CompanyConfigService;
import com.artivisi.accountingfinance.service.FiscalPeriodService;
import com.artivisi.accountingfinance.service.InvoiceService;
import com.artivisi.accountingfinance.service.TransactionApiService;
import com.artivisi.accountingfinance.service.TransactionService;
import com.artivisi.accountingfinance.service.WithholdingAccountResolver;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityNotFoundException;
import jakarta.persistence.LockModeType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * The Numa actions that write to the books: send and approve post the document entry (L3), payments get
 * their own entry (L2), and money in/out/transfer is one posted entry. Each call is one DB transaction.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class NumaBooks {

    private static final String INVOICE_PAYMENT = "INVOICE_PAYMENT";
    private static final String BILL_PAYMENT = "BILL_PAYMENT";

    public enum MoneyKind { IN, OUT, TRANSFER }

    public record MoneyRequest(
            @NotNull MoneyKind kind,
            @NotNull LocalDate date,
            @NotNull @Positive @Digits(integer = 17, fraction = 2) BigDecimal amount,
            @NotNull UUID accountId,
            UUID categoryId,
            UUID toAccountId,
            @NotBlank @Size(max = 500) String description,
            String notes,
            @Size(max = 100) String referenceNumber,
            Boolean saveAsDraft) {}

    public record PaymentRequest(
            @NotNull LocalDate date,
            @NotNull @Positive @Digits(integer = 17, fraction = 2) BigDecimal amount,
            UUID accountId,
            Boolean alreadyInBooks,
            PaymentMethod method, // default TRANSFER
            @DecimalMin("0") @Digits(integer = 17, fraction = 2) BigDecimal pph23Withheld,
            @Size(max = 100) String reference,
            String notes) {}

    private final InvoiceService invoiceService;
    private final BillService billService;
    private final TransactionService transactionService;
    private final TransactionApiService transactionApiService;
    private final CompanyConfigService companyConfigService;
    private final FiscalPeriodService fiscalPeriodService;
    private final WithholdingAccountResolver withholdingAccountResolver;
    private final TransactionRepository transactionRepository;
    private final ChartOfAccountRepository accountRepository;
    private final InvoicePaymentRepository invoicePaymentRepository;
    private final BillPaymentRepository billPaymentRepository;
    private final WithholdingPaymentRepository withholdingPaymentRepository;
    private final EntityManager entityManager;

    // ---------- documents ----------

    public void sendInvoice(UUID id) {
        invoiceService.send(id);
        postDrafts("INVOICE", id);
    }

    public void approveBill(UUID id) {
        billService.approve(id);
        postDrafts("BILL", id);
    }

    public void cancelInvoice(UUID id) {
        requireVoidIfPosted("INVOICE", id);
        invoiceService.cancel(id);
    }

    public void cancelBill(UUID id) {
        requireVoidIfPosted("BILL", id);
        billService.cancel(id);
    }

    private List<Transaction> entriesOf(String type, UUID id) {
        return transactionRepository.findBySourceDocumentTypeAndSourceDocumentIdOrderByTransactionDateAsc(type, id);
    }

    /** Without TRANSACTION_POST the entry stays a draft; the document shows it as such. */
    private void postDrafts(String type, UUID id) {
        if (!NumaAccess.can(Permission.TRANSACTION_POST)) {
            return;
        }
        for (Transaction entry : entriesOf(type, id)) {
            if (entry.isDraft()) {
                transactionService.post(entry.getId(), CurrentUser.name());
            }
        }
    }

    private void requireVoidIfPosted(String type, UUID id) {
        if (entriesOf(type, id).stream().anyMatch(Transaction::isPosted)) {
            NumaAccess.require(Permission.TRANSACTION_VOID);
        }
    }

    // ---------- payments ----------

    public UUID recordInvoicePayment(UUID invoiceId, PaymentRequest request, String idempotencyKey) {
        Invoice invoice = entityManager.find(Invoice.class, invoiceId, LockModeType.PESSIMISTIC_WRITE);
        if (invoice == null) {
            throw new EntityNotFoundException("Invoice not found: " + invoiceId);
        }
        String key = key(idempotencyKey);
        if (key != null) {
            var replay = invoicePaymentRepository.findByIdempotencyKey(key);
            if (replay.isPresent()) {
                if (!replay.get().getInvoice().getId().equals(invoiceId)) {
                    throw new IllegalStateException("This request key was used for another payment.");
                }
                return replay.get().getId();
            }
        }
        BigDecimal withheld = request.pph23Withheld() == null ? BigDecimal.ZERO : request.pph23Withheld();
        InvoicePayment payment = new InvoicePayment();
        payment.setPaymentDate(request.date());
        payment.setAmount(request.amount());
        payment.setPph23Withheld(withheld);
        payment.setPaymentMethod(request.method() == null ? PaymentMethod.TRANSFER : request.method());
        payment.setReferenceNumber(request.reference());
        payment.setNotes(request.notes());
        payment.setIdempotencyKey(key);
        requireWithinOpen(request.amount(), invoice.getTotalAmount().subtract(invoicePaymentRepository.sumPaymentsByInvoiceId(invoiceId)));
        invoiceService.recordPayment(invoiceId, payment);

        if (!Boolean.TRUE.equals(request.alreadyInBooks())) {
            UUID money = cashAccount(request.accountId()).getId();
            UUID receivable = configured(companyConfigService.getConfig().getReceivableAccount(), "receivable");
            List<JournalLineRequest> lines = new ArrayList<>();
            BigDecimal cash = request.amount().subtract(withheld);
            if (cash.signum() > 0) {
                lines.add(debit(money, cash));
            }
            if (withheld.signum() > 0) {
                lines.add(debit(withholdingAccountResolver.taxCreditPph23Account().getId(), withheld));
            }
            lines.add(credit(receivable, request.amount()));
            payment.setTransaction(book(request.date(),
                    "Payment for invoice " + invoice.getInvoiceNumber() + " - " + invoice.getClient().getName(),
                    request.reference(), lines, INVOICE_PAYMENT, invoiceId));
        }
        return payment.getId();
    }

    public UUID recordBillPayment(UUID billId, PaymentRequest request, String idempotencyKey) {
        Bill bill = entityManager.find(Bill.class, billId, LockModeType.PESSIMISTIC_WRITE);
        if (bill == null) {
            throw new EntityNotFoundException("Bill not found: " + billId);
        }
        String key = key(idempotencyKey);
        if (key != null) {
            var replay = billPaymentRepository.findByIdempotencyKey(key);
            if (replay.isPresent()) {
                if (!replay.get().getBill().getId().equals(billId)) {
                    throw new IllegalStateException("This request key was used for another payment.");
                }
                return replay.get().getId();
            }
        }
        if (request.pph23Withheld() != null && request.pph23Withheld().signum() != 0) {
            throw new IllegalArgumentException("Record PPh withheld from a vendor in the Withholding tool.");
        }
        BillPayment payment = new BillPayment();
        payment.setPaymentDate(request.date());
        payment.setAmount(request.amount());
        payment.setPaymentMethod(request.method() == null ? PaymentMethod.TRANSFER : request.method());
        payment.setReferenceNumber(request.reference());
        payment.setNotes(request.notes());
        payment.setIdempotencyKey(key);
        requireWithinOpen(request.amount(), bill.getTotalAmount().subtract(billPaymentRepository.sumPaymentsByBillId(billId)));
        billService.recordPayment(billId, payment);

        if (!Boolean.TRUE.equals(request.alreadyInBooks())) {
            UUID money = cashAccount(request.accountId()).getId();
            UUID payable = configured(companyConfigService.getConfig().getPayableAccount(), "payable");
            payment.setTransaction(book(request.date(),
                    "Payment for bill " + bill.getBillNumber() + " - " + bill.getVendor().getName(),
                    request.reference(),
                    List.of(debit(payable, request.amount()), credit(money, request.amount())),
                    BILL_PAYMENT, billId));
        }
        return payment.getId();
    }

    public void deleteInvoicePayment(UUID invoiceId, UUID paymentId) {
        Transaction entry = invoicePaymentRepository.findById(paymentId)
                .filter(p -> p.getInvoice().getId().equals(invoiceId))
                .orElseThrow(() -> new EntityNotFoundException("Payment not found: " + paymentId))
                .getTransaction();
        invoiceService.reversePayment(invoiceId, paymentId);
        unbook(entry);
    }

    public void deleteBillPayment(UUID billId, UUID paymentId) {
        Transaction entry = billPaymentRepository.findById(paymentId)
                .filter(p -> p.getBill().getId().equals(billId))
                .orElseThrow(() -> new EntityNotFoundException("Payment not found: " + paymentId))
                .getTransaction();
        if (withholdingPaymentRepository.existsByBillPaymentId(paymentId)) {
            throw new IllegalStateException("This payment comes from the Withholding tool. Cancel it there.");
        }
        billService.reversePayment(paymentId);
        unbook(entry);
    }

    private static void requireWithinOpen(BigDecimal amount, BigDecimal open) {
        if (open.signum() > 0 && amount.compareTo(open) > 0) {
            throw new IllegalArgumentException("The payment is more than the open amount (Rp " + open.toPlainString() + ").");
        }
    }

    private void unbook(Transaction entry) {
        if (entry == null) {
            return;
        }
        if (entry.isPosted()) {
            NumaAccess.require(Permission.TRANSACTION_VOID);
            fiscalPeriodService.validatePeriodOpenForPosting(entry.getTransactionDate());
            transactionService.voidTransaction(entry.getId(), VoidReason.CANCELLED, "Payment deleted", CurrentUser.name());
        } else if (entry.isDraft()) {
            transactionService.delete(entry.getId());
        }
    }

    /** A balanced entry, posted when the user may post, otherwise left as a draft. */
    private Transaction book(LocalDate date, String description, String reference, List<JournalLineRequest> lines,
                             String sourceType, UUID sourceId) {
        requireNotFuture(date);
        Transaction entry = transactionApiService.createJournalEntryDraft(
                new JournalEntryRequest(date, shorten(description), null, lines), CurrentUser.name(), sourceType, sourceId);
        entry.setReferenceNumber(reference);
        if (NumaAccess.can(Permission.TRANSACTION_POST)) {
            transactionService.post(entry.getId(), CurrentUser.name());
        }
        return entry;
    }

    // ---------- money in, out, transfer ----------

    public UUID createMoney(MoneyRequest request, String idempotencyKey) {
        String key = key(idempotencyKey);
        if (key != null) {
            var replay = transactionRepository.findByIdempotencyKeyWithJournalEntries(key);
            if (replay.isPresent()) {
                return replay.get().getId();
            }
        }
        Transaction entry = transactionApiService.createJournalEntryDraft(
                new JournalEntryRequest(request.date(), request.description(), null, moneyLines(request)),
                CurrentUser.name(), null, null, key);
        entry.setNotes(request.notes());
        entry.setReferenceNumber(request.referenceNumber());
        postUnlessDraft(entry, request);
        return entry.getId();
    }

    public UUID updateMoney(UUID id, MoneyRequest request) {
        Transaction entry = transactionService.findByIdWithJournalEntries(id);
        if (!entry.isDraft()) {
            throw new IllegalStateException("You can change a draft only.");
        }
        transactionService.assertEditable(id);
        if (entry.getSourceDocumentType() != null || entry.getJournalEntries().size() != 2) {
            throw new IllegalStateException("Change this draft on the page that made it.");
        }
        List<JournalLineRequest> lines = moneyLines(request);
        transactionApiService.validateJournalLines(lines);
        List<JournalEntry> existing = entry.getJournalEntries();
        for (int i = 0; i < 2; i++) {
            existing.get(i).setAccount(accountRepository.getReferenceById(lines.get(i).accountId()));
            existing.get(i).setDebitAmount(lines.get(i).debit());
            existing.get(i).setCreditAmount(lines.get(i).credit());
        }
        entry.setTransactionDate(request.date());
        entry.setAmount(request.amount());
        entry.setDescription(request.description());
        entry.setNotes(request.notes());
        entry.setReferenceNumber(request.referenceNumber());
        postUnlessDraft(entry, request);
        return id;
    }

    private void postUnlessDraft(Transaction entry, MoneyRequest request) {
        if (!Boolean.TRUE.equals(request.saveAsDraft()) && NumaAccess.can(Permission.TRANSACTION_POST)) {
            requireNotFuture(request.date());
            transactionService.post(entry.getId(), CurrentUser.name());
        }
    }

    /** Debit line first, credit line second. */
    private List<JournalLineRequest> moneyLines(MoneyRequest request) {
        UUID account = cashAccount(request.accountId()).getId();
        if (request.kind() == MoneyKind.TRANSFER) {
            UUID to = cashAccount(request.toAccountId()).getId();
            if (to.equals(account)) {
                throw new IllegalArgumentException("Choose two different accounts.");
            }
            return List.of(debit(to, request.amount()), credit(account, request.amount()));
        }
        if (request.categoryId() == null) {
            throw new IllegalArgumentException("Choose a category.");
        }
        ChartOfAccount category = accountRepository.findById(request.categoryId())
                .orElseThrow(() -> new IllegalArgumentException("Category not found."));
        if (Boolean.TRUE.equals(category.getIsCashBank())) {
            throw new IllegalArgumentException("To move money between your accounts, use Move money.");
        }
        return request.kind() == MoneyKind.IN
                ? List.of(debit(account, request.amount()), credit(category.getId(), request.amount()))
                : List.of(debit(category.getId(), request.amount()), credit(account, request.amount()));
    }

    // ---------- helpers ----------

    private ChartOfAccount cashAccount(UUID id) {
        if (id == null) {
            throw new IllegalArgumentException("Choose a bank or cash account.");
        }
        ChartOfAccount account = accountRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Account not found."));
        if (!Boolean.TRUE.equals(account.getIsCashBank())) {
            throw new IllegalArgumentException(account.getAccountName() + " is not a bank or cash account.");
        }
        return account;
    }

    private static UUID configured(ChartOfAccount account, String name) {
        if (account == null) {
            throw new IllegalStateException("Set the " + name + " account in Settings, Company.");
        }
        return account.getId();
    }

    private static void requireNotFuture(LocalDate date) {
        if (date.isAfter(LocalDate.now(ZoneId.systemDefault()))) {
            throw new IllegalArgumentException("The date cannot be in the future.");
        }
    }

    private static String key(String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return null;
        }
        String key = idempotencyKey.trim();
        if (key.length() > 100) {
            throw new IllegalArgumentException("Idempotency-Key is longer than 100 characters.");
        }
        return key;
    }

    private static String shorten(String text) {
        return text.length() <= 500 ? text : text.substring(0, 500);
    }

    private static JournalLineRequest debit(UUID account, BigDecimal amount) {
        return new JournalLineRequest(account, amount, BigDecimal.ZERO);
    }

    private static JournalLineRequest credit(UUID account, BigDecimal amount) {
        return new JournalLineRequest(account, BigDecimal.ZERO, amount);
    }
}
