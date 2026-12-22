package com.artivisi.accountingfinance.service.numa;

import com.artivisi.accountingfinance.entity.ChartOfAccount;
import com.artivisi.accountingfinance.entity.CompanyBankAccount;
import com.artivisi.accountingfinance.entity.CompanyConfig;
import com.artivisi.accountingfinance.enums.AccountType;
import com.artivisi.accountingfinance.enums.AuditEventType;
import com.artivisi.accountingfinance.service.ChartOfAccountService;
import com.artivisi.accountingfinance.service.CompanyBankAccountService;
import com.artivisi.accountingfinance.service.CompanyConfigService;
import com.artivisi.accountingfinance.service.DocumentStorageService;
import com.artivisi.accountingfinance.service.SecurityAuditService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Company profile, logo and bank accounts, with the same audit records as the old settings pages. */
@Service
@RequiredArgsConstructor
@Transactional
public class NumaSettings {

    public record CompanyRequest(
            @NotBlank @Size(max = 255) String companyName,
            String companyAddress,
            @Size(max = 50) String companyPhone,
            @Size(max = 255) String companyEmail,
            @Size(max = 50) String taxId,
            @Size(max = 20) String npwp,
            @Size(max = 22) String nitku,
            @NotNull @Min(1) @Max(12) Integer fiscalYearStartMonth,
            @Size(max = 10) String currencyCode,
            @Size(max = 255) String signingOfficerName,
            @Size(max = 100) String signingOfficerTitle,
            @Size(max = 50) String industry,
            @NotNull @Min(1) @Max(3650) Integer quotationValidityDays,
            String quotationDefaultTerms,
            UUID receivableAccountId,
            UUID payableAccountId,
            UUID outputTaxAccountId,
            UUID inputTaxAccountId) {}

    public record Company(String companyName, String companyAddress, String companyPhone, String companyEmail,
                          String taxId, String npwp, String nitku, Integer fiscalYearStartMonth, String currencyCode,
                          String signingOfficerName, String signingOfficerTitle, String industry,
                          Integer quotationValidityDays, String quotationDefaultTerms, UUID receivableAccountId,
                          UUID payableAccountId, UUID outputTaxAccountId, UUID inputTaxAccountId, Boolean isPkp,
                          LocalDate pkpSince, String logoUrl) {}

    public record BankRequest(
            @NotBlank @Size(max = 100) String bankName,
            @Size(max = 100) String bankBranch,
            @NotBlank @Size(max = 50) String accountNumber,
            @NotBlank @Size(max = 255) String accountName,
            @Size(max = 10) String currencyCode,
            boolean isDefault,
            UUID glAccountId) {}

    public record Bank(UUID id, String bankName, String bankBranch, String accountNumber, String accountName,
                       String currencyCode, boolean isDefault, boolean active, UUID glAccountId, String glAccountName) {}

    private static final Set<String> LOGO_TYPES = Set.of("image/png", "image/jpeg", "image/gif", "image/webp");
    private static final long MAX_LOGO_SIZE = 2L * 1024 * 1024;

    private final CompanyConfigService companyConfigService;
    private final CompanyBankAccountService bankAccountService;
    private final ChartOfAccountService chartOfAccountService;
    private final DocumentStorageService storage;
    private final SecurityAuditService audit;

    public Company company() {
        CompanyConfig c = companyConfigService.getConfig();
        boolean logo = c.getCompanyLogoPath() != null && !c.getCompanyLogoPath().isBlank();
        return new Company(c.getCompanyName(), c.getCompanyAddress(), c.getCompanyPhone(), c.getCompanyEmail(),
                c.getTaxId(), c.getNpwp(), c.getNitku(), c.getFiscalYearStartMonth(), c.getCurrencyCode(),
                c.getSigningOfficerName(), c.getSigningOfficerTitle(), c.getIndustry(), c.getQuotationValidityDays(),
                c.getQuotationDefaultTerms(), id(c.getReceivableAccount()), id(c.getPayableAccount()),
                id(c.getOutputTaxAccount()), id(c.getInputTaxAccount()), c.getIsPkp(), c.getPkpSince(),
                logo ? "/settings/company/logo" : null);
    }

    public Company update(CompanyRequest request) {
        CompanyConfig changes = new CompanyConfig();
        BeanUtils.copyProperties(request, changes);
        changes.setReceivableAccount(account(request.receivableAccountId()));
        changes.setPayableAccount(account(request.payableAccountId()));
        changes.setOutputTaxAccount(account(request.outputTaxAccountId()));
        changes.setInputTaxAccount(account(request.inputTaxAccountId()));
        companyConfigService.update(companyConfigService.getConfig().getId(), changes);
        audit.log(AuditEventType.SETTINGS_CHANGE, "Company settings updated: " + request.companyName());
        return company();
    }

    public Company uploadLogo(MultipartFile file) throws IOException {
        if (file.isEmpty() || file.getContentType() == null || !LOGO_TYPES.contains(file.getContentType())) {
            throw new IllegalArgumentException("Choose a PNG, JPG, GIF or WebP image.");
        }
        if (file.getSize() > MAX_LOGO_SIZE) {
            throw new IllegalArgumentException("The image is larger than 2 MB.");
        }
        CompanyConfig config = companyConfigService.getConfig();
        String old = config.getCompanyLogoPath();
        config.setCompanyLogoPath(storage.store(file));
        companyConfigService.save(config);
        if (old != null && !old.isBlank() && storage.exists(old)) {
            storage.delete(old);
        }
        audit.log(AuditEventType.SETTINGS_CHANGE, "Company logo uploaded");
        return company();
    }

    public Company deleteLogo() throws IOException {
        CompanyConfig config = companyConfigService.getConfig();
        String old = config.getCompanyLogoPath();
        if (old != null && !old.isBlank()) {
            config.setCompanyLogoPath(null);
            companyConfigService.save(config);
            if (storage.exists(old)) {
                storage.delete(old);
            }
            audit.log(AuditEventType.SETTINGS_CHANGE, "Company logo deleted");
        }
        return company();
    }

    @Transactional(readOnly = true)
    public List<Bank> banks() {
        return bankAccountService.findAll().stream().map(NumaSettings::bank).toList();
    }

    public Bank createBank(BankRequest request) {
        CompanyBankAccount saved = bankAccountService.create(entity(request, account(request.glAccountId())));
        audit("created", saved);
        return bank(saved);
    }

    public Bank updateBank(UUID id, BankRequest request) {
        ChartOfAccount link = bankAccountService.findById(id).getGlAccount();
        // Without glAccountId the link stays as it is.
        CompanyBankAccount saved = bankAccountService.update(id,
                entity(request, request.glAccountId() == null ? link : account(request.glAccountId())));
        audit("updated", saved);
        return bank(saved);
    }

    public Bank bankAction(UUID id, String action) {
        switch (action) {
            case "default" -> bankAccountService.setAsDefault(id);
            case "activate" -> bankAccountService.activate(id);
            case "deactivate" -> bankAccountService.deactivate(id);
            default -> throw new IllegalArgumentException("Unknown action: " + action);
        }
        CompanyBankAccount account = bankAccountService.findById(id);
        audit(action, account);
        return bank(account);
    }

    public void deleteBank(UUID id) {
        CompanyBankAccount account = bankAccountService.findById(id);
        bankAccountService.delete(id);
        audit("deleted", account);
    }

    private void audit(String what, CompanyBankAccount account) {
        String link = account.getGlAccount() == null ? "" : ", GL account " + account.getGlAccount().getAccountCode();
        audit.log(AuditEventType.SETTINGS_CHANGE, "Bank account " + what + ": " + account.getBankName() + link);
    }

    private ChartOfAccount account(UUID id) {
        if (id == null) {
            return null;
        }
        ChartOfAccount account = chartOfAccountService.findById(id);
        if (Boolean.TRUE.equals(account.getIsHeader())) {
            throw new IllegalArgumentException("You cannot use the group " + account.getAccountName() + ".");
        }
        return account;
    }

    private static CompanyBankAccount entity(BankRequest r, ChartOfAccount link) {
        if (link != null && link.getAccountType() != AccountType.ASSET) {
            throw new IllegalArgumentException(link.getAccountName() + " is not an asset account.");
        }
        CompanyBankAccount account = new CompanyBankAccount();
        account.setBankName(r.bankName());
        account.setBankBranch(r.bankBranch());
        account.setAccountNumber(r.accountNumber());
        account.setAccountName(r.accountName());
        account.setCurrencyCode(r.currencyCode() == null || r.currencyCode().isBlank() ? "IDR" : r.currencyCode());
        account.setIsDefault(r.isDefault());
        account.setGlAccount(link);
        return account;
    }

    private static Bank bank(CompanyBankAccount a) {
        ChartOfAccount link = a.getGlAccount();
        return new Bank(a.getId(), a.getBankName(), a.getBankBranch(), a.getAccountNumber(), a.getAccountName(),
                a.getCurrencyCode(), Boolean.TRUE.equals(a.getIsDefault()), Boolean.TRUE.equals(a.getActive()),
                id(link), link == null ? null : link.getAccountName());
    }

    private static UUID id(ChartOfAccount account) {
        return account == null ? null : account.getId();
    }
}
