use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use super::open_db;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TaxSlabRecord {
    pub id: i64,
    pub name: String,
    pub rate_cgst: f64,
    pub rate_sgst: f64,
    pub rate_igst: f64,
    pub is_default: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GstSummary {
    pub total_taxable: f64,
    pub total_cgst: f64,
    pub total_sgst: f64,
    pub total_igst: f64,
    pub total_tax: f64,
    pub invoice_count: i64,
    pub b2b_invoices: Vec<GstInvoiceRow>,
    pub b2c_invoices: Vec<GstInvoiceRow>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GstInvoiceRow {
    pub invoice_no: String,
    pub date: String,
    pub client_name: String,
    pub gstn: Option<String>,
    pub taxable_amount: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub grand_total: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GstFiltersData {
    pub years: Vec<String>,
    pub quarters_map: HashMap<String, Vec<String>>,
    pub periods_map: HashMap<String, Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GstInvoiceRecord {
    pub id: i64,
    pub gstn: Option<String>,
    pub client_name: String,
    pub invoice_no: String,
    pub date: String,
    pub date_formatted: String,
    pub total_amount: f64,
    pub taxable_amount: f64,
    pub due_date: Option<String>,
    pub due_date_formatted: String,
    pub status: String,
    pub cgst: f64,
    pub sgst: f64,
    pub quarter: Option<i64>,
    pub year: Option<String>,
    pub quarter_names: Option<String>,
    pub month: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GstKpisData {
    pub cgst: f64,
    pub sgst: f64,
    pub gstr3: f64,
    pub annual_gstr9: f64,
    pub gstr3_status: String,
    pub gstr9_status: String,
    pub period_text: String,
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

pub fn get_quarter_months(quarter: &str) -> Vec<&'static str> {
    match quarter {
        "Quarter 1" => vec!["April", "May", "June"],
        "Quarter 2" => vec!["July", "August", "September"],
        "Quarter 3" => vec!["October", "November", "December"],
        "Quarter 4" => vec!["January", "February", "March"],
        _ => vec![],
    }
}

pub fn get_gst_filters() -> Result<GstFiltersData> {
    let conn = open_db()?;
    let mut stmt = conn.prepare("SELECT DISTINCT year FROM gst_table WHERE year IS NOT NULL AND year != '' ORDER BY year DESC")?;
    let year_rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
    let mut years = Vec::new();
    for y in year_rows {
        if let Ok(val) = y {
            years.push(val);
        }
    }

    let mut quarters_map: HashMap<String, Vec<String>> = HashMap::new();
    let mut periods_map: HashMap<String, Vec<String>> = HashMap::new();

    // Standard Quarter -> Periods mapping
    let standard_quarters = ["Quarter 1", "Quarter 2", "Quarter 3", "Quarter 4"];
    for &q in &standard_quarters {
        let months = get_quarter_months(q);
        let mut list = Vec::new();
        list.push(months.join(", "));
        for &m in &months {
            list.push(m.to_string());
        }
        periods_map.insert(q.to_string(), list);
    }

    for y in &years {
        let mut q_stmt = conn.prepare("SELECT DISTINCT quarter_names FROM gst_table WHERE year = ?1")?;
        let q_rows = q_stmt.query_map(params![y], |r| r.get::<_, Option<String>>(0))?;
        let mut avail_quarters = HashSet::new();

        for qr in q_rows {
            if let Ok(Some(q_str)) = qr {
                let months: Vec<&str> = q_str.split(',').map(|s| s.trim()).collect();
                for &sq in &standard_quarters {
                    let sq_months = get_quarter_months(sq);
                    if sq_months.iter().any(|m| months.contains(m)) {
                        avail_quarters.insert(sq.to_string());
                    }
                }
            }
        }

        let mut sorted_quarters = Vec::new();
        for &sq in &standard_quarters {
            if avail_quarters.contains(sq) {
                sorted_quarters.push(sq.to_string());
            }
        }
        if sorted_quarters.is_empty() {
            sorted_quarters = standard_quarters.iter().map(|s| s.to_string()).collect();
        }
        quarters_map.insert(y.clone(), sorted_quarters);
    }

    Ok(GstFiltersData {
        years,
        quarters_map,
        periods_map,
    })
}

pub fn get_gst_table_data(year: &str, quarter: &str, period: &str) -> Result<Vec<GstInvoiceRecord>> {
    let conn = open_db()?;
    let q_months = get_quarter_months(quarter);
    let all_months_joined = q_months.join(", ");

    let (sql, params_vec): (String, Vec<String>) = if period == all_months_joined && q_months.len() == 3 {
        (
            "SELECT id, gstn, client_name, invoice_no, date, total_amount, taxable_amount, due_date, status, cgst, sgst, quarter, year, quarter_names, month
             FROM gst_table
             WHERE year = ?1 AND month IN (?2, ?3, ?4)
             ORDER BY CAST(invoice_no AS INTEGER) ASC".to_string(),
            vec![year.to_string(), q_months[0].to_string(), q_months[1].to_string(), q_months[2].to_string()]
        )
    } else if !period.is_empty() && period.contains(',') {
        // Multiple months specified
        let months: Vec<&str> = period.split(',').map(|s| s.trim()).collect();
        let placeholders = months.iter().map(|_| "?").collect::<Vec<_>>().join(", ");
        let mut p_vec = vec![year.to_string()];
        for m in months {
            p_vec.push(m.to_string());
        }
        (
            format!(
                "SELECT id, gstn, client_name, invoice_no, date, total_amount, taxable_amount, due_date, status, cgst, sgst, quarter, year, quarter_names, month
                 FROM gst_table
                 WHERE year = ?1 AND month IN ({})
                 ORDER BY CAST(invoice_no AS INTEGER) ASC",
                placeholders
            ),
            p_vec
        )
    } else if !period.is_empty() {
        // Single month
        (
            "SELECT id, gstn, client_name, invoice_no, date, total_amount, taxable_amount, due_date, status, cgst, sgst, quarter, year, quarter_names, month
             FROM gst_table
             WHERE year = ?1 AND month = ?2
             ORDER BY CAST(invoice_no AS INTEGER) ASC".to_string(),
            vec![year.to_string(), period.to_string()]
        )
    } else if !quarter.is_empty() && q_months.len() == 3 {
        (
            "SELECT id, gstn, client_name, invoice_no, date, total_amount, taxable_amount, due_date, status, cgst, sgst, quarter, year, quarter_names, month
             FROM gst_table
             WHERE year = ?1 AND month IN (?2, ?3, ?4)
             ORDER BY CAST(invoice_no AS INTEGER) ASC".to_string(),
            vec![year.to_string(), q_months[0].to_string(), q_months[1].to_string(), q_months[2].to_string()]
        )
    } else {
        (
            "SELECT id, gstn, client_name, invoice_no, date, total_amount, taxable_amount, due_date, status, cgst, sgst, quarter, year, quarter_names, month
             FROM gst_table
             WHERE year = ?1
             ORDER BY CAST(invoice_no AS INTEGER) ASC".to_string(),
            vec![year.to_string()]
        )
    };

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(rusqlite::params_from_iter(params_vec.iter()), |row| {
        let id: i64 = row.get(0)?;
        let gstn: Option<String> = row.get(1)?;
        let client_name: String = row.get(2)?;
        let invoice_no: String = row.get(3)?;
        let raw_date: String = row.get(4)?;
        let total_amount: f64 = row.get(5).unwrap_or(0.0);
        let taxable_amount: f64 = row.get(6).unwrap_or(0.0);
        let raw_due: Option<String> = row.get(7)?;
        let status: String = row.get::<_, Option<String>>(8)?.unwrap_or_else(|| "Not Filed".to_string());
        let cgst: f64 = row.get(9).unwrap_or(0.0);
        let sgst: f64 = row.get(10).unwrap_or(0.0);
        let quarter_val: Option<i64> = row.get(11)?;
        let year_val: Option<String> = row.get(12)?;
        let quarter_names_val: Option<String> = row.get(13)?;
        let month_val: Option<String> = row.get(14)?;

        let date_formatted = format_date_dmy(&raw_date);
        let due_date_formatted = raw_due.as_deref().map(format_date_dmy).unwrap_or_else(|| "-".to_string());

        Ok(GstInvoiceRecord {
            id,
            gstn,
            client_name,
            invoice_no,
            date: raw_date,
            date_formatted,
            total_amount,
            taxable_amount,
            due_date: raw_due,
            due_date_formatted,
            status,
            cgst,
            sgst,
            quarter: quarter_val,
            year: year_val,
            quarter_names: quarter_names_val,
            month: month_val,
        })
    })?;

    let mut list = Vec::new();
    for r in rows {
        if let Ok(rec) = r {
            list.push(rec);
        }
    }
    Ok(list)
}

pub fn get_gst_kpis_data(year: &str, quarter: &str, period: &str) -> Result<GstKpisData> {
    let conn = open_db()?;
    let q_months = get_quarter_months(quarter);

    let (cgst, sgst, gstr3, unfiled_q) = if q_months.len() == 3 {
        let mut stmt = conn.prepare(
            "SELECT COALESCE(SUM(cgst), 0.0), COALESCE(SUM(sgst), 0.0), COALESCE(SUM(taxable_amount), 0.0)
             FROM gst_table
             WHERE year = ?1 AND month IN (?2, ?3, ?4)"
        )?;
        let row = stmt.query_row(params![year, q_months[0], q_months[1], q_months[2]], |r| {
            Ok((r.get::<_, f64>(0)?, r.get::<_, f64>(1)?, r.get::<_, f64>(2)?))
        })?;

        let mut st_stmt = conn.prepare(
            "SELECT COUNT(*) FROM gst_table WHERE year = ?1 AND month IN (?2, ?3, ?4) AND status != 'Filed'"
        )?;
        let unfiled_count: i64 = st_stmt.query_row(params![year, q_months[0], q_months[1], q_months[2]], |r| r.get(0))?;

        (row.0, row.1, row.2, unfiled_count)
    } else {
        (0.0, 0.0, 0.0, 1)
    };

    // Annual GSTR 9
    let mut yr_stmt = conn.prepare("SELECT COALESCE(SUM(taxable_amount), 0.0) FROM gst_table WHERE year = ?1")?;
    let annual_gstr9: f64 = yr_stmt.query_row(params![year], |r| r.get(0)).unwrap_or(0.0);

    let mut yr_unfiled_stmt = conn.prepare("SELECT COUNT(*) FROM gst_table WHERE year = ?1 AND status != 'Filed'")?;
    let unfiled_yr: i64 = yr_unfiled_stmt.query_row(params![year], |r| r.get(0)).unwrap_or(1);

    // GSTR 3 status
    let gstr3_status = if unfiled_q == 0 && gstr3 > 0.0 {
        "FILED".to_string()
    } else {
        "PENDING".to_string()
    };

    // Check GSTR-9 status in app_kv_store table
    let _ = conn.execute_batch("CREATE TABLE IF NOT EXISTS app_kv_store (key TEXT PRIMARY KEY, value TEXT);");
    let setting_key = format!("gst.gstr9_filed_{}", year);
    let is_gstr9_explicit: Option<String> = conn.query_row(
        "SELECT value FROM app_kv_store WHERE key = ?1",
        params![setting_key],
        |r| r.get(0)
    ).ok();
    let gstr9_status = if is_gstr9_explicit.as_deref() == Some("true") || (unfiled_yr == 0 && annual_gstr9 > 0.0) {
        "FILED".to_string()
    } else {
        "PENDING".to_string()
    };

    let period_text = if !period.is_empty() { period } else { quarter };

    Ok(GstKpisData {
        cgst,
        sgst,
        gstr3,
        annual_gstr9,
        gstr3_status,
        gstr9_status,
        period_text: format!("Total calculated for {}", period_text),
    })
}

pub fn set_gst_invoices_filed(invoice_nos: &[String]) -> Result<usize> {
    if invoice_nos.is_empty() {
        return Ok(0);
    }
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let mut count = 0;
    for ino in invoice_nos {
        count += tx.execute("UPDATE gst_table SET status = 'Filed' WHERE invoice_no = ?1", params![ino])?;
    }
    tx.commit()?;
    Ok(count)
}

pub fn toggle_gstr9_filed(year: &str, status: bool) -> Result<()> {
    let conn = open_db()?;
    let _ = conn.execute_batch("CREATE TABLE IF NOT EXISTS app_kv_store (key TEXT PRIMARY KEY, value TEXT);");
    let key = format!("gst.gstr9_filed_{}", year);
    let val_str = if status { "true" } else { "false" };
    conn.execute(
        "INSERT INTO app_kv_store (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2",
        params![key, val_str]
    )?;
    Ok(())
}

pub fn list_tax_slabs() -> Result<Vec<TaxSlabRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare("SELECT id, name, rate_cgst, rate_sgst, rate_igst, is_default FROM tax_slabs ORDER BY id ASC")?;
    let rows = stmt.query_map([], |row| {
        Ok(TaxSlabRecord {
            id: row.get(0)?,
            name: row.get(1)?,
            rate_cgst: row.get(2)?,
            rate_sgst: row.get(3)?,
            rate_igst: row.get(4)?,
            is_default: row.get(5).unwrap_or(0),
        })
    })?;

    let mut list = Vec::new();
    for r in rows {
        if let Ok(s) = r {
            list.push(s);
        }
    }
    Ok(list)
}

pub fn save_tax_slab(id: Option<i64>, name: String, rate_cgst: f64, rate_sgst: f64, rate_igst: f64, is_default: i64) -> Result<i64> {
    let conn = open_db()?;
    if is_default == 1 {
        conn.execute("UPDATE tax_slabs SET is_default = 0", [])?;
    }
    if let Some(slab_id) = id {
        conn.execute(
            "UPDATE tax_slabs SET name = ?1, rate_cgst = ?2, rate_sgst = ?3, rate_igst = ?4, is_default = ?5 WHERE id = ?6",
            params![name, rate_cgst, rate_sgst, rate_igst, is_default, slab_id],
        )?;
        Ok(slab_id)
    } else {
        conn.execute(
            "INSERT INTO tax_slabs (name, rate_cgst, rate_sgst, rate_igst, is_default) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![name, rate_cgst, rate_sgst, rate_igst, is_default],
        )?;
        Ok(conn.last_insert_rowid())
    }
}

pub fn get_gst_summary(from_date: &str, to_date: &str) -> Result<GstSummary> {
    let conn = open_db()?;

    let mut sql = "SELECT i.invoice_no, i.date, i.client_name, c.gstn, i.taxable_amount, i.cgst_amount, i.sgst_amount, i.igst_amount, i.grand_total 
                   FROM invoices i 
                   LEFT JOIN clients c ON i.client_id = c.id 
                   WHERE i.invoice_type = 'TAX' AND i.status != 'CANCELLED'".to_string();

    if !from_date.is_empty() {
        sql.push_str(&format!(" AND i.date >= '{}'", from_date));
    }
    if !to_date.is_empty() {
        sql.push_str(&format!(" AND i.date <= '{}'", to_date));
    }
    sql.push_str(" ORDER BY i.date ASC, i.id ASC");

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], |row| {
        Ok(GstInvoiceRow {
            invoice_no: row.get(0)?,
            date: row.get(1)?,
            client_name: row.get(2)?,
            gstn: row.get(3)?,
            taxable_amount: row.get(4)?,
            cgst_amount: row.get(5)?,
            sgst_amount: row.get(6)?,
            igst_amount: row.get(7)?,
            grand_total: row.get(8)?,
        })
    })?;

    let mut b2b = Vec::new();
    let mut b2c = Vec::new();
    let mut total_taxable = 0.0;
    let mut total_cgst = 0.0;
    let mut total_sgst = 0.0;
    let mut total_igst = 0.0;

    for r in rows {
        if let Ok(inv) = r {
            total_taxable += inv.taxable_amount;
            total_cgst += inv.cgst_amount;
            total_sgst += inv.sgst_amount;
            total_igst += inv.igst_amount;

            let has_gstn = inv.gstn.as_ref().map(|g| {
                let trimmed = g.trim().to_uppercase();
                !trimmed.is_empty() && trimmed != "NON GST"
            }).unwrap_or(false);

            if has_gstn {
                b2b.push(inv);
            } else {
                b2c.push(inv);
            }
        }
    }

    let total_tax = total_cgst + total_sgst + total_igst;
    let count = (b2b.len() + b2c.len()) as i64;

    Ok(GstSummary {
        total_taxable: (total_taxable * 100.0).round() / 100.0,
        total_cgst: (total_cgst * 100.0).round() / 100.0,
        total_sgst: (total_sgst * 100.0).round() / 100.0,
        total_igst: (total_igst * 100.0).round() / 100.0,
        total_tax: (total_tax * 100.0).round() / 100.0,
        invoice_count: count,
        b2b_invoices: b2b,
        b2c_invoices: b2c,
    })
}
