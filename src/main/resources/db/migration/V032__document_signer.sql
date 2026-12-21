-- Per-document signer on printed invoices and quotations; NULL = company_config.signing_officer_*
ALTER TABLE invoices ADD COLUMN signer_name VARCHAR(255), ADD COLUMN signer_title VARCHAR(255);
ALTER TABLE quotations ADD COLUMN signer_name VARCHAR(255), ADD COLUMN signer_title VARCHAR(255);
