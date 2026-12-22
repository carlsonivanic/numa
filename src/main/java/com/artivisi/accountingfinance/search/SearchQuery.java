package com.artivisi.accountingfinance.search;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parsed search input: normalized text tokens, an optional amount, optional month/year hints.
 * {@code tokens} are the match tokens (an amount token stays in the list so it can match text
 * too); {@code amountToken} names which one it is.
 */
public record SearchQuery(String normalized, List<String> tokens, BigDecimal amount, String amountToken,
                          Integer month, Integer year) {

    static final int MAX_LENGTH = 100;
    static final int MAX_TERMS = 8;

    private static final Pattern SUFFIX_AMOUNT = Pattern.compile(
            "(\\d+(?:[.,]\\d+)?)\\s?(jt|juta|rb|ribu|k|m|miliar|milyar)(?![a-z0-9])");
    private static final Pattern GROUPED = Pattern.compile("\\d{1,3}([.,]\\d{3})+");
    private static final Pattern PLAIN_AMOUNT = Pattern.compile("\\d{5,}");
    private static final Pattern YEAR = Pattern.compile("(?:19|20)\\d{2}");
    private static final Map<String, Integer> MONTHS = Map.ofEntries(
            Map.entry("jan", 1), Map.entry("januari", 1), Map.entry("january", 1),
            Map.entry("feb", 2), Map.entry("februari", 2), Map.entry("february", 2),
            Map.entry("mar", 3), Map.entry("maret", 3), Map.entry("march", 3),
            Map.entry("apr", 4), Map.entry("april", 4),
            Map.entry("mei", 5), Map.entry("may", 5),
            Map.entry("jun", 6), Map.entry("juni", 6), Map.entry("june", 6),
            Map.entry("jul", 7), Map.entry("juli", 7), Map.entry("july", 7),
            Map.entry("agu", 8), Map.entry("agt", 8), Map.entry("agustus", 8), Map.entry("aug", 8), Map.entry("august", 8),
            Map.entry("sep", 9), Map.entry("sept", 9), Map.entry("september", 9),
            Map.entry("okt", 10), Map.entry("oktober", 10), Map.entry("oct", 10), Map.entry("october", 10),
            Map.entry("nov", 11), Map.entry("november", 11),
            Map.entry("des", 12), Map.entry("desember", 12), Map.entry("dec", 12), Map.entry("december", 12));

    /** Words of a question or a command, not of a record: "cari transaksi tokopedia", "show invoice budi". */
    private static final Set<String> NOISE = Set.of(
            "cari", "mencari", "lihat", "tampilkan", "buka", "cara", "gimana", "bagaimana", "dimana", "mana", "apa", "saya", "aku",
            "mau", "ingin", "bisa", "tolong", "yang", "untuk", "dari", "dan", "atau", "dengan",
            "search", "find", "show", "see", "view", "open", "how", "where", "what", "my", "me", "to", "the", "a", "an", "of",
            "for", "from", "and", "or", "with",
            "tambah", "buat", "bikin", "catat", "baru", "add", "new", "create", "make", "record");

    public boolean isEmpty() {
        return tokens.isEmpty() && amount == null;
    }

    /** Lowercase, strip diacritics, collapse whitespace. */
    static String normalize(String s) {
        if (s == null) {
            return "";
        }
        String n = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return n.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
    }

    public static SearchQuery parse(String raw) {
        String text = normalize(raw);
        if (text.length() > MAX_LENGTH) {
            text = text.substring(0, MAX_LENGTH).trim();
        }
        BigDecimal amount = null;
        String amountToken = null;

        Matcher m = SUFFIX_AMOUNT.matcher(text);
        if (m.find()) {
            amount = new BigDecimal(m.group(1).replace(',', '.')).multiply(multiplier(m.group(2)));
            amountToken = m.group(0).replace(" ", "");
            text = (text.substring(0, m.start()) + " " + amountToken + " " + text.substring(m.end())).trim();
        }

        List<String> words = new ArrayList<>();
        for (String chunk : text.split(" ")) {
            if (chunk.isEmpty()) {
                continue;
            }
            if (chunk.chars().anyMatch(Character::isDigit)) {
                // codes and document numbers (1.1.03, INV-2025-001, 7,46jt) stay intact
                String t = chunk.replaceAll("^[^a-z0-9]+|[^a-z0-9]+$", "");
                if (!t.isEmpty()) {
                    words.add(t);
                }
            } else {
                for (String w : chunk.split("[^a-z]+")) {
                    if (!w.isEmpty()) {
                        words.add(w);
                    }
                }
            }
        }

        if (amount == null) {
            for (String w : words) {
                if (GROUPED.matcher(w).matches()) {
                    amount = new BigDecimal(w.replaceAll("[.,]", ""));
                    amountToken = w;
                    break;
                }
                if (PLAIN_AMOUNT.matcher(w).matches()) {
                    amount = new BigDecimal(w);
                    amountToken = w;
                    break;
                }
            }
        }

        Integer month = null;
        Integer year = null;
        List<String> tokens = new ArrayList<>();
        List<String> hints = new ArrayList<>();
        for (String w : words) {
            if (MONTHS.containsKey(w) && month == null) {
                month = MONTHS.get(w);
                hints.add(w);
            } else if (YEAR.matcher(w).matches() && year == null) {
                year = Integer.valueOf(w);
                hints.add(w);
            } else if (!tokens.contains(w)) {
                tokens.add(w);
            }
        }
        List<String> useful = tokens.stream().filter(t -> !NOISE.contains(t)).toList();
        if (!useful.isEmpty()) {
            tokens = new ArrayList<>(useful);
        }
        // a hint-only query ("okt 2025") keeps its words as plain tokens
        if (tokens.isEmpty() && amountToken == null) {
            for (String h : hints) {
                if (!tokens.contains(h)) {
                    tokens.add(h);
                }
            }
        }
        return new SearchQuery(text, List.copyOf(tokens), amount, amountToken, month, year);
    }

    private static BigDecimal multiplier(String suffix) {
        return switch (suffix) {
            case "jt", "juta" -> BigDecimal.valueOf(1_000_000L);
            case "rb", "ribu", "k" -> BigDecimal.valueOf(1_000L);
            default -> BigDecimal.valueOf(1_000_000_000L);
        };
    }

    /** Tokens plus synonyms, capped at {@link #MAX_TERMS}: the terms the SQL ORs together. */
    public List<String> terms() {
        Set<String> out = new LinkedHashSet<>(tokens);
        for (String t : tokens) {
            out.addAll(SearchSynonyms.of(t));
        }
        List<String> list = new ArrayList<>(out);
        return list.size() > MAX_TERMS ? list.subList(0, MAX_TERMS) : list;
    }
}
