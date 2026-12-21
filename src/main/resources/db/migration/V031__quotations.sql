-- Surat Penawaran (quotations). Not an accounting document: never journals.
CREATE TABLE quotations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_number VARCHAR(50) NOT NULL UNIQUE,
    id_client UUID NOT NULL REFERENCES clients(id),
    id_project UUID REFERENCES projects(id),
    quotation_date DATE NOT NULL,
    valid_until DATE NOT NULL,
    subject VARCHAR(255),
    intro TEXT,
    terms TEXT,
    notes TEXT,
    amount DECIMAL(19, 2) NOT NULL,
    tax_amount DECIMAL(19, 2) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    sent_at TIMESTAMP,
    accepted_at TIMESTAMP,
    rejected_at TIMESTAMP,
    rejection_reason TEXT,
    id_invoice UUID UNIQUE REFERENCES invoices(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quotations_client ON quotations(id_client);
CREATE INDEX idx_quotations_status ON quotations(status);
CREATE INDEX idx_quotations_valid_until ON quotations(valid_until);

CREATE TABLE quotation_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_quotation UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    id_product UUID REFERENCES products(id),
    description TEXT NOT NULL,
    quantity DECIMAL(19, 2) NOT NULL DEFAULT 1,
    unit_price DECIMAL(19, 2) NOT NULL,
    tax_rate DECIMAL(5, 2),
    tax_amount DECIMAL(19, 2) NOT NULL DEFAULT 0,
    amount DECIMAL(19, 2) NOT NULL,
    line_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quotation_lines_quotation ON quotation_lines(id_quotation);

ALTER TABLE company_config ADD COLUMN quotation_validity_days INT NOT NULL DEFAULT 30;
ALTER TABLE company_config ADD COLUMN quotation_default_terms TEXT;
