package com.artivisi.accountingfinance.util;

import com.artivisi.accountingfinance.enums.TaxType;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class UiLabelsTest {

    private final UiLabels ui = new UiLabels();

    @Test
    void labelReadsPropertiesAndFallsBackToAReadableForm() {
        assertThat(ui.label(TaxType.PPN_KELUARAN)).isEqualTo("PPN out");
        assertThat(ui.label("PPH_23_WITHHELD")).isEqualTo("PPh 23 withheld");
        assertThat(ui.label("PARTIALLY_PAID")).isEqualTo("Partially paid");
        assertThat(ui.label(null)).isEmpty();
    }

    @Test
    void formatsLikeTheWebApp() {
        assertThat(ui.money(new BigDecimal("1234567.40"))).isEqualTo("Rp\u00a01.234.567");
        assertThat(ui.money(-2500)).isEqualTo("\u2212Rp\u00a02.500");
        assertThat(ui.number(new BigDecimal("-0.2"))).isEqualTo("0");
        assertThat(ui.money(null)).isEmpty();
        assertThat(ui.date(LocalDate.of(2026, 12, 21))).isEqualTo("21 Dec 2026");
        assertThat(ui.month(YearMonth.of(2026, 12))).isEqualTo("Dec 2026");
    }

    @Test
    void runningPeriodEndsTodayAndFutureKeepsItsEnd() {
        var groups = ui.periods("range", List.of(2104), LocalDate.of(2026, 5, 10));
        assertThat(groups.getFirst().options()).filteredOn(o -> o.value().equals("this-quarter"))
                .singleElement().satisfies(o -> assertThat(o.start() + " " + o.end()).isEqualTo("2026-04-01 2026-05-10"));
        assertThat(groups).extracting(UiLabels.OptionGroup::label).containsExactly(null, "2104", "2026", "2025", "2024");
        assertThat(groups.get(1).options().getFirst().end()).isEqualTo("2104-12-31");
    }
}
