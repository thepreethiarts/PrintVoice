-- PrintFlow ERP Extensions (All 7 Phases) for Garvi Screen Printing
-- Idempotent schema applied alongside core schema.sql

CREATE TABLE IF NOT EXISTS document_sequences (
    doc_key TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    prefix TEXT NOT NULL DEFAULT '',
    next_number INTEGER NOT NULL DEFAULT 1,
    padding INTEGER NOT NULL DEFAULT 4,
    suffix TEXT NOT NULL DEFAULT '',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO document_sequences (doc_key, label, prefix, next_number, padding, suffix) VALUES
('REGULAR_INVOICE', 'Regular Invoice', 'INV-', 1, 4, ''),
('TAX_INVOICE', 'Tax Invoice', 'INV-', 1, 4, ''),
('REGULAR_DC', 'Regular Delivery Challan', 'DC-', 1, 4, ''),
('TAX_DC', 'Tax Delivery Challan', 'DC-', 1, 4, ''),
('QUOTATION', 'Quotation', 'QTN-', 1, 4, ''),
('ENQUIRY', 'Enquiry', 'ENQ-', 1, 4, ''),
('SALES_ORDER', 'Sales Order', 'SO-', 1, 4, ''),
('JOB_CARD', 'Job Card', 'JC-', 1, 4, ''),
('PURCHASE_ORDER', 'Purchase Order', 'PO-', 1, 4, ''),
('GRN', 'Goods Receipt', 'GRN-', 1, 4, ''),
('PURCHASE_BILL', 'Purchase Bill', 'PB-', 1, 4, ''),
('QC', 'Quality Inspection', 'QC-', 1, 4, ''),
('PACKING', 'Packing Record', 'PACK-', 1, 4, ''),
('DISPATCH', 'Dispatch Note', 'DISP-', 1, 4, ''),
('RECEIPT', 'Payment Receipt', 'REC-', 1, 4, ''),
('EXPENSE', 'Expense Voucher', 'EXP-', 1, 4, ''),
('JOURNAL', 'Journal Entry', 'JRN-', 1, 4, '');

-- Phase 1: Masters
CREATE TABLE IF NOT EXISTS garment_masters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT UNIQUE,
    name TEXT NOT NULL,
    brand TEXT DEFAULT '',
    fabric TEXT DEFAULT 'Cotton',
    gsm INTEGER DEFAULT 180,
    color TEXT DEFAULT '',
    sizes TEXT DEFAULT 'S,M,L,XL,XXL',
    unit TEXT DEFAULT 'Pcs',
    default_cost REAL DEFAULT 0.0,
    default_price REAL DEFAULT 0.0,
    hsn_code TEXT DEFAULT '6109',
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS print_methods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    mode TEXT DEFAULT 'Manual',
    description TEXT DEFAULT '',
    default_piece_rate REAL DEFAULT 0.0,
    default_color_rate REAL DEFAULT 0.0,
    default_screen_rate REAL DEFAULT 0.0,
    default_setup_charge REAL DEFAULT 0.0,
    sac_code TEXT DEFAULT '998912',
    is_active INTEGER DEFAULT 1
);

INSERT OR IGNORE INTO print_methods (name, mode, description, default_piece_rate, default_color_rate, default_screen_rate, default_setup_charge, sac_code) VALUES
('Manual Screen Print', 'Manual', 'Manual table screen printing', 0.0, 0.0, 0.0, 0.0, '998912'),
('Automatic Screen Print', 'Automatic', 'Automatic carousel press printing', 0.0, 0.0, 0.0, 0.0, '998912'),
('Plastisol Print', 'Manual/Auto', 'Opaque plastisol ink screen print', 0.0, 0.0, 0.0, 0.0, '998912'),
('Water-Based Print', 'Manual/Auto', 'Soft hand water-based ink print', 0.0, 0.0, 0.0, 0.0, '998912'),
('Discharge Print', 'Manual/Auto', 'Discharge ink on reactive dyed cotton', 0.0, 0.0, 0.0, 0.0, '998912'),
('Puff / High Density', 'Manual/Auto', '3D puff or high-density raised print', 0.0, 0.0, 0.0, 0.0, '998912'),
('Foil / Glitter', 'Manual/Auto', 'Adhesive screen print + foil/glitter transfer', 0.0, 0.0, 0.0, 0.0, '998912');

-- Phase 2: Enquiries, Quotations (with revisions), Sales Orders, Customer-Supplied Receipts
CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    enquiry_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    client_id INTEGER,
    client_name TEXT NOT NULL,
    product_name TEXT NOT NULL,
    garment_type TEXT DEFAULT 'T-Shirt',
    garment_source TEXT DEFAULT 'Customer-Supplied',
    quantity INTEGER DEFAULT 0,
    colors_count INTEGER DEFAULT 1,
    positions TEXT DEFAULT '',
    preferred_method TEXT DEFAULT 'Manual Screen Print',
    delivery_date TEXT DEFAULT '',
    artwork_ref TEXT DEFAULT '',
    status TEXT DEFAULT 'New',
    notes TEXT DEFAULT '',
    converted_quotation_no TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS erp_quotations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quotation_no TEXT UNIQUE NOT NULL,
    revision_no INTEGER DEFAULT 1,
    date TEXT NOT NULL,
    validity_date TEXT DEFAULT '',
    delivery_date TEXT DEFAULT '',
    reference_no TEXT DEFAULT '',
    client_id INTEGER,
    client_name TEXT NOT NULL,
    enquiry_no TEXT DEFAULT '',
    gst_slab TEXT DEFAULT 'Non GST',
    cgst_rate REAL DEFAULT 0.0,
    sgst_rate REAL DEFAULT 0.0,
    igst_rate REAL DEFAULT 0.0,
    subtotal REAL DEFAULT 0.0,
    discount REAL DEFAULT 0.0,
    taxable_value REAL DEFAULT 0.0,
    cgst_amount REAL DEFAULT 0.0,
    sgst_amount REAL DEFAULT 0.0,
    igst_amount REAL DEFAULT 0.0,
    round_off REAL DEFAULT 0.0,
    grand_total REAL DEFAULT 0.0,
    amount_in_words TEXT DEFAULT '',
    terms TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    status TEXT DEFAULT 'Draft',
    converted_order_no TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS erp_quotation_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quotation_id INTEGER NOT NULL,
    item_order INTEGER DEFAULT 1,
    product_name TEXT NOT NULL,
    fabric TEXT DEFAULT '',
    gsm INTEGER DEFAULT 0,
    garment_color TEXT DEFAULT '',
    size_breakdown TEXT DEFAULT '',
    quantity INTEGER DEFAULT 0,
    printing_method TEXT DEFAULT '',
    print_position TEXT DEFAULT '',
    print_width REAL DEFAULT 0.0,
    print_height REAL DEFAULT 0.0,
    colors_count INTEGER DEFAULT 1,
    screens_count INTEGER DEFAULT 0,
    piece_rate REAL DEFAULT 0.0,
    color_rate REAL DEFAULT 0.0,
    screen_rate REAL DEFAULT 0.0,
    setup_charge REAL DEFAULT 0.0,
    special_ink_charge REAL DEFAULT 0.0,
    artwork_charge REAL DEFAULT 0.0,
    curing_packing_charge REAL DEFAULT 0.0,
    line_total REAL DEFAULT 0.0,
    FOREIGN KEY (quotation_id) REFERENCES erp_quotations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS erp_quotation_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quotation_id INTEGER NOT NULL,
    revision_no INTEGER NOT NULL,
    snapshot_json TEXT NOT NULL,
    reason TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (quotation_id) REFERENCES erp_quotations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sales_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    delivery_date TEXT DEFAULT '',
    client_id INTEGER,
    client_name TEXT NOT NULL,
    quotation_no TEXT DEFAULT '',
    order_type TEXT DEFAULT 'Customer-Supplied Garments',
    status TEXT DEFAULT 'Confirmed',
    priority TEXT DEFAULT 'Normal',
    total_qty INTEGER DEFAULT 0,
    garment_received_qty INTEGER DEFAULT 0,
    subtotal REAL DEFAULT 0.0,
    discount REAL DEFAULT 0.0,
    gst_slab TEXT DEFAULT 'Non GST',
    tax_amount REAL DEFAULT 0.0,
    grand_total REAL DEFAULT 0.0,
    notes TEXT DEFAULT '',
    specs_locked INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS sales_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    item_order INTEGER DEFAULT 1,
    product_name TEXT NOT NULL,
    fabric TEXT DEFAULT '',
    gsm INTEGER DEFAULT 0,
    garment_color TEXT DEFAULT '',
    size_breakdown TEXT DEFAULT '',
    quantity INTEGER DEFAULT 0,
    printing_method TEXT DEFAULT '',
    print_position TEXT DEFAULT '',
    print_width REAL DEFAULT 0.0,
    print_height REAL DEFAULT 0.0,
    colors_count INTEGER DEFAULT 1,
    screens_count INTEGER DEFAULT 0,
    piece_rate REAL DEFAULT 0.0,
    color_rate REAL DEFAULT 0.0,
    screen_rate REAL DEFAULT 0.0,
    setup_charge REAL DEFAULT 0.0,
    special_ink_charge REAL DEFAULT 0.0,
    line_total REAL DEFAULT 0.0,
    FOREIGN KEY (order_id) REFERENCES sales_orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS customer_material_receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_no TEXT NOT NULL,
    date TEXT NOT NULL,
    order_id INTEGER,
    order_no TEXT NOT NULL,
    client_id INTEGER,
    client_name TEXT NOT NULL,
    garment_desc TEXT NOT NULL,
    color TEXT DEFAULT '',
    size_breakdown TEXT DEFAULT '',
    received_qty INTEGER DEFAULT 0,
    damaged_qty INTEGER DEFAULT 0,
    accepted_qty INTEGER DEFAULT 0,
    remarks TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES sales_orders(id) ON DELETE SET NULL
);

-- Phase 3: Artworks, Screens, Machines, Job Cards & Production
CREATE TABLE IF NOT EXISTS artworks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    artwork_code TEXT UNIQUE NOT NULL,
    order_id INTEGER,
    order_no TEXT DEFAULT '',
    client_id INTEGER,
    client_name TEXT NOT NULL,
    title TEXT NOT NULL,
    file_path TEXT DEFAULT '',
    file_format TEXT DEFAULT 'PNG',
    width_in REAL DEFAULT 0.0,
    height_in REAL DEFAULT 0.0,
    colors_count INTEGER DEFAULT 1,
    color_names TEXT DEFAULT '',
    positions TEXT DEFAULT '',
    separations_ready INTEGER DEFAULT 0,
    version INTEGER DEFAULT 1,
    status TEXT DEFAULT 'Received',
    remarks TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS screens_register (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    screen_code TEXT UNIQUE NOT NULL,
    mesh_count TEXT DEFAULT '120T',
    frame_size TEXT DEFAULT '20x24"',
    emulsion TEXT DEFAULT '',
    artwork_id INTEGER,
    artwork_title TEXT DEFAULT '',
    prep_date TEXT DEFAULT '',
    condition TEXT DEFAULT 'Good',
    storage_location TEXT DEFAULT '',
    status TEXT DEFAULT 'Reusable',
    reuse_count INTEGER DEFAULT 0,
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS machines_register (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    machine_code TEXT UNIQUE NOT NULL,
    machine_name TEXT NOT NULL,
    manufacturer TEXT DEFAULT '',
    machine_type TEXT DEFAULT 'Manual',
    stations INTEGER DEFAULT 4,
    max_colors INTEGER DEFAULT 4,
    max_area TEXT DEFAULT '16x20"',
    capacity_per_hr INTEGER DEFAULT 150,
    install_date TEXT DEFAULT '',
    status TEXT DEFAULT 'Active',
    downtime_hours REAL DEFAULT 0.0,
    notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS job_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_no TEXT UNIQUE NOT NULL,
    order_id INTEGER,
    order_no TEXT DEFAULT '',
    client_id INTEGER,
    client_name TEXT NOT NULL,
    product_name TEXT NOT NULL,
    garment_source TEXT DEFAULT 'Customer-Supplied',
    total_qty INTEGER DEFAULT 0,
    size_breakdown TEXT DEFAULT '',
    printing_method TEXT DEFAULT 'Manual Screen Print',
    machine_id INTEGER,
    machine_name TEXT DEFAULT '',
    artwork_id INTEGER,
    artwork_version INTEGER DEFAULT 1,
    mesh_count TEXT DEFAULT '120T',
    ink_type TEXT DEFAULT 'Plastisol',
    print_positions TEXT DEFAULT '',
    color_sequence TEXT DEFAULT '',
    squeegee_hardness TEXT DEFAULT '70 Shore',
    curing_instructions TEXT DEFAULT '160C / 90s',
    registration_notes TEXT DEFAULT '',
    priority TEXT DEFAULT 'Normal',
    due_date TEXT DEFAULT '',
    stage TEXT DEFAULT 'Pending Setup',
    issued_qty INTEGER DEFAULT 0,
    printed_qty INTEGER DEFAULT 0,
    rejected_qty INTEGER DEFAULT 0,
    rework_qty INTEGER DEFAULT 0,
    accepted_qty INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS production_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_date TEXT NOT NULL,
    shift TEXT DEFAULT 'Day',
    job_card_id INTEGER NOT NULL,
    job_no TEXT NOT NULL,
    order_no TEXT DEFAULT '',
    machine_id INTEGER,
    machine_name TEXT DEFAULT '',
    operator_name TEXT DEFAULT '',
    mode TEXT DEFAULT 'Manual',
    setup_mins INTEGER DEFAULT 0,
    run_mins INTEGER DEFAULT 0,
    downtime_mins INTEGER DEFAULT 0,
    downtime_reason TEXT DEFAULT '',
    target_qty INTEGER DEFAULT 0,
    printed_qty INTEGER DEFAULT 0,
    rejected_qty INTEGER DEFAULT 0,
    reprint_qty INTEGER DEFAULT 0,
    accepted_qty INTEGER DEFAULT 0,
    remarks TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (job_card_id) REFERENCES job_cards(id) ON DELETE CASCADE
);

-- Phase 4: Inventory & Purchasing
CREATE TABLE IF NOT EXISTS inventory_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT DEFAULT 'Ink',
    brand TEXT DEFAULT '',
    fabric TEXT DEFAULT '',
    gsm INTEGER DEFAULT 0,
    color TEXT DEFAULT '',
    size TEXT DEFAULT '',
    unit TEXT DEFAULT 'Pcs',
    current_stock REAL DEFAULT 0.0,
    reorder_level REAL DEFAULT 0.0,
    unit_cost REAL DEFAULT 0.0,
    location TEXT DEFAULT 'Main Store',
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL,
    item_name TEXT NOT NULL,
    movement_type TEXT NOT NULL,
    qty_delta REAL NOT NULL,
    balance_after REAL NOT NULL,
    unit_cost REAL DEFAULT 0.0,
    ref_type TEXT DEFAULT '',
    ref_no TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    movement_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_code TEXT UNIQUE NOT NULL,
    name TEXT UNIQUE NOT NULL,
    contact_person TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    email TEXT DEFAULT '',
    gstin TEXT DEFAULT '',
    address TEXT DEFAULT '',
    city TEXT DEFAULT '',
    state TEXT DEFAULT 'Tamil Nadu',
    opening_balance REAL DEFAULT 0.0,
    current_balance REAL DEFAULT 0.0,
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    expected_date TEXT DEFAULT '',
    supplier_id INTEGER,
    supplier_name TEXT NOT NULL,
    status TEXT DEFAULT 'Ordered',
    subtotal REAL DEFAULT 0.0,
    gst_amount REAL DEFAULT 0.0,
    grand_total REAL DEFAULT 0.0,
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS purchase_po_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_id INTEGER NOT NULL,
    inventory_item_id INTEGER,
    item_name TEXT NOT NULL,
    unit TEXT DEFAULT 'Pcs',
    ordered_qty REAL DEFAULT 0.0,
    received_qty REAL DEFAULT 0.0,
    unit_rate REAL DEFAULT 0.0,
    gst_rate REAL DEFAULT 0.0,
    line_total REAL DEFAULT 0.0,
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS goods_receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    grn_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    po_id INTEGER,
    po_no TEXT DEFAULT '',
    supplier_id INTEGER,
    supplier_name TEXT NOT NULL,
    items_json TEXT DEFAULT '[]',
    total_qty REAL DEFAULT 0.0,
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS purchase_bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    supplier_id INTEGER,
    supplier_name TEXT NOT NULL,
    po_no TEXT DEFAULT '',
    grn_no TEXT DEFAULT '',
    taxable_amount REAL DEFAULT 0.0,
    gst_amount REAL DEFAULT 0.0,
    grand_total REAL DEFAULT 0.0,
    paid_amount REAL DEFAULT 0.0,
    balance_amount REAL DEFAULT 0.0,
    status TEXT DEFAULT 'Unpaid',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS supplier_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pay_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    supplier_id INTEGER,
    supplier_name TEXT NOT NULL,
    bill_no TEXT DEFAULT '',
    payment_mode TEXT DEFAULT 'Bank',
    reference_no TEXT DEFAULT '',
    amount REAL DEFAULT 0.0,
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Phase 5: QC, Packing & Dispatch
CREATE TABLE IF NOT EXISTS qc_inspections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    qc_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    job_card_id INTEGER,
    job_no TEXT DEFAULT '',
    order_no TEXT DEFAULT '',
    client_name TEXT NOT NULL,
    inspector TEXT DEFAULT '',
    inspected_qty INTEGER DEFAULT 0,
    passed_qty INTEGER DEFAULT 0,
    failed_qty INTEGER DEFAULT 0,
    rework_qty INTEGER DEFAULT 0,
    rejected_qty INTEGER DEFAULT 0,
    checklist_json TEXT DEFAULT '{}',
    outcome TEXT DEFAULT 'Passed',
    remarks TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS packing_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pack_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    order_no TEXT DEFAULT '',
    job_no TEXT DEFAULT '',
    client_name TEXT NOT NULL,
    package_count INTEGER DEFAULT 1,
    packed_qty INTEGER DEFAULT 0,
    size_breakdown TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dispatches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dispatch_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    order_no TEXT DEFAULT '',
    client_id INTEGER,
    client_name TEXT NOT NULL,
    dc_no TEXT DEFAULT '',
    pack_no TEXT DEFAULT '',
    dispatched_qty INTEGER DEFAULT 0,
    transporter TEXT DEFAULT '',
    vehicle_no TEXT DEFAULT '',
    tracking_no TEXT DEFAULT '',
    delivery_address TEXT DEFAULT '',
    status TEXT DEFAULT 'Dispatched',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Phase 6: Expenses, Double-Entry Accounting & Job Costing
CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    expense_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    category TEXT NOT NULL,
    vendor TEXT DEFAULT '',
    payment_mode TEXT DEFAULT 'Cash',
    amount REAL DEFAULT 0.0,
    gst_amount REAL DEFAULT 0.0,
    total_amount REAL DEFAULT 0.0,
    job_no TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS accounts_chart (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT UNIQUE NOT NULL,
    account_type TEXT NOT NULL,
    balance REAL DEFAULT 0.0,
    is_system INTEGER DEFAULT 1
);

INSERT OR IGNORE INTO accounts_chart (code, name, account_type, balance, is_system) VALUES
('1001', 'Cash in Hand', 'Asset', 0.0, 1),
('1002', 'Bank Account', 'Asset', 0.0, 1),
('1100', 'Accounts Receivable', 'Asset', 0.0, 1),
('1200', 'Inventory Asset', 'Asset', 0.0, 1),
('1300', 'GST Input Credit', 'Asset', 0.0, 1),
('2001', 'Accounts Payable', 'Liability', 0.0, 1),
('2100', 'GST Output Payable', 'Liability', 0.0, 1),
('3001', 'Owner Capital', 'Equity', 0.0, 1),
('4001', 'Screen Printing Revenue', 'Income', 0.0, 1),
('4002', 'Garment Sales Revenue', 'Income', 0.0, 1),
('5001', 'Direct Material & Ink Cost', 'Expense', 0.0, 1),
('5002', 'Direct Labour', 'Expense', 0.0, 1),
('5100', 'Factory Overhead (Power/Rent/Maint)', 'Expense', 0.0, 1),
('5200', 'Operating & Admin Expenses', 'Expense', 0.0, 1);

CREATE TABLE IF NOT EXISTS journal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_no TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    ref_type TEXT DEFAULT 'Manual',
    ref_no TEXT DEFAULT '',
    narration TEXT DEFAULT '',
    total_debit REAL DEFAULT 0.0,
    total_credit REAL DEFAULT 0.0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS journal_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_id INTEGER NOT NULL,
    account_id INTEGER NOT NULL,
    account_name TEXT NOT NULL,
    debit REAL DEFAULT 0.0,
    credit REAL DEFAULT 0.0,
    FOREIGN KEY (entry_id) REFERENCES journal_entries(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts_chart(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS job_cost_sheets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_no TEXT UNIQUE NOT NULL,
    order_no TEXT DEFAULT '',
    client_name TEXT DEFAULT '',
    estimated_cost REAL DEFAULT 0.0,
    garment_cost REAL DEFAULT 0.0,
    ink_cost REAL DEFAULT 0.0,
    screen_cost REAL DEFAULT 0.0,
    artwork_cost REAL DEFAULT 0.0,
    labour_cost REAL DEFAULT 0.0,
    machine_cost REAL DEFAULT 0.0,
    curing_packaging_cost REAL DEFAULT 0.0,
    overhead_cost REAL DEFAULT 0.0,
    total_actual_cost REAL DEFAULT 0.0,
    revenue REAL DEFAULT 0.0,
    gross_profit REAL DEFAULT 0.0,
    margin_pct REAL DEFAULT 0.0,
    accepted_qty INTEGER DEFAULT 0,
    cost_per_piece REAL DEFAULT 0.0,
    notes TEXT DEFAULT '',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Phase 7: Audit Logs & Backup History
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_ref TEXT DEFAULT '',
    details TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS backup_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    backup_type TEXT NOT NULL,
    file_path TEXT NOT NULL,
    size_bytes INTEGER DEFAULT 0,
    status TEXT DEFAULT 'Success',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
