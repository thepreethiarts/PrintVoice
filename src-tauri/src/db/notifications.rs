use rusqlite::{params, Connection, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use super::open_db;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NotificationRecord {
    pub id: i64,
    pub icon: String,
    pub message: String,
    pub date: String,
    pub time: String,
    pub link: String,
    pub client_name: Option<String>,
    pub is_read: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StartupNotificationResult {
    pub new_alerts: Vec<NotificationRecord>,
    pub unread_count: i64,
}

fn ensure_notification_tables(conn: &Connection) {
    let _ = conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS app_kv_store (key TEXT PRIMARY KEY, value TEXT);
         CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            icon TEXT,
            message TEXT,
            date TEXT,
            time TEXT,
            link TEXT,
            client_name TEXT,
            is_read INTEGER DEFAULT 0
         );",
    );
}

fn current_date_and_stamp(conn: &Connection) -> (String, String, String, String) {
    conn.query_row(
        "SELECT date('now','localtime'),
                strftime('%Y%m%d%H%M%S','now','localtime'),
                strftime('%Y-%m', date('now','localtime')),
                strftime('%Y-%m', date('now','localtime','start of month','-1 month'))",
        [],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
    )
    .unwrap_or_else(|_| ("2026-11-25".into(), "20261125000000".into(), "2026-11".into(), "2026-10".into()))
}

pub fn record_notification(
    conn: &Connection,
    icon: &str,
    message: &str,
    link: &str,
    client_name: Option<&str>,
) -> Option<NotificationRecord> {
    ensure_notification_tables(conn);
    let (today_iso, ts_stamp, _, _) = current_date_and_stamp(conn);
    if conn
        .execute(
            "INSERT INTO notifications (icon, message, date, time, link, client_name, is_read)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0)",
            params![icon, message, today_iso, ts_stamp, link, client_name],
        )
        .is_ok()
    {
        let id = conn.last_insert_rowid();
        return Some(NotificationRecord {
            id,
            icon: icon.to_string(),
            message: message.to_string(),
            date: today_iso,
            time: ts_stamp,
            link: link.to_string(),
            client_name: client_name.map(|s| s.to_string()),
            is_read: 0,
        });
    }
    None
}

fn record_once(
    conn: &Connection,
    dedup_key: &str,
    icon: &str,
    message: &str,
    link: &str,
    client_name: Option<&str>,
) -> Option<NotificationRecord> {
    ensure_notification_tables(conn);
    let already: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM app_kv_store WHERE key = ?1",
            params![dedup_key],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if already > 0 {
        return None;
    }
    let rec = record_notification(conn, icon, message, link, client_name);
    if rec.is_some() {
        let _ = conn.execute(
            "INSERT OR REPLACE INTO app_kv_store (key, value) VALUES (?1, '1')",
            params![dedup_key],
        );
    }
    rec
}

fn is_enabled(map: &HashMap<String, String>, key: &str) -> bool {
    map.get(key)
        .map(|v| v.trim().eq_ignore_ascii_case("yes"))
        .unwrap_or(false)
}

pub fn notify_invoice_saved(conn: &Connection, invoice_no: &str, client_name: &str, grand_total: f64) {
    let inv_enabled: String = conn
        .query_row(
            "SELECT COALESCE(inv_history, 'No') FROM settings_not_in_app LIMIT 1",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "No".into());
    if inv_enabled.trim().eq_ignore_ascii_case("yes") {
        let msg = format!(
            "Invoice #{} saved for {} (₹{:.2}).",
            invoice_no, client_name, grand_total
        );
        let _ = record_notification(conn, "invoice", &msg, "invoices", Some(client_name));
    }
}

pub fn notify_payment_saved(conn: &Connection, receipt_no: &str, client_name: &str, amount: f64) {
    let pay_enabled: String = conn
        .query_row(
            "SELECT COALESCE(pay_history, 'No') FROM settings_not_in_app LIMIT 1",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "No".into());
    if pay_enabled.trim().eq_ignore_ascii_case("yes") {
        let msg = format!(
            "Payment Receipt #{} recorded from {} (₹{:.2}).",
            receipt_no, client_name, amount
        );
        let _ = record_notification(conn, "pay_history", &msg, "payments", Some(client_name));
    }
}

pub fn mark_backup_timestamp(conn: &Connection) {
    ensure_notification_tables(conn);
    let now_secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let _ = conn.execute(
        "INSERT OR REPLACE INTO app_kv_store (key, value) VALUES ('notif.last_auto_backup_ts', ?1)",
        params![now_secs.to_string()],
    );
}

#[cfg(target_os = "windows")]
pub fn send_windows_toast(title: &str, message: &str) {
    let t_owned = title.to_string();
    let m_owned = message.to_string();
    std::thread::spawn(move || {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let esc_t = t_owned.replace('\'', "''").replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
        let esc_m = m_owned.replace('\'', "''").replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
        let ps = format!(
            "$t=[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02); \
             $nodes=$t.GetElementsByTagName('text'); \
             $nodes.Item(0).AppendChild($t.CreateTextNode('{esc_t}')) | Out-Null; \
             $nodes.Item(1).AppendChild($t.CreateTextNode('{esc_m}')) | Out-Null; \
             [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Garvi Screen Printing').Show([Windows.UI.Notifications.ToastNotification]::new($t));"
        );
        let _ = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps])
            .output();
    });
}

#[cfg(not(target_os = "windows"))]
pub fn send_windows_toast(_title: &str, _message: &str) {}

pub fn sync_system_notification_schedule(enable: bool) {
    #[cfg(target_os = "windows")]
    {
        if cfg!(test) {
            return;
        }
        std::thread::spawn(move || {
            use std::os::windows::process::CommandExt;
            use std::process::Command;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            if enable {
                if let Ok(exe) = std::env::current_exe() {
                    let exe_str = exe.to_string_lossy().to_string();
                    let cmd_str = format!("\"{}\" --system-notify", exe_str);
                    let _ = Command::new("schtasks")
                        .creation_flags(CREATE_NO_WINDOW)
                        .args([
                            "/Create",
                            "/F",
                            "/SC",
                            "HOURLY",
                            "/TN",
                            "PrintFlowSystemNotifier",
                            "/TR",
                            &cmd_str,
                        ])
                        .output();
                }
            } else {
                let _ = Command::new("schtasks")
                    .creation_flags(CREATE_NO_WINDOW)
                    .args(["/Delete", "/F", "/TN", "PrintFlowSystemNotifier"])
                    .output();
            }
        });
    }
    #[cfg(not(target_os = "windows"))]
    let _ = enable;
}

fn format_month_label(ym: &str) -> String {
    let parts: Vec<&str> = ym.split('-').collect();
    if parts.len() == 2 {
        let m_idx = parts[1].parse::<usize>().unwrap_or(1).clamp(1, 12) - 1;
        let names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        return format!("{} {}", names[m_idx], parts[0]);
    }
    ym.to_string()
}

pub fn evaluate_notifications(mode: &str) -> Result<Vec<NotificationRecord>> {
    let conn = open_db()?;
    ensure_notification_tables(&conn);
    let notif_cfg = super::settings::get_notification_settings()?;
    let flags = if mode == "system" { &notif_cfg.system } else { &notif_cfg.in_app };

    let (today_iso, _ts_stamp, _cur_ym, prev_ym) = current_date_and_stamp(&conn);
    let mut created: Vec<NotificationRecord> = Vec::new();

    // 1. Remember Overdue (clients with unpaid invoices >= 30 days old)
    if is_enabled(flags, "remember_overdue") {
        let overdue_res: Option<(i64, String, i64, f64)> = conn
            .query_row(
                "SELECT COUNT(DISTINCT client_name),
                        (SELECT client_name FROM invoices WHERE balance_amount > 0.01 AND UPPER(COALESCE(status,'')) != 'CANCELLED' AND CAST(julianday(?1) - julianday(date) AS INTEGER) >= 30 ORDER BY date ASC, id ASC LIMIT 1),
                        COALESCE(MAX(CAST(julianday(?1) - julianday(date) AS INTEGER)), 0),
                        COALESCE(SUM(balance_amount), 0.0)
                 FROM invoices
                 WHERE balance_amount > 0.01
                   AND UPPER(COALESCE(status,'')) != 'CANCELLED'
                   AND CAST(julianday(?1) - julianday(date) AS INTEGER) >= 30",
                params![today_iso],
                |r| Ok((r.get(0)?, r.get::<_, Option<String>>(1)?.unwrap_or_default(), r.get(2)?, r.get(3)?)),
            )
            .ok();
        if let Some((cnt, top_client, max_days, total_due)) = overdue_res {
            if cnt > 0 && !top_client.is_empty() {
                let dedup = format!("notif.{}.remember_overdue.{}", mode, today_iso);
                let msg = format!(
                    "Overdue Alert: {} client(s) have overdue invoices up to {} days (Top: {}, ₹{:.2}).",
                    cnt, max_days, top_client, total_due
                );
                if let Some(rec) = record_once(&conn, &dedup, "remember_overdue", &msg, "clients", Some(&top_client)) {
                    created.push(rec);
                }
            }
        }
    }

    // 2. Pending Deliveries
    if is_enabled(flags, "pending_delivery") {
        let pending_dc_cnt: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM delivery_challans
                 WHERE COALESCE(LOWER(TRIM(status)), '') NOT IN ('converted', 'billed', 'cancelled')
                   AND COALESCE(TRIM(converted_invoice_no), '') = ''",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if pending_dc_cnt > 0 {
            let dedup = format!("notif.{}.pending_delivery.{}", mode, today_iso);
            let msg = format!(
                "{} pending delivery challan(s) waiting to be converted into invoices.",
                pending_dc_cnt
            );
            if let Some(rec) = record_once(&conn, &dedup, "dc_pending", &msg, "deliveries", None) {
                created.push(rec);
            }
        }
    }

    // 3. GST Reminder (due date within 0..=5 days) & 4. GST Deadlines (due date passed with unfiled invoices)
    let want_gst_rem = is_enabled(flags, "gst_reminder");
    let want_gst_dead = is_enabled(flags, "gst_deadlines");
    if want_gst_rem || want_gst_dead {
        let unfiled_gst_cnt: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM gst_table WHERE COALESCE(LOWER(TRIM(status)), '') != 'filed'",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if let Ok(mut stmt) = conn.prepare("SELECT return_name, due_date FROM gst_due_dates") {
            if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))) {
                for row in rows.flatten() {
                    let (ret_key, due_str) = row;
                    let parts: Vec<&str> = due_str.trim().split('-').collect();
                    if parts.len() != 3 || parts[2].len() != 4 {
                        continue;
                    }
                    let due_iso = format!("{}-{}-{}", parts[2], parts[1], parts[0]);
                    let days_diff: Option<i64> = conn
                        .query_row(
                            "SELECT CAST(julianday(?1) - julianday(?2) AS INTEGER)",
                            params![due_iso, today_iso],
                            |r| r.get(0),
                        )
                        .ok();
                    let label = match ret_key.as_str() {
                        "gstr_1" | "gstr1" => "GSTR-1",
                        "gstr3b_monthly" => "GSTR-3B Monthly",
                        "gstr3b_qrmp_cat1" => "GSTR-3B QRMP (Cat 1)",
                        "gstr3b_qrmp_cat2" => "GSTR-3B QRMP (Cat 2)",
                        "cmp_08" => "CMP-08",
                        "gstr_9" => "GSTR-9 Annual",
                        other => other,
                    };
                    if let Some(diff) = days_diff {
                        if want_gst_rem && (0..=5).contains(&diff) {
                            let dedup = format!("notif.{}.gst_rem.{}.{}", mode, ret_key, today_iso);
                            let msg = if diff == 0 {
                                format!("GST Reminder: {} filing due today ({}).", label, due_str)
                            } else {
                                format!("GST Reminder: {} filing due in {} day(s) ({}).", label, diff, due_str)
                            };
                            if let Some(rec) = record_once(&conn, &dedup, "gst_reminder", &msg, "gst", None) {
                                created.push(rec);
                            }
                        } else if want_gst_dead && diff < 0 && unfiled_gst_cnt > 0 {
                            let dedup = format!("notif.{}.gst_dead.{}.{}", mode, ret_key, today_iso);
                            let msg = format!(
                                "GST Deadline Passed: {} due date ({}) has passed with {} unfiled GST invoice(s).",
                                label, due_str, unfiled_gst_cnt
                            );
                            if let Some(rec) = record_once(&conn, &dedup, "gst_dead", &msg, "gst", None) {
                                created.push(rec);
                            }
                        }
                    }
                }
            }
        }
    }

    // 5. Monthly Summary (auto-generated for previous month)
    if is_enabled(flags, "monthly_summary") {
        let dedup_month = format!("notif.monthly_summary.{}", prev_ym);
        let already: i64 = conn
            .query_row("SELECT COUNT(*) FROM app_kv_store WHERE key = ?1", params![dedup_month], |r| r.get(0))
            .unwrap_or(0);
        if already == 0 {
            let (inv_cnt, sales_total): (i64, f64) = conn
                .query_row(
                    "SELECT COUNT(*), COALESCE(SUM(grand_total), 0.0) FROM invoices WHERE strftime('%Y-%m', date) = ?1 AND UPPER(COALESCE(status,'')) != 'CANCELLED'",
                    params![prev_ym],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .unwrap_or((0, 0.0));
            let pay_total: f64 = conn
                .query_row(
                    "SELECT COALESCE(SUM(amount), 0.0) FROM payments WHERE strftime('%Y-%m', date) = ?1",
                    params![prev_ym],
                    |r| r.get(0),
                )
                .unwrap_or(0.0);
            if inv_cnt > 0 || pay_total > 0.0 {
                let lbl = format_month_label(&prev_ym);
                let msg = format!(
                    "Monthly Summary ({}) generated: {} invoice(s) ₹{:.2}, payments collected ₹{:.2}.",
                    lbl, inv_cnt, sales_total, pay_total
                );
                if let Some(rec) = record_once(&conn, &dedup_month, "monthly_summary", &msg, "report", None) {
                    created.push(rec);
                }
            }
        }
    }

    // 6. Backup Reminder & Weekly Automatic Backup
    if is_enabled(flags, "backup_reminder") {
        let now_secs = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        let last_ts: u64 = conn
            .query_row(
                "SELECT value FROM app_kv_store WHERE key = 'notif.last_auto_backup_ts'",
                [],
                |r| r.get::<_, String>(0),
            )
            .ok()
            .and_then(|s| s.parse::<u64>().ok())
            .unwrap_or(0);

        let seven_days: u64 = 7 * 86400;
        if now_secs.saturating_sub(last_ts) >= seven_days {
            let (auto_bkp, bkp_loc): (String, String) = conn
                .query_row(
                    "SELECT COALESCE(auto_backup, 'No'), COALESCE(backup_location, '') FROM settings LIMIT 1",
                    [],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .unwrap_or_else(|_| ("No".into(), "".into()));
            if auto_bkp.trim().eq_ignore_ascii_case("yes") {
                let dir_str = if bkp_loc.trim().is_empty() { "D:/My Invoices" } else { bkp_loc.trim() };
                let dir_path = std::path::Path::new(dir_str);
                let _ = std::fs::create_dir_all(dir_path);
                let filename = format!("printflow_backup_{}.db", now_secs);
                let dest = dir_path.join(&filename);
                if std::fs::copy(super::get_db_path(), &dest).is_ok() {
                    mark_backup_timestamp(&conn);
                    let msg = format!("Weekly automatic backup saved: {}.", filename);
                    if let Some(rec) = record_notification(&conn, "backup_reminder", &msg, "settings", None) {
                        created.push(rec);
                    }
                }
            } else {
                let week_key = format!("notif.{}.backup_reminder.{}", mode, now_secs / seven_days);
                let msg = "Weekly backup reminder: It has been 7+ days since your last database backup.";
                if let Some(rec) = record_once(&conn, &week_key, "backup_reminder", msg, "settings", None) {
                    created.push(rec);
                }
            }
        }
    }

    if mode == "system" && !created.is_empty() {
        for rec in created.iter().take(3) {
            send_windows_toast("Garvi Screen Printing", &rec.message);
        }
    }

    Ok(created)
}

pub fn run_startup_notifications() -> Result<StartupNotificationResult> {
    let new_alerts = evaluate_notifications("in_app").unwrap_or_default();
    let unread_count = get_unread_count().unwrap_or(0);
    Ok(StartupNotificationResult {
        new_alerts,
        unread_count,
    })
}

pub fn list_notifications() -> Result<Vec<NotificationRecord>> {
    let conn = open_db()?;
    ensure_notification_tables(&conn);
    let mut list = Vec::new();

    let sql = "SELECT id, icon, message, date, time, link, client_name, is_read
               FROM notifications
               ORDER BY id DESC LIMIT 100";
    if let Ok(mut stmt) = conn.prepare(sql) {
        if let Ok(rows) = stmt.query_map([], |r| {
            Ok(NotificationRecord {
                id: r.get(0)?,
                icon: r.get(1).unwrap_or_else(|_| "bell".into()),
                message: r.get(2)?,
                date: r.get(3).unwrap_or_default(),
                time: r.get(4).unwrap_or_default(),
                link: r.get(5).unwrap_or_default(),
                client_name: r.get(6)?,
                is_read: r.get(7).unwrap_or(0),
            })
        }) {
            for r in rows.flatten() {
                list.push(r);
            }
        }
    }

    Ok(list)
}

pub fn mark_notification_read(id: i64) -> Result<()> {
    let conn = open_db()?;
    let _ = conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?1", [id]);
    Ok(())
}

pub fn clear_all_notifications() -> Result<()> {
    let conn = open_db()?;
    let _ = conn.execute("DELETE FROM notifications", []);
    Ok(())
}

pub fn delete_notification(id: i64) -> Result<()> {
    let conn = open_db()?;
    let _ = conn.execute("DELETE FROM notifications WHERE id = ?1", [id]);
    Ok(())
}

pub fn get_unread_count() -> Result<i64> {
    let conn = open_db()?;
    ensure_notification_tables(&conn);
    let unread: i64 = conn
        .query_row("SELECT COUNT(*) FROM notifications WHERE COALESCE(is_read, 0) = 0", [], |r| r.get(0))
        .unwrap_or(0);
    Ok(unread)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_notification_startup_and_unread_count() {
        let res = run_startup_notifications().expect("startup notifications should succeed");
        assert!(res.unread_count >= 0);
        let list = list_notifications().expect("list_notifications should succeed");
        assert!(list.len() <= 100);
    }
}
