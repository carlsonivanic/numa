package com.artivisi.accountingfinance.dto;

import com.artivisi.accountingfinance.entity.ChartOfAccount;
import com.artivisi.accountingfinance.entity.Vendor;
import com.artivisi.accountingfinance.security.DataMaskingUtil;
import com.artivisi.accountingfinance.enums.PayeeType;
import com.artivisi.accountingfinance.enums.WithholdingTreatment;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

/** NPWP and NIK are masked (last 4 characters), same as the withholding payee response. */
public record VendorResponse(
    UUID id,
    String code,
    String name,
    String contactPerson,
    String email,
    String phone,
    String address,
    String notes,
    String npwpMasked,
    String nitku,
    String nikMasked,
    boolean hasTaxId,
    String idType,
    PayeeType payeeType,
    WithholdingTreatment defaultWithholding,
    String defaultTaxObjectCode,
    String countryCode,
    String foreignTin,
    BigDecimal treatyRate,
    String dgtFormNumber,
    LocalDate dgtValidUntil,
    UUID defaultExpenseAccountId,
    String defaultExpenseAccountCode,
    String defaultExpenseAccountName,
    Integer paymentTermDays,
    String bankName,
    String bankAccountNumber,
    String bankAccountName,
    boolean active,
    LocalDateTime createdAt
) {
    public static VendorResponse from(Vendor v) {
        ChartOfAccount account = v.getDefaultExpenseAccount();
        return new VendorResponse(
                v.getId(), v.getCode(), v.getName(), v.getContactPerson(), v.getEmail(), v.getPhone(),
                v.getAddress(), v.getNotes(), DataMaskingUtil.maskTail(v.getNpwp()), v.getNitku(), DataMaskingUtil.maskTail(v.getNik()), v.hasTaxId(),
                v.getIdType(), v.getPayeeType(), v.getDefaultWithholding(), v.getDefaultTaxObjectCode(),
                v.getCountryCode(), v.getForeignTin(), v.getTreatyRate(), v.getDgtFormNumber(), v.getDgtValidUntil(),
                account != null ? account.getId() : null,
                account != null ? account.getAccountCode() : null,
                account != null ? account.getAccountName() : null,
                v.getPaymentTermDays(), v.getBankName(), v.getBankAccountNumber(), v.getBankAccountName(),
                v.isActive(), v.getCreatedAt());
    }
}
