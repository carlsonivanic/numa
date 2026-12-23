package com.artivisi.accountingfinance.service;

import com.artivisi.accountingfinance.entity.ChartOfAccount;
import com.artivisi.accountingfinance.entity.FiscalAdjustment;
import com.artivisi.accountingfinance.entity.FiscalAdjustmentTransaction;
import com.artivisi.accountingfinance.entity.Transaction;
import com.artivisi.accountingfinance.entity.TransactionFiscalFlag;
import com.artivisi.accountingfinance.enums.FiscalAdjustmentCategory;
import com.artivisi.accountingfinance.enums.FiscalAdjustmentDirection;
import com.artivisi.accountingfinance.enums.FiscalTreatment;
import com.artivisi.accountingfinance.repository.ChartOfAccountRepository;
import com.artivisi.accountingfinance.repository.FiscalAdjustmentRepository;
import com.artivisi.accountingfinance.repository.FiscalAdjustmentTransactionRepository;
import com.artivisi.accountingfinance.repository.TransactionFiscalFlagRepository;
import com.artivisi.accountingfinance.repository.TransactionRepository;
import com.artivisi.accountingfinance.service.event.TransactionVoidedEvent;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Month;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Links between fiscal adjustments and their source transactions, and the transaction-level
 * koreksi fiskal flag (issue #66).
 */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class FiscalAdjustmentLinkService {

    private final FiscalAdjustmentRepository fiscalAdjustmentRepository;
    private final FiscalAdjustmentTransactionRepository linkRepository;
    private final TransactionFiscalFlagRepository flagRepository;
    private final TransactionRepository transactionRepository;
    private final ChartOfAccountRepository accountRepository;

    public record LinkInput(UUID transactionId, BigDecimal amount) {}

    /**
     * Saves the adjustment. {@code links} null keeps the stored links; an empty list removes them.
     * With links, the adjustment amount must equal their sum. Saving clears a pending review.
     */
    @Transactional
    public FiscalAdjustment save(FiscalAdjustment adjustment, List<LinkInput> links) {
        if (links != null) {
            replaceLinks(adjustment, links);
        }
        assertAmountMatchesLinks(adjustment);
        adjustment.setReviewReason(null);
        return fiscalAdjustmentRepository.save(adjustment);
    }

    public FiscalAdjustment findById(UUID id) {
        return fiscalAdjustmentRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Fiscal correction not found: " + id));
    }

    public List<FiscalAdjustmentTransaction> adjustmentsOf(UUID transactionId) {
        return linkRepository.findByTransactionId(transactionId);
    }

    /**
     * A transaction that stays linked keeps its link row (amount updated): removing and re-adding it in
     * one flush would insert before the orphan delete and break uk_fat_adjustment_transaction.
     */
    private void replaceLinks(FiscalAdjustment adjustment, List<LinkInput> links) {
        Map<UUID, FiscalAdjustmentTransaction> existing = new HashMap<>();
        adjustment.getLinks().forEach(l -> existing.put(l.getTransaction().getId(), l));
        List<FiscalAdjustmentTransaction> result = new ArrayList<>();
        Set<UUID> seen = new HashSet<>();
        for (LinkInput input : links) {
            if (input.transactionId() == null) {
                throw new IllegalArgumentException("Each link needs a transactionId");
            }
            if (!seen.add(input.transactionId())) {
                throw new IllegalArgumentException("Entry " + input.transactionId() + " is linked more than once");
            }
            if (input.amount() == null || input.amount().signum() <= 0) {
                throw new IllegalArgumentException("The linked amount of entry " + input.transactionId() + " must be positive");
            }
            Transaction transaction = transactionRepository.findById(input.transactionId())
                    .orElseThrow(() -> new IllegalArgumentException("Entry not found: " + input.transactionId()));
            if (!transaction.isPosted()) {
                throw new IllegalArgumentException("Entry " + transaction.getTransactionNumber()
                        + " has status " + transaction.getStatus() + "; only posted entries can be linked");
            }
            FiscalAdjustmentTransaction link = existing.get(transaction.getId());
            if (link == null) {
                link = new FiscalAdjustmentTransaction();
                link.setFiscalAdjustment(adjustment);
                link.setTransaction(transaction);
            }
            link.setAmount(input.amount());
            result.add(link);
        }
        adjustment.getLinks().retainAll(result);
        for (FiscalAdjustmentTransaction link : result) {
            if (!adjustment.getLinks().contains(link)) {
                adjustment.getLinks().add(link);
            }
        }
    }

    private static void assertAmountMatchesLinks(FiscalAdjustment adjustment) {
        if (adjustment.getLinks().isEmpty()) {
            return;
        }
        BigDecimal sum = adjustment.getLinks().stream().map(FiscalAdjustmentTransaction::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (adjustment.getAmount() == null || sum.compareTo(adjustment.getAmount()) != 0) {
            throw new IllegalArgumentException("Correction amount " + adjustment.getAmount()
                    + " is not equal to the linked entries total " + sum);
        }
    }

    // ==================== void ====================

    /** A voided source transaction puts every adjustment it feeds up for review; amounts stay unchanged. */
    @EventListener
    @Transactional
    public void onTransactionVoided(TransactionVoidedEvent event) {
        Transaction voided = event.transaction();
        for (FiscalAdjustmentTransaction link : linkRepository.findByTransactionId(voided.getId())) {
            FiscalAdjustment adjustment = link.getFiscalAdjustment();
            String reason = "Entry " + voided.getTransactionNumber() + " (" + link.getAmount()
                    + ") was voided on " + voided.getVoidedAt().toLocalDate();
            adjustment.setReviewReason(adjustment.getReviewReason() == null ? reason
                    : adjustment.getReviewReason() + "; " + reason);
            fiscalAdjustmentRepository.save(adjustment);
            log.info("Fiscal adjustment {} needs review: {}", adjustment.getId(), reason);
        }
    }

    // ==================== flags ====================

    public record FlagInput(String accountCode, FiscalAdjustmentCategory adjustmentCategory,
                            FiscalAdjustmentDirection adjustmentDirection, String pasal, String notes) {}

    public List<TransactionFiscalFlag> flagsOf(UUID transactionId) {
        return flagRepository.findByTransactionId(transactionId);
    }

    public List<TransactionFiscalFlag> flagsInYear(int year) {
        return flagRepository.findByTransactionDateBetween(LocalDate.of(year, Month.JANUARY, 1), LocalDate.of(year, Month.DECEMBER, 31));
    }

    /** Creates or replaces the flag of the transaction on the account. */
    @Transactional
    public TransactionFiscalFlag setFlag(UUID transactionId, FlagInput input) {
        Transaction transaction = transactionRepository.findById(transactionId)
                .orElseThrow(() -> new EntityNotFoundException("Entry not found: " + transactionId));
        if (!transaction.isPosted()) {
            throw new IllegalStateException("Entry " + transaction.getTransactionNumber() + " has status "
                    + transaction.getStatus() + "; fiscal corrections are only for posted entries");
        }
        if (input.accountCode() == null || input.accountCode().isBlank()) {
            throw new IllegalArgumentException("Enter the account code");
        }
        if (input.adjustmentCategory() == null || input.adjustmentDirection() == null) {
            throw new IllegalArgumentException("Choose the category and direction of the correction");
        }
        if (input.pasal() == null || input.pasal().isBlank()) {
            throw new IllegalArgumentException("Enter the legal article (Pasal)");
        }
        ChartOfAccount account = accountRepository.findByAccountCode(input.accountCode())
                .orElseThrow(() -> new IllegalArgumentException("Account not found: " + input.accountCode()));
        FiscalTreatment treatment = account.getFiscalTreatment();
        if (treatment == FiscalTreatment.NON_DEDUCTIBLE || treatment == FiscalTreatment.CONDITIONAL) {
            throw new IllegalArgumentException("Account " + account.getAccountCode() + " already has fiscal treatment "
                    + treatment + "; its balance is corrected per account, so you do not need to mark the entry");
        }
        if (amountOn(transaction, account).signum() == 0) {
            throw new IllegalArgumentException("Entry " + transaction.getTransactionNumber()
                    + " has no journal line on account " + account.getAccountCode());
        }
        TransactionFiscalFlag flag = flagRepository.findByTransactionIdAndAccountId(transactionId, account.getId())
                .orElseGet(TransactionFiscalFlag::new);
        flag.setTransaction(transaction);
        flag.setAccount(account);
        flag.setAdjustmentCategory(input.adjustmentCategory());
        flag.setAdjustmentDirection(input.adjustmentDirection());
        flag.setPasal(input.pasal().trim());
        flag.setNotes(input.notes());
        return flagRepository.save(flag);
    }

    @Transactional
    public void deleteFlag(UUID transactionId, String accountCode) {
        ChartOfAccount account = accountRepository.findByAccountCode(accountCode)
                .orElseThrow(() -> new IllegalArgumentException("Account not found: " + accountCode));
        TransactionFiscalFlag flag = flagRepository.findByTransactionIdAndAccountId(transactionId, account.getId())
                .orElseThrow(() -> new EntityNotFoundException("This entry is not marked for fiscal correction on account " + accountCode));
        flagRepository.delete(flag);
    }

    /** Absolute net of the transaction's journal lines on the account (debit minus credit). */
    public static BigDecimal amountOn(Transaction transaction, ChartOfAccount account) {
        return transaction.getJournalEntries().stream()
                .filter(e -> e.getAccount().getId().equals(account.getId()))
                .map(e -> e.getDebitAmount().subtract(e.getCreditAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .abs();
    }

}
