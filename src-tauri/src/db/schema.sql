-- Garvi 4.0 (v4.2) Empty Database Schema & Reference Seeds

CREATE TABLE IF NOT EXISTS price_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    is_default INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS product_formats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    code TEXT,
    default_rate REAL DEFAULT 0.0,
    minimum_charge REAL DEFAULT 0.0,
    film_charge REAL DEFAULT 0.0,
    has_film_charge INTEGER DEFAULT 0,
    sort_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    details TEXT
);

CREATE TABLE IF NOT EXISTS group_prices (
    price_group_id INTEGER NOT NULL,
    format_id INTEGER NOT NULL,
    rate REAL NOT NULL DEFAULT 0.0,
    minimum_charge REAL DEFAULT 0.0,
    PRIMARY KEY (price_group_id, format_id),
    FOREIGN KEY (price_group_id) REFERENCES price_groups(id) ON DELETE CASCADE,
    FOREIGN KEY (format_id) REFERENCES product_formats(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_name TEXT UNIQUE NOT NULL,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    client_type TEXT DEFAULT 'Regular',
    is_gst INTEGER DEFAULT 0,
    gstn TEXT,
    pan TEXT,
    price_group_id INTEGER,
    address TEXT,
    city TEXT DEFAULT 'Chennai',
    state TEXT DEFAULT 'Tamil Nadu',
    pincode TEXT,
    opening_balance REAL DEFAULT 0.0,
    current_balance REAL DEFAULT 0.0,
    terms TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    salutation TEXT,
    first_name TEXT,
    last_name TEXT,
    address1 TEXT,
    address2 TEXT,
    address3 TEXT,
    place TEXT,
    website TEXT,
    twitter TEXT,
    facebook TEXT,
    logo TEXT,
    username TEXT,
    date TEXT,
    old_balance REAL DEFAULT 0.0,
    notes TEXT DEFAULT '',
    dno TEXT,
    street TEXT,
    area TEXT,
    op_balance_type TEXT DEFAULT 'Cr',
    tax_type TEXT DEFAULT 'Non GST',
    FOREIGN KEY (price_group_id) REFERENCES price_groups(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS delivery_challans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dc_no TEXT UNIQUE NOT NULL,
    dc_type TEXT DEFAULT 'REGULAR',
    date TEXT NOT NULL,
    client_id INTEGER,
    client_name TEXT NOT NULL,
    subtotal REAL DEFAULT 0.0,
    total_colors INTEGER DEFAULT 0,
    total_film_charges REAL DEFAULT 0.0,
    adjustment REAL DEFAULT 0.0,
    grand_total REAL DEFAULT 0.0,
    amount_in_words TEXT,
    status TEXT DEFAULT 'PENDING',
    converted_invoice_no TEXT,
    notes TEXT,
    pdf_path TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    design_status TEXT DEFAULT 'Not Attached',
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS delivery_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dc_id INTEGER NOT NULL,
    item_order INTEGER DEFAULT 1,
    file_name TEXT,
    details TEXT,
    format_name TEXT,
    size_w REAL DEFAULT 0.0,
    size_h REAL DEFAULT 0.0,
    color INTEGER DEFAULT 1,
    rate REAL DEFAULT 0.0,
    film_charge REAL DEFAULT 0.0,
    amount REAL DEFAULT 0.0,
    design_image_path TEXT,
    total_color INTEGER DEFAULT NULL,
    FOREIGN KEY (dc_id) REFERENCES delivery_challans(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_no TEXT UNIQUE NOT NULL,
    invoice_type TEXT DEFAULT 'TAX',
    date TEXT NOT NULL,
    client_id INTEGER,
    client_name TEXT NOT NULL,
    dc_nos TEXT,
    subtotal REAL DEFAULT 0.0,
    total_colors INTEGER DEFAULT 0,
    total_film_charges REAL DEFAULT 0.0,
    adjustment REAL DEFAULT 0.0,
    taxable_amount REAL DEFAULT 0.0,
    tax_name TEXT,
    cgst_rate REAL DEFAULT 0.0,
    sgst_rate REAL DEFAULT 0.0,
    igst_rate REAL DEFAULT 0.0,
    cgst_amount REAL DEFAULT 0.0,
    sgst_amount REAL DEFAULT 0.0,
    igst_amount REAL DEFAULT 0.0,
    round_off REAL DEFAULT 0.0,
    grand_total REAL DEFAULT 0.0,
    amount_in_words TEXT,
    paid_amount REAL DEFAULT 0.0,
    balance_amount REAL DEFAULT 0.0,
    status TEXT DEFAULT 'ISSUED',
    notes TEXT,
    pdf_path TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    design_status TEXT DEFAULT 'Not Attached',
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS invoice_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL,
    item_order INTEGER DEFAULT 1,
    dc_no TEXT,
    file_name TEXT,
    details TEXT,
    format_name TEXT,
    size_w REAL DEFAULT 0.0,
    size_h REAL DEFAULT 0.0,
    color INTEGER DEFAULT 1,
    rate REAL DEFAULT 0.0,
    film_charge REAL DEFAULT 0.0,
    amount REAL DEFAULT 0.0,
    design_image_path TEXT,
    total_color INTEGER DEFAULT NULL,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_no TEXT UNIQUE NOT NULL,
    client_id INTEGER,
    client_name TEXT NOT NULL,
    date TEXT NOT NULL,
    payment_mode TEXT DEFAULT 'Cash',
    reference_no TEXT,
    amount REAL NOT NULL DEFAULT 0.0,
    notes TEXT,
    pdf_path TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS adjustments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    adj_no TEXT UNIQUE NOT NULL,
    client_id INTEGER,
    client_name TEXT NOT NULL,
    date TEXT NOT NULL,
    receipt_no TEXT,
    reason TEXT,
    amount REAL NOT NULL DEFAULT 0.0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS ledger_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    client_name TEXT NOT NULL,
    date TEXT NOT NULL,
    txn_type TEXT NOT NULL,
    ref_no TEXT NOT NULL,
    particulars TEXT,
    debit REAL DEFAULT 0.0,
    credit REAL DEFAULT 0.0,
    balance_after REAL DEFAULT 0.0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS account (
    username TEXT,
    old_password TEXT,
    new_password TEXT,
    security_q TEXT,
    answer TEXT,
    pass_change TEXT,
    rem_password TEXT,
    ac_lock TEXT,
    del_invoice TEXT,
    ac_deactivate TEXT,
    ac_del TEXT,
    log_history TEXT,
    send_mail TEXT
);

CREATE TABLE IF NOT EXISTS login (
    username TEXT,
    password TEXT,
    realname TEXT,
    role TEXT,
    picture TEXT DEFAULT '',
    email TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS app_kv_store (
    key TEXT PRIMARY KEY,
    value TEXT
);

CREATE TABLE IF NOT EXISTS design_details (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    details TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS gst_due_dates (
    return_name TEXT PRIMARY KEY,
    due_date TEXT,
    last_updated TEXT
);

CREATE TABLE IF NOT EXISTS gst_table (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    gstn TEXT,
    client_name TEXT NOT NULL,
    invoice_no TEXT NOT NULL,
    date TEXT NOT NULL,
    total_amount REAL DEFAULT 0.0,
    taxable_amount REAL DEFAULT 0.0,
    gst_rate TEXT DEFAULT '5%',
    cgst REAL DEFAULT 0.0,
    sgst REAL DEFAULT 0.0,
    quarter INTEGER,
    year TEXT,
    quarter_names TEXT,
    month TEXT,
    status TEXT DEFAULT 'Not Filed',
    due_date TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    icon TEXT,
    message TEXT,
    date TEXT,
    time TEXT,
    link TEXT,
    client_name TEXT,
    is_read INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payment_type (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS profile (
    logo TEXT,
    company TEXT,
    pro_name TEXT,
    designation TEXT,
    first_name TEXT,
    last_name TEXT,
    email TEXT,
    phone_no INTEGER,
    add1 TEXT,
    add2 TEXT,
    add3 TEXT,
    city TEXT,
    state TEXT,
    gst TEXT,
    profile TEXT,
    bank TEXT,
    ac_no TEXT,
    ac_name TEXT,
    ifsc TEXT,
    upi TEXT,
    hsn TEXT
);

CREATE TABLE IF NOT EXISTS quotations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quotation_no TEXT UNIQUE,
    date TEXT,
    company TEXT,
    client_name TEXT,
    items_json TEXT,
    subtotal REAL DEFAULT 0.0,
    tax_mode TEXT,
    sgst REAL DEFAULT 0.0,
    cgst REAL DEFAULT 0.0,
    round_off REAL DEFAULT 0.0,
    grand_total REAL DEFAULT 0.0,
    amount_in_words TEXT,
    pdf_path TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
    tax_invoice_no INTEGER,
    regular_invoice_no INTEGER,
    tax_delivery_no INTEGER,
    regular_delivery_no INTEGER,
    payment_receipt_no INTEGER,
    pdf_generation TEXT,
    client_type TEXT,
    pending_delivery TEXT,
    invoice_name TEXT,
    invoice_pdf TEXT,
    design_path TEXT,
    design_pdf TEXT,
    statements TEXT,
    terms TEXT,
    business_name TEXT,
    gstn TEXT,
    default_gst TEXT,
    q1 INTEGER,
    q2 INTEGER,
    q3 INTEGER,
    q4 INTEGER,
    auto_backup TEXT,
    backup_location TEXT,
    Folder TEXT,
    garvi_path TEXT DEFAULT '',
    template_choice TEXT DEFAULT 'Main'
);

CREATE TABLE IF NOT EXISTS settings_not_in_app (
    remember_overdue TEXT,
    pending_delivery TEXT,
    profile_incomplete TEXT,
    gst_reminder TEXT,
    inv_history TEXT,
    client_overdue TEXT,
    pay_history TEXT,
    gst_deadlines TEXT,
    monthly_summary TEXT,
    backup_reminder TEXT
);

CREATE TABLE IF NOT EXISTS settings_not_sys (
    remember_overdue TEXT,
    pending_delivery TEXT,
    gst_reminder TEXT,
    client_overdue TEXT,
    gst_deadlines TEXT,
    backup_reminder TEXT,
    monthly_summary TEXT DEFAULT 'No'
);

CREATE TABLE IF NOT EXISTS tax_slabs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    rate_cgst REAL DEFAULT 9.0,
    rate_sgst REAL DEFAULT 9.0,
    rate_igst REAL DEFAULT 18.0,
    is_default INTEGER DEFAULT 0
);

CREATE VIEW IF NOT EXISTS delivery_data AS
    SELECT di.id, di.dc_id, dc.dc_no as delivery_no, dc.date, dc.client_name,
           di.color, di.film_charge, di.amount
    FROM delivery_items di
    JOIN delivery_challans dc ON di.dc_id = dc.id;

CREATE VIEW IF NOT EXISTS delivery_view AS
    SELECT id, dc_no as delivery_no, date, client_id, client_name, grand_total as amount,
           total_film_charges as film_charge, total_colors as color,
           CASE
             WHEN status IN ('PENDING', 'Pending') THEN 'Not Billed'
             WHEN status IN ('CONVERTED', 'Converted') THEN 'Converted'
             ELSE status
           END as status,
           notes as design, dc_type as type, adjustment as adjustments
    FROM delivery_challans;

CREATE VIEW IF NOT EXISTS invoice_view AS
    SELECT id, invoice_no, date, client_id, client_name, grand_total as amount,
           total_film_charges as film_charge, total_colors as color, status,
           notes as design, invoice_type as type, adjustment as adjustments
    FROM invoices;

CREATE VIEW IF NOT EXISTS statements AS
    SELECT client_name, date, ref_no AS ref, particulars, debit AS billed, credit AS received
    FROM ledger_entries;

-- Reference Seeds (Idempotent) - Garvi Screen Printing (PrintFlow ERP)
INSERT OR IGNORE INTO price_groups (id, name, description, is_default) VALUES (1, 'Default', 'Standard default screen-printing rates', 1);

-- Screen printing formats / processes with 0.0 default screen/film charges (configurable later)
INSERT OR IGNORE INTO product_formats (id, name, code, default_rate, minimum_charge, film_charge, has_film_charge, sort_order, is_active, details) VALUES
(1, 'Manual Print', 'MAN', 0.0, 0.0, 0.0, 0, 1, 1, 'Manual table screen printing per piece'),
(2, 'Auto Print', 'AUTO', 0.0, 0.0, 0.0, 0, 2, 1, 'Automatic carousel screen printing per piece'),
(3, 'Plastisol', 'PLAS', 0.0, 0.0, 0.0, 0, 3, 1, 'Plastisol ink screen printing'),
(4, 'Water-Based', 'WTR', 0.0, 0.0, 0.0, 0, 4, 1, 'Water-based soft hand ink printing'),
(5, 'Discharge', 'DISC', 0.0, 0.0, 0.0, 0, 5, 1, 'Discharge ink printing on dark garments'),
(6, 'Puff Print', 'PUFF', 0.0, 0.0, 0.0, 0, 6, 1, '3D puff / raised ink printing'),
(7, 'Foil / Glitter', 'FOIL', 0.0, 0.0, 0.0, 0, 7, 1, 'Metallic foil or glitter specialty print'),
(8, 'High Density', 'HD', 0.0, 0.0, 0.0, 0, 8, 1, 'High density multi-layer print'),
(9, 'Screen Charge', 'SCR', 0.0, 0.0, 0.0, 0, 9, 1, 'Screen preparation & exposure charge'),
(10, 'Area Print', 'AREA', 0.0, 0.0, 0.0, 0, 10, 1, 'Area-based sq.inch print calculation');

-- Tax slabs available for selection (no forced default slab)
INSERT OR IGNORE INTO tax_slabs (id, name, rate_cgst, rate_sgst, rate_igst, is_default) VALUES
(1, 'GST0', 0.0, 0.0, 0.0, 0),
(2, 'GST5', 2.5, 2.5, 5.0, 0),
(3, 'GST12', 6.0, 6.0, 12.0, 0),
(4, 'GST18', 9.0, 9.0, 18.0, 0);

INSERT OR IGNORE INTO payment_type (id, type) VALUES
(1, 'Cash'),
(2, 'Cheque'),
(3, 'GPay'),
(4, 'PhonePe'),
(5, 'NEFT'),
(6, 'RTGS'),
(7, 'UPI');

INSERT OR IGNORE INTO design_details (details) VALUES
('Front'), ('Back'), ('Left Chest'), ('Right Chest'), ('Pocket'), ('Left Sleeve'), ('Right Sleeve'), ('Collar'), ('All Over (AOP)'), ('Tag / Neck Label'), ('Pocket + Back'), ('Front + Back');

INSERT OR IGNORE INTO gst_due_dates (return_name, due_date, last_updated) VALUES
('gstr1_monthly', '11-12-2026', ''),
('gstr1_qrmp', '13-01-2027', ''),
('gstr3b_monthly', '20-12-2026', ''),
('gstr3b_qrmp_cat1', '22-01-2027', ''),
('gstr3b_qrmp_cat2', '24-01-2027', ''),
('cmp_08', '18-01-2027', ''),
('gstr_9', '31-12-2026', '');

INSERT INTO settings_not_in_app (remember_overdue, pending_delivery, profile_incomplete, gst_reminder, inv_history, client_overdue, pay_history, gst_deadlines, monthly_summary, backup_reminder)
SELECT 'Yes', 'No', 'No', 'Yes', 'Yes', 'No', 'Yes', 'Yes', 'Yes', 'Yes'
WHERE NOT EXISTS (SELECT 1 FROM settings_not_in_app);

INSERT INTO settings_not_sys (remember_overdue, pending_delivery, gst_reminder, client_overdue, gst_deadlines, backup_reminder, monthly_summary)
SELECT 'Yes', 'No', 'No', 'No', 'No', 'Yes', 'No'
WHERE NOT EXISTS (SELECT 1 FROM settings_not_sys);

INSERT INTO settings (tax_invoice_no, regular_invoice_no, tax_delivery_no, regular_delivery_no, payment_receipt_no, pdf_generation, client_type, pending_delivery, invoice_name, invoice_pdf, design_path, design_pdf, statements, terms, business_name, gstn, default_gst, q1, q2, q3, q4, auto_backup, backup_location, Folder, garvi_path, template_choice)
SELECT 1, 1, 1, 1, 1, 'Yes', 'Sale', 'Yes', 'Invoice', '', '', '', '', '1. Goods once printed cannot be returned.\n2. Subject to Tirupur jurisdiction.', 'Garvi Screen Printing', '', '', 1, 1, 1, 1, 'Yes', '', '', '', 'Main'
WHERE NOT EXISTS (SELECT 1 FROM settings);

INSERT INTO profile (profile, company, pro_name, designation, first_name, last_name, email, phone_no, add1, add2, add3, city, state, gst, profile, bank, ac_no, ac_name, ifsc, upi, hsn, logo)
SELECT 'Tax Invoice', 'GARVI SCREEN PRINTING', 'Garvi Admin', 'Proprietor', 'Garvi', 'Printing', '', '', '', '', '', 'Tirupur', 'Tamil Nadu', '', 'Tax Invoice', '', '', 'Garvi Screen Printing', '', '', '998912', 'assets/images/glogo.png'
WHERE NOT EXISTS (SELECT 1 FROM profile WHERE profile = 'Tax Invoice');

INSERT INTO profile (profile, company, pro_name, designation, first_name, last_name, email, phone_no, add1, add2, add3, city, state, gst, profile, bank, ac_no, ac_name, ifsc, upi, hsn, logo)
SELECT 'Regular Invoice', 'GARVI SCREEN PRINTING', 'Garvi Admin', 'Proprietor', 'Garvi', 'Printing', '', '', '', '', '', 'Tirupur', 'Tamil Nadu', '', 'Regular Invoice', '', '', 'Garvi Screen Printing', '', '', '998912', 'assets/images/glogo.png'
WHERE NOT EXISTS (SELECT 1 FROM profile WHERE profile = 'Regular Invoice');

INSERT INTO login (username, password, realname, role, picture, email)
SELECT 'GarviAdmin', '', 'Garvi Screen Printing', 'Admin', '', ''
WHERE NOT EXISTS (SELECT 1 FROM login);

INSERT INTO account (username, old_password, new_password, security_q, answer, pass_change, rem_password, ac_lock, del_invoice, ac_deactivate, ac_del, log_history, send_mail)
SELECT 'GarviAdmin', '', '', '', '', 'No', 'No', 'No', 'No', 'No', 'No', 'Yes', 'No'
WHERE NOT EXISTS (SELECT 1 FROM account);
