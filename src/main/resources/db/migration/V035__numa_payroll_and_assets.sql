-- V035: Numa. Payroll from salary components, a new run after a cancelled one, and the templates and
-- accounts that payroll and fixed assets need. Existing rows are never changed; rows are added only when
-- missing. A company without a chart of accounts gets nothing here: its seed pack brings them.

ALTER TABLE payroll_details
    ADD COLUMN fixed_allowances DECIMAL(19, 2) NOT NULL DEFAULT 0,
    ADD COLUMN variable_allowances DECIMAL(19, 2) NOT NULL DEFAULT 0,
    ADD COLUMN non_taxable_income DECIMAL(19, 2) NOT NULL DEFAULT 0,
    ADD COLUMN other_deductions DECIMAL(19, 2) NOT NULL DEFAULT 0;

-- The single base salary of the run, for people without salary components. Null on older runs.
ALTER TABLE payroll_runs ADD COLUMN base_salary DECIMAL(19, 2);

-- A cancelled run stays on file and must not block a new run of its month.
ALTER TABLE payroll_runs DROP CONSTRAINT IF EXISTS uk_payroll_period;
CREATE UNIQUE INDEX uk_payroll_period_active ON payroll_runs(payroll_period) WHERE status <> 'CANCELLED';

-- The account with this name; else a new one under the first header that exists. NULL when there is no
-- place for it.
CREATE FUNCTION pg_temp.numa_account(p_name TEXT, p_code TEXT, p_type TEXT, p_normal TEXT,
                                     p_parents TEXT[], p_fiscal TEXT DEFAULT NULL)
RETURNS UUID AS $$
DECLARE
    found UUID;
    parent chart_of_accounts%ROWTYPE;
    new_code TEXT := p_code;
    suffix INTEGER := 90;
BEGIN
    SELECT id INTO found FROM chart_of_accounts
     WHERE account_name = p_name AND deleted_at IS NULL
     ORDER BY is_header, NOT active, account_code LIMIT 1;
    IF found IS NOT NULL THEN
        RETURN found;
    END IF;

    SELECT c.* INTO parent FROM chart_of_accounts c
      JOIN unnest(p_parents) WITH ORDINALITY AS w(code, pos) ON w.code = c.account_code
     WHERE c.is_header AND c.account_type = p_type AND c.deleted_at IS NULL
     ORDER BY w.pos LIMIT 1;
    IF parent.id IS NULL THEN
        SELECT * INTO parent FROM chart_of_accounts
         WHERE is_header AND account_type = p_type AND deleted_at IS NULL
         ORDER BY level DESC, account_code LIMIT 1;
    END IF;
    IF parent.id IS NULL THEN
        RETURN NULL;
    END IF;

    WHILE EXISTS (SELECT 1 FROM chart_of_accounts WHERE account_code = new_code) LOOP
        new_code := parent.account_code || '.' || suffix;
        suffix := suffix + 1;
        IF length(new_code) > 20 OR suffix > 999 THEN
            RETURN NULL;
        END IF;
    END LOOP;

    found := gen_random_uuid();
    INSERT INTO chart_of_accounts (id, account_code, account_name, account_type, normal_balance, id_parent,
                                   level, is_header, active, is_permanent, fiscal_treatment)
    VALUES (found, new_code, p_name, p_type, p_normal, parent.id, parent.level + 1, FALSE, TRUE,
            p_type NOT IN ('REVENUE', 'EXPENSE'), p_fiscal);
    RETURN found;
END $$ LANGUAGE plpgsql;

DO $$
DECLARE
    template UUID;
    salary UUID;
    bpjs_kes UUID;
    bpjs_tk UUID;
    bonus UUID;
    thr UUID;
    net_pay UUID;
    bpjs UUID;
    pph21 UUID;
    deductions UUID;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM chart_of_accounts WHERE deleted_at IS NULL) THEN
        RETURN;
    END IF;

    -- Fixed-asset disposal finds these accounts by exact name.
    PERFORM pg_temp.numa_account('Laba Penjualan Aset', '4.2.02', 'REVENUE', 'CREDIT', ARRAY['4.2', '4']);
    PERFORM pg_temp.numa_account('Rugi Penjualan Aset', '5.2.02', 'EXPENSE', 'DEBIT', ARRAY['5.2', '5'], 'DEDUCTIBLE');
    PERFORM pg_temp.numa_account('Beban Tidak Dapat Dikurangkan', '5.8.04', 'EXPENSE', 'DEBIT',
                                 ARRAY['5.8', '5.2', '5'], 'NON_DEDUCTIBLE');

    -- Fixed-asset templates: every account comes from the asset, so the lines only carry hints.
    INSERT INTO journal_templates (id, template_name, category, cash_flow_category, template_type,
                                   description, is_system, active)
    SELECT gen_random_uuid(), t.name, t.category, 'INVESTING', 'DETAILED', t.description, FALSE, TRUE
    FROM (VALUES ('Pembelian Aset Tetap', 'EXPENSE', 'Pembelian aset tetap. Variabel: assetCost'),
                 ('Pelepasan Aset Tetap', 'INCOME', 'Penjualan aset tetap. Dibuat dari menu Pelepasan Aset.'),
                 ('Penghapusan Aset Tetap', 'EXPENSE',
                  'Hibah atau penghapusan aset tetap. Dibuat dari menu Pelepasan Aset.')) AS t(name, category, description)
    WHERE NOT EXISTS (SELECT 1 FROM journal_templates j WHERE j.template_name = t.name AND j.deleted_at IS NULL);

    INSERT INTO journal_template_lines (id, id_journal_template, position, formula, line_order, description, account_hint)
    SELECT gen_random_uuid(), j.id, l.position, l.formula, l.line_order, l.description, l.hint
    FROM journal_templates j
    JOIN (VALUES
        ('Pembelian Aset Tetap', 'DEBIT', 'assetCost', 1, 'Aset tetap yang dibeli', 'ASET_TETAP'),
        ('Pembelian Aset Tetap', 'CREDIT', 'assetCost', 2, 'Pembayaran dari bank', 'BANK'),
        ('Pelepasan Aset Tetap', 'DEBIT', 'disposalProceeds', 1, 'Hasil penjualan aset', 'KAS_PENERIMAAN'),
        ('Pelepasan Aset Tetap', 'DEBIT', 'accumulatedDepreciation', 2, 'Hapus akumulasi penyusutan', 'AKUM_PENYUSUTAN'),
        ('Pelepasan Aset Tetap', 'DEBIT', 'lossOnDisposal', 3, 'Rugi pelepasan aset', 'RUGI_PELEPASAN'),
        ('Pelepasan Aset Tetap', 'CREDIT', 'assetCost', 4, 'Hapus nilai perolehan aset', 'ASET_TETAP'),
        ('Pelepasan Aset Tetap', 'CREDIT', 'gainOnDisposal', 5, 'Laba pelepasan aset', 'LABA_PELEPASAN'),
        ('Penghapusan Aset Tetap', 'DEBIT', 'accumulatedDepreciation', 1, 'Hapus akumulasi penyusutan', 'AKUM_PENYUSUTAN'),
        ('Penghapusan Aset Tetap', 'DEBIT', 'lossOnDisposal', 2, 'Rugi pelepasan aset', 'RUGI_PELEPASAN'),
        ('Penghapusan Aset Tetap', 'CREDIT', 'assetCost', 3, 'Hapus nilai perolehan aset', 'ASET_TETAP')
    ) AS l(template, position, formula, line_order, description, hint) ON l.template = j.template_name
    WHERE j.deleted_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM journal_template_lines x WHERE x.id_journal_template = j.id);

    -- Payroll. Each liability has its own account, else payroll payments cannot tell them apart.
    SELECT id INTO template FROM journal_templates
     WHERE template_name = 'Post Gaji Bulanan' AND is_current_version AND deleted_at IS NULL LIMIT 1;

    IF template IS NULL THEN
        SELECT id INTO salary FROM chart_of_accounts
         WHERE account_name = 'Beban Gaji' AND NOT is_header AND active AND deleted_at IS NULL LIMIT 1;
        IF salary IS NULL THEN
            salary := pg_temp.numa_account('Beban Gaji Karyawan', '5.1.01', 'EXPENSE', 'DEBIT',
                                           ARRAY['5.1.01', '5.1', '5'], 'DEDUCTIBLE');
        END IF;
        bpjs_kes := pg_temp.numa_account('Beban BPJS Kesehatan', '5.1.02', 'EXPENSE', 'DEBIT', ARRAY['5.1', '5'], 'DEDUCTIBLE');
        bpjs_tk := pg_temp.numa_account('Beban BPJS Ketenagakerjaan', '5.1.03', 'EXPENSE', 'DEBIT', ARRAY['5.1', '5'], 'DEDUCTIBLE');
        bonus := pg_temp.numa_account('Beban Bonus', '5.8.01', 'EXPENSE', 'DEBIT', ARRAY['5.8', '5.1', '5'], 'DEDUCTIBLE');
        thr := pg_temp.numa_account('Beban THR', '5.8.02', 'EXPENSE', 'DEBIT', ARRAY['5.8', '5.1', '5'], 'DEDUCTIBLE');
        net_pay := pg_temp.numa_account('Hutang Gaji', '2.1.10', 'LIABILITY', 'CREDIT', ARRAY['2.1', '2']);
        bpjs := pg_temp.numa_account('Hutang BPJS', '2.1.13', 'LIABILITY', 'CREDIT', ARRAY['2.1', '2']);
        pph21 := pg_temp.numa_account('Hutang PPh 21', '2.1.20', 'LIABILITY', 'CREDIT', ARRAY['2.1', '2']);

        IF salary IS NOT NULL AND bpjs_kes IS NOT NULL AND bpjs_tk IS NOT NULL AND bonus IS NOT NULL
           AND thr IS NOT NULL AND net_pay IS NOT NULL AND bpjs IS NOT NULL AND pph21 IS NOT NULL THEN
            template := gen_random_uuid();
            INSERT INTO journal_templates (id, template_name, category, cash_flow_category, template_type,
                                           description, is_system, active)
            VALUES (template, 'Post Gaji Bulanan', 'EXPENSE', 'OPERATING', 'DETAILED',
                    'Posting hasil payroll bulanan. Dijalankan otomatis dari fitur payroll.', FALSE, TRUE);
            INSERT INTO journal_template_lines (id, id_journal_template, id_account, position, formula, line_order, description)
            SELECT gen_random_uuid(), template, l.account, l.position, l.formula, l.line_order, l.description
            FROM (VALUES
                (salary, 'DEBIT', 'grossSalary', 1, 'Beban gaji karyawan'),
                (bpjs_kes, 'DEBIT', 'companyBpjsKes', 2, 'Beban BPJS Kesehatan perusahaan'),
                (bpjs_tk, 'DEBIT', 'companyBpjsTk', 3, 'Beban BPJS Ketenagakerjaan perusahaan'),
                (net_pay, 'CREDIT', 'netPay', 4, 'Hutang gaji karyawan'),
                (bpjs, 'CREDIT', 'totalBpjs', 5, 'Hutang BPJS'),
                (pph21, 'CREDIT', 'pph21', 6, 'Hutang PPh 21'),
                (bonus, 'DEBIT', 'bonus', 7, 'Beban bonus karyawan'),
                (thr, 'DEBIT', 'thr', 8, 'Beban THR karyawan'),
                (pph21, 'DEBIT', 'pph21Overpaid', 9, 'Kelebihan potong PPh 21 dikembalikan ke karyawan')
            ) AS l(account, position, formula, line_order, description);
        END IF;
    END IF;

    -- Salary deductions other than BPJS and PPh 21 (loan, penalty). The line stays zero without them.
    IF template IS NOT NULL AND NOT EXISTS (SELECT 1 FROM journal_template_lines
                                            WHERE id_journal_template = template AND formula = 'otherDeductions'
                                              AND deleted_at IS NULL) THEN
        deductions := pg_temp.numa_account('Potongan Gaji Karyawan', '2.1.14', 'LIABILITY', 'CREDIT', ARRAY['2.1', '2']);
        IF deductions IS NOT NULL THEN
            INSERT INTO journal_template_lines (id, id_journal_template, id_account, position, formula, line_order, description)
            SELECT gen_random_uuid(), template, deductions, 'CREDIT', 'otherDeductions',
                   COALESCE(MAX(line_order), 0) + 1, 'Potongan gaji karyawan'
            FROM journal_template_lines WHERE id_journal_template = template;
        END IF;
    END IF;
END $$;

DROP FUNCTION pg_temp.numa_account(TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT);
