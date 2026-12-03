use rusqlite::Result;
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Serialize, Deserialize)]
pub struct AgingBucket {
    pub client_id: i64,
    pub client_name: String,
    pub phone: Option<String>,
    pub total_balance: f64,
    pub days_0_30: f64,
    pub days_31_60: f64,
    pub days_61_90: f64,
    pub days_90_plus: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MonthlySalesRow {
    pub month: String,
    pub total_invoices: i64,
    pub taxable_sales: f64,
    pub tax_collected: f64,
    pub total_sales: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExecutiveKpis {
    pub month_name: String,
    pub month_sales: f64,
    pub month_collections: f64,
    pub month_invoices_count: i64,
    pub total_outstanding: f64,
    pub unbilled_dc_count: i64,
    pub unbilled_dc_val: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TopClientRow {
    pub client_name: String,
    pub total_billed: f64,
    pub invoice_count: i64,
    pub current_balance: f64,
}

pub fn get_aging_report() -> Result<Vec<AgingBucket>> {
    let conn = open_db()?;
    let client_sql = "SELECT id, client_name, phone, current_balance FROM clients WHERE current_balance > 0 ORDER BY current_balance DESC";
    let mut stmt = conn.prepare(client_sql)?;

    let clients = stmt.query_map([], |row| {
        Ok((
            row.get::<_, i64>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, Option<String>>(2)?,
            row.get::<_, f64>(3)?,
        ))
    })?;

    let mut inv_stmt = conn.prepare(
        "SELECT date, grand_total, CAST(julianday('now') - julianday(date) AS INTEGER) 
         FROM invoices 
         WHERE client_id = ?1 AND status != 'CANCELLED' 
         ORDER BY date DESC, id DESC"
    )?;

    let mut results = Vec::new();

    for c in clients {
        if let Ok((cid, name, phone, bal)) = c {
            let mut d30 = 0.0;
            let mut d60 = 0.0;
            let mut d90 = 0.0;
            let mut d90p = 0.0;
            let mut rem = bal;

            let inv_rows = inv_stmt.query_map([cid], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, f64>(1)?,
                    r.get::<_, Option<i64>>(2)?.unwrap_or(0),
                ))
            })?;

            for inv in inv_rows {
                if rem <= 0.0 {
                    break;
                }
                if let Ok((_date, total, days)) = inv {
                    let allocated = rem.min(total);
                    if days <= 30 {
                        d30 += allocated;
                    } else if days <= 60 {
                        d60 += allocated;
                    } else if days <= 90 {
                        d90 += allocated;
                    } else {
                        d90p += allocated;
                    }
                    rem -= allocated;
                }
            }

            if rem > 0.0 {
                d90p += rem;
            }

            results.push(AgingBucket {
                client_id: cid,
                client_name: name,
                phone,
                total_balance: (bal * 100.0).round() / 100.0,
                days_0_30: (d30 * 100.0).round() / 100.0,
                days_31_60: (d60 * 100.0).round() / 100.0,
                days_61_90: (d90 * 100.0).round() / 100.0,
                days_90_plus: (d90p * 100.0).round() / 100.0,
            });
        }
    }

    Ok(results)
}

pub fn get_monthly_sales_report() -> Result<Vec<MonthlySalesRow>> {
    let conn = open_db()?;
    let sql = "SELECT SUBSTR(date, 1, 7) as month_yr, COUNT(*), 
                      COALESCE(SUM(taxable_amount), 0.0), 
                      COALESCE(SUM(cgst_amount + sgst_amount + igst_amount), 0.0), 
                      COALESCE(SUM(grand_total), 0.0) 
               FROM invoices 
               WHERE status != 'CANCELLED' 
               GROUP BY month_yr 
               ORDER BY month_yr DESC LIMIT 12";
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([], |row| {
        Ok(MonthlySalesRow {
            month: row.get(0)?,
            total_invoices: row.get(1)?,
            taxable_sales: (row.get::<_, f64>(2)? * 100.0).round() / 100.0,
            tax_collected: (row.get::<_, f64>(3)? * 100.0).round() / 100.0,
            total_sales: (row.get::<_, f64>(4)? * 100.0).round() / 100.0,
        })
    })?;

    let mut results = Vec::new();
    for r in rows {
        if let Ok(m) = r {
            results.push(m);
        }
    }
    Ok(results)
}

pub fn get_executive_kpis() -> Result<ExecutiveKpis> {
    let conn = open_db()?;
    let current_month: String = conn.query_row("SELECT strftime('%Y-%m', 'now')", [], |r| r.get(0)).unwrap_or_else(|_| "2026-11".into());

    let (month_sales, month_invoices): (f64, i64) = conn.query_row(
        "SELECT COALESCE(SUM(grand_total), 0.0), COUNT(*) 
         FROM invoices 
         WHERE date LIKE ?1 AND status != 'CANCELLED'",
        [format!("{}%", current_month)],
        |r| Ok((r.get(0)?, r.get(1)?)),
    ).unwrap_or((0.0, 0));

    let month_collections: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE date LIKE ?1",
        [format!("{}%", current_month)],
        |r| r.get(0),
    ).unwrap_or(0.0);

    let total_outstanding: f64 = conn.query_row(
        "SELECT COALESCE(SUM(current_balance), 0.0) FROM clients",
        [],
        |r| r.get(0),
    ).unwrap_or(0.0);

    let (unbilled_count, unbilled_val): (i64, f64) = conn.query_row(
        "SELECT COUNT(*), COALESCE(SUM(grand_total), 0.0) FROM delivery_challans WHERE status != 'Converted' AND status != 'CANCELLED'",
        [],
        |r| Ok((r.get(0)?, r.get(1)?)),
    ).unwrap_or((0, 0.0));

    Ok(ExecutiveKpis {
        month_name: current_month,
        month_sales,
        month_collections,
        month_invoices_count: month_invoices,
        total_outstanding,
        unbilled_dc_count: unbilled_count,
        unbilled_dc_val: unbilled_val,
    })
}

pub fn get_top_clients(limit: usize) -> Result<Vec<TopClientRow>> {
    let conn = open_db()?;
    let sql = "SELECT c.client_name, COALESCE(SUM(i.grand_total), 0.0) as billed, COUNT(i.id) as inv_cnt, c.current_balance
               FROM clients c
               LEFT JOIN invoices i ON i.client_id = c.id AND i.status != 'CANCELLED'
               GROUP BY c.id
               ORDER BY billed DESC LIMIT ?1";
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([limit as i64], |row| {
        Ok(TopClientRow {
            client_name: row.get(0)?,
            total_billed: (row.get::<_, f64>(1)? * 100.0).round() / 100.0,
            invoice_count: row.get(2)?,
            current_balance: (row.get::<_, f64>(3)? * 100.0).round() / 100.0,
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


#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardTransactionItem {
    pub tx_type: String,
    pub ref_no: String,
    pub date: String,
    pub client_name: String,
    pub amount: f64,
    pub status: String,
    pub progress_pct: i32,
    pub client_balance: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpcomingDueItem {
    pub client_id: i64,
    pub client_name: String,
    pub current_balance: f64,
    pub last_payment_date: Option<String>,
    pub days_overdue: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentTypeSlice {
    pub name: String,
    pub amount: f64,
    pub percentage: f64,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardAnalytics {
    pub welcome_user: String,
    pub client_outstanding: f64,
    pub unbilled_amount: f64,
    pub total_outstanding: f64,
    pub unbilled_pct: f64,
    pub outstanding_pct: f64,
    pub outstand_30d_pct_change: f64,
    pub del_pending_count: i64,
    pub del_pending_val: f64,
    pub inv_pending_count: i64,
    pub inv_pending_val: f64,
    pub gst_total_amount: f64,
    pub gst_quarter: String,
    pub gst_days_left: i64,
    pub gst_total_days: i64,
    pub gst_invoices_to_file: i64,
    pub billing_amount: f64,
    pub billing_pct_change: f64,
    pub billing_sparkline: Vec<f64>,
    pub billing_dates: Vec<String>,
    pub expenses_amount: f64,
    pub expenses_pct_change: f64,
    pub expenses_sparkline: Vec<f64>,
    pub expenses_dates: Vec<String>,
    pub month_labels: Vec<String>,
    pub month_sales: Vec<f64>,
    pub month_income: Vec<f64>,
    pub upcoming_dues: Vec<UpcomingDueItem>,
    pub sales_target: f64,
    pub sales_achieved: f64,
    pub sales_achieved_pct: f64,
    pub payment_types: Vec<PaymentTypeSlice>,
    pub recent_transactions: Vec<DashboardTransactionItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatCardItem {
    pub label: String,
    pub value: String,
    pub subtitle: Option<String>,
    pub series: Option<Vec<f64>>,
    pub series_labels: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GlanceDayData {
    pub day: i32,
    pub amount: f64,
    pub has_activity: bool,
    pub intensity: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GlanceMonthData {
    pub month_name: String,
    pub year: i32,
    pub total_billed: f64,
    pub days: Vec<GlanceDayData>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportTopClientItem {
    pub rank: usize,
    pub client_name: String,
    pub amount: f64,
    pub percentage: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportFormatUsageItem {
    pub format_name: String,
    pub count: i64,
    pub total_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportPaymentBreakdownItem {
    pub mode: String,
    pub amount: f64,
    pub percentage: f64,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonthlyExecutiveReport {
    pub month_name: String,
    pub year: i32,
    pub month: i32,
    pub available_months: Vec<String>,
    pub total_outstanding: f64,
    pub total_outstanding_pct: f64,
    pub pending_deliveries: f64,
    pub pending_deliveries_pct: f64,
    pub gross_profit: f64,
    pub gross_profit_pct: f64,
    pub gross_profit_pct_change: f64,
    pub total_expenses: f64,
    pub total_expenses_pct: f64,
    pub total_expenses_pct_change: f64,
    pub total_gst: f64,
    pub total_gst_pct: f64,
    pub total_gst_pct_change: f64,
    pub vs_label: String,
    pub daily_work_days: Vec<i32>,
    pub daily_work_amounts: Vec<f64>,
    pub sales_curr: f64,
    pub sales_prev: f64,
    pub income_curr: f64,
    pub income_prev: f64,
    pub expenses_curr: f64,
    pub expenses_prev: f64,
    pub profit_curr: f64,
    pub profit_prev: f64,
    pub sales_stats: Vec<StatCardItem>,
    pub expenses_stats: Vec<StatCardItem>,
    pub profit_stats: Vec<StatCardItem>,
    pub glance_months: Vec<GlanceMonthData>,
    pub expense_glance_months: Vec<GlanceMonthData>,
    pub films_glance_months: Vec<GlanceMonthData>,
    pub inactive_days: Vec<String>,
    pub inactive_count: usize,
    pub inactive_loss: f64,
    pub inactive_msg: String,
    pub inactive_motivation: String,
    pub top_clients: Vec<ReportTopClientItem>,
    pub formats_usage: Vec<ReportFormatUsageItem>,
    pub payments_breakdown: Vec<ReportPaymentBreakdownItem>,
    pub trend_str: String,
}

pub fn get_dashboard_analytics(year_opt: Option<i32>, month_opt: Option<u32>) -> Result<DashboardAnalytics> {
    let conn = open_db()?;

    let sel_year = year_opt.unwrap_or(2026);
    let sel_month = month_opt.unwrap_or(11).clamp(1, 12);
    let cur_ym = format!("{:04}-{:02}", sel_year, sel_month);

    // Month abbreviation
    let month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let sel_month_abbr = month_names[(sel_month - 1) as usize];

    // Days in selected month
    let days_in_month = match sel_month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if (sel_year % 4 == 0 && sel_year % 100 != 0) || (sel_year % 400 == 0) {
                29
            } else {
                28
            }
        }
        _ => 30,
    };

    // 1. User welcome (respect active user from app_kv_store if signed in)
    let active_uname: Option<String> = conn.query_row(
        "SELECT value FROM app_kv_store WHERE key = 'app.active_user' LIMIT 1",
        [],
        |r| r.get(0),
    ).ok();
    let welcome_user: String = active_uname
        .and_then(|uname| conn.query_row(
            "SELECT COALESCE(realname, username) FROM login WHERE username = ?1 LIMIT 1",
            [&uname],
            |r| r.get(0),
        ).ok())
        .or_else(|| conn.query_row(
            "SELECT COALESCE(realname, username) FROM login ORDER BY rowid ASC LIMIT 1",
            [],
            |r| r.get(0),
        ).ok())
        .unwrap_or_else(|| "User".into());

    // 2. Outstanding & Deliveries
    let (del_pending_count, unbilled_amount): (i64, f64) = conn.query_row(
        "SELECT COUNT(*), COALESCE(SUM(grand_total), 0.0) 
         FROM delivery_challans 
         WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued')",
        [],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).unwrap_or((0, 0.0));

    let (inv_pending_count, inv_pending_val): (i64, f64) = conn.query_row(
        "SELECT COUNT(*), COALESCE(SUM(balance_amount), 0.0) 
         FROM invoices 
         WHERE status = 'Pending'",
        [],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).unwrap_or((0, 0.0));

    let client_outstanding: f64 = conn.query_row(
        "SELECT COALESCE(SUM(current_balance), 0.0) FROM clients WHERE current_balance > 0",
        [],
        |r| r.get(0)
    ).unwrap_or(0.0);

    let total_outstanding = client_outstanding;
    let combined = unbilled_amount + client_outstanding;
    let (unbilled_pct, outstanding_pct) = if combined > 0.0 {
        let u = (unbilled_amount / combined * 100.0).round();
        (u, 100.0 - u)
    } else {
        (0.0, 0.0)
    };

    let today_out: f64 = conn.query_row(
        "SELECT COALESCE(SUM(debit - credit), 0.0) FROM ledger_entries",
        [],
        |r| r.get(0)
    ).unwrap_or(client_outstanding);
    let past_out: f64 = conn.query_row(
        "SELECT COALESCE(SUM(debit - credit), 0.0) FROM ledger_entries WHERE date < date('now', 'localtime', '-30 days')",
        [],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let outstand_30d_pct_change: f64 = if past_out.abs() < 0.01 {
        if today_out > 0.0 { 100.0 } else { 0.0 }
    } else {
        (((today_out - past_out) / past_out.abs()) * 100.0 * 10.0).round() / 10.0
    };

    // 3. GST unfiled & dynamic filing countdown
    let mut gst_total_amount: f64 = conn.query_row(
        "SELECT COALESCE(SUM(cgst + sgst), 0.0) FROM gst_table WHERE status = 'Not Filed'",
        [],
        |r| r.get(0)
    ).unwrap_or(0.0);
    if gst_total_amount == 0.0 {
        gst_total_amount = conn.query_row(
            "SELECT COALESCE(SUM(cgst_amount + sgst_amount + igst_amount), 0.0) FROM invoices WHERE strftime('%Y-%m', date) = ?1",
            [&cur_ym],
            |r| r.get(0)
        ).unwrap_or(0.0);
    }

    let gst_quarter = format!("Quarter {}", match sel_month {
        4..=6 => 1,
        7..=9 => 2,
        10..=12 => 3,
        _ => 4,
    });

    let gst_invoices_to_file: i64 = {
        let nf: i64 = conn.query_row(
            "SELECT COUNT(*) FROM gst_table WHERE status = 'Not Filed'",
            [],
            |r| r.get(0)
        ).unwrap_or(0);
        if nf > 0 {
            nf
        } else {
            conn.query_row(
                "SELECT COUNT(*) FROM invoices WHERE strftime('%Y-%m', date) = ?1 AND UPPER(COALESCE(invoice_type, '')) = 'TAX'",
                [&cur_ym],
                |r| r.get(0)
            ).unwrap_or(0)
        }
    };

    let unfiled_meta: Option<(String, i64, String)> = conn.query_row(
        "SELECT LOWER(COALESCE(quarter_names, '')), CAST(strftime('%Y', date) AS INTEGER), date
         FROM gst_table WHERE status = 'Not Filed' ORDER BY date ASC LIMIT 1",
        [],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))
    ).ok();

    let (gst_days_left, gst_total_days) = if let Some((q_raw, inv_yr, start_dt)) = unfiled_meta {
        let (target_col, due_m, due_y) = if q_raw.contains("apr") {
            ("q1", 7, inv_yr)
        } else if q_raw.contains("jul") {
            ("q2", 10, inv_yr)
        } else if q_raw.contains("oct") {
            ("q3", 1, inv_yr + 1)
        } else {
            ("q4", 4, inv_yr)
        };
        let due_day: i64 = conn.query_row(
            &format!("SELECT COALESCE({}, 20) FROM settings LIMIT 1", target_col),
            [],
            |r| r.get(0)
        ).unwrap_or(20).clamp(1, 28);
        let due_iso = format!("{:04}-{:02}-{:02}", due_y, due_m, due_day);
        let left: i64 = conn.query_row(
            "SELECT CAST(ROUND(julianday(?1) - julianday('now', 'localtime')) AS INTEGER)",
            [&due_iso],
            |r| r.get(0)
        ).unwrap_or(0);
        let span: i64 = conn.query_row(
            "SELECT MAX(1, CAST(ROUND(julianday(?1) - julianday(?2)) AS INTEGER))",
            [&due_iso, &start_dt],
            |r| r.get(0)
        ).unwrap_or(50);
        (left, span)
    } else {
        (0, 50)
    };

    let (prev_year, prev_month) = if sel_month == 1 {
        (sel_year - 1, 12)
    } else {
        (sel_year, sel_month - 1)
    };
    let prev_ym = format!("{:04}-{:02}", prev_year, prev_month);

    // 4. Monthly Billing (Payments) vs previous month
    let billing_amount: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE strftime('%Y-%m', date) = ?1",
        [&cur_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let prev_billing: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE strftime('%Y-%m', date) = ?1",
        [&prev_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let billing_pct_change: f64 = if prev_billing <= 0.0 {
        if billing_amount > 0.0 { 100.0 } else { 0.0 }
    } else {
        (((billing_amount - prev_billing) / prev_billing) * 100.0 * 10.0).round() / 10.0
    };

    // Daily cumulative billing sparkline
    let mut billing_sparkline = Vec::new();
    let mut billing_dates = Vec::new();
    let mut cum_bill = 0.0;
    for day in 1..=days_in_month {
        let date_str = format!("{:04}-{:02}-{:02}", sel_year, sel_month, day);
        let day_amt: f64 = conn.query_row(
            "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE date = ?1",
            [&date_str],
            |r| r.get(0)
        ).unwrap_or(0.0);
        cum_bill += day_amt;
        billing_sparkline.push(cum_bill);
        billing_dates.push(format!("{} {:02}", sel_month_abbr, day));
    }

    // 5. Total Expenses vs previous month
    let expenses_amount: f64 = conn.query_row(
        "SELECT COALESCE(SUM(total_film_charges), 0.0) FROM invoices WHERE strftime('%Y-%m', date) = ?1",
        [&cur_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let prev_expenses: f64 = conn.query_row(
        "SELECT COALESCE(SUM(total_film_charges), 0.0) FROM invoices WHERE strftime('%Y-%m', date) = ?1",
        [&prev_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let expenses_pct_change: f64 = if prev_expenses <= 0.0 {
        if expenses_amount > 0.0 { 100.0 } else { 0.0 }
    } else {
        (((expenses_amount - prev_expenses) / prev_expenses) * 100.0 * 10.0).round() / 10.0
    };

    let mut expenses_sparkline = Vec::new();
    let mut expenses_dates = Vec::new();
    let mut cum_exp = 0.0;
    for day in 1..=days_in_month {
        let date_str = format!("{:04}-{:02}-{:02}", sel_year, sel_month, day);
        let day_exp: f64 = conn.query_row(
            "SELECT COALESCE(SUM(total_film_charges), 0.0) FROM invoices WHERE date = ?1",
            [&date_str],
            |r| r.get(0)
        ).unwrap_or(0.0);
        cum_exp += day_exp;
        expenses_sparkline.push(cum_exp);
        expenses_dates.push(format!("{} {:02}", sel_month_abbr, day));
    }

    // 6. 12-Month Rolling Bar Chart ending in selected month
    let mut month_keys = Vec::new();
    let mut month_labels = Vec::new();
    for i in (0..12).rev() {
        let mut y = sel_year;
        let mut m = sel_month as i32 - i;
        while m <= 0 {
            m += 12;
            y -= 1;
        }
        month_keys.push(format!("{:04}-{:02}", y, m));
        month_labels.push(month_names[(m - 1) as usize].to_string());
    }

    let mut month_sales = Vec::new();
    let mut month_income = Vec::new();
    for mk in &month_keys {
        let s: f64 = conn.query_row(
            "SELECT COALESCE(SUM(grand_total), 0.0) FROM invoices WHERE strftime('%Y-%m', date) = ?1",
            [mk],
            |r| r.get(0)
        ).unwrap_or(0.0);
        let i: f64 = conn.query_row(
            "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE strftime('%Y-%m', date) = ?1",
            [mk],
            |r| r.get(0)
        ).unwrap_or(0.0);
        month_sales.push(s);
        month_income.push(i);
    }

    // 7. Upcoming Dues: Every client with configured term days & remaining balance (>0), anchored to latest invoice or payment, within 6 months, up to 10 clients
    let mut stmt = conn.prepare(
        "SELECT id, client_name, current_balance, COALESCE(terms, ''),
                (SELECT MAX(date) FROM invoices WHERE invoices.client_id = clients.id),
                (SELECT MAX(date) FROM payments WHERE payments.client_id = clients.id)
         FROM clients
         WHERE COALESCE(current_balance, 0.0) > 0.01
           AND COALESCE(TRIM(terms), '') != ''"
    )?;
    let dues_rows = stmt.query_map([], |r| {
        Ok((
            r.get::<_, i64>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, f64>(2)?,
            r.get::<_, String>(3)?,
            r.get::<_, Option<String>>(4)?,
            r.get::<_, Option<String>>(5)?,
        ))
    })?;

    let mut upcoming_dues = Vec::new();
    for row in dues_rows.flatten() {
        let (cid, name, bal, terms_raw, last_inv, last_pay) = row;
        let digits: String = terms_raw.chars().filter(|c| c.is_ascii_digit()).collect();
        let term_days: i64 = digits.parse().unwrap_or(0);
        if term_days <= 0 {
            continue;
        }
        let anchor_date = match (last_inv.as_deref(), last_pay.as_deref()) {
            (Some(i_dt), Some(p_dt)) => if p_dt >= i_dt { p_dt.to_string() } else { i_dt.to_string() },
            (Some(i_dt), None) => i_dt.to_string(),
            (None, Some(p_dt)) => p_dt.to_string(),
            (None, None) => continue,
        };
        let inactive_days: i64 = conn.query_row(
            "SELECT CAST(ROUND(julianday('now', 'localtime') - julianday(?1)) AS INTEGER)",
            [&anchor_date],
            |r| r.get(0)
        ).unwrap_or(999);
        if inactive_days > 182 {
            continue;
        }
        let due_days_left: i64 = conn.query_row(
            "SELECT CAST(ROUND(julianday(date(?1, '+' || ?2 || ' days')) - julianday('now', 'localtime')) AS INTEGER)",
            rusqlite::params![&anchor_date, term_days],
            |r| r.get(0)
        ).unwrap_or(0);
        upcoming_dues.push(UpcomingDueItem {
            client_id: cid,
            client_name: name,
            current_balance: bal,
            last_payment_date: Some(anchor_date),
            days_overdue: due_days_left,
        });
    }
    upcoming_dues.sort_by(|a, b| a.days_overdue.cmp(&b.days_overdue));
    upcoming_dues.truncate(10);

    // 8. Sales Target & Trend: Last month achieved vs current month achieved (e.g. 1L vs 30k = 30%)

    let sales_achieved: f64 = conn.query_row(
        "SELECT COALESCE(SUM(grand_total), 0.0) FROM invoices WHERE strftime('%Y-%m', date) = ?1",
        [&cur_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);

    let last_month_sales: f64 = conn.query_row(
        "SELECT COALESCE(SUM(grand_total), 0.0) FROM invoices WHERE strftime('%Y-%m', date) = ?1",
        [&prev_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);

    let sales_target: f64 = last_month_sales;

    let sales_achieved_pct = if sales_target > 0.0 {
        ((sales_achieved / sales_target) * 100.0).round()
    } else {
        0.0
    };

    // 9. Payment Types
    let mut stmt_pmt = conn.prepare(
        "SELECT payment_mode, COALESCE(SUM(amount), 0.0) 
         FROM payments 
         WHERE strftime('%Y-%m', date) = ?1 
         GROUP BY payment_mode"
    )?;
    let pmt_rows = stmt_pmt.query_map([&cur_ym], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?))
    })?;

    let mut tot_pmt = 0.0;
    let mut pmt_map: std::collections::HashMap<String, f64> = std::collections::HashMap::new();
    for r in pmt_rows {
        if let Ok((m, a)) = r {
            tot_pmt += a;
            let key = if m.to_lowercase().contains("gpay") || m.to_lowercase().contains("upi") {
                "UPI".to_string()
            } else if m.to_lowercase().contains("neft") || m.to_lowercase().contains("bank") {
                "Bank Transfer".to_string()
            } else if m.to_lowercase().contains("cash") {
                "Cash".to_string()
            } else {
                m
            };
            *pmt_map.entry(key).or_insert(0.0) += a;
        }
    }

    let pmt_categories = [
        ("Bank Transfer", "#2E7D32"),
        ("UPI", "#81C784"),
        ("Cash", "#F59E0B"),
        ("Card", "#3B82F6"),
        ("Cheque", "#8B5CF6"),
        ("Others", "#64748B"),
    ];

    let mut payment_types = Vec::new();
    for (cat, col) in pmt_categories {
        let val = *pmt_map.get(cat).unwrap_or(&0.0);
        let pct = if tot_pmt > 0.0 { ((val / tot_pmt) * 100.0).round() } else { 0.0 };
        payment_types.push(PaymentTypeSlice {
            name: cat.into(),
            amount: val,
            percentage: pct,
            color: col.into(),
        });
    }

    // 10. Recent Transactions
    let mut stmt_rec = conn.prepare(
        "SELECT type, ref, date, client_name, amount, status,
                COALESCE((SELECT current_balance FROM clients c WHERE c.client_name = t.client_name LIMIT 1), 0.0) AS client_balance
         FROM (
            SELECT payment_mode AS type, receipt_no AS ref, date, client_name, amount, 'Received' AS status
            FROM payments
            UNION ALL
            SELECT 'DC' AS type, dc_no AS ref, date, client_name, grand_total AS amount, status
            FROM delivery_challans
            UNION ALL
            SELECT 'INV' AS type, invoice_no AS ref, date, client_name, grand_total AS amount, status
            FROM invoices
         ) t
         ORDER BY date DESC, ref DESC
         LIMIT 10"
    )?;

    let rec_rows = stmt_rec.query_map([], |r| {
        let tx_type: String = r.get(0)?;
        let amount: f64 = r.get(4)?;
        let client_balance: f64 = r.get(6)?;
        let tot = (amount + client_balance.max(0.0)).max(0.01);
        let pct = if client_balance <= 0.01 {
            100
        } else {
            ((amount / tot) * 100.0).round().clamp(5.0, 100.0) as i32
        };
        Ok(DashboardTransactionItem {
            tx_type,
            ref_no: r.get(1)?,
            date: r.get(2)?,
            client_name: r.get(3)?,
            amount,
            status: r.get(5)?,
            progress_pct: pct,
            client_balance,
        })
    })?;

    let mut recent_transactions = Vec::new();
    for r in rec_rows {
        if let Ok(t) = r {
            recent_transactions.push(t);
        }
    }

    Ok(DashboardAnalytics {
        welcome_user,
        client_outstanding,
        unbilled_amount,
        total_outstanding,
        unbilled_pct,
        outstanding_pct,
        outstand_30d_pct_change,
        del_pending_count,
        del_pending_val: unbilled_amount,
        inv_pending_count,
        inv_pending_val,
        gst_total_amount,
        gst_quarter,
        gst_days_left,
        gst_total_days,
        gst_invoices_to_file,
        billing_amount,
        billing_pct_change,
        billing_sparkline,
        billing_dates,
        expenses_amount,
        expenses_pct_change,
        expenses_sparkline,
        expenses_dates,
        month_labels,
        month_sales,
        month_income,
        upcoming_dues,
        sales_target,
        sales_achieved,
        sales_achieved_pct,
        payment_types,
        recent_transactions,
    })
}

pub fn list_available_report_months() -> Result<Vec<String>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT DISTINCT SUBSTR(date, 1, 7) as ym FROM delivery_challans
         UNION
         SELECT DISTINCT SUBSTR(date, 1, 7) as ym FROM invoices
         ORDER BY ym DESC"
    )?;
    let rows = stmt.query_map([], |r| r.get(0))?;
    let mut list = Vec::new();
    for r in rows {
        if let Ok(m) = r {
            list.push(m);
        }
    }
    if list.is_empty() {
        list.push("2026-11".to_string());
    }
    Ok(list)
}

fn chrono_or_simple_date_diff(earliest_date_str: &str, now_y: i32, now_m: i32, now_d: i32) -> (f64, f64) {
    let parts: Vec<&str> = earliest_date_str.split('-').collect();
    if parts.len() >= 3 {
        if let (Ok(y), Ok(m), Ok(d)) = (parts[0].parse::<i32>(), parts[1].parse::<i32>(), parts[2].parse::<i32>()) {
            let total_months = (now_y - y) * 12 + (now_m - m) + 1;
            let total_days = (now_y - y) * 365 + (now_m - m) * 30 + (now_d - d) + 1;
            return (total_days.max(1) as f64, total_months.max(1) as f64);
        }
    }
    (1.0, 1.0)
}

pub fn get_monthly_executive_report(year: i32, month: i32) -> Result<MonthlyExecutiveReport> {
    let conn = open_db()?;
    let curr_ym = format!("{:04}-{:02}", year, month);

    let month_names = [
        "", "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];
    let month_name = month_names.get(month as usize).unwrap_or(&"November").to_string();

    let (now_year, now_month, now_day): (i32, i32, i32) = conn.query_row(
        "SELECT CAST(strftime('%Y', 'now') AS INTEGER), CAST(strftime('%m', 'now') AS INTEGER), CAST(strftime('%d', 'now') AS INTEGER)",
        [],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))
    ).unwrap_or((2026, 11, 24));

    let is_current_month = year == now_year && month == now_month;

    let get_days_in_month = |y: i32, m: i32| -> i32 {
        match m {
            2 => if (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0) { 29 } else { 28 },
            4 | 6 | 9 | 11 => 30,
            _ => 31,
        }
    };

    let days_in_month = get_days_in_month(year, month);

    let (curr_date_str, prev_date_str, prev_ym, vs_label) = if is_current_month {
        let curr_d = format!("{:04}-{:02}-{:02}", year, month, now_day);
        let (p_y, p_m) = if month == 1 { (year - 1, 12) } else { (year, month - 1) };
        let p_days = get_days_in_month(p_y, p_m);
        let p_day = now_day.min(p_days);
        let prev_d = format!("{:04}-{:02}-{:02}", p_y, p_m, p_day);
        let p_ym = format!("{:04}-{:02}", p_y, p_m);
        let m_names = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        let vs = format!("vs {} {}", m_names[p_m as usize], p_y);
        (curr_d, prev_d, p_ym, vs)
    } else {
        let curr_d = format!("{:04}-{:02}-{:02}", year, month, days_in_month);
        let (p_y, p_m) = if month == 1 { (year - 1, 12) } else { (year, month - 1) };
        let p_days = get_days_in_month(p_y, p_m);
        let prev_d = format!("{:04}-{:02}-{:02}", p_y, p_m, p_days);
        let p_ym = format!("{:04}-{:02}", p_y, p_m);
        let m_names = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        let vs = format!("vs {} {}", m_names[p_m as usize], p_y);
        (curr_d, prev_d, p_ym, vs)
    };

    let calc_pct = |curr: f64, prev: f64| -> f64 {
        if prev != 0.0 {
            ((curr / prev) * 100.0 * 10.0).round() / 10.0
        } else if curr > 0.0 {
            100.0
        } else {
            0.0
        }
    };

    let available_months = list_available_report_months().unwrap_or_else(|_| vec!["2026-11".into()]);

    // 1. Top 5 KPIs (Exact V2.5 Logic)
    // 1.1 Total Outstanding (from statements)
    let (tot_b, tot_r): (f64, f64) = conn.query_row(
        "SELECT COALESCE(SUM(billed), 0.0), COALESCE(SUM(received), 0.0) FROM statements",
        [],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).unwrap_or((0.0, 0.0));
    let total_outstanding = tot_b - tot_r;

    let (out_c_b, out_c_r): (f64, f64) = conn.query_row(
        "SELECT COALESCE(SUM(billed), 0.0), COALESCE(SUM(received), 0.0) FROM statements WHERE date <= ?1",
        [&curr_date_str],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).unwrap_or((0.0, 0.0));
    let (out_p_b, out_p_r): (f64, f64) = conn.query_row(
        "SELECT COALESCE(SUM(billed), 0.0), COALESCE(SUM(received), 0.0) FROM statements WHERE date <= ?1",
        [&prev_date_str],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).unwrap_or((0.0, 0.0));
    let total_outstanding_pct = calc_pct(out_c_b - out_c_r, out_p_b - out_p_r);

    // 1.2 Pending Deliveries Value (from delivery_view)
    let pending_deliveries: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued')",
        [],
        |r| r.get(0)
    ).unwrap_or(0.0);

    let pen_c: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND date <= ?1",
        [&curr_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let pen_p: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND date <= ?1",
        [&prev_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let pending_deliveries_pct = calc_pct(pen_c, pen_p);

    // 1.3 Gross Profit (Payments for selected month)
    let gross_profit: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE strftime('%Y-%m', date) = ?1",
        [&curr_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);

    let gp_c: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE strftime('%Y-%m', date) = ?1 AND date <= ?2",
        [&curr_ym, &curr_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let gp_p: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE strftime('%Y-%m', date) = ?1 AND date <= ?2",
        [&prev_ym, &prev_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let gross_profit_pct = calc_pct(gp_c, gp_p);
    let gross_profit_pct_change = if gp_p > 0.0 { ((gp_c - gp_p) / gp_p * 100.0 * 10.0).round() / 10.0 } else { 0.0 };

    // 1.4 Total Expenses (Film charges in month: delivery_view pending + invoice_view)
    let exp_del: f64 = conn.query_row(
        "SELECT COALESCE(SUM(film_charge), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND strftime('%Y-%m', date) = ?1",
        [&curr_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let exp_inv: f64 = conn.query_row(
        "SELECT COALESCE(SUM(film_charge), 0.0) FROM invoice_view WHERE strftime('%Y-%m', date) = ?1",
        [&curr_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let total_expenses = exp_del + exp_inv;

    let exp_c_del: f64 = conn.query_row(
        "SELECT COALESCE(SUM(film_charge), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND strftime('%Y-%m', date) = ?1 AND date <= ?2",
        [&curr_ym, &curr_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let exp_c_inv: f64 = conn.query_row(
        "SELECT COALESCE(SUM(film_charge), 0.0) FROM invoice_view WHERE strftime('%Y-%m', date) = ?1 AND date <= ?2",
        [&curr_ym, &curr_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let exp_c = exp_c_del + exp_c_inv;

    let exp_p_del: f64 = conn.query_row(
        "SELECT COALESCE(SUM(film_charge), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND strftime('%Y-%m', date) = ?1 AND date <= ?2",
        [&prev_ym, &prev_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let exp_p_inv: f64 = conn.query_row(
        "SELECT COALESCE(SUM(film_charge), 0.0) FROM invoice_view WHERE strftime('%Y-%m', date) = ?1 AND date <= ?2",
        [&prev_ym, &prev_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let exp_p = exp_p_del + exp_p_inv;

    let total_expenses_pct = calc_pct(exp_c, exp_p);
    let total_expenses_pct_change = if exp_p > 0.0 { ((exp_c - exp_p) / exp_p * 100.0 * 10.0).round() / 10.0 } else { 0.0 };

    // 1.5 Total GST (cgst + sgst from gst_table)
    let total_gst: f64 = conn.query_row(
        "SELECT COALESCE(SUM(cgst + sgst), 0.0) FROM gst_table WHERE strftime('%Y-%m', date) = ?1",
        [&curr_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);

    let gst_c: f64 = conn.query_row(
        "SELECT COALESCE(SUM(cgst + sgst), 0.0) FROM gst_table WHERE strftime('%Y-%m', date) = ?1 AND date <= ?2",
        [&curr_ym, &curr_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let gst_p: f64 = conn.query_row(
        "SELECT COALESCE(SUM(cgst + sgst), 0.0) FROM gst_table WHERE strftime('%Y-%m', date) = ?1 AND date <= ?2",
        [&prev_ym, &prev_date_str],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let total_gst_pct = calc_pct(gst_c, gst_p);
    let total_gst_pct_change = if gst_p > 0.0 { ((gst_c - gst_p) / gst_p * 100.0 * 10.0).round() / 10.0 } else { 0.0 };

    // 2. Daily Work Graph (from delivery_view)
    let max_daily_day = if is_current_month { now_day } else { days_in_month };
    let mut daily_work_days = Vec::new();
    let mut daily_work_amounts = Vec::new();
    let mut active_days_count = 0;
    let mut active_amounts = Vec::new();

    for d in 1..=max_daily_day {
        daily_work_days.push(d);
        let d_str = format!("{:04}-{:02}-{:02}", year, month, d);
        let amt: f64 = conn.query_row(
            "SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE date = ?1",
            [&d_str],
            |r| r.get(0)
        ).unwrap_or(0.0);
        daily_work_amounts.push(amt);
        if amt > 0.0 {
            active_days_count += 1;
            active_amounts.push(amt);
        }
    }

    // 3. Comparisons (4 horizontal comparison bars matching V2.5)
    // 3.1 Total Sale Comparison (Invoices)
    let sales_curr: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM invoice_view WHERE strftime('%Y-%m', date) = ?1",
        [&curr_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let sales_prev: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM invoice_view WHERE strftime('%Y-%m', date) = ?1",
        [&prev_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);

    // 3.2 Income Comparison (Payments)
    let income_curr = gross_profit;
    let income_prev: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE strftime('%Y-%m', date) = ?1",
        [&prev_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);

    // 3.3 Expense Comparison (Delivery Film Charges)
    let expenses_curr: f64 = conn.query_row(
        "SELECT COALESCE(SUM(film_charge), 0.0) FROM delivery_view WHERE strftime('%Y-%m', date) = ?1",
        [&curr_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let expenses_prev: f64 = conn.query_row(
        "SELECT COALESCE(SUM(film_charge), 0.0) FROM delivery_view WHERE strftime('%Y-%m', date) = ?1",
        [&prev_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);

    // 3.4 Nett Profit Comparison (Payments - Invoice Film Charges)
    let profit_curr = income_curr - exp_inv;
    let profit_prev = income_prev - exp_p_inv;

    // 4. All-time / Historical Averages for the 3 Groups of 5 Stat Cards
    let earliest_date_str: Option<String> = conn.query_row(
        "SELECT MIN(min_d) FROM (SELECT MIN(date) as min_d FROM delivery_view UNION ALL SELECT MIN(date) as min_d FROM invoice_view)",
        [],
        |r| r.get(0)
    ).unwrap_or(None);

    let (total_days_all, total_months_all) = if let Some(ref d_str) = earliest_date_str {
        chrono_or_simple_date_diff(d_str, now_year, now_month, now_day)
    } else {
        (1.0, 1.0)
    };

    let all_pending: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued')", [], |r| r.get(0)).unwrap_or(0.0);
    let all_invoices: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM invoice_view", [], |r| r.get(0)).unwrap_or(0.0);
    let _all_deliveries: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view", [], |r| r.get(0)).unwrap_or(0.0);
    let all_film_charges: f64 = conn.query_row("SELECT COALESCE(SUM(film_charge), 0.0) FROM (SELECT film_charge FROM delivery_view UNION ALL SELECT film_charge FROM invoice_view)", [], |r| r.get(0)).unwrap_or(0.0);
    let all_payments: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM payments", [], |r| r.get(0)).unwrap_or(0.0);

    // Build 6-month historical series (from m-5 to selected month m) for stat-card sparklines
    let m6_short_names = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let mut m6_labels: Vec<String> = Vec::with_capacity(6);
    let mut s_daily_sale = Vec::with_capacity(6);
    let mut s_daily_sale_avg = Vec::with_capacity(6);
    let mut s_sale_avg = Vec::with_capacity(6);
    let mut s_daily_sale_avg_all = Vec::with_capacity(6);
    let mut s_sale_avg_all = Vec::with_capacity(6);

    let mut s_daily_exp = Vec::with_capacity(6);
    let mut s_daily_exp_avg = Vec::with_capacity(6);
    let mut s_exp_avg = Vec::with_capacity(6);
    let mut s_daily_exp_avg_all = Vec::with_capacity(6);
    let mut s_exp_avg_all = Vec::with_capacity(6);

    let mut s_income = Vec::with_capacity(6);
    let mut s_overall_income = Vec::with_capacity(6);
    let mut s_net_profit = Vec::with_capacity(6);
    let mut s_overall_net_profit = Vec::with_capacity(6);

    for offset in (0..6).rev() {
        let mut km = month - offset;
        let mut ky = year;
        while km <= 0 {
            km += 12;
            ky -= 1;
        }
        let k_ym = format!("{:04}-{:02}", ky, km);
        let k_days = get_days_in_month(ky, km);
        let k_is_cur = ky == now_year && km == now_month;
        let k_end_day = if k_is_cur { now_day } else { k_days };
        let k_cutoff = format!("{:04}-{:02}-{:02}", ky, km, k_end_day);
        let lbl = format!("{} {:02}", m6_short_names.get(km as usize).unwrap_or(&""), ky % 100);
        m6_labels.push(lbl);

        let k_del: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE strftime('%Y-%m', date) = ?1", [&k_ym], |r| r.get(0)).unwrap_or(0.0);
        let k_pend: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND strftime('%Y-%m', date) = ?1", [&k_ym], |r| r.get(0)).unwrap_or(0.0);
        let k_inv: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM invoice_view WHERE strftime('%Y-%m', date) = ?1", [&k_ym], |r| r.get(0)).unwrap_or(0.0);
        let k_month_sale = k_pend + k_inv;
        let k_daily_avg = if k_days > 0 { k_month_sale / (k_days as f64) } else { 0.0 };

        let (k_all_days, k_all_months) = if let Some(ref d_str) = earliest_date_str {
            chrono_or_simple_date_diff(d_str, ky, km, k_end_day)
        } else {
            (1.0, 1.0)
        };
        let k_cum_pend: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND date <= ?1", [&k_cutoff], |r| r.get(0)).unwrap_or(0.0);
        let k_cum_inv: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM invoice_view WHERE date <= ?1", [&k_cutoff], |r| r.get(0)).unwrap_or(0.0);
        let k_cum_sales = k_cum_pend + k_cum_inv;

        s_daily_sale.push(k_del);
        s_daily_sale_avg.push(k_daily_avg);
        s_sale_avg.push(k_month_sale);
        s_daily_sale_avg_all.push(k_cum_sales / k_all_days);
        s_sale_avg_all.push(k_cum_sales / k_all_months);

        let k_exp_del: f64 = conn.query_row("SELECT COALESCE(SUM(film_charge), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND strftime('%Y-%m', date) = ?1", [&k_ym], |r| r.get(0)).unwrap_or(0.0);
        let k_exp_inv: f64 = conn.query_row("SELECT COALESCE(SUM(film_charge), 0.0) FROM invoice_view WHERE strftime('%Y-%m', date) = ?1", [&k_ym], |r| r.get(0)).unwrap_or(0.0);
        let k_exp_tot = k_exp_del + k_exp_inv;
        let k_elapsed = (k_end_day.max(1)) as f64;

        let (k_hist_tot, k_hist_cnt): (f64, i64) = conn.query_row(
            "SELECT COALESCE(SUM(t), 0.0), COUNT(*) FROM (
                SELECT SUM(film_charge) as t FROM (
                    SELECT date, film_charge FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND date <= ?1
                    UNION ALL
                    SELECT date, film_charge FROM invoice_view WHERE date <= ?1
                ) GROUP BY strftime('%Y-%m', date) HAVING t > 0
            )",
            [&k_cutoff],
            |r| Ok((r.get(0)?, r.get(1)?))
        ).unwrap_or((0.0, 1));
        let k_hist_avg_exp = if k_hist_cnt > 0 { k_hist_tot / (k_hist_cnt as f64) } else { 0.0 };

        let k_cum_film_del: f64 = conn.query_row("SELECT COALESCE(SUM(film_charge), 0.0) FROM delivery_view WHERE date <= ?1", [&k_cutoff], |r| r.get(0)).unwrap_or(0.0);
        let k_cum_film_inv: f64 = conn.query_row("SELECT COALESCE(SUM(film_charge), 0.0) FROM invoice_view WHERE date <= ?1", [&k_cutoff], |r| r.get(0)).unwrap_or(0.0);
        let k_cum_film = k_cum_film_del + k_cum_film_inv;

        s_daily_exp.push(k_exp_tot);
        s_daily_exp_avg.push(k_exp_tot / k_elapsed);
        s_exp_avg.push(k_hist_avg_exp);
        s_daily_exp_avg_all.push(k_cum_film / k_all_days);
        s_exp_avg_all.push(k_cum_film / k_all_months);

        let k_inc: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE strftime('%Y-%m', date) = ?1", [&k_ym], |r| r.get(0)).unwrap_or(0.0);
        let k_cum_pay: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE date <= ?1", [&k_cutoff], |r| r.get(0)).unwrap_or(0.0);

        s_income.push(k_inc);
        s_overall_income.push(k_cum_pay / k_all_months);
        s_net_profit.push(k_inc - k_exp_inv);
        s_overall_net_profit.push((k_cum_pay - k_cum_film) / k_all_months);
    }

    // Group 1: Sales Stats
    let daily_sale_val: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE strftime('%Y-%m', date) = ?1", [&curr_ym], |r| r.get(0)).unwrap_or(0.0);
    let p_m_val: f64 = conn.query_row("SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued') AND strftime('%Y-%m', date) = ?1", [&curr_ym], |r| r.get(0)).unwrap_or(0.0);
    let month_sale_avg = p_m_val + sales_curr;
    let avg_daily_sale = if days_in_month > 0 { month_sale_avg / (days_in_month as f64) } else { 0.0 };
    let daily_sale_avg_all = (all_pending + all_invoices) / total_days_all;
    let monthly_sale_avg_all = (all_pending + all_invoices) / total_months_all;

    let sales_stats = vec![
        StatCardItem { label: format!("Daily Sale - {}", month_name), value: crate::calc::format_inr(daily_sale_val, 2, true), subtitle: Some("Total delivery turnover".into()), series: Some(s_daily_sale), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: format!("Daily Sale Avg. - {}", month_name), value: crate::calc::format_inr(avg_daily_sale, 2, true), subtitle: Some("Per calendar day".into()), series: Some(s_daily_sale_avg), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: format!("Sale Average - {}", month_name), value: crate::calc::format_inr(month_sale_avg, 2, true), subtitle: Some("Deliveries & Invoices".into()), series: Some(s_sale_avg), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: "Daily Sale Avg. (All Time)".into(), value: crate::calc::format_inr(daily_sale_avg_all, 2, true), subtitle: Some("All-time operational days".into()), series: Some(s_daily_sale_avg_all), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: "Sale Average (All Time)".into(), value: crate::calc::format_inr(monthly_sale_avg_all, 2, true), subtitle: Some("All-time monthly run-rate".into()), series: Some(s_sale_avg_all), series_labels: Some(m6_labels.clone()) },
    ];

    // Group 2: Expenses Stats
    let daily_exp_val = expenses_curr;
    let days_elapsed = if is_current_month { now_day as f64 } else { days_in_month as f64 };
    let daily_exp_avg = if days_elapsed > 0.0 { total_expenses / days_elapsed } else { 0.0 };

    let (hist_tot, hist_m_cnt): (f64, i64) = conn.query_row(
        "SELECT COALESCE(SUM(t), 0.0), COUNT(*) FROM (
            SELECT SUM(film_charge) as t FROM (
                SELECT date, film_charge FROM delivery_view WHERE status IN ('Not Billed', 'Documented', 'Edited', 'Issued')
                UNION ALL
                SELECT date, film_charge FROM invoice_view
            ) GROUP BY strftime('%Y-%m', date) HAVING t > 0
        )",
        [],
        |r| Ok((r.get(0)?, r.get(1)?))
    ).unwrap_or((0.0, 1));
    let hist_monthly_avg_exp = if hist_m_cnt > 0 { hist_tot / (hist_m_cnt as f64) } else { 0.0 };

    let daily_exp_avg_all = all_film_charges / total_days_all;
    let monthly_exp_avg_all = all_film_charges / total_months_all;

    let expenses_stats = vec![
        StatCardItem { label: format!("Daily Expense - {}", month_name), value: crate::calc::format_inr(daily_exp_val, 2, true), subtitle: Some("Delivery plate expenses".into()), series: Some(s_daily_exp), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: format!("Daily Average - {}", month_name), value: crate::calc::format_inr(daily_exp_avg, 2, true), subtitle: Some("Cost per active day".into()), series: Some(s_daily_exp_avg), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: format!("Average - {}", month_name), value: crate::calc::format_inr(hist_monthly_avg_exp, 2, true), subtitle: Some("Historical monthly average".into()), series: Some(s_exp_avg), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: "Daily Average (All Time Overall)".into(), value: crate::calc::format_inr(daily_exp_avg_all, 2, true), subtitle: Some("All-time calendar days".into()), series: Some(s_daily_exp_avg_all), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: "Average (All Time Overall)".into(), value: crate::calc::format_inr(monthly_exp_avg_all, 2, true), subtitle: Some("All-time monthly run-rate".into()), series: Some(s_exp_avg_all), series_labels: Some(m6_labels.clone()) },
    ];

    // Group 3: Profit / Income Stats
    let overall_income_avg = all_payments / total_months_all;
    let overall_net_profit_avg = (all_payments - all_film_charges) / total_months_all;

    // Trend calculation (compares selected month ONLY with previous month)
    let prev_month_del: f64 = conn.query_row(
        "SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE strftime('%Y-%m', date) = ?1",
        [&prev_ym],
        |r| r.get(0)
    ).unwrap_or(0.0);
    let mtd_deliveries: f64 = daily_work_amounts.iter().sum();
    let projected_or_curr_del = if is_current_month && now_day > 0 {
        (mtd_deliveries / (now_day as f64)) * (days_in_month as f64)
    } else {
        daily_sale_val
    };

    let trend_str = if is_current_month && now_day > 0 {
        if prev_month_del > 0.0 {
            let pct = ((projected_or_curr_del - prev_month_del) / prev_month_del) * 100.0;
            if pct >= 0.0 {
                format!("+{:.1}%", pct)
            } else {
                format!("{:.1}%", pct)
            }
        } else {
            "N/A".into()
        }
    } else if prev_month_del > 0.0 {
        let pct = ((daily_sale_val - prev_month_del) / prev_month_del) * 100.0;
        if pct >= 0.0 {
            format!("+{:.1}%", pct)
        } else {
            format!("{:.1}%", pct)
        }
    } else {
        "N/A (Historical)".into()
    };

    let prev_m_num = if month == 1 { 12 } else { month - 1 };
    let prev_y_num = if month == 1 { year - 1 } else { year };
    let trend_labels = vec![
        format!("{} {:02}", m6_short_names.get(prev_m_num as usize).unwrap_or(&""), prev_y_num % 100),
        format!("{} {:02}", m6_short_names.get(month as usize).unwrap_or(&""), year % 100),
    ];
    let trend_series = vec![prev_month_del, projected_or_curr_del];

    let profit_stats = vec![
        StatCardItem { label: format!("Income - {}", month_name), value: crate::calc::format_inr(income_curr, 2, true), subtitle: Some("Actual received collections".into()), series: Some(s_income), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: "Overall Income".into(), value: crate::calc::format_inr(overall_income_avg, 2, true), subtitle: Some("Historical monthly average".into()), series: Some(s_overall_income), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: format!("Net Profit - {}", month_name), value: crate::calc::format_inr(profit_curr, 2, true), subtitle: Some("Income minus film expenses".into()), series: Some(s_net_profit), series_labels: Some(m6_labels.clone()) },
        StatCardItem { label: "Overall Net Profit".into(), value: crate::calc::format_inr(overall_net_profit_avg, 2, true), subtitle: Some("Long-term monthly net earnings".into()), series: Some(s_overall_net_profit), series_labels: Some(m6_labels) },
        StatCardItem { label: format!("Trend - {}", month_name), value: trend_str.clone(), subtitle: Some("vs Previous month".into()), series: Some(trend_series), series_labels: Some(trend_labels) },
    ];

    // Inactive Days analysis
    let inactive_count = (max_daily_day as usize).saturating_sub(active_days_count);
    let mut last_3_active = active_amounts.clone();
    if last_3_active.len() > 3 {
        last_3_active = last_3_active[last_3_active.len() - 3..].to_vec();
    }
    let daily_loss_avg = if !last_3_active.is_empty() {
        last_3_active.iter().sum::<f64>() / (last_3_active.len() as f64)
    } else {
        0.0
    };
    let inactive_loss = daily_loss_avg * (inactive_count as f64);

    let (inactive_msg, inactive_motivation) = if inactive_count == 0 {
        ("Perfect streak! No days wasted, every opportunity seized.".to_string(), "Well Done! Keep it up!".to_string())
    } else {
        (
            format!("Potential loss: Rs. {}. Even small gaps add up over time. Turn downtime into opportunity!", crate::calc::format_inr(inactive_loss, 0, false)),
            "Don't let opportunities slip away!".to_string()
        )
    };

    let mut inactive_days = Vec::new();
    for d in 1..=max_daily_day {
        if daily_work_amounts.get((d - 1) as usize).cloned().unwrap_or(0.0) <= 0.0 {
            inactive_days.push(format!("{} {:02}, {}", month_name, d, year));
        }
    }

    // 5. 3 Glance Months for Delivery Work, Delivery Expenses & Films (Colors)
    let mut glance_months = Vec::new();
    let mut expense_glance_months = Vec::new();
    let mut films_glance_months = Vec::new();
    for i in 0..3 {
        let mut gm = month - i;
        let mut gy = year;
        while gm <= 0 {
            gm += 12;
            gy -= 1;
        }
        let gname = month_names.get(gm as usize).unwrap_or(&"").to_string();
        let g_days_count = get_days_in_month(gy, gm);

        let mut g_days = Vec::new();
        let mut g_exp_days = Vec::new();
        let mut g_film_days = Vec::new();
        let mut g_tot = 0.0;
        let mut g_exp_tot = 0.0;
        let mut g_film_tot = 0.0;

        for d in 1..=g_days_count {
            let d_str = format!("{:04}-{:02}-{:02}", gy, gm, d);
            let d_val: f64 = conn.query_row(
                "SELECT COALESCE(SUM(amount), 0.0) FROM delivery_view WHERE date = ?1",
                [&d_str],
                |r| r.get(0)
            ).unwrap_or(0.0);
            g_tot += d_val;

            let intensity = if d_val > 5000.0 { 4 }
            else if d_val > 2500.0 { 3 }
            else if d_val > 1000.0 { 2 }
            else if d_val > 0.0 { 1 }
            else { 0 };

            g_days.push(GlanceDayData {
                day: d,
                amount: d_val,
                has_activity: d_val > 0.0,
                intensity,
            });

            let exp_val: f64 = conn.query_row(
                "SELECT COALESCE(SUM(film_charge), 0.0) FROM delivery_view WHERE date = ?1",
                [&d_str],
                |r| r.get(0)
            ).unwrap_or(0.0);
            g_exp_tot += exp_val;

            let exp_intensity = if exp_val > 1000.0 { 4 }
            else if exp_val > 500.0 { 3 }
            else if exp_val > 200.0 { 2 }
            else if exp_val > 0.0 { 1 }
            else { 0 };

            g_exp_days.push(GlanceDayData {
                day: d,
                amount: exp_val,
                has_activity: exp_val > 0.0,
                intensity: exp_intensity,
            });

            let films_val: f64 = conn.query_row(
                "SELECT COALESCE(SUM(COALESCE(di.color, 0)), 0)
                 FROM delivery_items di
                 JOIN delivery_challans dc ON di.dc_id = dc.id
                 WHERE dc.date = ?1",
                [&d_str],
                |r| r.get(0)
            ).unwrap_or(0.0);
            g_film_tot += films_val;

            let films_intensity = if films_val >= 35.0 { 4 }
            else if films_val >= 20.0 { 3 }
            else if films_val >= 8.0 { 2 }
            else if films_val > 0.0 { 1 }
            else { 0 };

            g_film_days.push(GlanceDayData {
                day: d,
                amount: films_val,
                has_activity: films_val > 0.0,
                intensity: films_intensity,
            });
        }

        glance_months.push(GlanceMonthData {
            month_name: gname.clone(),
            year: gy,
            total_billed: g_tot,
            days: g_days,
        });

        expense_glance_months.push(GlanceMonthData {
            month_name: gname.clone(),
            year: gy,
            total_billed: g_exp_tot,
            days: g_exp_days,
        });

        films_glance_months.push(GlanceMonthData {
            month_name: gname,
            year: gy,
            total_billed: g_film_tot,
            days: g_film_days,
        });
    }

    // 6. Top 10 Clients (Exact V2.5: by delivery amount for the month)
    let mut stmt_top = conn.prepare(
        "SELECT client_name, SUM(amount) as tot
         FROM delivery_view
         WHERE strftime('%Y-%m', date) = ?1
         GROUP BY client_name
         ORDER BY tot DESC LIMIT 10"
    )?;
    let top_rows = stmt_top.query_map([&curr_ym], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?))
    })?;

    let mut top_clients = Vec::new();
    let mut rank = 1;
    for r in top_rows {
        if let Ok((cname, amt)) = r {
            let pct = if daily_sale_val > 0.0 { (amt / daily_sale_val * 100.0 * 10.0).round() / 10.0 } else { 0.0 };
            top_clients.push(ReportTopClientItem {
                rank,
                client_name: cname,
                amount: amt,
                percentage: pct,
            });
            rank += 1;
        }
    }

    // 7. Formats usage
    let mut stmt_fmt = conn.prepare(
        "SELECT format_name, COUNT(*), COALESCE(SUM(amount), 0.0)
         FROM (
             SELECT format_name, amount FROM delivery_items di 
             JOIN delivery_challans dc ON di.dc_id = dc.id WHERE strftime('%Y-%m', dc.date) = ?1
             UNION ALL
             SELECT format_name, amount FROM invoice_items ii 
             JOIN invoices inv ON ii.invoice_id = inv.id WHERE strftime('%Y-%m', inv.date) = ?1
         )
         WHERE format_name IS NOT NULL AND format_name != ''
         GROUP BY format_name
         ORDER BY 3 DESC LIMIT 10"
    )?;
    let fmt_rows = stmt_fmt.query_map([&curr_ym], |r| {
        Ok(ReportFormatUsageItem {
            format_name: r.get(0)?,
            count: r.get(1)?,
            total_amount: r.get(2)?,
        })
    })?;

    let mut formats_usage = Vec::new();
    for r in fmt_rows {
        if let Ok(f) = r {
            formats_usage.push(f);
        }
    }

    // 8. Payments breakdown (with V2.5 palette)
    let mut stmt_pmt = conn.prepare(
        "SELECT payment_mode, COALESCE(SUM(amount), 0.0) 
         FROM payments 
         WHERE strftime('%Y-%m', date) = ?1 
         GROUP BY payment_mode
         ORDER BY 2 DESC"
    )?;
    let p_rows = stmt_pmt.query_map([&curr_ym], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?))
    })?;

    let mut payments_breakdown = Vec::new();
    let color_palette = ["#3D2E7C", "#0065A3", "#00A5BF", "#FDB414", "#EF4623", "#10B981", "#6366F1", "#EC4899", "#8B5CF6", "#14B8A6"];
    let mut p_idx = 0;
    for r in p_rows {
        if let Ok((mode, amt)) = r {
            let pct = if gross_profit > 0.0 { (amt / gross_profit * 100.0 * 10.0).round() / 10.0 } else { 0.0 };
            let col = color_palette[p_idx % color_palette.len()].to_string();
            p_idx += 1;
            payments_breakdown.push(ReportPaymentBreakdownItem {
                mode,
                amount: amt,
                percentage: pct,
                color: col,
            });
        }
    }

    Ok(MonthlyExecutiveReport {
        month_name,
        year,
        month,
        available_months,
        total_outstanding,
        total_outstanding_pct,
        pending_deliveries,
        pending_deliveries_pct,
        gross_profit,
        gross_profit_pct,
        gross_profit_pct_change,
        total_expenses,
        total_expenses_pct,
        total_expenses_pct_change,
        total_gst,
        total_gst_pct,
        total_gst_pct_change,
        vs_label,
        daily_work_days,
        daily_work_amounts,
        sales_curr,
        sales_prev,
        income_curr,
        income_prev,
        expenses_curr,
        expenses_prev,
        profit_curr,
        profit_prev,
        sales_stats,
        expenses_stats,
        profit_stats,
        glance_months,
        expense_glance_months,
        films_glance_months,
        inactive_days,
        inactive_count,
        inactive_loss,
        inactive_msg,
        inactive_motivation,
        top_clients,
        formats_usage,
        payments_breakdown,
        trend_str,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_monthly_executive_report() {
        let rep = get_monthly_executive_report(2026, 11).expect("Failed to get monthly executive report");
        println!("Month: {} {}", rep.month_name, rep.year);
        println!("Total Outstanding: {}", rep.total_outstanding);
        println!("Pending Deliveries: {}", rep.pending_deliveries);
        println!("Gross Profit: {}", rep.gross_profit);
        println!("Total Expenses: {}", rep.total_expenses);
        println!("Total GST: {}", rep.total_gst);
        assert!(rep.total_outstanding > 0.0);
    }
}
