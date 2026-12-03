use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::open_db;

fn parse_ymd(s: &str) -> Option<(i32, u32, u32)> {
    let t = s.trim();
    if t.is_empty() || t == "-" {
        return None;
    }
    let date_part = t.split_whitespace().next().unwrap_or(t);
    let parts: Vec<&str> = date_part.split(|c| c == '-' || c == '/').collect();
    if parts.len() != 3 {
        return None;
    }
    let a = parts[0].parse::<i32>().ok()?;
    let b = parts[1].parse::<u32>().ok()?;
    let c = parts[2].parse::<i32>().ok()?;
    if parts[0].len() == 4 && (1..=12).contains(&b) && (1..=31).contains(&c) {
        Some((a, b, c as u32))
    } else if parts[2].len() == 4 && (1..=12).contains(&b) && (1..=31).contains(&a) {
        Some((c, b, a as u32))
    } else {
        None
    }
}

fn days_from_civil(y: i32, m: u32, d: u32) -> i64 {
    let y = y as i64 - if m <= 2 { 1 } else { 0 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let m = m as i64;
    let d = d as i64;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

fn format_dmy_date(s: &str) -> String {
    if let Some((y, m, d)) = parse_ymd(s) {
        format!("{:02}-{:02}-{:04}", d, m, y)
    } else if s.trim().is_empty() {
        "-".to_string()
    } else {
        s.trim().to_string()
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientRecord {
    pub id: i64,
    pub client_name: String,
    pub contact_person: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub client_type: Option<String>,
    pub is_gst: i64,
    pub gstn: Option<String>,
    pub pan: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub pincode: Option<String>,
    pub opening_balance: f64,
    pub current_balance: f64,
    pub terms: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ClientInput {
    pub id: Option<i64>,
    pub client_name: String,
    pub contact_person: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub client_type: Option<String>,
    pub is_gst: i64,
    pub gstn: Option<String>,
    pub pan: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub pincode: Option<String>,
    pub opening_balance: f64,
    pub terms: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientListItem {
    pub id: i64,
    pub client_name: String,
    pub is_gst: Option<i64>,
    pub gstn: Option<String>,
    pub last_payment_date: Option<String>,
    pub last_payment_formatted: String,
    pub days_str: String,
    pub unbilled: f64,
    pub outstanding: f64,
    pub is_old: bool,
    pub client_type: Option<String>,
    pub tax_type: Option<String>,
    pub contact_person: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub pan: Option<String>,
    pub price_group_id: Option<i64>,
    pub terms: Option<String>,
    pub opening_balance: f64,
    pub op_balance_type: Option<String>,
    pub dno: Option<String>,
    pub street: Option<String>,
    pub area: Option<String>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub pincode: Option<String>,
    pub logo: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ClientFullInput {
    pub id: Option<i64>,
    pub client_name: String,
    pub contact_person: Option<String>,
    pub phone: Option<String>,
    pub email: Option<String>,
    pub client_type: Option<String>,
    pub tax_type: Option<String>,
    pub gstn: Option<String>,
    pub price_group_id: Option<i64>,
    pub pan: Option<String>,
    pub terms: Option<String>,
    pub opening_balance: f64,
    pub op_balance_type: Option<String>,
    pub dno: Option<String>,
    pub street: Option<String>,
    pub area: Option<String>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub pincode: Option<String>,
    pub logo: Option<String>,
}

fn format_date_dmy(d_str: &str) -> String {
    let clean = d_str.split(' ').next().unwrap_or(d_str);
    let parts: Vec<&str> = clean.split('-').collect();
    if parts.len() == 3 && parts[0].len() == 4 {
        format!("{}-{}-{}", parts[2], parts[1], parts[0])
    } else {
        clean.to_string()
    }
}

pub fn list_clients(search: &str, limit: usize) -> Result<Vec<ClientRecord>> {
    let conn = open_db()?;
    let query_pattern = format!("%{}%", search.trim());
    
    let sql = if search.trim().is_empty() {
        "SELECT id, client_name, contact_person, phone, email, client_type, is_gst, gstn, pan, address, city, state, pincode, opening_balance, current_balance, terms 
         FROM clients ORDER BY client_name COLLATE NOCASE ASC LIMIT ?1"
    } else {
        "SELECT id, client_name, contact_person, phone, email, client_type, is_gst, gstn, pan, address, city, state, pincode, opening_balance, current_balance, terms 
         FROM clients WHERE client_name LIKE ?1 OR phone LIKE ?1 OR city LIKE ?1 OR gstn LIKE ?1
         ORDER BY client_name COLLATE NOCASE ASC LIMIT ?2"
    };

    let mut stmt = conn.prepare(sql)?;
    let mut results = Vec::new();
    if search.trim().is_empty() {
        let rows = stmt.query_map(params![limit as i64], map_client)?;
        for r in rows {
            if let Ok(c) = r {
                results.push(c);
            }
        }
    } else {
        let rows = stmt.query_map(params![query_pattern, limit as i64], map_client)?;
        for r in rows {
            if let Ok(c) = r {
                results.push(c);
            }
        }
    }
    Ok(results)
}

pub fn list_clients_detailed() -> Result<Vec<ClientListItem>> {
    let conn = open_db()?;
    let sql = r#"
        SELECT 
            c.id,
            c.client_name,
            c.gstn,
            c.is_gst,
            (SELECT MAX(date) FROM ledger_entries WHERE client_name = c.client_name AND credit > 0) as last_payment_date,
            (SELECT COALESCE(SUM(grand_total), 0) FROM delivery_challans WHERE client_name = c.client_name AND status IN ('Not Billed', 'Documented','Edited','Issued')) as unbilled,
            (SELECT COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0) 
             FROM ledger_entries WHERE client_name = c.client_name) as outstanding,
            (SELECT MAX(activity_date) FROM (
                SELECT MAX(date) as activity_date FROM ledger_entries WHERE client_name = c.client_name
                UNION ALL
                SELECT MAX(date) as activity_date FROM delivery_challans WHERE client_name = c.client_name
                UNION ALL
                SELECT MAX(date) as activity_date FROM invoices WHERE client_name = c.client_name
            )) as last_activity_date,
            c.created_at as creation_date,
            c.phone,
            c.email,
            c.client_type,
            c.tax_type,
            c.pan,
            c.terms,
            c.opening_balance,
            c.op_balance_type,
            c.dno,
            c.street,
            c.area,
            c.city,
            c.state,
            c.pincode,
            c.price_group_id,
            c.logo,
            c.contact_person
        FROM clients c
        ORDER BY c.client_name COLLATE NOCASE ASC
    "#;

    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([], |row| {
        let id: i64 = row.get(0)?;
        let client_name: String = row.get(1)?;
        let gstn: Option<String> = row.get(2)?;
        let is_gst: Option<i64> = row.get(3).ok();
        let lp_date: Option<String> = row.get(4)?;
        let unbilled: f64 = row.get(5).unwrap_or(0.0);
        let outstanding: f64 = row.get(6).unwrap_or(0.0);
        let last_activity: Option<String> = row.get(7)?;
        let created_at: Option<String> = row.get(8)?;

        let phone: Option<String> = row.get(9)?;
        let email: Option<String> = row.get(10)?;
        let client_type: Option<String> = row.get(11)?;
        let tax_type: Option<String> = row.get(12)?;
        let pan: Option<String> = row.get(13)?;
        let terms: Option<String> = row.get(14)?;
        let opening_balance: f64 = row.get(15).unwrap_or(0.0);
        let op_balance_type: Option<String> = row.get(16)?;
        let dno: Option<String> = row.get(17)?;
        let street: Option<String> = row.get(18)?;
        let area: Option<String> = row.get(19)?;
        let city: Option<String> = row.get(20)?;
        let state: Option<String> = row.get(21)?;
        let pincode: Option<String> = row.get(22)?;
        let price_group_id: Option<i64> = row.get(23)?;
        let logo: Option<String> = row.get(24)?;
        let contact_person: Option<String> = row.get(25)?;

        // Calculate days ago for last payment
        let (last_payment_formatted, days_str) = match &lp_date {
            Some(raw) if !raw.trim().is_empty() => {
                let fmt = format_date_dmy(raw);
                // Calculate days difference roughly from date string YYYY-MM-DD
                let days_ago = calculate_days_ago(raw);
                let d_str = match days_ago {
                    Some(0) => "Today".to_string(),
                    Some(1) => "1 Day Ago".to_string(),
                    Some(n) if n > 1 => format!("{} Days", n),
                    _ => "-".to_string(),
                };
                (fmt, d_str)
            }
            _ => ("No Payments".to_string(), "-".to_string()),
        };

        // Determine if old client (> 180 days since last activity or creation)
        let effective_act = last_activity.as_ref().or(created_at.as_ref());
        let is_old = match effective_act {
            Some(raw) => {
                let diff = calculate_days_ago(raw);
                diff.map(|d| d > 180).unwrap_or(false)
            }
            None => false,
        };

        Ok(ClientListItem {
            id,
            client_name,
            is_gst,
            gstn,
            last_payment_date: lp_date,
            last_payment_formatted,
            days_str,
            unbilled,
            outstanding,
            is_old,
            client_type,
            tax_type,
            contact_person,
            phone,
            email,
            pan,
            price_group_id,
            terms,
            opening_balance,
            op_balance_type,
            dno,
            street,
            area,
            city,
            state,
            pincode,
            logo,
        })
    })?;

    let mut list = Vec::new();
    for r in rows {
        if let Ok(c) = r {
            list.push(c);
        }
    }
    Ok(list)
}

fn calculate_days_ago(date_str: &str) -> Option<i64> {
    let clean = date_str.split(' ').next()?.trim();
    let parts: Vec<&str> = clean.split('-').collect();
    if parts.len() != 3 {
        return None;
    }
    let y: i64 = parts[0].parse().ok()?;
    let m: i64 = parts[1].parse().ok()?;
    let d: i64 = parts[2].parse().ok()?;

    let target_days = to_jdn(y, m, d);

    // Current local / system date (approximated via std::time or fallback)
    // Standard Unix epoch calculation
    let now_secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .ok()?
        .as_secs() as i64;
    // Add 5.5 hours for IST (UTC+05:30)
    let local_secs = now_secs + (5 * 3600 + 30 * 60);
    let today_days = local_secs / 86400; // days since 1970-01-01
    let epoch_jdn = to_jdn(1970, 1, 1);
    let today_jdn = epoch_jdn + today_days;

    Some(today_jdn - target_days)
}

fn to_jdn(y: i64, m: i64, d: i64) -> i64 {
    let a = (14 - m) / 12;
    let y2 = y + 4800 - a;
    let m2 = m + 12 * a - 3;
    d + ((153 * m2 + 2) / 5) + (365 * y2) + (y2 / 4) - (y2 / 100) + (y2 / 400) - 32045
}

pub fn get_client_by_id(id: i64) -> Result<Option<ClientRecord>> {
    let conn = open_db()?;
    let sql = "SELECT id, client_name, contact_person, phone, email, client_type, is_gst, gstn, pan, address, city, state, pincode, opening_balance, current_balance, terms 
               FROM clients WHERE id = ?1";
    let mut stmt = conn.prepare(sql)?;
    let mut rows = stmt.query_map(params![id], |row| map_client(row))?;
    if let Some(r) = rows.next() {
        Ok(Some(r?))
    } else {
        Ok(None)
    }
}

pub fn save_client(input: ClientInput) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let client_id = if let Some(id) = input.id {
        tx.execute(
            "UPDATE clients SET client_name = ?1, contact_person = ?2, phone = ?3, email = ?4, client_type = ?5,
             is_gst = ?6, gstn = ?7, pan = ?8, address = ?9, city = ?10, state = ?11, pincode = ?12, terms = ?13
             WHERE id = ?14",
            params![
                input.client_name, input.contact_person, input.phone, input.email, input.client_type,
                input.is_gst, input.gstn, input.pan, input.address, input.city, input.state, input.pincode, input.terms,
                id
            ]
        )?;
        id
    } else {
        tx.execute(
            "INSERT INTO clients (client_name, contact_person, phone, email, client_type, is_gst, gstn, pan, address, city, state, pincode, opening_balance, current_balance, terms)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13, ?14)",
            params![
                input.client_name, input.contact_person, input.phone, input.email, input.client_type,
                input.is_gst, input.gstn, input.pan, input.address, input.city, input.state, input.pincode, input.opening_balance, input.terms
            ]
        )?;
        tx.last_insert_rowid()
    };

    tx.commit()?;
    Ok(client_id)
}

pub fn save_client_full(mut input: ClientFullInput) -> Result<i64> {
    if let Some(ref logo_val) = input.logo {
        let trimmed = logo_val.trim();
        if trimmed.starts_with("data:") {
            if let Some(bytes) = super::designs::decode_base64(trimmed) {
                let safe_client: String = input
                    .client_name
                    .chars()
                    .map(|c| if ['<', '>', ':', '"', '/', '\\', '|', '?', '*'].contains(&c) { '_' } else { c })
                    .collect::<String>()
                    .split_whitespace()
                    .collect::<Vec<_>>()
                    .join("_");
                let stem = if safe_client.is_empty() { "client".to_string() } else { safe_client };
                let logos_dir = super::get_app_data_dir().join("clients_logos");
                let _ = std::fs::create_dir_all(&logos_dir);
                let dest_path = logos_dir.join(format!("{}_logo.png", stem));
                if std::fs::write(&dest_path, &bytes).is_ok() {
                    input.logo = Some(dest_path.to_string_lossy().to_string());
                }
            }
        }
    }

    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let is_gst_val = if input.tax_type.as_deref().unwrap_or("") == "GST" { 1 } else { 0 };
    let full_address = format!(
        "{} {} {} {} {}",
        input.dno.as_deref().unwrap_or(""),
        input.street.as_deref().unwrap_or(""),
        input.area.as_deref().unwrap_or(""),
        input.city.as_deref().unwrap_or(""),
        input.pincode.as_deref().unwrap_or("")
    ).trim().to_string();

    let client_id = if let Some(id) = input.id {
        tx.execute(
            r#"UPDATE clients SET 
                client_name = ?1, contact_person = ?2, phone = ?3, email = ?4, client_type = ?5,
                tax_type = ?6, is_gst = ?7, gstn = ?8, price_group_id = ?9, pan = ?10,
                terms = ?11, opening_balance = ?12, op_balance_type = ?13,
                dno = ?14, street = ?15, area = ?16, city = ?17, state = ?18, pincode = ?19,
                logo = ?20, address = ?21
               WHERE id = ?22"#,
            params![
                input.client_name, input.contact_person, input.phone, input.email, input.client_type,
                input.tax_type, is_gst_val, input.gstn, input.price_group_id, input.pan,
                input.terms, input.opening_balance, input.op_balance_type,
                input.dno, input.street, input.area, input.city, input.state, input.pincode,
                input.logo, full_address, id
            ]
        )?;
        id
    } else {
        tx.execute(
            r#"INSERT INTO clients (
                client_name, contact_person, phone, email, client_type, tax_type, is_gst, gstn,
                price_group_id, pan, terms, opening_balance, current_balance, op_balance_type,
                dno, street, area, city, state, pincode, logo, address, created_at
               ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, datetime('now')
               )"#,
            params![
                input.client_name, input.contact_person, input.phone, input.email, input.client_type,
                input.tax_type, is_gst_val, input.gstn, input.price_group_id, input.pan,
                input.terms, input.opening_balance, input.op_balance_type,
                input.dno, input.street, input.area, input.city, input.state, input.pincode,
                input.logo, full_address
            ]
        )?;
        tx.last_insert_rowid()
    };

    tx.commit()?;
    Ok(client_id)
}

pub fn delete_client_by_name(client_name: &str) -> Result<()> {
    let conn = open_db()?;
    conn.execute("DELETE FROM clients WHERE client_name = ?1", params![client_name])?;
    Ok(())
}

fn map_client(row: &rusqlite::Row) -> Result<ClientRecord> {
    Ok(ClientRecord {
        id: row.get(0)?,
        client_name: row.get(1)?,
        contact_person: row.get(2)?,
        phone: row.get(3)?,
        email: row.get(4)?,
        client_type: row.get(5)?,
        is_gst: row.get(6)?,
        gstn: row.get(7)?,
        pan: row.get(8)?,
        address: row.get(9)?,
        city: row.get(10)?,
        state: row.get(11)?,
        pincode: row.get(12)?,
        opening_balance: row.get(13)?,
        current_balance: row.get(14)?,
        terms: row.get(15)?,
    })
}

// ==========================================
// CLIENT OVERVIEW V30 DATA STRUCTURES & APIS
// ==========================================

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientOverviewProfile {
    pub id: i64,
    pub client_name: String,
    pub client_type: String,
    pub is_gst: bool,
    pub gstn: String,
    pub contact_person: String,
    pub phone: String,
    pub email: String,
    pub pan: String,
    pub price_group_id: i64,
    pub price_group_name: String,
    pub terms: String,
    pub opening_balance: f64,
    pub op_balance_type: String,
    pub address: String,
    pub city: String,
    pub state: String,
    pub pincode: String,
    pub created_at: String,
    pub logo: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientRecentTxn {
    pub txn_type: String, // "INV", "DEL", "UPI", "CASH", "BANK", "CHEQ", "ADJ"
    pub ref_no: String,
    pub date: String,
    pub client_name: String,
    pub amount: f64,
    pub source: String,
    pub status: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientMonthPoint {
    pub month: String,
    pub label: String,
    pub value: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientOverviewData {
    pub profile: ClientOverviewProfile,
    pub outstanding_balance: f64,
    pub unbilled_amount: f64,
    pub pending_dc_count: i64,
    pub pending_dc_val: f64,
    pub pending_inv_count: i64,
    pub pending_inv_val: f64,
    pub recent_transactions: Vec<ClientRecentTxn>,
    pub net_profit_trend: Vec<ClientMonthPoint>,
    pub payments_trend: Vec<ClientMonthPoint>,
    pub sales_trend: Vec<ClientMonthPoint>,
    pub sales_target: f64,
    pub active_calendar_dates: Vec<String>,
}

pub fn get_client_overview(client_name: &str) -> Result<ClientOverviewData> {
    let conn = open_db()?;

    // 1. Fetch Profile
    let mut stmt = conn.prepare(
        "SELECT id, client_name, client_type, is_gst, gstn, contact_person, phone, email, pan,
                COALESCE(price_group_id, 1), terms, opening_balance, op_balance_type,
                address, city, state, pincode, created_at, logo
         FROM clients WHERE client_name = ?1 LIMIT 1"
    )?;

    let profile = stmt.query_row(params![client_name], |r| {
        let pg_id: i64 = r.get(9).unwrap_or(1);
        let is_gst_int: i64 = r.get(3).unwrap_or(0);
        Ok(ClientOverviewProfile {
            id: r.get(0)?,
            client_name: r.get(1)?,
            client_type: r.get(2).unwrap_or_else(|_| "Customer".into()),
            is_gst: is_gst_int == 1,
            gstn: r.get(4).unwrap_or_else(|_| "Non GST".into()),
            contact_person: r.get(5).unwrap_or_default(),
            phone: r.get(6).unwrap_or_default(),
            email: r.get(7).unwrap_or_default(),
            pan: r.get(8).unwrap_or_default(),
            price_group_id: pg_id,
            price_group_name: "Default".into(),
            terms: r.get(10).unwrap_or_else(|_| "30 Days".into()),
            opening_balance: r.get(11).unwrap_or(0.0),
            op_balance_type: r.get(12).unwrap_or_else(|_| "Cr".into()),
            address: r.get(13).unwrap_or_default(),
            city: r.get(14).unwrap_or_default(),
            state: r.get(15).unwrap_or_default(),
            pincode: r.get(16).unwrap_or_default(),
            created_at: r.get(17).unwrap_or_default(),
            logo: r.get(18).ok(),
        })
    })?;

    let mut profile = profile;
    if let Ok(pg_name) = conn.query_row::<String, _, _>(
        "SELECT name FROM price_groups WHERE id = ?1",
        params![profile.price_group_id],
        |r| r.get(0)
    ) {
        profile.price_group_name = pg_name;
    }

    // 2. Outstanding Balance from Ledger
    let outstanding_balance: f64 = conn.query_row(
        "SELECT COALESCE(SUM(debit), 0.0) - COALESCE(SUM(credit), 0.0) FROM ledger_entries WHERE client_name = ?1",
        params![client_name],
        |r| r.get(0)
    ).unwrap_or(0.0);

    // 3. Unbilled Amount
    let unbilled_amount: f64 = conn.query_row(
        "SELECT COALESCE(SUM(grand_total), 0.0) FROM delivery_challans WHERE client_name = ?1 AND status NOT IN ('Converted', 'CANCELLED')",
        params![client_name],
        |r| r.get(0)
    ).unwrap_or(0.0);

    // 4. Pending DC count & val
    let (pending_dc_count, pending_dc_val): (i64, f64) = conn.query_row(
        "SELECT COUNT(*), COALESCE(SUM(grand_total), 0.0) FROM delivery_challans WHERE client_name = ?1 AND status IN ('Not Billed', 'Documented', 'Edited', 'Issued')",
        params![client_name],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).unwrap_or((0, 0.0));

    // 5. Pending Invoices count & val
    let (pending_inv_count, pending_inv_val): (i64, f64) = conn.query_row(
        "SELECT COUNT(*), COALESCE(SUM(grand_total), 0.0) FROM invoices WHERE client_name = ?1 AND status IN ('Pending', 'Unpaid', 'Partial')",
        params![client_name],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).unwrap_or((0, 0.0));

    // 6. Recent Transactions (Union of INV, DEL, and Payments)
    let mut recent_transactions = Vec::new();
    let txn_sql = r#"
        SELECT type, ref, date, client_name, amount, source, status FROM (
            SELECT 
                CASE 
                    WHEN LOWER(particulars) LIKE '%gpay%' OR LOWER(particulars) LIKE '%phone%' OR LOWER(particulars) LIKE '%upi%' THEN 'UPI'
                    WHEN LOWER(particulars) LIKE '%cash%' THEN 'CASH'
                    WHEN LOWER(particulars) LIKE '%neft%' OR LOWER(particulars) LIKE '%rtgs%' OR LOWER(particulars) LIKE '%imps%' OR LOWER(particulars) LIKE '%bank%' THEN 'BANK'
                    WHEN LOWER(particulars) LIKE '%cheq%' THEN 'CHEQ'
                    WHEN LOWER(particulars) LIKE '%round%' OR LOWER(particulars) LIKE '%adj%' OR LOWER(particulars) LIKE '%less%' THEN 'ADJ'
                    ELSE 'CHEQ'
                END AS type,
                ref_no AS ref, date, client_name, credit AS amount, 'payment' AS source, 'Paid' AS status
            FROM ledger_entries WHERE client_name = ?1 AND txn_type = 'PAYMENT'
            UNION ALL
            SELECT 'DEL' AS type, dc_no AS ref, date, client_name, grand_total AS amount, 'delivery' AS source, status
            FROM delivery_challans WHERE client_name = ?1
            UNION ALL
            SELECT 'INV' AS type, invoice_no AS ref, date, client_name, grand_total AS amount, 'invoice' AS source, status
            FROM invoices WHERE client_name = ?1
        ) ORDER BY date DESC, ref DESC LIMIT 20
    "#;
    if let Ok(mut stmt) = conn.prepare(txn_sql) {
        if let Ok(rows) = stmt.query_map(params![client_name], |r| {
            Ok(ClientRecentTxn {
                txn_type: r.get(0)?,
                ref_no: r.get(1)?,
                date: r.get(2)?,
                client_name: r.get(3)?,
                amount: r.get(4)?,
                source: r.get(5)?,
                status: r.get(6)?,
            })
        }) {
            for row in rows.flatten() {
                recent_transactions.push(row);
            }
        }
    }

    // 7. Last 6 Months Labels (Jun, Jul, Aug, Sep, Oct, Nov)
    let months = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
    let month_keys = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

    let mut net_profit_trend = Vec::new();
    let mut payments_trend = Vec::new();
    let mut sales_trend = Vec::new();
    let mut max_sales = 0.0;

    for (idx, &m_key) in month_keys.iter().enumerate() {
        let label = months[idx].to_string();

        // Net Profit (subtotal - total_film_charges)
        let np: f64 = conn.query_row(
            "SELECT COALESCE(SUM(subtotal - total_film_charges), 0.0) FROM invoices WHERE client_name = ?1 AND strftime('%Y-%m', date) = ?2",
            params![client_name, m_key],
            |r| r.get(0)
        ).unwrap_or(0.0);
        net_profit_trend.push(ClientMonthPoint { month: m_key.into(), label: label.clone(), value: np });

        // Payments (credit)
        let pay: f64 = conn.query_row(
            "SELECT COALESCE(SUM(credit), 0.0) FROM ledger_entries WHERE client_name = ?1 AND txn_type = 'PAYMENT' AND strftime('%Y-%m', date) = ?2",
            params![client_name, m_key],
            |r| r.get(0)
        ).unwrap_or(0.0);
        payments_trend.push(ClientMonthPoint { month: m_key.into(), label: label.clone(), value: pay });

        // Sales (grand_total)
        let sls: f64 = conn.query_row(
            "SELECT COALESCE(SUM(grand_total), 0.0) FROM invoices WHERE client_name = ?1 AND strftime('%Y-%m', date) = ?2",
            params![client_name, m_key],
            |r| r.get(0)
        ).unwrap_or(0.0);
        if sls > max_sales { max_sales = sls; }
        sales_trend.push(ClientMonthPoint { month: m_key.into(), label, value: sls });
    }

    let sales_target = if max_sales > 0.0 { max_sales * 0.75 } else { 10000.0 };

    // 8. Active Calendar Dates (all dates with work)
    let mut active_calendar_dates = Vec::new();
    let cal_sql = r#"
        SELECT DISTINCT date FROM delivery_challans WHERE client_name = ?1 AND length(date) > 0
        UNION
        SELECT DISTINCT date FROM invoices WHERE client_name = ?1 AND length(date) > 0
    "#;
    if let Ok(mut stmt) = conn.prepare(cal_sql) {
        if let Ok(rows) = stmt.query_map(params![client_name], |r| r.get::<_, String>(0)) {
            for row in rows.flatten() {
                active_calendar_dates.push(row);
            }
        }
    }

    Ok(ClientOverviewData {
        profile,
        outstanding_balance,
        unbilled_amount,
        pending_dc_count,
        pending_dc_val,
        pending_inv_count,
        pending_inv_val,
        recent_transactions,
        net_profit_trend,
        payments_trend,
        sales_trend,
        sales_target,
        active_calendar_dates,
    })
}

// -------------------------------------------------------------
// TAB 2: QUOTATION
// -------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientQuotationItem {
    pub sno: usize,
    pub format_name: String,
    pub details: String,
    pub rate: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientQuotationData {
    pub client_name: String,
    pub price_group_name: String,
    pub is_gst: bool,
    pub gstn: String,
    pub items: Vec<ClientQuotationItem>,
}

pub fn get_client_quotation(client_name: &str) -> Result<ClientQuotationData> {
    let conn = open_db()?;

    let (pg_id, is_gst_int, gstn): (i64, i64, String) = conn.query_row(
        "SELECT COALESCE(price_group_id, 1), COALESCE(is_gst, 0), COALESCE(gstn, 'Non GST') FROM clients WHERE client_name = ?1 LIMIT 1",
        params![client_name],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))
    ).unwrap_or((1, 0, "Non GST".into()));

    let pg_name: String = conn.query_row(
        "SELECT name FROM price_groups WHERE id = ?1",
        params![pg_id],
        |r| r.get(0)
    ).unwrap_or_else(|_| "Default".into());

    let mut items = Vec::new();
    let sql = r#"
        SELECT pf.name, COALESCE(pf.details, ''), COALESCE(gp.rate, pf.default_rate)
        FROM product_formats pf
        LEFT JOIN group_prices gp ON gp.format_id = pf.id AND gp.price_group_id = ?1
        ORDER BY pf.sort_order, pf.id
    "#;
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map(params![pg_id], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, f64>(2)?))
    })?;

    let mut sno = 1;
    for r in rows.flatten() {
        items.push(ClientQuotationItem {
            sno,
            format_name: r.0,
            details: r.1,
            rate: r.2,
        });
        sno += 1;
    }

    Ok(ClientQuotationData {
        client_name: client_name.to_string(),
        price_group_name: pg_name,
        is_gst: is_gst_int == 1,
        gstn,
        items,
    })
}

// -------------------------------------------------------------
// TAB 3: DESIGNS
// -------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientDesignItem {
    pub file_name: String,
    pub design_image_path: String,
    pub date: String,
    pub dc_no: String,
    pub preview: Option<String>,
}

pub fn get_client_designs(client_name: &str) -> Result<Vec<ClientDesignItem>> {
    let conn = open_db()?;
    let mut list = Vec::new();
    let mut seen_paths = std::collections::HashSet::new();

    // 1. Query delivery_items linked with client's DCs
    let sql = r#"
        SELECT di.file_name, di.design_image_path, MAX(dc.date) as max_date, dc.dc_no
        FROM delivery_items di
        JOIN delivery_challans dc ON di.dc_id = dc.id
        WHERE dc.client_name = ?1 AND length(di.design_image_path) > 0
        GROUP BY di.design_image_path
        ORDER BY max_date DESC, dc.id DESC
    "#;
    if let Ok(mut stmt) = conn.prepare(sql) {
        if let Ok(rows) = stmt.query_map(params![client_name], |r| {
            let fn_val: Option<String> = r.get(0).ok();
            let p_val: String = r.get(1)?;
            let d_val: String = r.get(2).unwrap_or_default();
            let dc_val: String = r.get(3).unwrap_or_default();
            Ok((fn_val, p_val, d_val, dc_val))
        }) {
            for row in rows.flatten() {
                let (fn_val, p_val, d_val, dc_val) = row;
                let ext = std::path::Path::new(&p_val)
                    .extension()
                    .and_then(|s| s.to_str())
                    .unwrap_or("")
                    .to_lowercase();
                if !["jpg", "jpeg", "png", "webp"].contains(&ext.as_str()) {
                    continue;
                }
                let norm_path = p_val.replace('\\', "/");
                if seen_paths.contains(&norm_path) {
                    continue;
                }
                seen_paths.insert(norm_path);

                let display_name = fn_val.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| {
                    std::path::Path::new(&p_val)
                        .file_stem()
                        .and_then(|s| s.to_str())
                        .unwrap_or("Design")
                        .to_string()
                });

                list.push(ClientDesignItem {
                    file_name: display_name,
                    design_image_path: p_val,
                    date: d_val,
                    dc_no: dc_val,
                    preview: None,
                });
            }
        }
    }

    // 2. Also search client's specific folders (fast targeted lookup)
    let search_roots = [
        format!("D:/My Invoices/designs/Delivery/{}", client_name),
        format!("D:/My Invoices/designs/{}", client_name),
    ];

    for root_dir in &search_roots {
        let p = std::path::Path::new(root_dir);
        if p.exists() && p.is_dir() {
            if let Ok(entries) = std::fs::read_dir(p) {
                for entry in entries.flatten() {
                    let ep = entry.path();
                    if ep.is_file() {
                        let ext = ep.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
                        if ["jpg", "jpeg", "png", "webp"].contains(&ext.as_str()) {
                            let p_str = ep.to_string_lossy().to_string();
                            let norm_p = p_str.replace('\\', "/");
                            if seen_paths.contains(&norm_p) {
                                continue;
                            }
                            seen_paths.insert(norm_p);
                            let f_name = ep.file_stem().and_then(|s| s.to_str()).unwrap_or("Design").to_string();
                            list.push(ClientDesignItem {
                                file_name: f_name,
                                design_image_path: p_str,
                                date: "-".into(),
                                dc_no: "-".into(),
                                preview: None,
                            });
                        }
                    }
                }
            }
        }
    }

    Ok(list)
}

// -------------------------------------------------------------
// TAB 5: RECORD (CLIENT ANALYTICS)
// -------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientRecordAnalytics {
    pub period: String,
    pub total_billed: f64,
    pub total_collected: f64,
    pub outstanding_balance: f64,
    pub total_discounts: f64,
    pub total_gst: f64,
    pub total_invoices: i64,
    pub paid_invoices: i64,
    pub unpaid_invoices: i64,
    pub average_invoice_value: f64,
    pub last_invoice_date: String,
    pub total_payments_received: f64,
    pub average_payment_days: String,
    pub on_time_payment_pct: f64,
    pub pm_upi_pct: f64,
    pub pm_bank_pct: f64,
    pub pm_cash_pct: f64,
    pub pm_cheque_pct: f64,
    pub last_payment_date: String,
    pub designs_completed: i64,
    pub total_deliveries: i64,
    pub pending_deliveries: i64,
    pub average_monthly_billing: f64,
    pub customer_since: String,
    pub highest_invoice_val: f64,
    pub lowest_invoice_val: f64,
    pub highest_payment_val: f64,
    pub total_dc_count: i64,
    pub total_items_count: i64,
    pub first_txn_date: String,
}

pub fn get_client_record_analytics(client_name: &str, period: &str) -> Result<ClientRecordAnalytics> {
    let conn = open_db()?;

    let (start_date_filter, date_clause) = match period {
        "This Month" => (Some("2026-11-01"), " AND date >= '2026-11-01'"),
        "This Quarter" => (Some("2026-10-01"), " AND date >= '2026-10-01'"),
        "This Year" => (Some("2026-04-01"), " AND date >= '2026-04-01'"),
        _ => (None, ""),
    };

    // 1. Invoices Aggregates
    let inv_sql = format!(
        r#"SELECT COALESCE(SUM(grand_total), 0.0),
                  COALESCE(SUM(adjustment), 0.0),
                  COALESCE(SUM(cgst_amount + sgst_amount + igst_amount), 0.0),
                  COUNT(id),
                  COALESCE(SUM(CASE WHEN status = 'Paid' THEN 1 ELSE 0 END), 0),
                  COALESCE(SUM(CASE WHEN status != 'Paid' THEN 1 ELSE 0 END), 0),
                  COALESCE(MAX(date), '-')
           FROM invoices
           WHERE client_name = ?1{}"#,
        date_clause
    );

    let (tot_billed, tot_disc, tot_gst, cnt_inv, _db_cnt_paid, _db_cnt_unpaid, last_inv_date):
        (f64, f64, f64, i64, i64, i64, String) = conn.query_row(&inv_sql, params![client_name], |r| {
        Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?))
    }).unwrap_or((0.0, 0.0, 0.0, 0, 0, 0, "-".into()));

    let avg_inv_val = if cnt_inv > 0 { tot_billed / (cnt_inv as f64) } else { 0.0 };

    // 2. Payments & Collections
    let pay_sql = format!(
        r#"SELECT COALESCE(SUM(credit), 0.0), COALESCE(MAX(date), '-')
           FROM ledger_entries
           WHERE client_name = ?1 AND txn_type IN ('PAYMENT', 'RECEIPT'){}"#,
        date_clause
    );
    let (tot_collected, last_pay_date): (f64, String) = conn.query_row(&pay_sql, params![client_name], |r| {
        Ok((r.get(0)?, r.get(1)?))
    }).unwrap_or((0.0, "-".into()));

    let outstanding_balance = if tot_billed > tot_collected { tot_billed - tot_collected } else { 0.0 };

    // 3. Deliveries & Designs
    let del_date_clause = date_clause;
    let del_sql = format!(
        r#"SELECT COUNT(id),
                  COALESCE(SUM(CASE WHEN (status IS NULL OR LOWER(TRIM(status)) NOT IN ('converted', 'billed', 'cancelled'))
                                     AND COALESCE(TRIM(converted_invoice_no), '') = '' THEN 1 ELSE 0 END), 0)
           FROM delivery_challans
           WHERE client_name = ?1{}"#,
        del_date_clause
    );
    let (tot_del, pend_del): (i64, i64) = conn.query_row(&del_sql, params![client_name], |r| {
        Ok((r.get(0)?, r.get(1)?))
    }).unwrap_or((0, 0));

    let des_date_clause = if let Some(d) = start_date_filter {
        format!(" AND dc.date >= '{}'", d)
    } else {
        "".into()
    };
    let des_sql = format!(
        r#"SELECT COUNT(di.id)
           FROM delivery_items di
           JOIN delivery_challans dc ON di.dc_id = dc.id
           WHERE dc.client_name = ?1 AND di.file_name IS NOT NULL AND di.file_name != ''{}"#,
        des_date_clause
    );
    let designs_completed: i64 = conn.query_row(&des_sql, params![client_name], |r| r.get(0)).unwrap_or(0);

    // 4. Payment Methods Distribution
    let pm_sql = format!(
        r#"SELECT particulars, COALESCE(credit, 0.0)
           FROM ledger_entries
           WHERE client_name = ?1 AND txn_type IN ('PAYMENT', 'RECEIPT'){}"#,
        date_clause
    );
    let mut upi_amt = 0.0;
    let mut bank_amt = 0.0;
    let mut cash_amt = 0.0;
    let mut chq_amt = 0.0;

    if let Ok(mut stmt) = conn.prepare(&pm_sql) {
        if let Ok(rows) = stmt.query_map(params![client_name], |r| {
            Ok((r.get::<_, Option<String>>(0)?.unwrap_or_default(), r.get::<_, f64>(1)?))
        }) {
            for (part, amt) in rows.flatten() {
                let p_lower = part.to_lowercase();
                if p_lower.contains("gpay") || p_lower.contains("upi") || p_lower.contains("phonepe") || p_lower.contains("paytm") {
                    upi_amt += amt;
                } else if p_lower.contains("neft") || p_lower.contains("rtgs") || p_lower.contains("bank") || p_lower.contains("online") || p_lower.contains("transfer") {
                    bank_amt += amt;
                } else if p_lower.contains("cheque") || p_lower.contains("cheq") {
                    chq_amt += amt;
                } else {
                    cash_amt += amt;
                }
            }
        }
    }

    let tot_pm = upi_amt + bank_amt + cash_amt + chq_amt;
    let (pm_upi_pct, pm_bank_pct, pm_cash_pct, pm_cheque_pct) = if tot_pm > 0.0 {
        let u = (upi_amt / tot_pm * 100.0).round();
        let b = (bank_amt / tot_pm * 100.0).round();
        let c = (cash_amt / tot_pm * 100.0).round();
        let ch = (100.0 - (u + b + c)).max(0.0);
        (u, b, c, ch)
    } else {
        (83.0, 0.0, 17.0, 0.0)
    };

    // 5. Customer Since & Average Monthly Billing (Lifetime total / months since first transaction)
    let first_date_raw: Option<String> = conn.query_row(
        "SELECT MIN(d) FROM (
            SELECT MIN(date) AS d FROM invoices WHERE client_name = ?1 AND date IS NOT NULL AND date != ''
            UNION ALL
            SELECT MIN(date) AS d FROM delivery_challans WHERE client_name = ?1 AND date IS NOT NULL AND date != ''
            UNION ALL
            SELECT MIN(date) AS d FROM ledger_entries WHERE client_name = ?1 AND date IS NOT NULL AND date != ''
        ) WHERE d IS NOT NULL AND d != ''",
        params![client_name],
        |r| r.get(0)
    ).ok().flatten();

    let today_str: String = conn.query_row("SELECT date('now', 'localtime')", [], |r| r.get(0)).unwrap_or_else(|_| "2026-11-25".into());
    let today_ymd = parse_ymd(&today_str).unwrap_or((2026, 11, 25));
    let _today_days = days_from_civil(today_ymd.0, today_ymd.1, today_ymd.2);

    let (customer_since, months_since_first, first_txn_date_dmy) = if let Some(ref fd) = first_date_raw {
        if let Some((fy, fm, fd_day)) = parse_ymd(fd) {
            let m_diff = (today_ymd.0 - fy) * 12 + (today_ymd.1 as i32 - fm as i32) + 1;
            let months = m_diff.max(1);
            let dmy = format!("{:02}-{:02}-{:04}", fd_day, fm, fy);
            (format!("{} ({} months)", dmy, months), months, dmy)
        } else {
            let dmy = format_dmy_date(fd);
            (format!("{} (1 months)", dmy), 1, dmy)
        }
    } else {
        ("-".into(), 1, "-".into())
    };

    let lifetime_billed: f64 = conn.query_row(
        "SELECT COALESCE(SUM(grand_total), 0.0) FROM invoices WHERE client_name = ?1",
        params![client_name],
        |r| r.get(0)
    ).unwrap_or(0.0);

    let avg_monthly_billing = if first_date_raw.is_some() {
        (lifetime_billed / (months_since_first as f64)).round()
    } else {
        0.0
    };

    let max_inv_sql = format!("SELECT COALESCE(MAX(grand_total), 0.0) FROM invoices WHERE client_name = ?1{}", date_clause);
    let highest_invoice_val: f64 = conn.query_row(&max_inv_sql, params![client_name], |r| r.get(0)).unwrap_or(0.0);

    let min_inv_sql = format!("SELECT COALESCE(MIN(grand_total), 0.0) FROM invoices WHERE client_name = ?1 AND grand_total > 0{}", date_clause);
    let lowest_invoice_val: f64 = conn.query_row(&min_inv_sql, params![client_name], |r| r.get(0)).unwrap_or(0.0);

    let max_pay_sql = format!("SELECT COALESCE(MAX(credit), 0.0) FROM ledger_entries WHERE client_name = ?1 AND txn_type IN ('PAYMENT', 'RECEIPT'){}", date_clause);
    let highest_payment_val: f64 = conn.query_row(&max_pay_sql, params![client_name], |r| r.get(0)).unwrap_or(0.0);

    // 6. Average Payment Days, On-Time % & FIFO Paid/Unpaid Invoice Counts
    let mut inv_list: Vec<(String, i64, f64)> = Vec::new();
    if let Ok(mut stmt) = conn.prepare("SELECT date, COALESCE(grand_total, 0.0) FROM invoices WHERE client_name = ?1 AND grand_total > 0 ORDER BY date ASC, id ASC") {
        if let Ok(rows) = stmt.query_map(params![client_name], |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?))) {
            for (d_str, amt) in rows.flatten() {
                if let Some((y, m, d)) = parse_ymd(&d_str) {
                    inv_list.push((d_str, days_from_civil(y, m, d), amt));
                }
            }
        }
    }

    let mut pay_list: Vec<(i64, f64)> = Vec::new();
    if let Ok(mut stmt) = conn.prepare("SELECT date, COALESCE(credit, 0.0) FROM ledger_entries WHERE client_name = ?1 AND txn_type IN ('PAYMENT', 'RECEIPT', 'ADJUSTMENT') AND credit > 0 ORDER BY date ASC, id ASC") {
        if let Ok(rows) = stmt.query_map(params![client_name], |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?))) {
            for (d_str, amt) in rows.flatten() {
                if let Some((y, m, d)) = parse_ymd(&d_str) {
                    pay_list.push((days_from_civil(y, m, d), amt));
                }
            }
        }
    }

    let op_bal_debit: f64 = conn.query_row(
        "SELECT COALESCE(SUM(debit - credit), 0.0) FROM ledger_entries WHERE client_name = ?1 AND txn_type = 'OPENING_BAL'",
        params![client_name],
        |r| r.get(0)
    ).unwrap_or(0.0);

    let mut fifo_paid_count: i64 = 0;
    let mut fifo_unpaid_count: i64 = 0;

    let (average_payment_days, on_time_payment_pct) = if !inv_list.is_empty() && !pay_list.is_empty() {
        let mut settled_days_sum = 0.0_f64;
        let mut settled_count = 0usize;
        let mut on_time_count = 0usize;
        let mut p_idx = 0usize;
        let mut p_rem = pay_list[0].1;

        // First settle any positive opening balance before allocating payments to invoices
        let mut op_rem = if op_bal_debit > 0.01 { op_bal_debit } else { 0.0 };
        while op_rem > 0.01 && p_idx < pay_list.len() {
            if p_rem <= 0.01 {
                p_idx += 1;
                if p_idx < pay_list.len() {
                    p_rem = pay_list[p_idx].1;
                }
                continue;
            }
            let alloc = op_rem.min(p_rem);
            op_rem -= alloc;
            p_rem -= alloc;
        }

        for (inv_date_str, inv_days, inv_amt) in &inv_list {
            let mut inv_rem = *inv_amt;
            let mut last_pay_days: Option<i64> = None;
            while inv_rem > 0.01 && p_idx < pay_list.len() {
                if p_rem <= 0.01 {
                    p_idx += 1;
                    if p_idx < pay_list.len() {
                        p_rem = pay_list[p_idx].1;
                    }
                    continue;
                }
                let alloc = inv_rem.min(p_rem);
                last_pay_days = Some(pay_list[p_idx].0);
                inv_rem -= alloc;
                p_rem -= alloc;
            }
            let in_period = start_date_filter
                .map(|sd| inv_date_str.as_str() >= sd)
                .unwrap_or(true);
            let is_settled = inv_rem <= 0.01;
            if is_settled {
                if in_period {
                    fifo_paid_count += 1;
                }
                if let Some(pay_days) = last_pay_days {
                    let days = ((pay_days - *inv_days).max(0) + 1) as f64;
                    settled_days_sum += days;
                    settled_count += 1;
                    if days <= 30.0 {
                        on_time_count += 1;
                    }
                }
            } else if in_period {
                fifo_unpaid_count += 1;
            }
        }

        if settled_count > 0 {
            let avg = settled_days_sum / (settled_count as f64);
            let days_str = if (avg - avg.round()).abs() < 0.05 {
                format!("{} days", avg.round() as i64)
            } else {
                format!("{:.1} days", avg)
            };
            let on_time = ((on_time_count as f64 / settled_count as f64) * 100.0).clamp(0.0, 100.0);
            (days_str, on_time)
        } else {
            ("-".into(), 0.0)
        }
    } else {
        for (inv_date_str, _, _) in &inv_list {
            let in_period = start_date_filter
                .map(|sd| inv_date_str.as_str() >= sd)
                .unwrap_or(true);
            if in_period {
                fifo_unpaid_count += 1;
            }
        }
        ("-".into(), 0.0)
    };

    let covered = fifo_paid_count + fifo_unpaid_count;
    if cnt_inv > covered {
        fifo_paid_count += cnt_inv - covered;
    }
    let cnt_paid = fifo_paid_count;
    let cnt_unpaid = fifo_unpaid_count;

    let tot_items_sql = format!(
        r#"SELECT COUNT(di.id) FROM delivery_items di JOIN delivery_challans dc ON di.dc_id = dc.id WHERE dc.client_name = ?1{}"#,
        des_date_clause
    );
    let total_items_count: i64 = conn.query_row(&tot_items_sql, params![client_name], |r| r.get(0)).unwrap_or(0);

    let last_invoice_date = format_dmy_date(&last_inv_date);
    let last_payment_date = format_dmy_date(&last_pay_date);

    Ok(ClientRecordAnalytics {
        period: period.to_string(),
        total_billed: tot_billed,
        total_collected: tot_collected,
        outstanding_balance,
        total_discounts: tot_disc,
        total_gst: tot_gst,
        total_invoices: cnt_inv,
        paid_invoices: cnt_paid,
        unpaid_invoices: cnt_unpaid,
        average_invoice_value: avg_inv_val,
        last_invoice_date,
        total_payments_received: tot_collected,
        average_payment_days,
        on_time_payment_pct,
        pm_upi_pct,
        pm_bank_pct,
        pm_cash_pct,
        pm_cheque_pct,
        last_payment_date,
        designs_completed,
        total_deliveries: tot_del,
        pending_deliveries: pend_del,
        average_monthly_billing: avg_monthly_billing,
        customer_since,
        highest_invoice_val,
        lowest_invoice_val,
        highest_payment_val,
        total_dc_count: tot_del,
        total_items_count,
        first_txn_date: first_txn_date_dmy,
    })
}
