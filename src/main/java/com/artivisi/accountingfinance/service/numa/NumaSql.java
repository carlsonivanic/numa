package com.artivisi.accountingfinance.service.numa;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** SQL fragments shared by the Numa read queries. */
final class NumaSql {

    private NumaSql() {}

    /** Journal lines that are in the books: posted transactions only, voided ones are out. */
    static final String POSTED = """
            posted AS (
                SELECT t.id AS tx, t.transaction_date AS d, t.created_at, t.closing_entry AS closing,
                       je.id_account AS acc, je.debit_amount AS dr, je.credit_amount AS cr
                FROM journal_entries je JOIN transactions t ON t.id = je.id_transaction
                WHERE t.status = 'POSTED' AND je.deleted_at IS NULL AND t.deleted_at IS NULL
            )""";

    static LocalDate today() {
        return LocalDate.now(ZoneId.systemDefault());
    }

    static String like(String text) {
        return "%" + text.trim().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    }

    /** WHERE conditions with their parameters; a filter that is absent adds nothing. */
    static final class Where {
        private final StringBuilder sql = new StringBuilder(" WHERE true");
        final Map<String, Object> params = new HashMap<>();

        Where add(Object value, String name, String condition) {
            if (value != null && !(value instanceof String s && s.isBlank())) {
                sql.append(" AND ").append(condition);
                params.put(name, value);
            }
            return this;
        }

        Where and(String condition) {
            sql.append(" AND ").append(condition);
            return this;
        }

        @Override
        public String toString() {
            return sql.toString();
        }
    }

    static int size(int size) {
        return Math.clamp(size, 1, 200);
    }
}
