-- V009 added the two withholding templates only when a chart of accounts existed at that time.
-- Books that were imported later can lack them, and withholding payments then fail. Add each one that is missing.
DO $$
DECLARE
    new_id UUID;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM chart_of_accounts) THEN
        RETURN;  -- the industry packs bring both templates
    END IF;

    IF NOT EXISTS (SELECT 1 FROM journal_templates WHERE template_name = 'Pembayaran dengan Pemotongan PPh') THEN
        new_id := gen_random_uuid();
        INSERT INTO journal_templates (id, template_name, category, cash_flow_category, template_type, description, is_system, active)
        VALUES (new_id, 'Pembayaran dengan Pemotongan PPh', 'PAYMENT', 'OPERATING', 'DETAILED',
                'Pembayaran ke penerima dengan pemotongan PPh 21/23/26. Variabel: settledAmount, netAmount, taxAmount', FALSE, TRUE);
        INSERT INTO journal_template_lines (id, id_journal_template, id_account, position, formula, line_order, description, account_hint)
        VALUES (gen_random_uuid(), new_id, NULL, 'DEBIT', 'settledAmount', 1, 'Beban atau hutang usaha', 'BEBAN'),
               (gen_random_uuid(), new_id, NULL, 'CREDIT', 'netAmount', 2, 'Pembayaran dari bank', 'BANK'),
               (gen_random_uuid(), new_id, NULL, 'CREDIT', 'taxAmount', 3, 'Hutang PPh', 'HUTANG_PPH');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM journal_templates WHERE template_name = 'Setor PPh Dipotong') THEN
        new_id := gen_random_uuid();
        INSERT INTO journal_templates (id, template_name, category, cash_flow_category, template_type, description, is_system, active)
        VALUES (new_id, 'Setor PPh Dipotong', 'PAYMENT', 'OPERATING', 'SIMPLE',
                'Penyetoran PPh 21/23/26 hasil pemotongan ke kas negara', FALSE, TRUE);
        INSERT INTO journal_template_lines (id, id_journal_template, id_account, position, formula, line_order, description, account_hint)
        VALUES (gen_random_uuid(), new_id, NULL, 'DEBIT', 'amount', 1, 'Hutang PPh', 'HUTANG_PPH'),
               (gen_random_uuid(), new_id, NULL, 'CREDIT', 'amount', 2, 'Pembayaran dari bank', 'BANK');
    END IF;
END $$;
