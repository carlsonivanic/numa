-- Global search (Cmd+K): trigram indexes on the plain-text match columns.
-- Encrypted columns (npwp, nik, bank accounts) are never indexed or searched.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_gs_accounts_code ON chart_of_accounts USING gin (account_code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_accounts_name ON chart_of_accounts USING gin (account_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_transactions_number ON transactions USING gin (transaction_number gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_transactions_description ON transactions USING gin (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_transactions_reference ON transactions USING gin (reference_number gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_invoices_number ON invoices USING gin (invoice_number gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_bills_number ON bills USING gin (bill_number gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_bills_vendor_invoice ON bills USING gin (vendor_invoice_number gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_clients_code ON clients USING gin (code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_clients_name ON clients USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_vendors_code ON vendors USING gin (code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_vendors_name ON vendors USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_products_code ON products USING gin (code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_products_name ON products USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_employees_id ON employees USING gin (employee_id gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_employees_name ON employees USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_assets_code ON fixed_assets USING gin (asset_code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_assets_name ON fixed_assets USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_projects_code ON projects USING gin (code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_projects_name ON projects USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_gs_templates_name ON journal_templates USING gin (template_name gin_trgm_ops);
