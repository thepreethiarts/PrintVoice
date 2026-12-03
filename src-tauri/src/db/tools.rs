use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Serialize, Deserialize)]
pub struct DbHealth {
    pub page_count: i64,
    pub page_size: i64,
    pub total_size_bytes: i64,
    pub integrity_ok: bool,
    pub wal_mode: bool,
}

pub fn get_db_health() -> Result<DbHealth> {
    let conn = open_db()?;
    let page_count: i64 = conn.query_row("PRAGMA page_count", [], |r| r.get(0)).unwrap_or(0);
    let page_size: i64 = conn.query_row("PRAGMA page_size", [], |r| r.get(0)).unwrap_or(4096);
    let integrity: String = conn.query_row("PRAGMA integrity_check", [], |r| r.get(0)).unwrap_or_else(|_| "error".into());
    let journal: String = conn.query_row("PRAGMA journal_mode", [], |r| r.get(0)).unwrap_or_else(|_| "unknown".into());

    Ok(DbHealth {
        page_count,
        page_size,
        total_size_bytes: page_count * page_size,
        integrity_ok: integrity == "ok",
        wal_mode: journal.to_lowercase() == "wal",
    })
}

pub fn optimize_db() -> Result<String> {
    let conn = open_db()?;
    conn.execute_batch("VACUUM; PRAGMA optimize;")?;
    Ok("Database VACUUM and index optimization completed successfully.".into())
}

pub fn backup_db(dest_path: String) -> Result<String> {
    let conn = open_db()?;
    conn.execute(
        "VACUUM INTO ?1",
        params![dest_path]
    )?;
    Ok("Database backup created successfully.".into())
}

// =========================================================================
// TOOLS HUB: QUOTATION & PAYMENT REMINDER QUERIES
// =========================================================================

#[derive(Debug, Serialize, Deserialize)]
pub struct ToolQuotationProfile {
    pub company: String,
    pub profile: String,
    pub gst: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ToolFormatOption {
    pub name: String,
    pub default_rate: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ToolTaxSlabOption {
    pub name: String,
    pub cgst_rate: f64,
    pub sgst_rate: f64,
    pub total_rate: f64,
    pub is_default: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ToolQuotationInit {
    pub profiles: Vec<ToolQuotationProfile>,
    pub clients: Vec<String>,
    pub details: Vec<String>,
    pub formats: Vec<ToolFormatOption>,
    pub tax_slabs: Vec<ToolTaxSlabOption>,
    pub default_gst: String,
    pub next_quotation_no: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SavedQuotationItem {
    pub quotation_no: String,
    pub date: String,
    pub company: String,
    pub client_name: String,
    pub items_json: String,
    pub subtotal: f64,
    pub tax_mode: String,
    pub sgst: f64,
    pub cgst: f64,
    pub round_off: f64,
    pub grand_total: f64,
    pub amount_in_words: String,
    pub pdf_path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SaveQuotationInput {
    pub quotation_no: String,
    pub date: String,
    pub company: String,
    pub client_name: String,
    pub items_json: String,
    pub subtotal: f64,
    pub tax_mode: String,
    pub sgst: f64,
    pub cgst: f64,
    pub round_off: f64,
    pub grand_total: f64,
    pub amount_in_words: String,
    pub pdf_path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OutstandingClientSummary {
    pub id: i64,
    pub name: String,
    pub phone: String,
    pub is_gst: bool,
    pub gst: String,
    pub balance: f64,
    pub salutation: String,
    pub contact_person: String,
    pub city: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ReminderClientDetails {
    pub oldest_due_date: String,
    pub last_payment_date: String,
    pub pending_count: i64,
    pub co_name: String,
    pub co_phone: String,
    pub salutation: String,
    pub contact_person: String,
    pub city: String,
}

fn ensure_quotations_table(conn: &rusqlite::Connection) -> Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS quotations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            quotation_no TEXT UNIQUE NOT NULL,
            date TEXT NOT NULL,
            company TEXT NOT NULL,
            client_name TEXT NOT NULL,
            items_json TEXT NOT NULL,
            subtotal REAL DEFAULT 0.0,
            tax_mode TEXT,
            sgst REAL DEFAULT 0.0,
            cgst REAL DEFAULT 0.0,
            round_off REAL DEFAULT 0.0,
            grand_total REAL DEFAULT 0.0,
            amount_in_words TEXT,
            pdf_path TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );"
    )?;
    Ok(())
}

pub fn get_next_quotation_no() -> Result<String> {
    let conn = open_db()?;
    ensure_quotations_table(&conn)?;
    let last: Option<String> = conn
        .query_row("SELECT quotation_no FROM quotations ORDER BY id DESC LIMIT 1", [], |r| r.get(0))
        .ok();
    if let Some(q) = last {
        if let Some(num_part) = q.strip_prefix("Q-") {
            if let Ok(n) = num_part.parse::<i64>() {
                return Ok(format!("Q-{:03}", n + 1));
            }
        }
    }
    Ok("Q-001".to_string())
}

pub fn get_quotation_init() -> Result<ToolQuotationInit> {
    let conn = open_db()?;
    ensure_quotations_table(&conn)?;

    let mut profiles = Vec::new();
    {
        let mut stmt = conn.prepare(
            "SELECT COALESCE(company, ''), COALESCE(profile, ''), COALESCE(gst, '') FROM profile"
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(ToolQuotationProfile {
                company: r.get(0)?,
                profile: r.get(1)?,
                gst: r.get(2)?,
            })
        })?;
        for r in rows.flatten() {
            if !r.company.trim().is_empty() {
                profiles.push(r);
            }
        }
    }
    if profiles.is_empty() {
        profiles.push(ToolQuotationProfile {
            company: "GARVI SCREEN PRINTING".to_string(),
            profile: "Tax Invoice".to_string(),
            gst: "".to_string(),
        });
    }

    let mut clients = Vec::new();
    {
        let mut stmt = conn.prepare(
            "SELECT c.client_name FROM clients c
             ORDER BY CASE WHEN date(COALESCE(
                 (SELECT MAX(l.date) FROM ledger_entries l WHERE l.client_name = c.client_name),
                 NULLIF(c.date, ''),
                 c.created_at
             )) >= date('now', '-180 days') THEN 0 ELSE 1 END ASC,
             c.client_name COLLATE NOCASE ASC"
        )?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        for c in rows.flatten() {
            clients.push(c);
        }
    }

    let mut details = Vec::new();
    {
        let mut stmt = conn.prepare("SELECT details FROM design_details ORDER BY id ASC")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        for d in rows.flatten() {
            if !d.trim().is_empty() {
                details.push(d);
            }
        }
    }
    if details.is_empty() {
        details = vec!["Tracing", "Film", "Positive", "Design"]
            .into_iter()
            .map(String::from)
            .collect();
    }

    let mut formats = Vec::new();
    {
        let mut stmt = conn.prepare(
            "SELECT name, COALESCE(default_rate, 0.0) FROM product_formats WHERE COALESCE(is_active, 1) = 1 ORDER BY sort_order ASC, id ASC"
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(ToolFormatOption {
                name: r.get(0)?,
                default_rate: r.get(1)?,
            })
        })?;
        for f in rows.flatten() {
            formats.push(f);
        }
    }

    let mut tax_slabs = Vec::new();
    if let Ok(mut stmt) = conn.prepare(
        "SELECT name, COALESCE(rate_cgst, 0.0), COALESCE(rate_sgst, 0.0), COALESCE(rate_igst, 0.0), COALESCE(is_default, 0)
         FROM tax_slabs ORDER BY rate_igst ASC, id ASC"
    ) {
        if let Ok(rows) = stmt.query_map([], |r| {
            Ok(ToolTaxSlabOption {
                name: r.get(0)?,
                cgst_rate: r.get(1)?,
                sgst_rate: r.get(2)?,
                total_rate: r.get(3)?,
                is_default: r.get::<_, i64>(4)? != 0,
            })
        }) {
            for t in rows.flatten() {
                tax_slabs.push(t);
            }
        }
    }

    let default_gst: String = conn
        .query_row("SELECT COALESCE(default_gst, '') FROM settings LIMIT 1", [], |r| r.get(0))
        .unwrap_or_default();

    let next_quotation_no = super::sequences::get_next_formatted_number_with_conn(&conn, "QUOTATION")
        .unwrap_or_else(|_| "QTN-0001".to_string());

    Ok(ToolQuotationInit {
        profiles,
        clients,
        details,
        formats,
        tax_slabs,
        default_gst,
        next_quotation_no,
    })
}

pub fn list_saved_quotations() -> Result<Vec<SavedQuotationItem>> {
    let conn = open_db()?;
    ensure_quotations_table(&conn)?;
    let mut stmt = conn.prepare(
        "SELECT quotation_no, date, company, client_name, COALESCE(items_json, '[]'),
                COALESCE(subtotal, 0.0), COALESCE(tax_mode, ''), COALESCE(sgst, 0.0),
                COALESCE(cgst, 0.0), COALESCE(round_off, 0.0), COALESCE(grand_total, 0.0),
                COALESCE(amount_in_words, ''), COALESCE(pdf_path, '')
         FROM quotations
         ORDER BY id DESC"
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(SavedQuotationItem {
            quotation_no: r.get(0)?,
            date: r.get(1)?,
            company: r.get(2)?,
            client_name: r.get(3)?,
            items_json: r.get(4)?,
            subtotal: r.get(5)?,
            tax_mode: r.get(6)?,
            sgst: r.get(7)?,
            cgst: r.get(8)?,
            round_off: r.get(9)?,
            grand_total: r.get(10)?,
            amount_in_words: r.get(11)?,
            pdf_path: r.get(12)?,
        })
    })?;

    let mut out = Vec::new();
    for item in rows.flatten() {
        out.push(item);
    }
    Ok(out)
}

pub fn save_quotation_record(input: SaveQuotationInput) -> Result<()> {
    let conn = open_db()?;
    ensure_quotations_table(&conn)?;
    conn.execute(
        "INSERT INTO quotations (quotation_no, date, company, client_name, items_json,
                                 subtotal, tax_mode, sgst, cgst, round_off, grand_total,
                                 amount_in_words, pdf_path)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
         ON CONFLICT(quotation_no) DO UPDATE SET
             date = excluded.date,
             company = excluded.company,
             client_name = excluded.client_name,
             items_json = excluded.items_json,
             subtotal = excluded.subtotal,
             tax_mode = excluded.tax_mode,
             sgst = excluded.sgst,
             cgst = excluded.cgst,
             round_off = excluded.round_off,
             grand_total = excluded.grand_total,
             amount_in_words = excluded.amount_in_words,
             pdf_path = excluded.pdf_path,
             updated_at = CURRENT_TIMESTAMP",
        params![
            input.quotation_no,
            input.date,
            input.company,
            input.client_name,
            input.items_json,
            input.subtotal,
            input.tax_mode,
            input.sgst,
            input.cgst,
            input.round_off,
            input.grand_total,
            input.amount_in_words,
            input.pdf_path,
        ],
    )?;
    Ok(())
}

pub fn delete_quotation_record(quotation_no: String) -> Result<()> {
    let conn = open_db()?;
    ensure_quotations_table(&conn)?;
    conn.execute("DELETE FROM quotations WHERE quotation_no = ?1", params![quotation_no])?;
    Ok(())
}

pub fn list_outstanding_clients() -> Result<Vec<OutstandingClientSummary>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, client_name, COALESCE(phone, ''), COALESCE(is_gst, 0),
                COALESCE(gstn, ''), COALESCE(current_balance, 0.0),
                COALESCE(salutation, ''), COALESCE(contact_person, ''), COALESCE(city, '')
         FROM clients
         WHERE COALESCE(current_balance, 0.0) > 0.01
         ORDER BY current_balance DESC"
    )?;
    let rows = stmt.query_map([], |r| {
        let phone_raw: String = r.get(2)?;
        let gst_raw: String = r.get(4)?;
        let is_gst_int: i64 = r.get(3)?;
        Ok(OutstandingClientSummary {
            id: r.get(0)?,
            name: r.get(1)?,
            phone: if phone_raw.trim().is_empty() { "-".to_string() } else { phone_raw },
            is_gst: is_gst_int != 0,
            gst: if gst_raw.trim().is_empty() { "Non GST".to_string() } else { gst_raw },
            balance: r.get(5)?,
            salutation: r.get(6)?,
            contact_person: r.get(7)?,
            city: r.get(8)?,
        })
    })?;

    let mut out = Vec::new();
    for c in rows.flatten() {
        out.push(c);
    }
    Ok(out)
}

pub fn get_reminder_client_details(
    client_id: i64,
    balance: f64,
    is_gst: bool,
    gst: String,
) -> Result<ReminderClientDetails> {
    let conn = open_db()?;

    let (salutation, contact_person, city): (String, String, String) = conn
        .query_row(
            "SELECT COALESCE(salutation, ''), COALESCE(contact_person, ''), COALESCE(city, '') FROM clients WHERE id = ?1 LIMIT 1",
            params![client_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .unwrap_or_default();

    let mut stmt = conn.prepare(
        "SELECT COALESCE(strftime('%d-%m-%Y', date(date, '+15 days')), date, ''),
                COALESCE(grand_total, 0.0)
         FROM invoices
         WHERE client_id = ?1
         ORDER BY date DESC, id DESC"
    )?;
    let inv_rows = stmt.query_map(params![client_id], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?))
    })?;

    let mut accum = 0.0_f64;
    let mut count = 0_i64;
    let mut oldest_due = "None".to_string();
    for (due_str, tot) in inv_rows.flatten() {
        if accum >= balance && balance > 0.0 {
            break;
        }
        oldest_due = if due_str.trim().is_empty() { "None".to_string() } else { due_str };
        count += 1;
        accum += tot;
    }

    let last_payment_date: String = conn
        .query_row(
            "SELECT COALESCE(strftime('%d-%m-%Y', date), date) FROM payments WHERE client_id = ?1 ORDER BY id DESC LIMIT 1",
            params![client_id],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "None".to_string());

    let gst_upper = gst.trim().to_uppercase();
    let use_tax = is_gst || (!gst_upper.is_empty() && gst_upper != "NON GST" && gst_upper != "NONE" && gst_upper != "-");
    let prof_type = if use_tax { "Tax Invoice" } else { "Regular Invoice" };

    let (co_name, co_phone): (String, String) = conn
        .query_row(
            "SELECT COALESCE(company, ''), COALESCE(phone_no, '') FROM profile WHERE profile = ?1 LIMIT 1",
            params![prof_type],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap_or_else(|_| (
            "GARVI SCREEN PRINTING".to_string(),
            "".to_string(),
        ));

    Ok(ReminderClientDetails {
        oldest_due_date: oldest_due,
        last_payment_date: if last_payment_date.trim().is_empty() { "None".to_string() } else { last_payment_date },
        pending_count: count,
        co_name: if co_name.trim().is_empty() {
            "GARVI SCREEN PRINTING".to_string()
        } else {
            co_name
        },
        co_phone: co_phone,
        salutation,
        contact_person,
        city,
    })
}
