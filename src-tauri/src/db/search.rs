use rusqlite::Result;
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchDesignItem {
    pub id: i64,
    pub file_name: String,
    pub details: Option<String>,
    pub color: Option<String>,
    pub total_color: Option<String>,
    pub design_image_path: Option<String>,
    pub image_preview: Option<String>,
    pub client_name: String,
    pub dc_id: Option<i64>,
    pub dc_no: Option<String>,
    pub dc_date: Option<String>,
    pub inv_id: Option<i64>,
    pub invoice_no: Option<String>,
    pub inv_date: Option<String>,
    pub source_type: String, // "Delivery" or "Invoice"
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchDeliveryItem {
    pub id: i64,
    pub dc_no: String,
    pub date: String,
    pub client_name: String,
    pub grand_total: f64,
    pub design_status: Option<String>,
    pub converted_invoice_no: Option<String>,
    pub items_summary: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchInvoiceItem {
    pub id: i64,
    pub invoice_no: String,
    pub date: String,
    pub client_name: String,
    pub dc_nos: Option<String>,
    pub grand_total: f64,
    pub balance_amount: f64,
    pub status: String,
    pub items_summary: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchPaymentItem {
    pub id: i64,
    pub receipt_no: String,
    pub date: String,
    pub client_name: String,
    pub payment_mode: String,
    pub reference_no: Option<String>,
    pub amount: f64,
    pub notes: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchClientItem {
    pub id: i64,
    pub client_name: String,
    pub phone: Option<String>,
    pub gstn: Option<String>,
    pub city: Option<String>,
    pub balance: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GlobalSearchResults {
    pub query: String,
    pub designs: Vec<SearchDesignItem>,
    pub deliveries: Vec<SearchDeliveryItem>,
    pub invoices: Vec<SearchInvoiceItem>,
    pub payments: Vec<SearchPaymentItem>,
    pub clients: Vec<SearchClientItem>,
    pub total_count: usize,
}

fn ensure_search_indexes(conn: &rusqlite::Connection) -> Result<()> {
    conn.execute_batch("
        CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(client_name);
        CREATE INDEX IF NOT EXISTS idx_dc_search ON delivery_challans(dc_no, client_name, date);
        CREATE INDEX IF NOT EXISTS idx_di_search ON delivery_items(dc_id, file_name);
        CREATE INDEX IF NOT EXISTS idx_inv_search ON invoices(invoice_no, client_name, date);
        CREATE INDEX IF NOT EXISTS idx_ii_search ON invoice_items(invoice_id, file_name);
        CREATE INDEX IF NOT EXISTS idx_pay_search ON payments(receipt_no, client_name, date);
    ")?;
    Ok(())
}

pub fn global_search(query: &str) -> Result<GlobalSearchResults> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(GlobalSearchResults {
            query: String::new(),
            designs: Vec::new(),
            deliveries: Vec::new(),
            invoices: Vec::new(),
            payments: Vec::new(),
            clients: Vec::new(),
            total_count: 0,
        });
    }

    let conn = open_db()?;
    let _ = ensure_search_indexes(&conn);
    let pattern = format!("%{}%", q);

    // 1. Designs from delivery_items
    let mut designs: Vec<SearchDesignItem> = Vec::new();
    {
        let sql = "SELECT 
                    di.id,
                    COALESCE(di.file_name, ''),
                    di.details,
                    CAST(di.color AS TEXT),
                    CAST(di.total_color AS TEXT),
                    di.design_image_path,
                    dc.id as dc_id,
                    CAST(dc.dc_no AS TEXT),
                    dc.date as dc_date,
                    COALESCE(dc.client_name, ''),
                    CAST(dc.converted_invoice_no AS TEXT)
                   FROM delivery_items di
                   JOIN delivery_challans dc ON di.dc_id = dc.id
                   WHERE (di.design_image_path IS NOT NULL AND TRIM(di.design_image_path) != '')
                     AND (di.file_name LIKE ?1 OR di.details LIKE ?1 OR dc.client_name LIKE ?1 OR CAST(dc.dc_no AS TEXT) LIKE ?1 OR CAST(dc.converted_invoice_no AS TEXT) LIKE ?1)
                   ORDER BY dc.date DESC, dc.id DESC
                   LIMIT 50";
        if let Ok(mut stmt) = conn.prepare(sql) {
            let rows = stmt.query_map([&pattern], |r| {
                let img_path: Option<String> = r.get(5)?;
                Ok(SearchDesignItem {
                    id: r.get(0)?,
                    file_name: r.get(1)?,
                    details: r.get(2)?,
                    color: r.get(3)?,
                    total_color: r.get(4)?,
                    design_image_path: img_path,
                    image_preview: None,
                    dc_id: r.get(6)?,
                    dc_no: r.get(7)?,
                    dc_date: r.get(8)?,
                    client_name: r.get(9)?,
                    invoice_no: r.get(10)?,
                    inv_id: None,
                    inv_date: None,
                    source_type: "Delivery".into(),
                })
            });
            if let Ok(iter) = rows {
                for it in iter.flatten() {
                    designs.push(it);
                }
            }
        }
    }

    // Designs from invoice_items (falling back to linked delivery_items image path when empty)
    {
        let sql = "SELECT id, file_name, details, col_str, tot_col_str, resolved_path, inv_id, invoice_no, inv_date, client_name, dc_no FROM (
                    SELECT 
                     ii.id,
                     COALESCE(ii.file_name, '') AS file_name,
                     ii.details,
                     CAST(ii.color AS TEXT) AS col_str,
                     CAST(ii.total_color AS TEXT) AS tot_col_str,
                     COALESCE(
                         NULLIF(TRIM(ii.design_image_path), ''),
                         (SELECT di.design_image_path FROM delivery_challans dc JOIN delivery_items di ON di.dc_id = dc.id
                          WHERE CAST(dc.dc_no AS TEXT) = CAST(ii.dc_no AS TEXT) AND di.file_name = ii.file_name AND COALESCE(TRIM(di.design_image_path), '') != '' LIMIT 1),
                         ''
                     ) AS resolved_path,
                     inv.id as inv_id,
                     CAST(inv.invoice_no AS TEXT) AS invoice_no,
                     inv.date as inv_date,
                     COALESCE(inv.client_name, '') AS client_name,
                     CAST(ii.dc_no AS TEXT) AS dc_no
                    FROM invoice_items ii
                    JOIN invoices inv ON ii.invoice_id = inv.id
                    WHERE (ii.file_name LIKE ?1 OR ii.details LIKE ?1 OR inv.client_name LIKE ?1 OR CAST(inv.invoice_no AS TEXT) LIKE ?1 OR CAST(ii.dc_no AS TEXT) LIKE ?1)
                    ORDER BY inv.date DESC, inv.id DESC
                    LIMIT 100
                   ) WHERE resolved_path != '' LIMIT 50";
        if let Ok(mut stmt) = conn.prepare(sql) {
            let rows = stmt.query_map([&pattern], |r| {
                let img_path: Option<String> = r.get(5)?;
                Ok(SearchDesignItem {
                    id: r.get(0)?,
                    file_name: r.get(1)?,
                    details: r.get(2)?,
                    color: r.get(3)?,
                    total_color: r.get(4)?,
                    design_image_path: img_path,
                    image_preview: None,
                    inv_id: r.get(6)?,
                    invoice_no: r.get(7)?,
                    inv_date: r.get(8)?,
                    client_name: r.get(9)?,
                    dc_no: r.get(10)?,
                    dc_id: None,
                    dc_date: None,
                    source_type: "Invoice".into(),
                })
            });
            if let Ok(iter) = rows {
                for it in iter.flatten() {
                    designs.push(it);
                }
            }
        }
    }

    // 2. Delivery Challans
    let mut deliveries: Vec<SearchDeliveryItem> = Vec::new();
    {
        let sql = "SELECT 
                    dc.id, dc.dc_no, dc.date, dc.client_name, dc.grand_total, dc.design_status, dc.converted_invoice_no,
                    COALESCE(
                        (SELECT GROUP_CONCAT(di.file_name || CASE WHEN di.details IS NOT NULL AND di.details != '' THEN ' (' || di.details || ')' ELSE '' END, ', ')
                         FROM delivery_items di 
                         WHERE di.dc_id = dc.id AND (di.file_name LIKE ?1 OR di.details LIKE ?1)),
                        (SELECT GROUP_CONCAT(di.file_name || CASE WHEN di.details IS NOT NULL AND di.details != '' THEN ' (' || di.details || ')' ELSE '' END, ', ')
                         FROM delivery_items di 
                         WHERE di.dc_id = dc.id)
                    ) as items_summary
                   FROM delivery_challans dc
                   WHERE dc.dc_no LIKE ?1 OR dc.client_name LIKE ?1 OR dc.converted_invoice_no LIKE ?1
                      OR dc.id IN (SELECT di.dc_id FROM delivery_items di WHERE di.file_name LIKE ?1 OR di.details LIKE ?1)
                   ORDER BY dc.date DESC, dc.id DESC
                   LIMIT 50";
        if let Ok(mut stmt) = conn.prepare(sql) {
            let rows = stmt.query_map([&pattern], |r| {
                Ok(SearchDeliveryItem {
                    id: r.get(0)?,
                    dc_no: r.get(1)?,
                    date: r.get(2)?,
                    client_name: r.get(3)?,
                    grand_total: r.get(4)?,
                    design_status: r.get(5)?,
                    converted_invoice_no: r.get(6)?,
                    items_summary: r.get(7)?,
                })
            });
            if let Ok(iter) = rows {
                for it in iter.flatten() {
                    deliveries.push(it);
                }
            }
        }
    }

    // 3. Invoices
    let mut invoices: Vec<SearchInvoiceItem> = Vec::new();
    {
        let sql = "SELECT 
                    inv.id, inv.invoice_no, inv.date, inv.client_name, inv.dc_nos, inv.grand_total, inv.balance_amount, inv.status,
                    COALESCE(
                        (SELECT GROUP_CONCAT(ii.file_name || CASE WHEN ii.details IS NOT NULL AND ii.details != '' THEN ' (' || ii.details || ')' ELSE '' END, ', ')
                         FROM invoice_items ii 
                         WHERE ii.invoice_id = inv.id AND (ii.file_name LIKE ?1 OR ii.details LIKE ?1)),
                        (SELECT GROUP_CONCAT(ii.file_name || CASE WHEN ii.details IS NOT NULL AND ii.details != '' THEN ' (' || ii.details || ')' ELSE '' END, ', ')
                         FROM invoice_items ii 
                         WHERE ii.invoice_id = inv.id)
                    ) as items_summary
                   FROM invoices inv
                   WHERE inv.invoice_no LIKE ?1 OR inv.client_name LIKE ?1 OR inv.dc_nos LIKE ?1
                      OR inv.id IN (SELECT ii.invoice_id FROM invoice_items ii WHERE ii.file_name LIKE ?1 OR ii.details LIKE ?1)
                   ORDER BY inv.date DESC, inv.id DESC
                   LIMIT 50";
        if let Ok(mut stmt) = conn.prepare(sql) {
            let rows = stmt.query_map([&pattern], |r| {
                Ok(SearchInvoiceItem {
                    id: r.get(0)?,
                    invoice_no: r.get(1)?,
                    date: r.get(2)?,
                    client_name: r.get(3)?,
                    dc_nos: r.get(4)?,
                    grand_total: r.get(5)?,
                    balance_amount: r.get(6)?,
                    status: r.get(7)?,
                    items_summary: r.get(8)?,
                })
            });
            if let Ok(iter) = rows {
                for it in iter.flatten() {
                    invoices.push(it);
                }
            }
        }
    }

    // 4. Payments
    let mut payments: Vec<SearchPaymentItem> = Vec::new();
    {
        let sql = "SELECT id, receipt_no, date, client_name, payment_mode, reference_no, amount, notes
                   FROM payments
                   WHERE receipt_no LIKE ?1 OR client_name LIKE ?1 OR reference_no LIKE ?1 OR payment_mode LIKE ?1 OR notes LIKE ?1
                   ORDER BY date DESC, id DESC
                   LIMIT 50";
        if let Ok(mut stmt) = conn.prepare(sql) {
            let rows = stmt.query_map([&pattern], |r| {
                Ok(SearchPaymentItem {
                    id: r.get(0)?,
                    receipt_no: r.get(1)?,
                    date: r.get(2)?,
                    client_name: r.get(3)?,
                    payment_mode: r.get(4)?,
                    reference_no: r.get(5)?,
                    amount: r.get(6)?,
                    notes: r.get(7)?,
                })
            });
            if let Ok(iter) = rows {
                for it in iter.flatten() {
                    payments.push(it);
                }
            }
        }
    }

    // 5. Clients
    let mut clients: Vec<SearchClientItem> = Vec::new();
    {
        let sql = "SELECT id, client_name, phone, gstn, city, current_balance
                   FROM clients
                   WHERE client_name LIKE ?1 OR phone LIKE ?1 OR gstn LIKE ?1 OR city LIKE ?1
                   ORDER BY client_name ASC
                   LIMIT 50";
        if let Ok(mut stmt) = conn.prepare(sql) {
            let rows = stmt.query_map([&pattern], |r| {
                Ok(SearchClientItem {
                    id: r.get(0)?,
                    client_name: r.get(1)?,
                    phone: r.get(2)?,
                    gstn: r.get(3)?,
                    city: r.get(4)?,
                    balance: r.get(5)?,
                })
            });
            if let Ok(iter) = rows {
                for it in iter.flatten() {
                    clients.push(it);
                }
            }
        }
    }

    let total_count = designs.len() + deliveries.len() + invoices.len() + payments.len() + clients.len();

    Ok(GlobalSearchResults {
        query: q.to_string(),
        designs,
        deliveries,
        invoices,
        payments,
        clients,
        total_count,
    })
}
