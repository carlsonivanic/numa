package com.artivisi.accountingfinance.search;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.artivisi.accountingfinance.search.SearchScorer.Candidate;
import com.artivisi.accountingfinance.search.SearchScorer.Scored;

@DisplayName("SearchScorer ranking")
class SearchScorerTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 20);

    private static Candidate doc(String type, String code, String title, String secondary, BigDecimal amount,
                                 LocalDate date, String status) {
        return new Candidate(type, List.of(code, title), List.of(code), secondary == null ? List.of() : List.of(secondary),
                0, amount, date, status);
    }

    private static Candidate page(String title, String group, String keywords) {
        return new Candidate("PAGE", List.of(title), List.of(), List.of(group, keywords), 0, null, null, null);
    }

    private static double score(String q, Candidate c) {
        Scored s = SearchScorer.score(SearchQuery.parse(q), c, TODAY);
        return s == null ? -1 : s.score();
    }

    @Test
    void exactCodeScoresOneAndBeatsEverything() {
        Candidate account = doc("ACCOUNT", "1.1.03", "Bank BNI", null, null, null, null);
        assertThat(score("1.1.03", account)).isEqualTo(1.0);
        assertThat(score("1.1.03", page("1.1.03 kas", "x", "y"))).isLessThan(1.0);
    }

    @Test
    void wordMatchRanksAbovePrefixAboveSubstringAboveTypo() {
        double exact = score("bank", page("Rekonsiliasi Bank", "g", "k"));
        double prefix = score("rekon", page("Rekonsiliasi Bank", "g", "k"));
        double substring = score("siliasi", page("Rekonsiliasi Bank", "g", "k"));
        double typo = score("rekonsiliasy", page("Rekonsiliasi Bank", "g", "k"));
        assertThat(exact).isGreaterThan(prefix);
        assertThat(prefix).isGreaterThan(substring);
        assertThat(substring).isGreaterThan(typo);
        assertThat(typo).isGreaterThanOrEqualTo(SearchScorer.MIN_SCORE);
    }

    @Test
    void typoWithinDistanceOneMatches() {
        assertThat(SearchScorer.distance("pnjualan", "penjualan")).isEqualTo(1);
        assertThat(SearchScorer.distance("laproan", "laporan")).isEqualTo(1); // transposition
        assertThat(score("pnjualan", doc("TEMPLATE", "", "Penjualan Jasa", null, null, null, null))).isGreaterThan(0.6);
    }

    @Test
    void shortTokensNeedPrefix() {
        assertThat(score("gji", page("Penggajian", "g", "k"))).isEqualTo(-1);
        assertThat(score("pen", page("Penggajian", "g", "k"))).isGreaterThan(0.8);
    }

    @Test
    void synonymMatchesAtEightyFivePercent() {
        Scored s = SearchScorer.score(SearchQuery.parse("gaji"), page("Penggajian", "Payroll", "slip"), TODAY);
        assertThat(s).isNotNull();
        assertThat(s.score()).isEqualTo(0.9); // 0.85 synonym + 0.05 page prior
        assertThat(s.matched()).containsExactly("gaji");
    }

    @Test
    void unmatchedTokenIsPenalised() {
        Candidate c = page("Penggajian", "Payroll", "slip");
        assertThat(score("gaji zzzzzz", c)).isEqualTo(-1);
    }

    @Test
    void amountWithinOnePercentMatchesExactRanksHigher() {
        Candidate exact = doc("TRANSACTION", "TRX-1", "Pembayaran", null, new BigDecimal("7464600"), null, "POSTED");
        Candidate near = doc("TRANSACTION", "TRX-2", "Pembayaran", null, new BigDecimal("7500000"), null, "POSTED");
        Candidate far = doc("TRANSACTION", "TRX-3", "Pembayaran", null, new BigDecimal("9000000"), null, "POSTED");
        assertThat(score("7.464.600", exact)).isGreaterThan(score("7.464.600", near));
        assertThat(score("7,46jt", exact)).isGreaterThanOrEqualTo(0.9);
        assertThat(score("7.464.600", far)).isEqualTo(-1);
    }

    @Test
    void draftAndVoidArePenalisedRecentAndDateHintBoost() {
        LocalDate recent = TODAY.minusDays(10);
        double posted = score("bay", doc("TRANSACTION", "T1", "Bayar listrik", null, null, recent, "POSTED"));
        double draft = score("bay", doc("TRANSACTION", "T1", "Bayar listrik", null, null, recent, "DRAFT"));
        double old = score("bay", doc("TRANSACTION", "T1", "Bayar listrik", null, null, TODAY.minusDays(400), "POSTED"));
        assertThat(posted).isGreaterThan(draft);
        assertThat(posted).isGreaterThan(old);
        double hinted = score("bay oktober 2025", doc("TRANSACTION", "T1", "Bayar listrik", null, null,
                LocalDate.of(2025, 10, 5), "POSTED"));
        double unhinted = score("bay", doc("TRANSACTION", "T1", "Bayar listrik", null, null,
                LocalDate.of(2025, 10, 5), "POSTED"));
        assertThat(hinted).isGreaterThan(unhinted);
    }

    @Test
    void secondaryFieldsWeighLessThanTitle() {
        double title = score("budi", doc("INVOICE", "INV-1", "Budi", null, null, null, null));
        double secondary = score("budi", doc("INVOICE", "INV-1", "x", "Budi", null, null, null));
        assertThat(title).isGreaterThan(secondary);
    }
}
