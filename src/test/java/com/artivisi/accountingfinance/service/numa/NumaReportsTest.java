package com.artivisi.accountingfinance.service.numa;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class NumaReportsTest {

    private static NumaReports.Account account(UUID id, UUID parent, String code, String type, long net, long before) {
        return new NumaReports.Account(id, parent, code, code, type, parent == null, BigDecimal.valueOf(net),
                BigDecimal.valueOf(before));
    }

    @Test
    void sectionsAreSignedByTypeAndHeadersAreTotals() {
        UUID assets = UUID.randomUUID();
        var accounts = List.of(
                account(assets, null, "1", "ASSET", 0, 0),
                account(UUID.randomUUID(), assets, "1.1", "ASSET", 1000, 400),
                // Accumulated depreciation: a credit balance in the asset group lowers it.
                account(UUID.randomUUID(), assets, "1.2", "ASSET", -300, 0),
                account(UUID.randomUUID(), null, "4", "REVENUE", -500, -100),
                account(UUID.randomUUID(), null, "1.9", "ASSET", 0, 0));

        var section = NumaReports.section("assets", "Assets", accounts, "ASSET", true);
        assertThat(section.total()).isEqualByComparingTo("700");
        assertThat(section.compareTotal()).isEqualByComparingTo("400");
        assertThat(section.rows()).extracting(NumaReports.Row::code).containsExactly("1", "1.1", "1.2");
        assertThat(section.rows().getFirst().isTotal()).isTrue();
        assertThat(section.rows().getFirst().amount()).isEqualByComparingTo("700");
        assertThat(section.rows().get(2).amount()).isEqualByComparingTo("-300");
        assertThat(section.rows().get(2).level()).isEqualTo(1);
        assertThat(NumaReports.section("income", "Income", accounts, "REVENUE", false).total())
                .isEqualByComparingTo("500");
    }

    @Test
    void comparisonPeriods() {
        var month = NumaReports.comparePeriod(LocalDate.of(2030, 3, 1), LocalDate.of(2030, 3, 31),
                NumaReports.Compare.PREVIOUS);
        assertThat(month.from()).isEqualTo("2030-02-01");
        assertThat(month.to()).isEqualTo("2030-02-28");
        var toDate = NumaReports.comparePeriod(LocalDate.of(2030, 3, 1), LocalDate.of(2030, 3, 15),
                NumaReports.Compare.PREVIOUS);
        assertThat(toDate.to()).isEqualTo("2030-02-15");
        var days = NumaReports.comparePeriod(LocalDate.of(2030, 3, 11), LocalDate.of(2030, 3, 20),
                NumaReports.Compare.PREVIOUS);
        assertThat(days.from()).isEqualTo("2030-03-01");
        assertThat(days.to()).isEqualTo("2030-03-10");
        assertThat(NumaReports.compareDate(LocalDate.of(2030, 2, 28), NumaReports.Compare.PREVIOUS))
                .isEqualTo("2030-01-31");
        assertThat(NumaReports.compareDate(LocalDate.of(2029, 2, 28), NumaReports.Compare.LAST_YEAR))
                .isEqualTo("2028-02-29");
    }
}
