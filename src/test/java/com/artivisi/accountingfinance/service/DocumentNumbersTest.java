package com.artivisi.accountingfinance.service;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class DocumentNumbersTest {

    @Test
    void continuesTheCompanyPatternAndRestartsEachYear() {
        List<String> latest = List.of("INV/2030/0012", "INV/2030/0011", "INV-203001-0001", "INV/2030/0010");
        assertThat(DocumentNumbers.next(latest, latest, 2030)).isEqualTo("INV/2030/0013");
        assertThat(DocumentNumbers.next(latest, latest, 2031)).isEqualTo("INV/2031/0001");
    }

    @Test
    void fallbackNumbersDoNotHideTheCompanyPattern() {
        List<String> latest = List.of("INV-203001-0005", "INV-203001-0004", "INV-203001-0003",
                "INV-203001-0002", "INV-203001-0001", "INV/2030/0008", "INV/2030/0007");
        assertThat(DocumentNumbers.next(latest, latest, 2030)).isEqualTo("INV/2030/0009");
    }

    @Test
    void noClearPatternGivesNull() {
        assertThat(DocumentNumbers.next(List.of(), List.of(), 2030)).isNull();
        assertThat(DocumentNumbers.next(List.of("INV/2030/0001"), List.of("INV/2030/0001"), 2030)).isNull();
        List<String> own = List.of("INV-203001-0002", "INV-203001-0001");
        assertThat(DocumentNumbers.next(own, own, 2030)).isNull();
        List<String> mixed = List.of("A/2030/001", "B/2030/001", "C/2030/001", "manual", "x");
        assertThat(DocumentNumbers.next(mixed, mixed, 2030)).isNull();
    }

    @Test
    void sequencePast999IsNotCut() {
        assertThat(DocumentNumbers.max(List.of("INV-203001-0999", "INV-203001-1000"), "INV-203001-")).isEqualTo(1000);
    }
}
