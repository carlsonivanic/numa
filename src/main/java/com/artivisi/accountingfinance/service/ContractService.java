package com.artivisi.accountingfinance.service;

import com.artivisi.accountingfinance.entity.Contract;
import com.artivisi.accountingfinance.entity.Document;
import com.artivisi.accountingfinance.entity.Invoice;
import com.artivisi.accountingfinance.entity.Transaction;
import com.artivisi.accountingfinance.enums.EvidenceType;
import com.artivisi.accountingfinance.repository.ClientRepository;
import com.artivisi.accountingfinance.repository.ContractRepository;
import com.artivisi.accountingfinance.repository.InvoiceRepository;
import com.artivisi.accountingfinance.repository.TransactionRepository;
import com.artivisi.accountingfinance.repository.VendorRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contract register: entries, their file, and links to invoices and transactions. */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class ContractService {

    private final ContractRepository contractRepository;
    private final ClientRepository clientRepository;
    private final VendorRepository vendorRepository;
    private final InvoiceRepository invoiceRepository;
    private final TransactionRepository transactionRepository;
    private final DocumentService documentService;

    public record ContractData(String contractNumber, String title, UUID clientId, UUID vendorId, LocalDate startDate,
                               LocalDate endDate, BigDecimal contractValue, String notes) {}

    @Transactional(readOnly = true)
    public Contract findById(UUID id) {
        return loadContract(id);
    }

    private Contract loadContract(UUID id) {
        return contractRepository.findWithParties(id)
                .orElseThrow(() -> new EntityNotFoundException("Contract not found: " + id));
    }

    @Transactional(readOnly = true)
    public List<Invoice> linkedInvoices(UUID contractId) {
        return invoiceRepository.findByContractId(contractId);
    }

    @Transactional(readOnly = true)
    public List<Transaction> linkedTransactions(UUID contractId) {
        return transactionRepository.findByContractId(contractId);
    }

    public Contract create(ContractData data, String username) {
        String number = requireText(data.contractNumber(), "Enter the contract number");
        if (contractRepository.existsByContractNumber(number)) {
            throw new IllegalStateException("Contract number " + number + " is already used");
        }
        Contract contract = new Contract();
        contract.setCreatedBy(username);
        apply(contract, data, number);
        Contract saved = contractRepository.save(contract);
        log.info("Contract {} registered", com.artivisi.accountingfinance.security.LogSanitizer.sanitize(saved.getContractNumber()));
        return saved;
    }

    public Contract update(UUID id, ContractData data) {
        Contract contract = loadContract(id);
        String number = requireText(data.contractNumber(), "Enter the contract number");
        if (contractRepository.existsByContractNumberAndIdNot(number, id)) {
            throw new IllegalStateException("Contract number " + number + " is already used");
        }
        boolean counterpartyChanged = !java.util.Objects.equals(data.clientId(), contract.getClient() != null ? contract.getClient().getId() : null)
                || !java.util.Objects.equals(data.vendorId(), contract.getVendor() != null ? contract.getVendor().getId() : null);
        if (counterpartyChanged && !invoiceRepository.findByContractId(id).isEmpty()) {
            throw new IllegalStateException("Remove the linked invoices before you change the customer or vendor");
        }
        apply(contract, data, number);
        return contractRepository.save(contract);
    }

    /** Stores the contract file. A replaced file stays stored and keeps its history in the documents table. */
    public Contract attachFile(UUID id, MultipartFile file, String username) throws IOException {
        Contract contract = loadContract(id);
        Document document = documentService.upload(file, username);
        document.setEvidenceType(EvidenceType.CONTRACT);
        contract.setDocument(document);
        return contractRepository.save(contract);
    }

    public void linkInvoice(UUID contractId, String invoiceNumber) {
        Contract contract = loadContract(contractId);
        if (contract.getClient() == null) {
            throw new IllegalStateException("You can link invoices to customer contracts only");
        }
        Invoice invoice = invoiceRepository.findByInvoiceNumber(requireText(invoiceNumber, "Enter the invoice number"))
                .orElseThrow(() -> new EntityNotFoundException("Invoice " + invoiceNumber.trim() + " not found"));
        if (!invoice.getClient().getId().equals(contract.getClient().getId())) {
            throw new IllegalStateException("Invoice " + invoice.getInvoiceNumber() + " belongs to another customer");
        }
        if (invoice.getContract() != null && !invoice.getContract().getId().equals(contractId)) {
            throw new IllegalStateException("Invoice " + invoice.getInvoiceNumber() + " is already linked to contract "
                    + invoice.getContract().getContractNumber());
        }
        invoice.setContract(contract);
        invoiceRepository.save(invoice);
    }

    public void unlinkInvoice(UUID contractId, UUID invoiceId) {
        Invoice invoice = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> new EntityNotFoundException("Invoice not found: " + invoiceId));
        if (invoice.getContract() == null || !invoice.getContract().getId().equals(contractId)) {
            throw new IllegalStateException("Invoice " + invoice.getInvoiceNumber() + " is not linked to this contract");
        }
        invoice.setContract(null);
        invoiceRepository.save(invoice);
    }

    public void linkTransaction(UUID contractId, String transactionNumber) {
        Contract contract = loadContract(contractId);
        Transaction transaction = transactionRepository.findByTransactionNumber(
                        requireText(transactionNumber, "Enter the entry number"))
                .orElseThrow(() -> new EntityNotFoundException("Entry " + transactionNumber.trim() + " not found"));
        if (transaction.getContract() != null && !transaction.getContract().getId().equals(contractId)) {
            throw new IllegalStateException("Entry " + transaction.getTransactionNumber() + " is already linked to contract "
                    + transaction.getContract().getContractNumber());
        }
        transaction.setContract(contract);
        transactionRepository.save(transaction);
    }

    public void unlinkTransaction(UUID contractId, UUID transactionId) {
        Transaction transaction = transactionRepository.findById(transactionId)
                .orElseThrow(() -> new EntityNotFoundException("Entry not found: " + transactionId));
        if (transaction.getContract() == null || !transaction.getContract().getId().equals(contractId)) {
            throw new IllegalStateException("Entry " + transaction.getTransactionNumber() + " is not linked to this contract");
        }
        transaction.setContract(null);
        transactionRepository.save(transaction);
    }

    private void apply(Contract contract, ContractData data, String number) {
        if ((data.clientId() == null) == (data.vendorId() == null)) {
            throw new IllegalArgumentException("Choose a customer or a vendor, not both");
        }
        if (data.startDate() == null) {
            throw new IllegalArgumentException("Enter the start date");
        }
        if (data.endDate() != null && data.endDate().isBefore(data.startDate())) {
            throw new IllegalArgumentException("The end date is before the start date");
        }
        if (data.contractValue() != null && data.contractValue().signum() < 0) {
            throw new IllegalArgumentException("The contract value cannot be negative");
        }
        contract.setContractNumber(number);
        contract.setTitle(requireText(data.title(), "Enter the title"));
        contract.setClient(data.clientId() == null ? null : clientRepository.findById(data.clientId())
                .orElseThrow(() -> new EntityNotFoundException("Customer not found: " + data.clientId())));
        contract.setVendor(data.vendorId() == null ? null : vendorRepository.findById(data.vendorId())
                .orElseThrow(() -> new EntityNotFoundException("Vendor not found: " + data.vendorId())));
        contract.setStartDate(data.startDate());
        contract.setEndDate(data.endDate());
        contract.setContractValue(data.contractValue());
        contract.setNotes(data.notes() == null || data.notes().isBlank() ? null : data.notes().trim());
    }

    private static String requireText(String value, String message) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(message);
        }
        return value.trim();
    }
}
