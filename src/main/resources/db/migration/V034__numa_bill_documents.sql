-- V034: Numa. Attach files to bills, the same way as invoices.
ALTER TABLE documents ADD COLUMN id_bill UUID REFERENCES bills(id) ON DELETE CASCADE;
CREATE INDEX idx_documents_bill ON documents(id_bill);
