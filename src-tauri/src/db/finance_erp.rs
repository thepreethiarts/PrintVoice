use rusqlite::{params, Connection, Result};
use serde::{Deserialize, Serialize};
use super::{open_db, sequences};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ExpenseRecord {
    pub id: Option<i64>,
    pub expense_no: Option<String>,
    pub date: String,
    pub category: String,
    pub vendor: String,
    pub payment_mode: String,
    pub amount: f64,
    pub gst_amount: f64,
    pub total_amount: f64,
    pub job_no: String,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AccountChartRecord {
    pub id: Option<i64>,
    pub code: String,
    pub name: String,
    pub account_type: String,
    pub balance: f64,
    pub is_system: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct JournalLineInput {
    pub account_id: i64,
    pub account_name: String,
    pub debit: f64,
    pub credit: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct JournalEntryRecord {
    pub id: Option<i64>,
    pub entry_no: Option<String>,
    pub date: String,
    pub ref_type: String,
    pub ref_no: String,
    pub narration: String,
    pub total_debit: f64,
    pub total_credit: f64,
    pub lines: Vec<JournalLineInput>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TrialBalanceRow {
    pub code: String,
    pub name: String,
    pub account_type: String,
    pub total_debit: f64,
    pub total_credit: f64,
    pub net_balance: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FinancialStatements {
    pub trial_balance: Vec<TrialBalanceRow>,
    pub total_income: f64,
    pub total_expense: f64,
    pub net_profit: f64,
    pub total_assets: f64,
    pub total_liabilities: f64,
    pub total_equity: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct JobCostSheetRecord {
    pub id: Option<i64>,
    pub job_no: String,
    pub order_no: String,
    pub client_name: String,
    pub estimated_cost: f64,
    pub garment_cost: f64,
    pub ink_cost: f64,
    pub screen_cost: f64,
    pub artwork_cost: f64,
    pub labour_cost: f64,
    pub machine_cost: f64,
    pub curing_packaging_cost: f64,
    pub overhead_cost: f64,
    pub total_actual_cost: f64,
    pub revenue: f64,
    pub gross_profit: f64,
    pub margin_pct: f64,
    pub accepted_qty: i64,
    pub cost_per_piece: f64,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BackupHistoryRecord {
    pub id: i64,
    pub backup_type: String,
    pub file_path: String,
    pub size_bytes: i64,
    pub status: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ErpDashboardSummary {
    pub open_enquiries: i64,
    pub pending_quotations: i64,
    pub active_orders: i64,
    pub active_job_cards: i64,
    pub today_printed_qty: i64,
    pub low_stock_count: i64,
    pub supplier_payables: f64,
    pub month_expenses: f64,
    pub total_screens: i64,
    pub active_machines: i64,
    pub qc_rejection_rate: f64,
}

fn find_account_id(conn: &Connection, code: &str) -> Option<(i64, String)> {
    conn.query_row(
        "SELECT id, name FROM accounts_chart WHERE code = ?1 LIMIT 1",
        params![code],
        |r| Ok((r.get(0)?, r.get(1)?)),
    ).ok()
}

fn post_journal_internal(
    conn: &Connection,
    date: &str,
    ref_type: &str,
    ref_no: &str,
    narration: &str,
    lines: Vec<(&str, f64, f64)>, // (account_code, debit, credit)
) {
    let mut resolved: Vec<(i64, String, f64, f64)> = Vec::new();
    let mut tot_dr = 0.0;
    let mut tot_cr = 0.0;
    for (code, dr, cr) in lines {
        if dr <= 0.0001 && cr <= 0.0001 {
            continue;
        }
        if let Some((aid, aname)) = find_account_id(conn, code) {
            tot_dr += dr;
            tot_cr += cr;
            resolved.push((aid, aname, crate::calc::round_2(dr), crate::calc::round_2(cr)));
        }
    }
    if resolved.is_empty() {
        return;
    }
    let entry_no = sequences::get_next_formatted_number_with_conn(conn, "JOURNAL")
        .unwrap_or_else(|_| format!("JRN-{}", ref_no));
    if conn.execute(
        "INSERT INTO journal_entries (entry_no, date, ref_type, ref_no, narration, total_debit, total_credit)
         VALUES (?1,?2,?3,?4,?5,?6,?7)",
        params![
            entry_no,
            date,
            ref_type,
            ref_no,
            narration,
            crate::calc::round_2(tot_dr),
            crate::calc::round_2(tot_cr)
        ],
    ).is_ok() {
        let eid = conn.last_insert_rowid();
        sequences::advance_sequence_if_used(conn, "JOURNAL", &entry_no);
        for (aid, aname, dr, cr) in resolved {
            let _ = conn.execute(
                "INSERT INTO journal_lines (entry_id, account_id, account_name, debit, credit)
                 VALUES (?1,?2,?3,?4,?5)",
                params![eid, aid, aname, dr, cr],
            );
            let _ = conn.execute(
                "UPDATE accounts_chart SET balance = balance + (?1 - ?2) WHERE id = ?3",
                params![dr, cr, aid],
            );
        }
    }
}

pub fn post_invoice_journal_with_conn(
    conn: &Connection,
    date: &str,
    invoice_no: &str,
    client_name: &str,
    taxable: f64,
    gst_amount: f64,
    grand_total: f64,
) {
    let lines = vec![
        ("1100", grand_total, 0.0), // Dr Accounts Receivable
        ("4001", 0.0, taxable),     // Cr Screen Printing Revenue
        ("2100", 0.0, gst_amount),  // Cr GST Output Payable
    ];
    post_journal_internal(
        conn,
        date,
        "Invoice",
        invoice_no,
        &format!("Sales Invoice {} - {}", invoice_no, client_name),
        lines,
    );
}

pub fn post_payment_journal_with_conn(
    conn: &Connection,
    date: &str,
    receipt_no: &str,
    client_name: &str,
    mode: &str,
    amount: f64,
) {
    let cash_or_bank = if mode.eq_ignore_ascii_case("cash") { "1001" } else { "1002" };
    let lines = vec![
        (cash_or_bank, amount, 0.0), // Dr Cash/Bank
        ("1100", 0.0, amount),       // Cr Accounts Receivable
    ];
    post_journal_internal(
        conn,
        date,
        "Receipt",
        receipt_no,
        &format!("Customer Payment {} - {} ({})", receipt_no, client_name, mode),
        lines,
    );
}

pub fn post_purchase_bill_journal_with_conn(
    conn: &Connection,
    date: &str,
    bill_no: &str,
    supplier_name: &str,
    taxable: f64,
    gst_amount: f64,
    grand_total: f64,
) {
    let lines = vec![
        ("1200", taxable, 0.0),     // Dr Inventory / Material
        ("1300", gst_amount, 0.0),  // Dr GST Input Credit
        ("2001", 0.0, grand_total), // Cr Accounts Payable
    ];
    post_journal_internal(
        conn,
        date,
        "Purchase Bill",
        bill_no,
        &format!("Purchase Bill {} - {}", bill_no, supplier_name),
        lines,
    );
}

pub fn post_supplier_payment_journal_with_conn(
    conn: &Connection,
    date: &str,
    pay_no: &str,
    supplier_name: &str,
    mode: &str,
    amount: f64,
) {
    let cash_or_bank = if mode.eq_ignore_ascii_case("cash") { "1001" } else { "1002" };
    let lines = vec![
        ("2001", amount, 0.0),       // Dr Accounts Payable
        (cash_or_bank, 0.0, amount), // Cr Cash/Bank
    ];
    post_journal_internal(
        conn,
        date,
        "Supplier Payment",
        pay_no,
        &format!("Supplier Payment {} - {}", pay_no, supplier_name),
        lines,
    );
}

pub fn list_expenses(search: &str) -> Result<Vec<ExpenseRecord>> {
    let conn = open_db()?;
    let pat = format!("%{}%", search.trim());
    let mut sql = "SELECT id, expense_no, date, category, COALESCE(vendor,''), COALESCE(payment_mode,'Cash'),
                          COALESCE(amount,0), COALESCE(gst_amount,0), COALESCE(total_amount,0),
                          COALESCE(job_no,''), COALESCE(notes,'')
                   FROM expenses WHERE 1=1".to_string();
    if !search.trim().is_empty() {
        sql.push_str(" AND (expense_no LIKE ?1 OR category LIKE ?1 OR vendor LIKE ?1 OR job_no LIKE ?1)");
    }
    sql.push_str(" ORDER BY date DESC, id DESC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = if !search.trim().is_empty() {
        stmt.query_map(params![pat], map_expense)?
    } else {
        stmt.query_map([], map_expense)?
    };
    Ok(rows.flatten().collect())
}

fn map_expense(r: &rusqlite::Row) -> Result<ExpenseRecord> {
    Ok(ExpenseRecord {
        id: Some(r.get(0)?),
        expense_no: Some(r.get(1)?),
        date: r.get(2)?,
        category: r.get(3)?,
        vendor: r.get(4)?,
        payment_mode: r.get(5)?,
        amount: r.get(6)?,
        gst_amount: r.get(7)?,
        total_amount: r.get(8)?,
        job_no: r.get(9)?,
        notes: r.get(10)?,
    })
}

pub fn save_expense(input: ExpenseRecord) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let exp_no = match input.expense_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&tx, "EXPENSE")?,
    };
    let total = if input.total_amount > 0.0 {
        input.total_amount
    } else {
        crate::calc::round_2(input.amount + input.gst_amount)
    };
    tx.execute(
        "INSERT INTO expenses (expense_no, date, category, vendor, payment_mode, amount, gst_amount, total_amount, job_no, notes)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
        params![
            exp_no, input.date, input.category, input.vendor, input.payment_mode,
            input.amount, input.gst_amount, total, input.job_no, input.notes
        ],
    )?;
    let id = tx.last_insert_rowid();
    sequences::advance_sequence_if_used(&tx, "EXPENSE", &exp_no);

    let exp_acc = match input.category.to_lowercase().as_str() {
        "labour" => "5002",
        "consumables" => "5001",
        "electricity" | "rent" | "maintenance" => "5100",
        _ => "5200",
    };
    let pay_acc = if input.payment_mode.eq_ignore_ascii_case("cash") { "1001" } else { "1002" };
    post_journal_internal(
        &tx,
        &input.date,
        "Expense",
        &exp_no,
        &format!("Expense {} - {} ({})", exp_no, input.category, input.vendor),
        vec![(exp_acc, input.amount, 0.0), ("1300", input.gst_amount, 0.0), (pay_acc, 0.0, total)],
    );

    tx.commit()?;
    Ok(id)
}

pub fn delete_expense(id: i64) -> Result<()> {
    let conn = open_db()?;
    conn.execute("DELETE FROM expenses WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn list_accounts_chart() -> Result<Vec<AccountChartRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare("SELECT id, code, name, account_type, balance, is_system FROM accounts_chart ORDER BY code ASC")?;
    let rows = stmt.query_map([], |r| {
        Ok(AccountChartRecord {
            id: Some(r.get(0)?),
            code: r.get(1)?,
            name: r.get(2)?,
            account_type: r.get(3)?,
            balance: r.get(4)?,
            is_system: r.get(5)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn list_journal_entries() -> Result<Vec<JournalEntryRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, entry_no, date, ref_type, COALESCE(ref_no,''), COALESCE(narration,''), total_debit, total_credit
         FROM journal_entries ORDER BY date DESC, id DESC LIMIT 200",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(JournalEntryRecord {
            id: Some(r.get(0)?),
            entry_no: Some(r.get(1)?),
            date: r.get(2)?,
            ref_type: r.get(3)?,
            ref_no: r.get(4)?,
            narration: r.get(5)?,
            total_debit: r.get(6)?,
            total_credit: r.get(7)?,
            lines: Vec::new(),
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn get_financial_statements() -> Result<FinancialStatements> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT a.code, a.name, a.account_type,
                COALESCE(SUM(jl.debit), 0.0) as dr,
                COALESCE(SUM(jl.credit), 0.0) as cr
         FROM accounts_chart a
         LEFT JOIN journal_lines jl ON jl.account_id = a.id
         GROUP BY a.id
         ORDER BY a.code ASC",
    )?;
    let mut trial = Vec::new();
    let mut total_income = 0.0;
    let mut total_expense = 0.0;
    let mut total_assets = 0.0;
    let mut total_liabilities = 0.0;
    let mut total_equity = 0.0;

    let rows = stmt.query_map([], |r| {
        let code: String = r.get(0)?;
        let name: String = r.get(1)?;
        let acc_type: String = r.get(2)?;
        let dr: f64 = r.get(3)?;
        let cr: f64 = r.get(4)?;
        Ok((code, name, acc_type, dr, cr))
    })?;

    for row in rows.flatten() {
        let (code, name, acc_type, dr, cr) = row;
        let net = crate::calc::round_2(dr - cr);
        match acc_type.as_str() {
            "Income" => total_income += cr - dr,
            "Expense" => total_expense += dr - cr,
            "Asset" => total_assets += dr - cr,
            "Liability" => total_liabilities += cr - dr,
            "Equity" => total_equity += cr - dr,
            _ => {}
        }
        trial.push(TrialBalanceRow {
            code,
            name,
            account_type: acc_type,
            total_debit: crate::calc::round_2(dr),
            total_credit: crate::calc::round_2(cr),
            net_balance: net,
        });
    }

    let net_profit = crate::calc::round_2(total_income - total_expense);
    Ok(FinancialStatements {
        trial_balance: trial,
        total_income: crate::calc::round_2(total_income),
        total_expense: crate::calc::round_2(total_expense),
        net_profit,
        total_assets: crate::calc::round_2(total_assets),
        total_liabilities: crate::calc::round_2(total_liabilities),
        total_equity: crate::calc::round_2(total_equity + net_profit),
    })
}

pub fn list_job_cost_sheets() -> Result<Vec<JobCostSheetRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, job_no, COALESCE(order_no,''), COALESCE(client_name,''),
                COALESCE(estimated_cost,0), COALESCE(garment_cost,0), COALESCE(ink_cost,0),
                COALESCE(screen_cost,0), COALESCE(artwork_cost,0), COALESCE(labour_cost,0),
                COALESCE(machine_cost,0), COALESCE(curing_packaging_cost,0), COALESCE(overhead_cost,0),
                COALESCE(total_actual_cost,0), COALESCE(revenue,0), COALESCE(gross_profit,0),
                COALESCE(margin_pct,0), COALESCE(accepted_qty,0), COALESCE(cost_per_piece,0), COALESCE(notes,'')
         FROM job_cost_sheets ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(JobCostSheetRecord {
            id: Some(r.get(0)?),
            job_no: r.get(1)?,
            order_no: r.get(2)?,
            client_name: r.get(3)?,
            estimated_cost: r.get(4)?,
            garment_cost: r.get(5)?,
            ink_cost: r.get(6)?,
            screen_cost: r.get(7)?,
            artwork_cost: r.get(8)?,
            labour_cost: r.get(9)?,
            machine_cost: r.get(10)?,
            curing_packaging_cost: r.get(11)?,
            overhead_cost: r.get(12)?,
            total_actual_cost: r.get(13)?,
            revenue: r.get(14)?,
            gross_profit: r.get(15)?,
            margin_pct: r.get(16)?,
            accepted_qty: r.get(17)?,
            cost_per_piece: r.get(18)?,
            notes: r.get(19)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_job_cost_sheet(input: JobCostSheetRecord) -> Result<i64> {
    let conn = open_db()?;
    let total_actual = crate::calc::round_2(
        input.garment_cost + input.ink_cost + input.screen_cost + input.artwork_cost
            + input.labour_cost + input.machine_cost + input.curing_packaging_cost + input.overhead_cost,
    );
    let gross_profit = crate::calc::round_2(input.revenue - total_actual);
    let margin_pct = if input.revenue > 0.0 {
        crate::calc::round_2((gross_profit / input.revenue) * 100.0)
    } else {
        0.0
    };
    let cost_per_piece = if input.accepted_qty > 0 {
        crate::calc::round_2(total_actual / (input.accepted_qty as f64))
    } else {
        0.0
    };

    conn.execute(
        "INSERT INTO job_cost_sheets (job_no, order_no, client_name, estimated_cost, garment_cost, ink_cost,
         screen_cost, artwork_cost, labour_cost, machine_cost, curing_packaging_cost, overhead_cost,
         total_actual_cost, revenue, gross_profit, margin_pct, accepted_qty, cost_per_piece, notes, updated_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,CURRENT_TIMESTAMP)
         ON CONFLICT(job_no) DO UPDATE SET
           order_no = excluded.order_no,
           client_name = excluded.client_name,
           estimated_cost = excluded.estimated_cost,
           garment_cost = excluded.garment_cost,
           ink_cost = excluded.ink_cost,
           screen_cost = excluded.screen_cost,
           artwork_cost = excluded.artwork_cost,
           labour_cost = excluded.labour_cost,
           machine_cost = excluded.machine_cost,
           curing_packaging_cost = excluded.curing_packaging_cost,
           overhead_cost = excluded.overhead_cost,
           total_actual_cost = excluded.total_actual_cost,
           revenue = excluded.revenue,
           gross_profit = excluded.gross_profit,
           margin_pct = excluded.margin_pct,
           accepted_qty = excluded.accepted_qty,
           cost_per_piece = excluded.cost_per_piece,
           notes = excluded.notes,
           updated_at = CURRENT_TIMESTAMP",
        params![
            input.job_no, input.order_no, input.client_name, input.estimated_cost, input.garment_cost,
            input.ink_cost, input.screen_cost, input.artwork_cost, input.labour_cost, input.machine_cost,
            input.curing_packaging_cost, input.overhead_cost, total_actual, input.revenue, gross_profit,
            margin_pct, input.accepted_qty, cost_per_piece, input.notes
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn list_backup_history() -> Result<Vec<BackupHistoryRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, backup_type, file_path, size_bytes, status, created_at FROM backup_history ORDER BY id DESC LIMIT 50",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(BackupHistoryRecord {
            id: r.get(0)?,
            backup_type: r.get(1)?,
            file_path: r.get(2)?,
            size_bytes: r.get(3)?,
            status: r.get(4)?,
            created_at: r.get(5)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn record_backup_history(backup_type: &str, file_path: &str, size_bytes: i64, status: &str) {
    if let Ok(conn) = open_db() {
        let _ = conn.execute(
            "INSERT INTO backup_history (backup_type, file_path, size_bytes, status) VALUES (?1,?2,?3,?4)",
            params![backup_type, file_path, size_bytes, status],
        );
    }
}

pub fn get_erp_dashboard_summary() -> Result<ErpDashboardSummary> {
    let conn = open_db()?;
    let open_enquiries: i64 = conn.query_row("SELECT COUNT(*) FROM enquiries WHERE status NOT IN ('Converted','Lost')", [], |r| r.get(0)).unwrap_or(0);
    let pending_quotations: i64 = conn.query_row("SELECT COUNT(*) FROM erp_quotations WHERE status IN ('Draft','Sent')", [], |r| r.get(0)).unwrap_or(0);
    let active_orders: i64 = conn.query_row("SELECT COUNT(*) FROM sales_orders WHERE status NOT IN ('Completed','Cancelled','Dispatched')", [], |r| r.get(0)).unwrap_or(0);
    let active_job_cards: i64 = conn.query_row("SELECT COUNT(*) FROM job_cards WHERE stage != 'Completed'", [], |r| r.get(0)).unwrap_or(0);
    let today_printed_qty: i64 = conn.query_row("SELECT COALESCE(SUM(printed_qty),0) FROM production_sessions WHERE session_date = date('now','localtime')", [], |r| r.get(0)).unwrap_or(0);
    let low_stock_count: i64 = conn.query_row("SELECT COUNT(*) FROM inventory_items WHERE is_active = 1 AND reorder_level > 0 AND current_stock <= reorder_level", [], |r| r.get(0)).unwrap_or(0);
    let supplier_payables: f64 = conn.query_row("SELECT COALESCE(SUM(current_balance),0) FROM suppliers", [], |r| r.get(0)).unwrap_or(0.0);
    let month_expenses: f64 = conn.query_row("SELECT COALESCE(SUM(total_amount),0) FROM expenses WHERE strftime('%Y-%m', date) = strftime('%Y-%m', 'now', 'localtime')", [], |r| r.get(0)).unwrap_or(0.0);
    let total_screens: i64 = conn.query_row("SELECT COUNT(*) FROM screens_register WHERE status != 'Discarded'", [], |r| r.get(0)).unwrap_or(0);
    let active_machines: i64 = conn.query_row("SELECT COUNT(*) FROM machines_register WHERE status = 'Active'", [], |r| r.get(0)).unwrap_or(0);
    let (insp, rej): (i64, i64) = conn.query_row(
        "SELECT COALESCE(SUM(inspected_qty),0), COALESCE(SUM(rejected_qty + failed_qty),0) FROM qc_inspections",
        [],
        |r| Ok((r.get(0)?, r.get(1)?)),
    ).unwrap_or((0, 0));
    let qc_rejection_rate = if insp > 0 {
        crate::calc::round_2((rej as f64 / insp as f64) * 100.0)
    } else {
        0.0
    };

    Ok(ErpDashboardSummary {
        open_enquiries,
        pending_quotations,
        active_orders,
        active_job_cards,
        today_printed_qty,
        low_stock_count,
        supplier_payables: crate::calc::round_2(supplier_payables),
        month_expenses: crate::calc::round_2(month_expenses),
        total_screens,
        active_machines,
        qc_rejection_rate,
    })
}
