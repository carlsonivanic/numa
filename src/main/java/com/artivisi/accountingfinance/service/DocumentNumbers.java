package com.artivisi.accountingfinance.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Automatic invoice and quote numbers that continue the company's own format. */
public final class DocumentNumbers {

    /** prefix, year, separator, sequence: INV/2030/0042. INV-203001-0001 does not match, on purpose. */
    private static final Pattern YEARLY = Pattern.compile("^(.*\\D)(20\\d{2})(\\D)(\\d{3,6})$");
    private static final int SAMPLE = 5;
    /** Our own fallback shape says nothing about the company's format, so it is not sampled. */
    private static final Pattern FALLBACK = Pattern.compile("^(INV|QUO)-\\d{6}-\\d+$");

    private record Shape(String prefix, String separator, int width) {}

    private DocumentNumbers() {}

    /**
     * The next yearly number when at least 2 of the latest 5 numbers (and at least half of them), not counting
     * fallback numbers, share one PREFIX YEAR SEP SEQUENCE shape. Null when there is no clear pattern.
     *
     * @param latest numbers of the latest documents, newest first
     * @param all every number, to find the highest sequence of the year
     */
    public static String next(List<String> latest, List<String> all, int year) {
        List<String> sample = latest.stream()
                .filter(n -> !FALLBACK.matcher(n).matches())
                .limit(SAMPLE).toList();
        Map<Shape, Integer> shapes = new LinkedHashMap<>();
        for (String number : sample) {
            Matcher m = YEARLY.matcher(number);
            if (m.matches()) {
                shapes.merge(new Shape(m.group(1), m.group(3), m.group(4).length()), 1, Integer::sum);
            }
        }
        var best = shapes.entrySet().stream().max(Map.Entry.comparingByValue()).orElse(null);
        if (best == null || best.getValue() < 2 || best.getValue() * 2 < sample.size()) {
            return null;
        }
        Shape shape = best.getKey();
        String prefix = shape.prefix() + year + shape.separator();
        return prefix + String.format("%0" + shape.width() + "d", max(all, prefix) + 1);
    }

    /** Highest all-digit suffix after the prefix, 0 when there is none. */
    public static int max(List<String> numbers, String prefix) {
        return numbers.stream()
                .filter(n -> n.startsWith(prefix))
                .map(n -> n.substring(prefix.length()))
                .filter(s -> s.matches("\\d{1,9}"))
                .mapToInt(Integer::parseInt)
                .max().orElse(0);
    }
}
