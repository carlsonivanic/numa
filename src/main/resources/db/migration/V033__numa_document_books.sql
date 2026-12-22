-- V033: Numa. Link documents to the books.

-- An invoice or quotation line can name its income account without a product (L6).
ALTER TABLE invoice_lines ADD COLUMN id_income_account UUID REFERENCES chart_of_accounts(id);
ALTER TABLE quotation_lines ADD COLUMN id_income_account UUID REFERENCES chart_of_accounts(id);

-- The book entry of a payment (L2). Empty for "already in the books" and for payments recorded before V033.
ALTER TABLE invoice_payments
    ADD COLUMN id_transaction UUID REFERENCES transactions(id) ON DELETE SET NULL,
    ADD COLUMN idempotency_key VARCHAR(100) UNIQUE;
ALTER TABLE bill_payments
    ADD COLUMN id_transaction UUID REFERENCES transactions(id) ON DELETE SET NULL,
    ADD COLUMN idempotency_key VARCHAR(100) UNIQUE;
CREATE INDEX idx_invoice_payments_transaction ON invoice_payments(id_transaction);
CREATE INDEX idx_bill_payments_transaction ON bill_payments(id_transaction);

-- Bill approval needs this template. A company that already posts invoices but came without it gets it here.
INSERT INTO journal_templates (id, template_name, category, cash_flow_category, template_type, description, is_system, active)
SELECT gen_random_uuid(), 'Tagihan Vendor', 'EXPENSE', 'OPERATING', 'DETAILED',
       'Pengakuan beban dan hutang saat tagihan vendor disetujui', FALSE, TRUE
WHERE EXISTS (SELECT 1 FROM journal_templates WHERE template_name = 'Pengakuan Pendapatan Invoice')
  AND NOT EXISTS (SELECT 1 FROM journal_templates WHERE template_name = 'Tagihan Vendor');

INSERT INTO journal_template_lines (id, id_journal_template, id_account, position, formula, line_order, description, account_hint)
SELECT gen_random_uuid(), t.id, NULL, l.position, l.formula, l.line_order, l.description, l.hint
FROM journal_templates t
CROSS JOIN (VALUES ('DEBIT', 'expenseAmount', 1, 'Beban', 'BEBAN'),
                   ('DEBIT', 'ppnAmount', 2, 'PPN Masukan', 'PPN_MASUKAN'),
                   ('CREDIT', 'apAmount', 3, 'Hutang usaha', 'HUTANG')) AS l(position, formula, line_order, description, hint)
WHERE t.template_name = 'Tagihan Vendor'
  AND NOT EXISTS (SELECT 1 FROM journal_template_lines x WHERE x.id_journal_template = t.id);
