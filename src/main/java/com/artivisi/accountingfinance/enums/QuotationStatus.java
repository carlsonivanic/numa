package com.artivisi.accountingfinance.enums;

public enum QuotationStatus {
    DRAFT("Draft", "Draf"),
    SENT("Sent", "Terkirim"),
    ACCEPTED("Accepted", "Diterima"),
    REJECTED("Rejected", "Ditolak"),
    EXPIRED("Expired", "Kedaluwarsa");

    private final String englishName;
    private final String indonesianName;

    QuotationStatus(String englishName, String indonesianName) {
        this.englishName = englishName;
        this.indonesianName = indonesianName;
    }

    public String getEnglishName() {
        return englishName;
    }

    public String getIndonesianName() {
        return indonesianName;
    }
}
