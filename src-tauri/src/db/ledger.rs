use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LedgerEntry {
    pub id: i64,
    pub client_id: i64,
    pub client_name: String,
    pub date: String,
    pub txn_type: String,
    pub ref_no: String,
    pub particulars: Option<String>,
    pub debit: f64,
    pub credit: f64,
    pub balance_after: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClientStatement {
    pub client_id: i64,
    pub client_name: String,
    pub from_date: String,
    pub to_date: String,
    pub opening_balance: f64,
    pub opening_balance_debit: f64,
    pub opening_balance_credit: f64,
    pub total_billed: f64,
    pub total_received: f64,
    pub total_debit: f64,
    pub total_credit: f64,
    pub closing_balance: f64,
    pub closing_balance_debit: f64,
    pub closing_balance_credit: f64,
    pub entries: Vec<LedgerEntry>,
}

pub fn get_client_statement(
    client_name: &str,
    client_id_opt: Option<i64>,
    from_date: &str,
    to_date: &str,
) -> Result<ClientStatement> {
    let conn = open_db()?;

    let (c_id, c_name): (i64, String) = if !client_name.trim().is_empty() {
        match conn.query_row(
            "SELECT id, client_name FROM clients WHERE client_name = ?1",
            params![client_name.trim()],
            |r| Ok((r.get(0)?, r.get(1)?)),
        ) {
            Ok(res) => res,
            Err(_) => (client_id_opt.unwrap_or(0), client_name.trim().to_string()),
        }
    } else if let Some(cid) = client_id_opt {
        match conn.query_row(
            "SELECT id, client_name FROM clients WHERE id = ?1",
            params![cid],
            |r| Ok((r.get(0)?, r.get(1)?)),
        ) {
            Ok(res) => res,
            Err(_) => (cid, String::new()),
        }
    } else {
        (0, String::new())
    };

    // Calculate dynamic Opening Balance up to (exclusive) from_date
    let (op_debit, op_credit): (f64, f64) = if !from_date.trim().is_empty() {
        conn.query_row(
            "SELECT COALESCE(SUM(debit), 0.0), COALESCE(SUM(credit), 0.0)
             FROM ledger_entries
             WHERE (client_name = ?1 OR client_id = ?2) AND date < ?3",
            params![c_name, c_id, from_date.trim()],
            |row| Ok((row.get(0)?, row.get(1)?)),
        ).unwrap_or((0.0, 0.0))
    } else {
        (0.0, 0.0)
    };

    let op_diff = op_debit - op_credit;
    let op_dr = if op_diff > 0.0 { op_diff } else { 0.0 };
    let op_cr = if op_diff < 0.0 { op_diff.abs() } else { 0.0 };

    // Fetch transactions within the specified date range
    let mut sql = "SELECT id, client_id, client_name, date, txn_type, ref_no, particulars, debit, credit, balance_after
                   FROM ledger_entries
                   WHERE (client_name = ?1 OR client_id = ?2)".to_string();

    if !from_date.trim().is_empty() {
        sql.push_str(&format!(" AND date >= '{}'", from_date.trim()));
    }
    if !to_date.trim().is_empty() {
        sql.push_str(&format!(" AND date <= '{}'", to_date.trim()));
    }
    sql.push_str(" ORDER BY date ASC, id ASC");

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![c_name, c_id], |row| {
        Ok(LedgerEntry {
            id: row.get(0)?,
            client_id: row.get(1)?,
            client_name: row.get(2)?,
            date: row.get(3)?,
            txn_type: row.get(4)?,
            ref_no: row.get(5)?,
            particulars: row.get(6)?,
            debit: row.get(7)?,
            credit: row.get(8)?,
            balance_after: row.get(9)?,
        })
    })?;

    let mut entries = Vec::new();
    let mut total_billed = 0.0;
    let mut total_received = 0.0;

    for r in rows {
        if let Ok(entry) = r {
            total_billed += entry.debit;
            total_received += entry.credit;
            entries.push(entry);
        }
    }

    let total_balance = (op_dr - op_cr) + (total_billed - total_received);
    let cl_dr = if total_balance > 0.0 { total_balance } else { 0.0 };
    let cl_cr = if total_balance < 0.0 { total_balance.abs() } else { 0.0 };

    Ok(ClientStatement {
        client_id: c_id,
        client_name: c_name,
        from_date: from_date.to_string(),
        to_date: to_date.to_string(),
        opening_balance: op_diff,
        opening_balance_debit: op_dr,
        opening_balance_credit: op_cr,
        total_billed,
        total_received,
        total_debit: total_billed,
        total_credit: total_received,
        closing_balance: total_balance,
        closing_balance_debit: cl_dr,
        closing_balance_credit: cl_cr,
        entries,
    })
}
