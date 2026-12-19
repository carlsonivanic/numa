package com.artivisi.accountingfinance.search;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Pure re-ranking of DB candidates (SPEC section 3). Scores are 0..1. */
public final class SearchScorer {

    static final double MIN_SCORE = 0.35;
    private static final double SECONDARY_WEIGHT = 0.6;

    /**
     * @param primary   code/title texts (weight 1.0); the ones in {@code codes} can match exactly
     * @param secondary subtitle-like texts (weight 0.6)
     * @param trigram   DB trigram similarity 0..1 (0 when not applicable)
     * @param status    DRAFT / VOID are penalised
     */
    public record Candidate(String type, List<String> primary, List<String> codes, List<String> secondary,
                            double trigram, BigDecimal amount, LocalDate date, String status) {
    }

    /** Result of scoring: score and the query tokens that matched. */
    public record Scored(double score, List<String> matched) {
    }

    private SearchScorer() {
    }

    /** Returns null when the candidate scores below {@link #MIN_SCORE}. */
    public static Scored score(SearchQuery q, Candidate c, LocalDate today) {
        List<String> primary = c.primary().stream().map(SearchQuery::normalize).toList();
        List<String> secondary = c.secondary().stream().map(SearchQuery::normalize).toList();
        List<String> matched = new ArrayList<>();
        boolean exact = false;
        double sum = 0;
        int unmatched = 0;
        for (String token : q.tokens()) {
            for (String code : c.codes()) {
                if (token.equals(SearchQuery.normalize(code))) {
                    exact = true;
                }
            }
            double s = Math.max(tokenScore(token, primary, 1.0, c.trigram()),
                    tokenScore(token, secondary, SECONDARY_WEIGHT, 0));
            if (token.equals(q.amountToken())) {
                s = Math.max(s, amountScore(q.amount(), c.amount()));
            }
            if (s > 0) {
                matched.add(token);
                sum += s;
            } else {
                unmatched++;
            }
        }
        if (q.tokens().isEmpty()) {
            return null;
        }
        double score = sum / q.tokens().size() * Math.pow(0.5, unmatched);
        if (exact) {
            return new Scored(1.0, matched);
        }
        if ("PAGE".equals(c.type()) || "ACTION".equals(c.type())) {
            score += 0.05;
        }
        if (c.date() != null) {
            if (!c.date().isBefore(today.minusDays(90))) {
                score += 0.05;
            }
            if ((q.month() != null && c.date().getMonthValue() == q.month())
                    || (q.year() != null && c.date().getYear() == q.year())) {
                score += 0.05;
            }
        }
        if ("DRAFT".equals(c.status()) || "VOID".equals(c.status())) {
            score -= 0.05;
        }
        if (score < MIN_SCORE) {
            return null;
        }
        return new Scored(Math.round(Math.min(score, 0.99) * 100) / 100.0, matched);
    }

    private static double amountScore(BigDecimal wanted, BigDecimal actual) {
        if (wanted == null || actual == null || wanted.signum() == 0) {
            return 0;
        }
        if (actual.compareTo(wanted) == 0) {
            return 1.0;
        }
        BigDecimal tolerance = wanted.abs().multiply(new BigDecimal("0.01"));
        return actual.subtract(wanted).abs().compareTo(tolerance) <= 0 ? 0.9 : 0;
    }

    /** Best score of one token over the fields: exact word > prefix > synonym > substring > typo > trigram. */
    static double tokenScore(String token, List<String> fields, double weight, double trigram) {
        double best = trigram * 0.6 * weight;
        for (String field : fields) {
            Set<String> words = words(field);
            best = Math.max(best, weight * wordScore(token, field, words));
        }
        return best;
    }

    private static double wordScore(String token, String field, Set<String> words) {
        if (words.contains(token)) {
            return 1.0;
        }
        if (field.startsWith(token) || words.stream().anyMatch(w -> w.startsWith(token))) {
            return 0.9;
        }
        for (String syn : SearchSynonyms.of(token)) {
            if (words.contains(syn) || words.stream().anyMatch(w -> w.startsWith(syn))) {
                return 0.85;
            }
        }
        if (field.contains(token)) {
            return 0.75;
        }
        if (token.length() >= 4) {
            int max = token.length() >= 8 ? 2 : 1;
            for (String w : words) {
                if (Math.abs(w.length() - token.length()) <= max && distance(token, w) <= max) {
                    return 0.7;
                }
            }
        }
        return 0;
    }

    private static Set<String> words(String field) {
        Set<String> words = new HashSet<>();
        for (String chunk : field.split(" ")) {
            String t = chunk.replaceAll("^[^a-z0-9]+|[^a-z0-9]+$", "");
            if (!t.isEmpty()) {
                words.add(t);
            }
        }
        for (String w : field.split("[^a-z0-9]+")) {
            if (!w.isEmpty()) {
                words.add(w);
            }
        }
        return words;
    }

    /** Damerau-Levenshtein distance (optimal string alignment). */
    static int distance(String a, String b) {
        int[][] d = new int[a.length() + 1][b.length() + 1];
        for (int i = 0; i <= a.length(); i++) {
            d[i][0] = i;
        }
        for (int j = 0; j <= b.length(); j++) {
            d[0][j] = j;
        }
        for (int i = 1; i <= a.length(); i++) {
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                d[i][j] = Math.min(Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1), d[i - 1][j - 1] + cost);
                if (i > 1 && j > 1 && a.charAt(i - 1) == b.charAt(j - 2) && a.charAt(i - 2) == b.charAt(j - 1)) {
                    d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + cost);
                }
            }
        }
        return d[a.length()][b.length()];
    }
}
