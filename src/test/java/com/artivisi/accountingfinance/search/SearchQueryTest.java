package com.artivisi.accountingfinance.search;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("SearchQuery parsing")
class SearchQueryTest {

    @Test
    void normalizesCaseDiacriticsAndWhitespace() {
        SearchQuery q = SearchQuery.parse("  GAJI   Café ");
        assertThat(q.normalized()).isEqualTo("gaji cafe");
        assertThat(q.tokens()).containsExactly("gaji", "cafe");
    }

    @Test
    void truncatesTo100Chars() {
        assertThat(SearchQuery.parse("a".repeat(150)).normalized()).hasSize(100);
    }

    @Test
    void keepsAccountCodesAndDocumentNumbersIntact() {
        assertThat(SearchQuery.parse("1.1.03").tokens()).containsExactly("1.1.03");
        assertThat(SearchQuery.parse("INV-2025-001").tokens()).containsExactly("inv-2025-001");
        assertThat(SearchQuery.parse("1.1.03").amount()).isNull();
    }

    @Test
    void splitsPlainWordsOnPunctuation() {
        assertThat(SearchQuery.parse("laba-rugi, neraca").tokens()).containsExactly("laba", "rugi", "neraca");
    }

    @Test
    void recognizesAmountFormats() {
        assertThat(SearchQuery.parse("7464600").amount()).isEqualByComparingTo("7464600");
        assertThat(SearchQuery.parse("7.464.600").amount()).isEqualByComparingTo("7464600");
        assertThat(SearchQuery.parse("7,46jt").amount()).isEqualByComparingTo("7460000");
        assertThat(SearchQuery.parse("7.5 jt").amount()).isEqualByComparingTo("7500000");
        assertThat(SearchQuery.parse("7,5juta").amount()).isEqualByComparingTo("7500000");
        assertThat(SearchQuery.parse("500rb").amount()).isEqualByComparingTo("500000");
        assertThat(SearchQuery.parse("500k").amount()).isEqualByComparingTo("500000");
        assertThat(SearchQuery.parse("1,2m").amount()).isEqualByComparingTo(new BigDecimal("1200000000"));
        assertThat(SearchQuery.parse("1.2 miliar").amount()).isEqualByComparingTo(new BigDecimal("1200000000"));
    }

    @Test
    void amountTokenStaysInTokens() {
        SearchQuery q = SearchQuery.parse("7,46jt");
        assertThat(q.amountToken()).isEqualTo("7,46jt");
        assertThat(q.tokens()).containsExactly("7,46jt");
    }

    @Test
    void monthAndYearAreHintsNotTokens() {
        SearchQuery q = SearchQuery.parse("gaji okt 2025");
        assertThat(q.tokens()).containsExactly("gaji");
        assertThat(q.month()).isEqualTo(10);
        assertThat(q.year()).isEqualTo(2025);
        assertThat(SearchQuery.parse("des 2025").tokens()).containsExactly("des", "2025");
        assertThat(SearchQuery.parse("october").month()).isEqualTo(10);
    }

    @Test
    void blankQueryIsEmpty() {
        assertThat(SearchQuery.parse("   ").isEmpty()).isTrue();
        assertThat(SearchQuery.parse(null).isEmpty()).isTrue();
    }

    @Test
    void expandsSynonymsInBothDirectionsAndCapsTerms() {
        assertThat(SearchQuery.parse("gaji").terms()).contains("gaji", "payroll", "penggajian", "salary");
        assertThat(SearchQuery.parse("payroll").terms()).contains("gaji");
        assertThat(SearchQuery.parse("a1 b1 c1 d1 e1 f1 g1 h1 i1 j1").terms()).hasSize(SearchQuery.MAX_TERMS);
    }

    @Test
    void questionWordsAreDropped() {
        assertThat(SearchQuery.parse("cari transaksi tokopedia").tokens()).containsExactly("transaksi", "tokopedia");
        assertThat(SearchQuery.parse("show me invoice budi").tokens()).containsExactly("invoice", "budi");
        assertThat(SearchQuery.parse("add manual journal").tokens()).containsExactly("manual", "journal");
        assertThat(SearchQuery.parse("cari").tokens()).containsExactly("cari");
    }
}
