package com.artivisi.accountingfinance.service;

import com.artivisi.accountingfinance.entity.DisposalType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Tax effect of a disposal, shown before and after the journal is created. Gain or loss is proceeds minus book
 * value; only a sale has proceeds. The fiscal treatment quoted in the notes is from memory, not checked against
 * current regulation, and the texts say so. The figures use the single book value the register holds; a fiscal
 * book value that differs from it is not tracked.
 */
@Component
public class DisposalTaxCalculator {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final BigDecimal ppnRatePercent;

    public DisposalTaxCalculator(@Value("${app.asset-disposal.ppn-rate-percent}") BigDecimal ppnRatePercent) {
        this.ppnRatePercent = ppnRatePercent;
    }

    /**
     * @param gainLoss            proceeds minus book value
     * @param taxableIncomeEffect change to taxable income after any fiscal correction; null when not determinable
     * @param fiscalCorrection    positive correction on the reconciliation; null when not determinable
     * @param estimatedPpn        indicative output VAT if the company is PKP; null when the base is unknown
     */
    public record DisposalTaxEffect(DisposalType type, BigDecimal proceeds, BigDecimal bookValue, BigDecimal gainLoss,
                                    BigDecimal taxableIncomeEffect, BigDecimal fiscalCorrection,
                                    BigDecimal estimatedPpn, String note) {
    }

    public DisposalTaxEffect calculate(DisposalType type, BigDecimal proceeds, BigDecimal bookValue) {
        if (type == null) {
            throw new IllegalArgumentException("Choose how the equipment left");
        }
        if (bookValue == null) {
            throw new IllegalArgumentException("The book value is required");
        }
        BigDecimal loss = bookValue.negate();
        return switch (type) {
            case SOLD -> sale(proceeds, bookValue);
            case GIFTED -> {
                requireNoProceeds(type, proceeds);
                yield new DisposalTaxEffect(type, BigDecimal.ZERO, bookValue, loss, BigDecimal.ZERO, bookValue, null,
                        "A gift brings no proceeds. The full book value is a loss that you cannot deduct, "
                                + "so the positive fiscal correction equals the book value (UU PPh art. 9(1)(g), not yet verified). "
                                + "PPN on a gift is based on the fair market price, which is not recorded here "
                                + "(UU PPN art. 16D, not yet verified).");
            }
            case WRITTEN_OFF -> {
                requireNoProceeds(type, proceeds);
                yield new DisposalTaxEffect(type, BigDecimal.ZERO, bookValue, loss, loss, BigDecimal.ZERO, null,
                        "The book value is a loss (UU PPh art. 11(7), not yet verified).");
            }
            case TRANSFERRED -> {
                requireNoProceeds(type, proceeds);
                yield new DisposalTaxEffect(type, BigDecimal.ZERO, bookValue, loss, null, null, null,
                        "The tax treatment of a transfer depends on the relation of the parties and the reason for it. "
                                + "The app does not calculate it. Ask your tax consultant.");
            }
        };
    }

    private DisposalTaxEffect sale(BigDecimal proceeds, BigDecimal bookValue) {
        if (proceeds == null || proceeds.signum() <= 0) {
            throw new IllegalArgumentException("Enter the sale amount, more than zero");
        }
        BigDecimal gainLoss = proceeds.subtract(bookValue);
        BigDecimal ppn = proceeds.multiply(ppnRatePercent).divide(HUNDRED, 2, RoundingMode.HALF_UP);
        return new DisposalTaxEffect(DisposalType.SOLD, proceeds, bookValue, gainLoss, gainLoss, BigDecimal.ZERO, ppn,
                "The proceeds minus the book value count as taxable income (UU PPh art. 4(1)(d), not yet verified). "
                        + "The estimated PPN applies if the company is PKP and credited the input PPN of this equipment (UU PPN art. 16D, not yet verified). "
                        + "Used vehicles have their own DPP rule. The disposal journal does not record PPN.");
    }

    private void requireNoProceeds(DisposalType type, BigDecimal proceeds) {
        if (proceeds != null && proceeds.signum() != 0) {
            throw new IllegalArgumentException("A sale amount is only for the type SOLD, not " + type);
        }
    }
}
