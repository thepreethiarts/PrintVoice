use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::open_db;
use std::collections::HashMap;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CompanyProfile {
    pub profile: String, // "Tax Invoice" or "Regular Invoice"
    pub company: String,
    pub pro_name: String,
    pub designation: String,
    pub first_name: String,
    pub last_name: String,
    pub email: String,
    pub phone_no: String,
    pub add1: String,
    pub add2: String,
    pub add3: String,
    pub city: String,
    pub state: String,
    pub gst: String,
    pub bank: String,
    pub ac_no: String,
    pub ac_name: String,
    pub ifsc: String,
    pub upi: String,
    pub hsn: String,
    pub logo: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AppSettings {
    pub tax_invoice_no: i64,
    pub regular_invoice_no: i64,
    pub tax_delivery_no: i64,
    pub regular_delivery_no: i64,
    pub payment_receipt_no: i64,
    pub pdf_generation: String,
    pub client_type: String,
    pub pending_delivery: String,
    pub invoice_name: String,
    pub design_path: String,
    pub pdf_path: String,
    pub folder: String,
    pub terms: String,
    pub default_gst: String,
    pub auto_backup: String,
    pub backup_location: String,
    pub template_choice: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UserRecord {
    pub username: String,
    pub realname: String,
    pub role: String,
    pub email: String,
    pub picture: String,
    pub status: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GstDueDateRecord {
    pub return_name: String,
    pub due_date: String,
    pub last_updated: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NotificationSettings {
    pub in_app: HashMap<String, String>,
    pub system: HashMap<String, String>,
}

pub fn get_company_profiles() -> Result<Vec<CompanyProfile>> {
    let conn = open_db()?;
    let sql = "SELECT profile, company, pro_name, designation, COALESCE(first_name, ''), COALESCE(last_name, ''), email, CAST(phone_no AS TEXT), add1, add2, add3, city, state, gst, bank, ac_no, ac_name, ifsc, upi, hsn, logo FROM profile";
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map([], |row| {
        Ok(CompanyProfile {
            profile: row.get(0).unwrap_or_default(),
            company: row.get(1).unwrap_or_default(),
            pro_name: row.get(2).unwrap_or_default(),
            designation: row.get(3).unwrap_or_default(),
            first_name: row.get(4).unwrap_or_default(),
            last_name: row.get(5).unwrap_or_default(),
            email: row.get(6).unwrap_or_default(),
            phone_no: row.get(7).unwrap_or_default(),
            add1: row.get(8).unwrap_or_default(),
            add2: row.get(9).unwrap_or_default(),
            add3: row.get(10).unwrap_or_default(),
            city: row.get(11).unwrap_or_default(),
            state: row.get(12).unwrap_or_default(),
            gst: row.get(13).unwrap_or_default(),
            bank: row.get(14).unwrap_or_default(),
            ac_no: row.get(15).unwrap_or_default(),
            ac_name: row.get(16).unwrap_or_default(),
            ifsc: row.get(17).unwrap_or_default(),
            upi: row.get(18).unwrap_or_default(),
            hsn: row.get(19).unwrap_or_default(),
            logo: row.get(20).unwrap_or_default(),
        })
    })?;

    let mut list = Vec::new();
    for r in rows {
        if let Ok(p) = r {
            list.push(p);
        }
    }
    Ok(list)
}

pub fn get_company_profile(profile_type: &str) -> Result<CompanyProfile> {
    let profiles = get_company_profiles()?;
    for p in &profiles {
        if p.profile.to_lowercase().contains(&profile_type.to_lowercase()) {
            return Ok(p.clone());
        }
    }
    if let Some(first) = profiles.into_iter().next() {
        return Ok(first);
    }
    Ok(CompanyProfile {
        profile: profile_type.into(),
        company: "".into(),
        pro_name: "".into(),
        designation: "".into(),
        first_name: "".into(),
        last_name: "".into(),
        email: "".into(),
        phone_no: "".into(),
        add1: "".into(),
        add2: "".into(),
        add3: "".into(),
        city: "".into(),
        state: "".into(),
        gst: "".into(),
        bank: "".into(),
        ac_no: "".into(),
        ac_name: "".into(),
        ifsc: "".into(),
        upi: "".into(),
        hsn: "".into(),
        logo: "".into(),
    })
}

pub fn save_company_profile(input: CompanyProfile) -> Result<()> {
    let conn = open_db()?;
    let exists: i64 = conn.query_row(
        "SELECT COUNT(*) FROM profile WHERE profile = ?1",
        params![input.profile],
        |r| r.get(0),
    ).unwrap_or(0);

    if exists > 0 {
        conn.execute(
            "UPDATE profile SET company = ?1, pro_name = ?2, designation = ?3, first_name = ?4, last_name = ?5,
             email = ?6, phone_no = ?7, add1 = ?8, add2 = ?9, add3 = ?10, city = ?11, state = ?12, gst = ?13,
             bank = ?14, ac_no = ?15, ac_name = ?16, ifsc = ?17, upi = ?18, hsn = ?19, logo = ?20
             WHERE profile = ?21",
            params![
                input.company, input.pro_name, input.designation, input.first_name, input.last_name,
                input.email, input.phone_no, input.add1, input.add2, input.add3, input.city, input.state, input.gst,
                input.bank, input.ac_no, input.ac_name, input.ifsc, input.upi, input.hsn, input.logo,
                input.profile
            ]
        )?;
    } else {
        conn.execute(
            "INSERT INTO profile (profile, company, pro_name, designation, first_name, last_name, email, phone_no, add1, add2, add3, city, state, gst, bank, ac_no, ac_name, ifsc, upi, hsn, logo)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)",
            params![
                input.profile, input.company, input.pro_name, input.designation, input.first_name, input.last_name,
                input.email, input.phone_no, input.add1, input.add2, input.add3, input.city, input.state, input.gst,
                input.bank, input.ac_no, input.ac_name, input.ifsc, input.upi, input.hsn, input.logo
            ]
        )?;
    }
    Ok(())
}

fn ensure_settings_columns(conn: &rusqlite::Connection) {
    let _ = conn.execute("ALTER TABLE settings ADD COLUMN template_choice TEXT DEFAULT 'Main'", []);
}

pub fn get_app_settings() -> Result<AppSettings> {
    let conn = open_db()?;
    ensure_settings_columns(&conn);
    let row = conn.query_row(
        "SELECT tax_invoice_no, regular_invoice_no, tax_delivery_no, regular_delivery_no, payment_receipt_no,
                COALESCE(pdf_generation, 'No'), COALESCE(client_type, 'Sale'), COALESCE(pending_delivery, 'No'),
                COALESCE(invoice_name, 'Invoice'), COALESCE(design_path, ''),
                COALESCE(invoice_pdf, ''), COALESCE(Folder, ''),
                terms, default_gst, auto_backup, backup_location, COALESCE(template_choice, 'Main')
         FROM settings LIMIT 1",
        [],
        |r| {
            let tax_inv: i64 = r.get::<_, Option<i64>>(0)?.unwrap_or(1);
            let reg_inv: i64 = r.get::<_, Option<i64>>(1)?.unwrap_or(1);
            let tax_dc: i64 = r.get::<_, Option<i64>>(2)?.unwrap_or(1);
            let reg_dc: i64 = r.get::<_, Option<i64>>(3)?.unwrap_or(1);
            let rec: i64 = r.get::<_, Option<i64>>(4)?.unwrap_or(1);
            let pdf_gen: String = r.get(5)?;
            let c_type: String = r.get(6)?;
            let pend_del: String = r.get(7)?;
            let inv_name: String = r.get(8)?;
            let des_path: String = r.get(9)?;
            let pdf_p: String = r.get(10)?;
            let fld: String = r.get(11)?;
            let terms: String = r.get::<_, Option<String>>(12)?.unwrap_or_default();
            let def_gst: String = r.get::<_, Option<String>>(13)?.unwrap_or_default();
            let auto_b: String = r.get::<_, Option<String>>(14)?.unwrap_or_else(|| "Yes".into());
            let b_loc: String = r.get::<_, Option<String>>(15)?.unwrap_or_default();
            let tpl: String = r.get::<_, Option<String>>(16)?.unwrap_or_else(|| "Main".into());

            Ok(AppSettings {
                tax_invoice_no: tax_inv,
                regular_invoice_no: reg_inv,
                tax_delivery_no: tax_dc,
                regular_delivery_no: reg_dc,
                payment_receipt_no: rec,
                pdf_generation: pdf_gen,
                client_type: c_type,
                pending_delivery: pend_del,
                invoice_name: inv_name,
                design_path: des_path,
                pdf_path: pdf_p,
                folder: fld,
                terms,
                default_gst: def_gst,
                auto_backup: auto_b,
                backup_location: b_loc,
                template_choice: tpl,
            })
        }
    );

    match row {
        Ok(s) => Ok(s),
        Err(_) => Ok(AppSettings {
            tax_invoice_no: 1,
            regular_invoice_no: 1,
            tax_delivery_no: 1,
            regular_delivery_no: 1,
            payment_receipt_no: 1,
            pdf_generation: "No".into(),
            client_type: "Sale".into(),
            pending_delivery: "No".into(),
            invoice_name: "Invoice".into(),
            design_path: "".into(),
            pdf_path: "".into(),
            folder: "".into(),
            terms: "1. Goods once printed cannot be returned.\n2. Subject to Tirupur jurisdiction.".into(),
            default_gst: "".into(),
            auto_backup: "Yes".into(),
            backup_location: "".into(),
            template_choice: "Main".into(),
        }),
    }
}

pub fn save_app_settings(input: AppSettings) -> Result<()> {
    let conn = open_db()?;
    ensure_settings_columns(&conn);
    let exists: i64 = conn.query_row("SELECT COUNT(*) FROM settings", [], |r| r.get(0)).unwrap_or(0);
    if exists > 0 {
        conn.execute(
            "UPDATE settings SET tax_invoice_no = ?1, regular_invoice_no = ?2, tax_delivery_no = ?3, regular_delivery_no = ?4, payment_receipt_no = ?5,
             pdf_generation = ?6, client_type = ?7, pending_delivery = ?8, invoice_name = ?9, design_path = ?10, invoice_pdf = ?11, Folder = ?12,
             terms = ?13, default_gst = ?14, auto_backup = ?15, backup_location = ?16, template_choice = ?17",
            params![
                input.tax_invoice_no, input.regular_invoice_no, input.tax_delivery_no, input.regular_delivery_no, input.payment_receipt_no,
                input.pdf_generation, input.client_type, input.pending_delivery, input.invoice_name, input.design_path, input.pdf_path, input.folder,
                input.terms, input.default_gst, input.auto_backup, input.backup_location, input.template_choice
            ]
        )?;
    } else {
        conn.execute(
            "INSERT INTO settings (tax_invoice_no, regular_invoice_no, tax_delivery_no, regular_delivery_no, payment_receipt_no,
             pdf_generation, client_type, pending_delivery, invoice_name, design_path, invoice_pdf, Folder, terms, default_gst, auto_backup, backup_location, template_choice)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
            params![
                input.tax_invoice_no, input.regular_invoice_no, input.tax_delivery_no, input.regular_delivery_no, input.payment_receipt_no,
                input.pdf_generation, input.client_type, input.pending_delivery, input.invoice_name, input.design_path, input.pdf_path, input.folder,
                input.terms, input.default_gst, input.auto_backup, input.backup_location, input.template_choice
            ]
        )?;
    }
    Ok(())
}

fn ensure_login_columns(conn: &rusqlite::Connection) {
    let mut has_picture = false;
    let mut has_email = false;
    if let Ok(mut stmt) = conn.prepare("PRAGMA table_info(login)") {
        if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(1)) {
            for col in rows.flatten() {
                if col == "picture" { has_picture = true; }
                if col == "email" { has_email = true; }
            }
        }
    }
    if !has_picture {
        let _ = conn.execute("ALTER TABLE login ADD COLUMN picture TEXT DEFAULT ''", []);
    }
    if !has_email {
        let _ = conn.execute("ALTER TABLE login ADD COLUMN email TEXT DEFAULT ''", []);
    }
}

pub fn list_users() -> Result<Vec<UserRecord>> {
    let conn = open_db()?;
    ensure_login_columns(&conn);
    let mut stmt = conn.prepare("SELECT username, COALESCE(realname, username), COALESCE(role, 'Viewer'), COALESCE(NULLIF(email, ''), '-'), COALESCE(picture, '') FROM login ORDER BY rowid ASC")?;
    let rows = stmt.query_map([], |row| {
        Ok(UserRecord {
            username: row.get(0)?,
            realname: row.get(1)?,
            role: row.get(2)?,
            email: row.get(3)?,
            picture: row.get(4)?,
            status: "Active".into(),
        })
    })?;

    let mut list = Vec::new();
    for r in rows {
        if let Ok(u) = r {
            list.push(u);
        }
    }
    Ok(list)
}

pub fn save_user(username: &str, password: &str, realname: &str, role: &str, email: &str, picture: Option<&str>) -> Result<()> {
    let conn = open_db()?;
    ensure_login_columns(&conn);
    let exists: i64 = conn.query_row("SELECT COUNT(*) FROM login WHERE username = ?1", params![username], |r| r.get(0)).unwrap_or(0);
    if exists > 0 {
        if !password.is_empty() {
            conn.execute(
                "UPDATE login SET password = ?1, realname = ?2, role = ?3, email = ?4 WHERE username = ?5",
                params![password, realname, role, email, username],
            )?;
        } else {
            conn.execute(
                "UPDATE login SET realname = ?1, role = ?2, email = ?3 WHERE username = ?4",
                params![realname, role, email, username],
            )?;
        }
        if let Some(pic) = picture {
            conn.execute("UPDATE login SET picture = ?1 WHERE username = ?2", params![pic, username])?;
        }
    } else {
        let pic = picture.unwrap_or("");
        conn.execute(
            "INSERT INTO login (username, password, realname, role, email, picture) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![username, password, realname, role, email, pic],
        )?;
    }
    Ok(())
}

pub fn update_user_picture(username: &str, picture: &str) -> Result<()> {
    let conn = open_db()?;
    ensure_login_columns(&conn);
    conn.execute("UPDATE login SET picture = ?1 WHERE username = ?2", params![picture, username])?;
    Ok(())
}

pub fn get_active_user() -> Result<Option<UserRecord>> {
    let conn = open_db()?;
    ensure_login_columns(&conn);
    let active_uname: Option<String> = conn.query_row(
        "SELECT value FROM app_kv_store WHERE key = 'app.active_user' LIMIT 1",
        [],
        |r| r.get(0),
    ).ok();

    if let Some(ref uname) = active_uname {
        if let Ok(u) = conn.query_row(
            "SELECT username, COALESCE(realname, username), COALESCE(role, 'Viewer'), COALESCE(NULLIF(email, ''), '-'), COALESCE(picture, '') FROM login WHERE username = ?1 LIMIT 1",
            params![uname],
            |row| Ok(UserRecord {
                username: row.get(0)?,
                realname: row.get(1)?,
                role: row.get(2)?,
                email: row.get(3)?,
                picture: row.get(4)?,
                status: "Active".into(),
            })
        ) {
            return Ok(Some(u));
        }
    }

    let first = conn.query_row(
        "SELECT username, COALESCE(realname, username), COALESCE(role, 'Viewer'), COALESCE(NULLIF(email, ''), '-'), COALESCE(picture, '') FROM login ORDER BY rowid ASC LIMIT 1",
        [],
        |row| Ok(UserRecord {
            username: row.get(0)?,
            realname: row.get(1)?,
            role: row.get(2)?,
            email: row.get(3)?,
            picture: row.get(4)?,
            status: "Active".into(),
        })
    ).ok();
    Ok(first)
}

pub fn set_active_user(username: &str) -> Result<()> {
    let conn = open_db()?;
    conn.execute(
        "INSERT OR REPLACE INTO app_kv_store (key, value) VALUES ('app.active_user', ?1)",
        params![username],
    )?;
    Ok(())
}

pub fn verify_user_login(username: &str, password: &str) -> Result<Option<UserRecord>> {
    let conn = open_db()?;
    ensure_login_columns(&conn);
    let matched = conn.query_row(
        "SELECT username, COALESCE(realname, username), COALESCE(role, 'Viewer'), COALESCE(NULLIF(email, ''), '-'), COALESCE(picture, '') FROM login WHERE username = ?1 AND password = ?2 LIMIT 1",
        params![username, password],
        |row| Ok(UserRecord {
            username: row.get(0)?,
            realname: row.get(1)?,
            role: row.get(2)?,
            email: row.get(3)?,
            picture: row.get(4)?,
            status: "Active".into(),
        })
    ).ok();

    if let Some(ref u) = matched {
        let _ = conn.execute(
            "INSERT OR REPLACE INTO app_kv_store (key, value) VALUES ('app.active_user', ?1)",
            params![u.username],
        );
    }
    Ok(matched)
}

pub fn delete_user(username: &str) -> Result<()> {
    let conn = open_db()?;
    conn.execute("DELETE FROM login WHERE username = ?1", params![username])?;
    conn.execute("DELETE FROM account WHERE username = ?1", params![username])?;
    Ok(())
}

pub fn list_gst_due_dates() -> Result<Vec<GstDueDateRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare("SELECT return_name, due_date, last_updated FROM gst_due_dates ORDER BY rowid ASC")?;
    let rows = stmt.query_map([], |row| {
        Ok(GstDueDateRecord {
            return_name: row.get(0)?,
            due_date: row.get(1)?,
            last_updated: row.get(2).unwrap_or_default(),
        })
    })?;

    let mut list = Vec::new();
    for r in rows {
        if let Ok(item) = r {
            list.push(item);
        }
    }
    Ok(list)
}

pub fn save_gst_due_dates(items: Vec<GstDueDateRecord>) -> Result<()> {
    let conn = open_db()?;
    for item in items {
        conn.execute(
            "INSERT OR REPLACE INTO gst_due_dates (return_name, due_date, last_updated) VALUES (?1, ?2, CURRENT_TIMESTAMP)",
            params![item.return_name, item.due_date],
        )?;
    }
    Ok(())
}

pub fn ensure_notif_sys_columns(conn: &rusqlite::Connection) {
    let mut has_monthly = false;
    if let Ok(mut stmt) = conn.prepare("PRAGMA table_info(settings_not_sys)") {
        if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(1)) {
            for col in rows.flatten() {
                if col == "monthly_summary" {
                    has_monthly = true;
                }
            }
        }
    }
    if !has_monthly {
        let _ = conn.execute(
            "ALTER TABLE settings_not_sys ADD COLUMN monthly_summary TEXT DEFAULT 'No'",
            [],
        );
    }
}

pub fn get_notification_settings() -> Result<NotificationSettings> {
    let conn = open_db()?;
    get_notification_settings_with_conn(&conn)
}

pub fn get_notification_settings_with_conn(conn: &rusqlite::Connection) -> Result<NotificationSettings> {
    ensure_notif_sys_columns(conn);
    let mut in_app = HashMap::new();
    let mut system = HashMap::new();

    let row_ia = conn.query_row(
        "SELECT remember_overdue, pending_delivery, profile_incomplete, gst_reminder, inv_history, client_overdue, pay_history, gst_deadlines, monthly_summary, backup_reminder FROM settings_not_in_app LIMIT 1",
        [],
        |r| Ok((
            r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, String>(3)?, r.get::<_, String>(4)?,
            r.get::<_, String>(5)?, r.get::<_, String>(6)?, r.get::<_, String>(7)?, r.get::<_, String>(8)?, r.get::<_, String>(9)?,
        ))
    );

    if let Ok((r0, r1, r2, r3, r4, r5, r6, r7, r8, r9)) = row_ia {
        in_app.insert("remember_overdue".into(), r0);
        in_app.insert("pending_delivery".into(), r1);
        in_app.insert("profile_incomplete".into(), r2);
        in_app.insert("gst_reminder".into(), r3);
        in_app.insert("inv_history".into(), r4);
        in_app.insert("client_overdue".into(), r5);
        in_app.insert("pay_history".into(), r6);
        in_app.insert("gst_deadlines".into(), r7);
        in_app.insert("monthly_summary".into(), r8);
        in_app.insert("backup_reminder".into(), r9);
    }

    let row_sys = conn.query_row(
        "SELECT remember_overdue, pending_delivery, gst_reminder, client_overdue, gst_deadlines, COALESCE(monthly_summary, 'No'), backup_reminder FROM settings_not_sys LIMIT 1",
        [],
        |r| Ok((
            r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, String>(3)?,
            r.get::<_, String>(4)?, r.get::<_, String>(5)?, r.get::<_, String>(6)?,
        ))
    );

    if let Ok((s0, s1, s2, s3, s4, s5, s6)) = row_sys {
        system.insert("remember_overdue".into(), s0);
        system.insert("pending_delivery".into(), s1);
        system.insert("gst_reminder".into(), s2);
        system.insert("client_overdue".into(), s3);
        system.insert("gst_deadlines".into(), s4);
        system.insert("monthly_summary".into(), s5);
        system.insert("backup_reminder".into(), s6);
    }

    Ok(NotificationSettings { in_app, system })
}

fn normalize_yes_no<'a>(map: &'a HashMap<String, String>, key: &str, default: &'a str) -> &'a str {
    match map.get(key).map(|s| s.trim()) {
        Some(v) if v.eq_ignore_ascii_case("yes") || v.eq_ignore_ascii_case("true") || v == "1" => "Yes",
        Some(v) if v.eq_ignore_ascii_case("no") || v.eq_ignore_ascii_case("false") || v == "0" => "No",
        _ => default,
    }
}

pub fn save_notification_settings(input: NotificationSettings) -> Result<()> {
    let conn = open_db()?;
    save_notification_settings_with_conn(&conn, &input)?;

    let any_sys_enabled = ["remember_overdue", "pending_delivery", "gst_reminder", "gst_deadlines", "monthly_summary", "backup_reminder"]
        .iter()
        .any(|k| input.system.get(*k).map(|v| v.eq_ignore_ascii_case("yes")).unwrap_or(false));
    super::notifications::sync_system_notification_schedule(any_sys_enabled);

    Ok(())
}

pub fn save_notification_settings_with_conn(conn: &rusqlite::Connection, input: &NotificationSettings) -> Result<()> {
    ensure_notif_sys_columns(conn);
    let ia = &input.in_app;
    let r_ov = normalize_yes_no(ia, "remember_overdue", "Yes");
    let p_del = normalize_yes_no(ia, "pending_delivery", "No");
    let p_inc = normalize_yes_no(ia, "profile_incomplete", "No");
    let g_rem = normalize_yes_no(ia, "gst_reminder", "Yes");
    let i_his = normalize_yes_no(ia, "inv_history", "Yes");
    let c_ov = normalize_yes_no(ia, "client_overdue", "No");
    let p_his = normalize_yes_no(ia, "pay_history", "Yes");
    let g_dl = normalize_yes_no(ia, "gst_deadlines", "Yes");
    let m_sum = normalize_yes_no(ia, "monthly_summary", "Yes");
    let b_rem = normalize_yes_no(ia, "backup_reminder", "Yes");

    let exists_ia: i64 = conn.query_row("SELECT COUNT(*) FROM settings_not_in_app", [], |r| r.get(0)).unwrap_or(0);
    if exists_ia > 0 {
        conn.execute(
            "UPDATE settings_not_in_app SET remember_overdue = ?1, pending_delivery = ?2, profile_incomplete = ?3, gst_reminder = ?4,
             inv_history = ?5, client_overdue = ?6, pay_history = ?7, gst_deadlines = ?8, monthly_summary = ?9, backup_reminder = ?10",
            params![r_ov, p_del, p_inc, g_rem, i_his, c_ov, p_his, g_dl, m_sum, b_rem],
        )?;
    } else {
        conn.execute(
            "INSERT INTO settings_not_in_app (remember_overdue, pending_delivery, profile_incomplete, gst_reminder, inv_history, client_overdue, pay_history, gst_deadlines, monthly_summary, backup_reminder)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![r_ov, p_del, p_inc, g_rem, i_his, c_ov, p_his, g_dl, m_sum, b_rem],
        )?;
    }

    let sys = &input.system;
    let s_rov = normalize_yes_no(sys, "remember_overdue", "Yes");
    let s_pdel = normalize_yes_no(sys, "pending_delivery", "No");
    let s_grem = normalize_yes_no(sys, "gst_reminder", "No");
    let s_cov = normalize_yes_no(sys, "client_overdue", "No");
    let s_gdl = normalize_yes_no(sys, "gst_deadlines", "No");
    let s_msum = normalize_yes_no(sys, "monthly_summary", "No");
    let s_brem = normalize_yes_no(sys, "backup_reminder", "Yes");

    let exists_sys: i64 = conn.query_row("SELECT COUNT(*) FROM settings_not_sys", [], |r| r.get(0)).unwrap_or(0);
    if exists_sys > 0 {
        conn.execute(
            "UPDATE settings_not_sys SET remember_overdue = ?1, pending_delivery = ?2, gst_reminder = ?3, client_overdue = ?4, gst_deadlines = ?5, monthly_summary = ?6, backup_reminder = ?7",
            params![s_rov, s_pdel, s_grem, s_cov, s_gdl, s_msum, s_brem],
        )?;
    } else {
        conn.execute(
            "INSERT INTO settings_not_sys (remember_overdue, pending_delivery, gst_reminder, client_overdue, gst_deadlines, monthly_summary, backup_reminder)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![s_rov, s_pdel, s_grem, s_cov, s_gdl, s_msum, s_brem],
        )?;
    }

    Ok(())
}

pub fn get_next_number_for(doc_type: &str) -> Result<String> {
    let conn = open_db()?;
    let upper = doc_type.to_uppercase();
    let doc_key = match upper.as_str() {
        "TAX_INVOICE" | "TAX" => "TAX_INVOICE",
        "REGULAR_INVOICE" | "REGULAR" | "INVOICE" => "REGULAR_INVOICE",
        "TAX_DC" => "TAX_DC",
        "REGULAR_DC" | "DC" => "REGULAR_DC",
        "RECEIPT" => "RECEIPT",
        "QUOTATION" | "QTN" => "QUOTATION",
        _ => upper.as_str(),
    };
    super::sequences::get_next_formatted_number_with_conn(&conn, doc_key)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_notification_settings_roundtrip() {
        let conn = rusqlite::Connection::open_in_memory().expect("open in-memory db");
        conn.execute_batch(
            "CREATE TABLE settings_not_in_app (
                remember_overdue TEXT,
                pending_delivery TEXT,
                profile_incomplete TEXT,
                gst_reminder TEXT,
                inv_history TEXT,
                client_overdue TEXT,
                pay_history TEXT,
                gst_deadlines TEXT,
                monthly_summary TEXT,
                backup_reminder TEXT
            );
            CREATE TABLE settings_not_sys (
                remember_overdue TEXT,
                pending_delivery TEXT,
                gst_reminder TEXT,
                client_overdue TEXT,
                gst_deadlines TEXT,
                monthly_summary TEXT,
                backup_reminder TEXT
            );"
        ).expect("create notification tables");

        let mut in_app = HashMap::new();
        in_app.insert("remember_overdue".into(), "Yes".into());
        in_app.insert("pending_delivery".into(), "Yes".into());
        in_app.insert("profile_incomplete".into(), "No".into());
        in_app.insert("gst_reminder".into(), "Yes".into());
        in_app.insert("inv_history".into(), "No".into());
        in_app.insert("client_overdue".into(), "No".into());
        in_app.insert("pay_history".into(), "Yes".into());
        in_app.insert("gst_deadlines".into(), "No".into());
        in_app.insert("monthly_summary".into(), "Yes".into());
        in_app.insert("backup_reminder".into(), "No".into());

        let mut system = HashMap::new();
        system.insert("remember_overdue".into(), "No".into());
        system.insert("pending_delivery".into(), "Yes".into());
        system.insert("gst_reminder".into(), "Yes".into());
        system.insert("client_overdue".into(), "No".into());
        system.insert("gst_deadlines".into(), "Yes".into());
        system.insert("monthly_summary".into(), "Yes".into());
        system.insert("backup_reminder".into(), "Yes".into());

        let input = NotificationSettings { in_app, system };
        save_notification_settings_with_conn(&conn, &input).expect("save notification settings");

        let loaded = get_notification_settings_with_conn(&conn).expect("load notification settings");
        assert_eq!(loaded.in_app.get("remember_overdue").map(|s| s.as_str()), Some("Yes"));
        assert_eq!(loaded.in_app.get("pending_delivery").map(|s| s.as_str()), Some("Yes"));
        assert_eq!(loaded.in_app.get("inv_history").map(|s| s.as_str()), Some("No"));
        assert_eq!(loaded.in_app.get("pay_history").map(|s| s.as_str()), Some("Yes"));
        assert_eq!(loaded.system.get("remember_overdue").map(|s| s.as_str()), Some("No"));
        assert_eq!(loaded.system.get("pending_delivery").map(|s| s.as_str()), Some("Yes"));
        assert_eq!(loaded.system.get("monthly_summary").map(|s| s.as_str()), Some("Yes"));
        assert_eq!(loaded.system.get("backup_reminder").map(|s| s.as_str()), Some("Yes"));
    }
}
