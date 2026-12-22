package com.artivisi.accountingfinance.util;

import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.core.io.support.PropertiesLoaderUtils;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Properties;
import java.util.Set;
import java.util.TreeSet;

/**
 * Words and formats of the server pages ({@code @ui} in templates), the same as web/src/lib/format.ts.
 * Labels come from every {@code labels/*.properties}; key {@code EnumClass.CONSTANT}.
 */
@Component("ui")
public class UiLabels {

    private static final String MINUS = "\u2212";
    private static final String NBSP = "\u00a0";
    private static final Set<String> ACRONYMS = Set.of("PPN", "PPH", "NPWP", "NITKU", "SPT", "DPP", "PKP", "PTKP", "TER",
            "BPJS", "JKK", "JKM", "JHT", "JP", "NTPN", "BUPOT", "PDF", "CSV", "API", "ID", "THR");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("d MMM yyyy HH:mm", Locale.ENGLISH);
    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("MMM yyyy", Locale.ENGLISH);
    private static final DateTimeFormatter SHORT_MONTH = DateTimeFormatter.ofPattern("MMM", Locale.ENGLISH);

    /** One entry of a period or month select. */
    public record Option(String value, String label, String start, String end) {}

    /** An optgroup; {@code label} is null for the entries above the first group. */
    public record OptionGroup(String label, List<Option> options) {}

    private final Properties labels = new Properties();

    public UiLabels() {
        try {
            for (Resource file : new PathMatchingResourcePatternResolver().getResources("classpath*:labels/*.properties")) {
                PropertiesLoaderUtils.fillProperties(labels, new EncodedResource(file, StandardCharsets.UTF_8));
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public String label(Object value) {
        if (value == null) return "";
        String name = value instanceof Enum<?> e ? e.name() : value.toString();
        String key = value instanceof Enum<?> e ? e.getDeclaringClass().getSimpleName() + "." + name : name;
        String label = labels.getProperty(key);
        return label != null ? label : readable(name);
    }

    private static String readable(String constant) {
        StringBuilder out = new StringBuilder();
        for (String word : constant.split("_")) {
            if (word.isEmpty()) continue;
            boolean acronym = ACRONYMS.contains(word) || word.chars().anyMatch(Character::isDigit);
            String next = acronym ? word : word.toLowerCase(Locale.ROOT);
            if (out.isEmpty() && !acronym) next = Character.toUpperCase(next.charAt(0)) + next.substring(1);
            if (!out.isEmpty()) out.append(' ');
            out.append(next.replace("PPH", "PPh").replace("BUPOT", "Bupot"));
        }
        return out.toString();
    }

    /** 1234567 -> "1.234.567", negative with a minus sign. Empty for null. */
    public String number(Number n) {
        if (n == null) return "";
        DecimalFormat format = new DecimalFormat("#,##0", DecimalFormatSymbols.getInstance(Locale.of("id", "ID")));
        format.setRoundingMode(RoundingMode.HALF_UP);
        String digits = format.format(n);
        if (digits.startsWith("-")) {
            digits = digits.substring(1);
            return digits.equals("0") ? digits : MINUS + digits;
        }
        return digits;
    }

    /** "Rp 1.234.567" or "−Rp 1.234.567". Empty for null. */
    public String money(Number n) {
        if (n == null) return "";
        String digits = number(n);
        return digits.startsWith(MINUS) ? MINUS + "Rp" + NBSP + digits.substring(1) : "Rp" + NBSP + digits;
    }

    /** "21 Dec 2026"; a date-time also shows HH:mm. Empty for null. */
    public String date(Object value) {
        return switch (value) {
            case null -> "";
            case LocalDate d -> DATE.format(d);
            case LocalDateTime d -> DATE_TIME.format(d);
            case Instant i -> DATE_TIME.format(i.atZone(ZoneId.systemDefault()));
            default -> throw new IllegalArgumentException("Not a date: " + value.getClass());
        };
    }

    /** "Dec 2026" from a YearMonth, LocalDate or "2026-12". Empty for null. */
    public String month(Object value) {
        return switch (value) {
            case null -> "";
            case YearMonth m -> MONTH.format(m);
            case LocalDate d -> MONTH.format(d);
            case String s -> MONTH.format(YearMonth.parse(s));
            default -> throw new IllegalArgumentException("Not a month: " + value.getClass());
        };
    }

    /** Months for the month stepper, newest first: next month back to 4 years ago, plus the selected one. */
    public List<Option> months(Object selected) {
        TreeSet<YearMonth> months = new TreeSet<>(java.util.Comparator.reverseOrder());
        YearMonth next = YearMonth.now().plusMonths(1);
        for (int i = 0; i <= 49; i++) months.add(next.minusMonths(i));
        if (selected != null && !selected.toString().isBlank()) months.add(YearMonth.parse(selected.toString()));
        return months.stream().map(m -> new Option(m.toString(), MONTH.format(m), null, null)).toList();
    }

    /**
     * Choices of the period control. A running period ends today.
     * Years: the last three, plus {@code extraYears} (the fiscal years that have data).
     */
    public List<OptionGroup> periods(String mode, List<Integer> extraYears) {
        return periods(mode, extraYears, LocalDate.now());
    }

    List<OptionGroup> periods(String mode, List<Integer> extraYears, LocalDate today) {
        boolean asOf = "as-of".equals(mode);
        YearMonth month = YearMonth.from(today);
        YearMonth quarter = YearMonth.of(today.getYear(), (today.getMonthValue() - 1) / 3 * 3 + 1);
        int year = today.getYear();

        List<Option> quick = new ArrayList<>();
        if (asOf) {
            quick.add(option("today", "Today", today, today, today));
            quick.add(option("last-month", "End of last month", month.minusMonths(1).atDay(1), month.minusMonths(1).atEndOfMonth(), today));
            quick.add(option("last-year", "End of last year", LocalDate.of(year - 1, 1, 1), LocalDate.of(year - 1, 12, 31), today));
        } else {
            quick.add(option("this-month", "This month", month.atDay(1), month.atEndOfMonth(), today));
            quick.add(option("last-month", "Last month", month.minusMonths(1).atDay(1), month.minusMonths(1).atEndOfMonth(), today));
            quick.add(option("this-quarter", "This quarter", quarter.atDay(1), quarter.plusMonths(2).atEndOfMonth(), today));
            quick.add(option("this-year", "This year", LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31), today));
            quick.add(option("last-year", "Last year", LocalDate.of(year - 1, 1, 1), LocalDate.of(year - 1, 12, 31), today));
        }
        List<OptionGroup> groups = new ArrayList<>();
        groups.add(new OptionGroup(null, quick));

        TreeSet<Integer> years = new TreeSet<>(java.util.Comparator.reverseOrder());
        years.addAll(List.of(year, year - 1, year - 2));
        if (extraYears != null) years.addAll(extraYears);
        for (int y : years) {
            List<Option> options = new ArrayList<>();
            options.add(option(y + "", asOf ? "End of " + y : "Year " + y, LocalDate.of(y, 1, 1), LocalDate.of(y, 12, 31), today));
            for (int q = 0; !asOf && q < 4; q++) {
                YearMonth first = YearMonth.of(y, q * 3 + 1);
                options.add(option(y + "-Q" + (q + 1), "Q" + (q + 1) + " " + y, first.atDay(1), first.plusMonths(2).atEndOfMonth(), today));
            }
            for (int m = 1; m <= 12; m++) {
                YearMonth ym = YearMonth.of(y, m);
                String name = SHORT_MONTH.format(ym) + " " + y;
                options.add(option(ym.toString(), asOf ? "End of " + name : name, ym.atDay(1), ym.atEndOfMonth(), today));
            }
            groups.add(new OptionGroup(y + "", options));
        }
        return groups;
    }

    private static Option option(String value, String label, LocalDate start, LocalDate end, LocalDate today) {
        LocalDate until = end.isAfter(today) && !start.isAfter(today) ? today : end;
        return new Option(value, label, start.toString(), until.toString());
    }
}
