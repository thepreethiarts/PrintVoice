use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PaymentRecord {
    pub id: i64,
    pub receipt_no: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub date: String,
    pub payment_mode: String,
    pub reference_no: Option<String>,
    pub amount: f64,
    pub notes: Option<String>,
    pub has_adjustment: bool,
    pub adjustment_amount: Option<f64>,
    pub adjustment_reason: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MonthlyPaymentTrend {
    pub month_key: String,
    pub month_label: String,
    pub amount: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientPaymentSummary {
    pub client_id: i64,
    pub client_name: String,
    pub is_gst: bool,
    pub gstn: Option<String>,
    pub outstanding: f64,
    pub unbilled: f64,
    pub last_payment_date: Option<String>,
    pub last_payment_amount: Option<f64>,
    pub monthly_trends: Vec<MonthlyPaymentTrend>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SavePaymentInput {
    pub id: Option<i64>,
    pub receipt_no: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub date: String,
    pub payment_mode: String,
    pub reference_no: Option<String>,
    pub amount: f64,
    pub notes: Option<String>,
    pub has_adjustment: bool,
    pub adjustment_amount: Option<f64>,
    pub adjustment_reason: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PaymentListResult {
    pub items: Vec<PaymentRecord>,
    pub total_count: usize,
    pub total_amount: f64,
}

pub fn list_payments_filtered(
    search: &str,
    limit: usize,
    offset: usize,
    start_date: Option<&str>,
    end_date: Option<&str>,
) -> Result<PaymentListResult> {
    let conn = open_db()?;
    let query_pattern = format!("%{}%", search.trim());
    let has_search = !search.trim().is_empty();
    let _has_date_range = start_date.is_some() && end_date.is_some();

    let mut where_clauses = Vec::new();
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

    if has_search {
        params_vec.push(Box::new(query_pattern.clone()));
        let p_idx = params_vec.len();
        where_clauses.push(format!("(p.receipt_no LIKE ?{p_idx} OR p.client_name LIKE ?{p_idx} OR p.reference_no LIKE ?{p_idx} OR p.payment_mode LIKE ?{p_idx})"));
    }

    if let (Some(sd), Some(ed)) = (start_date, end_date) {
        if !sd.is_empty() && !ed.is_empty() {
            params_vec.push(Box::new(sd.to_string()));
            let s_idx = params_vec.len();
            params_vec.push(Box::new(ed.to_string()));
            let e_idx = params_vec.len();
            where_clauses.push(format!("(p.date >= ?{s_idx} AND p.date <= ?{e_idx})"));
        }
    }

    let where_sql = if where_clauses.is_empty() {
        "".to_string()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    // Total count & amount
    let count_sql = format!("SELECT COUNT(*), COALESCE(SUM(p.amount), 0.0) FROM payments p {}", where_sql);
    let mut count_stmt = conn.prepare(&count_sql)?;
    let rusqlite_params: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|b| b.as_ref()).collect();
    let (total_count, total_amount): (usize, f64) = count_stmt.query_row(&*rusqlite_params, |r| Ok((r.get(0)?, r.get(1)?)))?;

    // Page items
    let select_sql = format!(
        "SELECT p.id, p.receipt_no, p.client_id, p.client_name, p.date, p.payment_mode, p.reference_no, p.amount, p.notes,
                a.amount as adj_amt, a.reason as adj_reason
         FROM payments p
         LEFT JOIN adjustments a ON a.receipt_no = p.receipt_no
         {}
         ORDER BY p.date DESC, p.id DESC
         LIMIT {} OFFSET {}",
        where_sql, limit, offset
    );

    let mut select_stmt = conn.prepare(&select_sql)?;
    let rows = select_stmt.query_map(&*rusqlite_params, |row| {
        let adj_amt: Option<f64> = row.get(9)?;
        let adj_reason: Option<String> = row.get(10)?;
        let has_adj = adj_amt.is_some() && adj_amt.unwrap() > 0.0;
        Ok(PaymentRecord {
            id: row.get(0)?,
            receipt_no: row.get(1)?,
            client_id: row.get(2)?,
            client_name: row.get(3)?,
            date: row.get(4)?,
            payment_mode: row.get(5)?,
            reference_no: row.get(6)?,
            amount: row.get(7)?,
            notes: row.get(8)?,
            has_adjustment: has_adj,
            adjustment_amount: adj_amt,
            adjustment_reason: adj_reason,
        })
    })?;

    let mut items = Vec::new();
    for r in rows {
        if let Ok(item) = r {
            items.push(item);
        }
    }

    Ok(PaymentListResult {
        items,
        total_count,
        total_amount,
    })
}

pub fn list_payments(search: &str, limit: usize) -> Result<Vec<PaymentRecord>> {
    let res = list_payments_filtered(search, limit, 0, None, None)?;
    Ok(res.items)
}

pub fn get_next_receipt_number() -> Result<String> {
    super::settings::get_next_number_for("RECEIPT")
}

pub fn list_payment_types() -> Result<Vec<String>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare("SELECT type FROM payment_type ORDER BY id ASC")?;
    let rows = stmt.query_map([], |r| r.get(0))?;
    let mut types = Vec::new();
    for r in rows {
        if let Ok(name) = r {
            types.push(name);
        }
    }
    if types.is_empty() {
        types = vec![
            "Cash".into(), "GPay".into(), "PhonePe".into(), "Paytm".into(),
            "NEFT".into(), "RTGS".into(), "Cheque".into(), "UPI".into()
        ];
    }
    Ok(types)
}

pub fn get_client_payment_summary(client_name: &str) -> Result<ClientPaymentSummary> {
    let conn = open_db()?;
    let (client_id, is_gst_int, gstn_opt, _current_balance): (i64, i64, Option<String>, f64) = conn.query_row(
        "SELECT id, is_gst, gstn, current_balance FROM clients WHERE client_name = ?1",
        params![client_name],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
    )?;

    // Accurate outstanding from ledger net
    let outstanding: f64 = conn.query_row(
        "SELECT COALESCE(SUM(debit), 0.0) - COALESCE(SUM(credit), 0.0) FROM ledger_entries WHERE client_name = ?1",
        params![client_name],
        |r| r.get(0)
    ).unwrap_or(0.0);

    // Unbilled from delivery challans
    let unbilled: f64 = conn.query_row(
        "SELECT COALESCE(SUM(grand_total), 0.0) FROM delivery_challans
         WHERE client_name = ?1 AND status IN ('Not Billed', 'Documented', 'Edited', 'Issued', 'PENDING')",
        params![client_name],
        |r| r.get(0)
    ).unwrap_or(0.0);

    // Last payment
    let last_pay: Option<(String, f64)> = conn.query_row(
        "SELECT date, amount FROM payments WHERE client_name = ?1 ORDER BY date DESC, id DESC LIMIT 1",
        params![client_name],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).ok();

    let (last_payment_date, last_payment_amount) = match last_pay {
        Some((d, a)) => (Some(d), Some(a)),
        None => (None, None),
    };

    // Monthly trends (last 12 months)
    let month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let mut monthly_trends = Vec::new();

    // Query 12 months grouped by strftime('%Y-%m', date)
    let mut trend_stmt = conn.prepare(
        "SELECT strftime('%Y-%m', date) as ym, COALESCE(SUM(amount), 0.0)
         FROM payments
         WHERE client_name = ?1 AND date >= date('now', '-12 months', 'start of month')
         GROUP BY ym"
    )?;

    let mut map = std::collections::HashMap::new();
    let trend_rows = trend_stmt.query_map(params![client_name], |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?)))?;
    for r in trend_rows {
        if let Ok((ym, amt)) = r {
            map.insert(ym, amt);
        }
    }

    // Generate 12 months sequence ending at current month
    let now = chrono_like_current_month();
    for i in (0..12).rev() {
        let (y, m) = offset_year_month(now.0, now.1, i);
        let key = format!("{:04}-{:02}", y, m);
        let label = month_names[(m - 1) as usize].to_string();
        let amt = map.get(&key).copied().unwrap_or(0.0);
        monthly_trends.push(MonthlyPaymentTrend {
            month_key: key,
            month_label: label,
            amount: amt,
        });
    }

    Ok(ClientPaymentSummary {
        client_id,
        client_name: client_name.to_string(),
        is_gst: is_gst_int == 1,
        gstn: gstn_opt,
        outstanding,
        unbilled,
        last_payment_date,
        last_payment_amount,
        monthly_trends,
    })
}

fn chrono_like_current_month() -> (i32, u32) {
    let now = std::time::SystemTime::now();
    let since_epoch = now.duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
    // Rough calculation or standard:
    let days = since_epoch / 86400;
    // Approximating year/month from days since 1970-01-01
    let mut y = 1970;
    let mut d = days as i64;
    loop {
        let leap = (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0);
        let days_in_yr = if leap { 366 } else { 365 };
        if d < days_in_yr {
            let m_days = if leap {
                [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
            } else {
                [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
            };
            let mut m = 1;
            for len in m_days {
                if d < len {
                    return (y, m);
                }
                d -= len;
                m += 1;
            }
            return (y, 12);
        }
        d -= days_in_yr;
        y += 1;
    }
}

fn offset_year_month(cur_y: i32, cur_m: u32, months_ago: u32) -> (i32, u32) {
    let mut y = cur_y;
    let mut m = cur_m as i32 - months_ago as i32;
    while m <= 0 {
        m += 12;
        y -= 1;
    }
    (y, m as u32)
}

pub fn save_payment(input: SavePaymentInput) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let receipt_no = input.receipt_no.trim().to_string();
    let adj_amt = if input.has_adjustment { input.adjustment_amount.unwrap_or(0.0) } else { 0.0 };
    let adj_reason = input.adjustment_reason.unwrap_or_default();

    let client_id = match input.client_id {
        Some(cid) => cid,
        None => {
            tx.query_row(
                "SELECT id FROM clients WHERE client_name = ?1",
                params![input.client_name],
                |r| r.get(0)
            )?
        }
    };

    // Check if receipt_no already exists
    let existing_row: Option<(i64, f64, i64)> = tx.query_row(
        "SELECT id, amount, client_id FROM payments WHERE receipt_no = ?1",
        params![receipt_no],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))
    ).ok();

    if let Some((pid, old_amount, old_cid)) = existing_row {
        // Revert previous client balance deduction
        let old_adj_amt: f64 = tx.query_row(
            "SELECT COALESCE(amount, 0.0) FROM adjustments WHERE receipt_no = ?1",
            params![receipt_no],
            |r| r.get(0)
        ).unwrap_or(0.0);

        tx.execute(
            "UPDATE clients SET current_balance = current_balance + ?1 WHERE id = ?2",
            params![old_amount + old_adj_amt, old_cid],
        )?;

        // Remove old ledger & adjustments
        tx.execute("DELETE FROM adjustments WHERE receipt_no = ?1", params![receipt_no])?;
        tx.execute(
            "DELETE FROM ledger_entries WHERE ref_no = ?1 OR ref_no = ?2 OR ref_no = ?3",
            params![receipt_no, format!("A{}", receipt_no), format!("ADJ-{}", receipt_no)],
        )?;

        // Update payment row
        tx.execute(
            "UPDATE payments SET client_id = ?1, client_name = ?2, date = ?3, payment_mode = ?4, reference_no = ?5, amount = ?6, notes = ?7 WHERE id = ?8",
            params![client_id, input.client_name, input.date, input.payment_mode, input.reference_no, input.amount, input.notes, pid],
        )?;
    } else {
        // Insert new payment
        tx.execute(
            "INSERT INTO payments (receipt_no, client_id, client_name, date, payment_mode, reference_no, amount, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![receipt_no, client_id, input.client_name, input.date, input.payment_mode, input.reference_no, input.amount, input.notes],
        )?;

        super::sequences::advance_sequence_if_used(&tx, "RECEIPT", &receipt_no);
        // Update settings payment receipt no if numeric
        if let Ok(num) = receipt_no.parse::<i64>() {
            let _ = tx.execute(
                "UPDATE settings SET payment_receipt_no = ?1 WHERE payment_receipt_no <= ?1",
                params![num + 1],
            );
        }

        super::finance_erp::post_payment_journal_with_conn(
            &tx,
            &input.date,
            &receipt_no,
            &input.client_name,
            &input.payment_mode,
            input.amount,
        );

        super::notifications::notify_payment_saved(&tx, &receipt_no, &input.client_name, input.amount);
    }

    // Insert adjustment if any
    if input.has_adjustment && adj_amt > 0.0 {
        let adj_no = format!("A{}", receipt_no);
        tx.execute(
            "INSERT INTO adjustments (adj_no, client_id, client_name, date, receipt_no, reason, amount)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![adj_no, client_id, input.client_name, input.date, receipt_no, adj_reason, adj_amt],
        )?;

        // Double-entry ledger entry for adjustment
        tx.execute(
            "INSERT INTO ledger_entries (client_id, client_name, date, txn_type, ref_no, particulars, debit, credit, balance_after)
             VALUES (?1, ?2, ?3, 'ADJUSTMENT', ?4, ?5, 0.0, ?6, 0.0)",
            params![
                client_id, input.client_name, input.date, adj_no,
                format!("Adjustment #{}: {}", receipt_no, adj_reason),
                adj_amt
            ],
        )?;
    }

    // Double-entry ledger entry for payment
    tx.execute(
        "INSERT INTO ledger_entries (client_id, client_name, date, txn_type, ref_no, particulars, debit, credit, balance_after)
         VALUES (?1, ?2, ?3, 'PAYMENT', ?4, ?5, 0.0, ?6, 0.0)",
        params![
            client_id, input.client_name, input.date, receipt_no,
            format!("Payment Receipt #{} ({})", receipt_no, input.payment_mode),
            input.amount
        ],
    )?;

    // Deduct from client current_balance
    tx.execute(
        "UPDATE clients SET current_balance = current_balance - ?1 WHERE id = ?2",
        params![input.amount + adj_amt, client_id],
    )?;

    // Auto-allocate against unpaid invoices (FIFO)
    let mut remaining = input.amount;
    let mut stmt = tx.prepare(
        "SELECT id, balance_amount FROM invoices WHERE client_id = ?1 AND balance_amount > 0 AND status != 'CANCELLED' ORDER BY date ASC, id ASC"
    )?;
    let invoice_rows = stmt.query_map(params![client_id], |row| {
        Ok((row.get::<_, i64>(0)?, row.get::<_, f64>(1)?))
    })?;

    let mut allocations = Vec::new();
    for r in invoice_rows {
        if remaining <= 0.0 {
            break;
        }
        if let Ok((inv_id, balance)) = r {
            let to_allocate = remaining.min(balance);
            allocations.push((inv_id, to_allocate, balance - to_allocate));
            remaining -= to_allocate;
        }
    }
    drop(stmt);

    for (inv_id, allocated, new_balance) in allocations {
        let new_status = if new_balance <= 0.01 { "PAID" } else { "PARTIAL" };
        tx.execute(
            "UPDATE invoices SET paid_amount = paid_amount + ?1, balance_amount = ?2, status = ?3, updated_at = CURRENT_TIMESTAMP WHERE id = ?4",
            params![allocated, new_balance, new_status, inv_id],
        )?;
    }

    let payment_id: i64 = tx.query_row(
        "SELECT id FROM payments WHERE receipt_no = ?1",
        params![receipt_no],
        |r| r.get(0)
    )?;

    tx.commit()?;
    Ok(payment_id)
}

pub fn delete_payment(receipt_no: &str) -> Result<()> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let p_opt: Option<(i64, f64)> = tx.query_row(
        "SELECT client_id, amount FROM payments WHERE receipt_no = ?1",
        params![receipt_no],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).ok();

    if let Some((client_id, amt)) = p_opt {
        let adj_amt: f64 = tx.query_row(
            "SELECT COALESCE(amount, 0.0) FROM adjustments WHERE receipt_no = ?1",
            params![receipt_no],
            |r| r.get(0)
        ).unwrap_or(0.0);

        // Revert deduction from client's balance
        tx.execute(
            "UPDATE clients SET current_balance = current_balance + ?1 WHERE id = ?2",
            params![amt + adj_amt, client_id],
        )?;

        // Delete from payments, adjustments, and ledger_entries
        tx.execute("DELETE FROM payments WHERE receipt_no = ?1", params![receipt_no])?;
        tx.execute("DELETE FROM adjustments WHERE receipt_no = ?1", params![receipt_no])?;
        tx.execute(
            "DELETE FROM ledger_entries WHERE ref_no = ?1 OR ref_no = ?2 OR ref_no = ?3",
            params![receipt_no, format!("A{}", receipt_no), format!("ADJ-{}", receipt_no)],
        )?;

        let max_existing: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(CAST(REPLACE(receipt_no, 'REC-', '') AS INTEGER)), 0) FROM payments",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if max_existing > 0 {
            let _ = tx.execute(
                "UPDATE settings SET payment_receipt_no = ?1",
                params![max_existing + 1],
            );
        }
    }

    tx.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_get_next_receipt_number_continues_from_max_payment() {
        let conn = open_db().unwrap();
        let max_no: i64 = conn
            .query_row(
                "SELECT COALESCE(MAX(CAST(REPLACE(receipt_no, 'REC-', '') AS INTEGER)), 0) FROM payments",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        let next_str = get_next_receipt_number().expect("get_next_receipt_number must succeed");
        let next_num: i64 = next_str.parse().expect("receipt number must be numeric");
        if max_no > 0 {
            assert_eq!(next_num, max_no + 1);
        } else {
            assert!(next_num >= 1);
        }
    }
}

pub fn get_payment_by_receipt(receipt_no: &str) -> Result<PaymentRecord> {
    let conn = open_db()?;
    let clean = receipt_no.trim().trim_start_matches('#');
    let sql = "SELECT p.id, p.receipt_no, p.client_id, p.client_name, p.date, p.payment_mode, p.reference_no, p.amount, p.notes,
                      a.amount as adj_amt, a.reason as adj_reason
               FROM payments p
               LEFT JOIN adjustments a ON a.receipt_no = p.receipt_no
               WHERE TRIM(p.receipt_no) = ?1 OR TRIM(p.receipt_no) = ?2 OR CAST(p.id AS TEXT) = ?2 LIMIT 1";
    conn.query_row(sql, params![receipt_no.trim(), clean], |row| {
        let adj_amt: Option<f64> = row.get(9)?;
        let adj_reason: Option<String> = row.get(10)?;
        let has_adj = adj_amt.is_some() && adj_amt.unwrap() > 0.0;
        Ok(PaymentRecord {
            id: row.get(0)?,
            receipt_no: row.get(1)?,
            client_id: row.get(2)?,
            client_name: row.get(3)?,
            date: row.get(4)?,
            payment_mode: row.get(5)?,
            reference_no: row.get(6)?,
            amount: row.get(7)?,
            notes: row.get(8)?,
            has_adjustment: has_adj,
            adjustment_amount: adj_amt,
            adjustment_reason: adj_reason,
        })
    })
}
