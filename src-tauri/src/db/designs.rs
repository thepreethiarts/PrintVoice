use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use super::open_db;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DesignItemRecord {
    pub id: i64,
    pub dc_id: i64,
    pub dc_no: String,
    pub client_name: String,
    pub date: String,
    pub file_name: Option<String>,
    pub details: Option<String>,
    pub format_name: Option<String>,
    pub color: i64,
    pub size_w: f64,
    pub size_h: f64,
    pub design_image_path: Option<String>,
    pub has_image: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PendingDesignRecord {
    pub id: i64,
    pub ref_no: String,
    pub date: String,
    pub client_name: String,
    pub design_status: String,
    pub source_type: String, // "Delivery" or "Invoice"
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DesignLineItem {
    pub id: i64,
    pub item_order: i64,
    pub file_name: String,
    pub details: String,
    pub color: i64,
    pub total_color: Option<i64>,
    pub design_image_path: Option<String>,
    pub image_preview: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DesignAttachmentData {
    pub source_type: String,
    pub source_id: i64,
    pub ref_no: String,
    pub date: String,
    pub client_name: String,
    pub items: Vec<DesignLineItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SaveDesignLineItemInput {
    pub id: i64,
    pub file_name: String,
    pub details: String,
    pub total_color: Option<i64>,
    pub image_data: Option<String>,
    pub clear_image: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SaveDesignDetailsInput {
    pub source_type: String,
    pub source_id: i64,
    pub ref_no: String,
    pub client_name: String,
    pub items: Vec<SaveDesignLineItemInput>,
}

// Simple base64 encode/decode in pure Rust without external dependencies
pub fn encode_base64_data_url(bytes: &[u8], extension: &str) -> String {
    const CHARSET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mime = match extension.to_lowercase().as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "bmp" => "image/bmp",
        "svg" => "image/svg+xml",
        _ => "image/webp",
    };
    let mut result = format!("data:{};base64,", mime);
    let mut i = 0;
    while i < bytes.len() {
        let b0 = bytes[i];
        let b1 = if i + 1 < bytes.len() { bytes[i + 1] } else { 0 };
        let b2 = if i + 2 < bytes.len() { bytes[i + 2] } else { 0 };

        let c0 = (b0 >> 2) & 0x3F;
        let c1 = ((b0 & 0x03) << 4) | ((b1 >> 4) & 0x0F);
        let c2 = ((b1 & 0x0F) << 2) | ((b2 >> 6) & 0x03);
        let c3 = b2 & 0x3F;

        result.push(CHARSET[c0 as usize] as char);
        result.push(CHARSET[c1 as usize] as char);
        if i + 1 < bytes.len() {
            result.push(CHARSET[c2 as usize] as char);
        } else {
            result.push('=');
        }
        if i + 2 < bytes.len() {
            result.push(CHARSET[c3 as usize] as char);
        } else {
            result.push('=');
        }
        i += 3;
    }
    result
}

pub fn decode_base64(input: &str) -> Option<Vec<u8>> {
    let clean = if let Some(idx) = input.find(";base64,") {
        &input[idx + 8..]
    } else {
        input
    };
    let clean = clean.trim();
    let mut table = [0xFFu8; 256];
    const CHARSET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    for (i, &b) in CHARSET.iter().enumerate() {
        table[b as usize] = i as u8;
    }

    let mut out = Vec::new();
    let mut buf = 0u32;
    let mut bits = 0;

    for &b in clean.as_bytes() {
        if b == b'=' || b == b'\r' || b == b'\n' || b == b' ' {
            continue;
        }
        let val = table[b as usize];
        if val == 0xFF {
            return None;
        }
        buf = (buf << 6) | (val as u32);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buf >> bits) as u8);
            buf &= (1 << bits) - 1;
        }
    }
    Some(out)
}

pub fn get_image_base64(path: &str) -> Result<String> {
    let clean = path.trim().trim_matches('"').trim_matches('\'');
    let clean = if clean.starts_with("file:///") {
        &clean[8..]
    } else if clean.starts_with("file://") {
        &clean[7..]
    } else {
        clean
    };
    let mut p = Path::new(clean).to_path_buf();
    if !p.exists() {
        let alt1 = clean.replace('/', "\\");
        let alt2 = clean.replace('\\', "/");
        if Path::new(&alt1).exists() {
            p = std::path::PathBuf::from(alt1);
        } else if Path::new(&alt2).exists() {
            p = std::path::PathBuf::from(alt2);
        } else {
            let mut candidate_dirs: Vec<String> = Vec::new();
            if let Ok(settings) = super::settings::get_app_settings() {
                for raw_dir in [settings.design_path.trim(), settings.folder.trim()] {
                    if !raw_dir.is_empty() {
                        candidate_dirs.push(raw_dir.to_string());
                        if let Some(sub) = std::path::Path::new(raw_dir).join("designs").to_str() {
                            candidate_dirs.push(sub.to_string());
                        }
                    }
                }
            }
            if let Some(db_parent) = super::get_db_path().parent() {
                if let Some(sub) = db_parent.join("designs").to_str() {
                    candidate_dirs.push(sub.to_string());
                }
            }

            let fname = Path::new(clean).file_name().and_then(|s| s.to_str()).unwrap_or("");
            let mut found = None;
            for dir in &candidate_dirs {
                let c1 = Path::new(dir).join(fname);
                if c1.exists() {
                    found = Some(c1);
                    break;
                }
                if let Some(pos) = clean.to_lowercase().find("designs") {
                    let sub = clean[pos + 7..].trim_start_matches(|c| c == '/' || c == '\\');
                    let c2 = Path::new(dir).join(sub);
                    let c3 = Path::new(dir).join(sub.replace('/', "\\"));
                    if c2.exists() {
                        found = Some(c2);
                        break;
                    } else if c3.exists() {
                        found = Some(c3);
                        break;
                    }
                }
            }
            if let Some(resolved) = found {
                p = resolved;
            } else {
                return Err(rusqlite::Error::InvalidPath(p));
            }
        }
    }
    let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("webp");
    let bytes = fs::read(&p).map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;
    Ok(encode_base64_data_url(&bytes, ext))
}

fn map_pending(r: &rusqlite::Row<'_>, source_type: &str) -> rusqlite::Result<PendingDesignRecord> {
    let st: String = r.get::<_, Option<String>>(4)?.unwrap_or_default();
    let eff_st = if st.trim().is_empty() { "Not Attached".to_string() } else { st.trim().to_string() };
    let ref_no = if let Ok(s) = r.get::<_, String>(1) {
        s
    } else if let Ok(n) = r.get::<_, i64>(1) {
        n.to_string()
    } else {
        "".to_string()
    };
    let date = r.get::<_, Option<String>>(2)?.unwrap_or_default();
    let client_name = r.get::<_, Option<String>>(3)?.unwrap_or_default();
    Ok(PendingDesignRecord {
        id: r.get(0)?,
        ref_no,
        date,
        client_name,
        design_status: eff_st,
        source_type: source_type.to_string(),
    })
}

pub fn list_pending_designs(search: &str, client_name: Option<&str>) -> Result<Vec<PendingDesignRecord>> {
    let conn = open_db()?;
    let mut list = Vec::new();
    let kw = format!("%{}%", search.trim());
    let cl = client_name.unwrap_or("").trim();

    // 1. Delivery Challans (Unbilled deliveries only)
    let mut dc_sql = "SELECT id, dc_no, date, client_name, COALESCE(design_status, 'Not Attached')
                      FROM delivery_challans
                      WHERE (design_status IN ('Not Attached', 'Partial') OR design_status IS NULL OR design_status = '')
                        AND (status IS NULL OR LOWER(TRIM(status)) NOT IN ('converted', 'billed', 'cancelled'))
                        AND COALESCE(TRIM(converted_invoice_no), '') = ''".to_string();

    if !search.trim().is_empty() {
        dc_sql.push_str(" AND (dc_no LIKE ?1 OR client_name LIKE ?1)");
    }
    if !cl.is_empty() && cl != "All Clients" {
        dc_sql.push_str(&format!(" AND client_name = '{}'", cl.replace('\'', "''")));
    }
    dc_sql.push_str(" ORDER BY date DESC, id DESC");

    let mut stmt = conn.prepare(&dc_sql)?;
    if !search.trim().is_empty() {
        let rows = stmt.query_map(params![kw], |r| map_pending(r, "Delivery"))?;
        for r in rows {
            if let Ok(p) = r {
                list.push(p);
            }
        }
    } else {
        let rows = stmt.query_map([], |r| map_pending(r, "Delivery"))?;
        for r in rows {
            if let Ok(p) = r {
                list.push(p);
            }
        }
    }

    // 2. Invoices
    let mut inv_sql = "SELECT id, invoice_no, date, client_name, COALESCE(design_status, 'Not Attached')
                       FROM invoices
                       WHERE (design_status IN ('Not Attached', 'Partial') OR design_status IS NULL OR design_status = '')
                         AND (status IS NULL OR status != 'CANCELLED')".to_string();

    if !search.trim().is_empty() {
        inv_sql.push_str(" AND (invoice_no LIKE ?1 OR client_name LIKE ?1)");
    }
    if !cl.is_empty() && cl != "All Clients" {
        inv_sql.push_str(&format!(" AND client_name = '{}'", cl.replace('\'', "''")));
    }
    inv_sql.push_str(" ORDER BY date DESC, id DESC");

    let mut inv_stmt = conn.prepare(&inv_sql)?;
    if !search.trim().is_empty() {
        let inv_rows = inv_stmt.query_map(params![kw], |r| map_pending(r, "Invoice"))?;
        for r in inv_rows {
            if let Ok(p) = r {
                list.push(p);
            }
        }
    } else {
        let inv_rows = inv_stmt.query_map([], |r| map_pending(r, "Invoice"))?;
        for r in inv_rows {
            if let Ok(p) = r {
                list.push(p);
            }
        }
    }

    Ok(list)
}

pub fn list_pending_clients() -> Result<Vec<String>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT DISTINCT client_name FROM delivery_challans
         WHERE (design_status IN ('Not Attached', 'Partial') OR design_status IS NULL OR design_status = '')
           AND (status IS NULL OR LOWER(TRIM(status)) NOT IN ('converted', 'billed', 'cancelled'))
           AND COALESCE(TRIM(converted_invoice_no), '') = ''
           AND client_name IS NOT NULL AND TRIM(client_name) != ''
         ORDER BY client_name COLLATE NOCASE ASC"
    )?;
    let rows = stmt.query_map([], |r| r.get(0))?;
    let mut list = Vec::new();
    for r in rows {
        if let Ok(s) = r {
            list.push(s);
        }
    }
    Ok(list)
}

pub fn get_design_attachment_data(source_type: &str, source_id: i64) -> Result<DesignAttachmentData> {
    let conn = open_db()?;

    if source_type.eq_ignore_ascii_case("Delivery") {
        let (ref_no, date, client_name): (String, String, String) = conn.query_row(
            "SELECT dc_no, date, client_name FROM delivery_challans WHERE id = ?1",
            params![source_id],
            |r| {
                let ref_no = if let Ok(s) = r.get::<_, String>(0) {
                    s
                } else if let Ok(n) = r.get::<_, i64>(0) {
                    n.to_string()
                } else {
                    "".to_string()
                };
                let date = r.get::<_, Option<String>>(1)?.unwrap_or_default();
                let client_name = r.get::<_, Option<String>>(2)?.unwrap_or_default();
                Ok((ref_no, date, client_name))
            },
        )?;

        let mut stmt = conn.prepare(
            "SELECT id, item_order, COALESCE(file_name, ''), COALESCE(details, ''), color, total_color, design_image_path
             FROM delivery_items
             WHERE dc_id = ?1
             ORDER BY item_order ASC, id ASC"
        )?;

        let rows = stmt.query_map(params![source_id], |r| {
            let img_path: Option<String> = r.get(6)?;
            let preview = img_path.as_ref().and_then(|p| get_image_base64(p).ok());
            Ok(DesignLineItem {
                id: r.get(0)?,
                item_order: r.get(1)?,
                file_name: r.get(2)?,
                details: r.get(3)?,
                color: r.get(4)?,
                total_color: r.get(5)?,
                design_image_path: img_path,
                image_preview: preview,
            })
        })?;

        let mut items = Vec::new();
        for r in rows {
            if let Ok(it) = r {
                items.push(it);
            }
        }

        Ok(DesignAttachmentData {
            source_type: "Delivery".to_string(),
            source_id,
            ref_no,
            date,
            client_name,
            items,
        })
    } else {
        let (ref_no, date, client_name): (String, String, String) = conn.query_row(
            "SELECT invoice_no, date, client_name FROM invoices WHERE id = ?1",
            params![source_id],
            |r| {
                let ref_no = if let Ok(s) = r.get::<_, String>(0) {
                    s
                } else if let Ok(n) = r.get::<_, i64>(0) {
                    n.to_string()
                } else {
                    "".to_string()
                };
                let date = r.get::<_, Option<String>>(1)?.unwrap_or_default();
                let client_name = r.get::<_, Option<String>>(2)?.unwrap_or_default();
                Ok((ref_no, date, client_name))
            },
        )?;

        let mut stmt = conn.prepare(
            "SELECT id, item_order, COALESCE(file_name, ''), COALESCE(details, ''), color, total_color, design_image_path
             FROM invoice_items
             WHERE invoice_id = ?1
             ORDER BY item_order ASC, id ASC"
        )?;

        let rows = stmt.query_map(params![source_id], |r| {
            let img_path: Option<String> = r.get(6)?;
            let preview = img_path.as_ref().and_then(|p| get_image_base64(p).ok());
            Ok(DesignLineItem {
                id: r.get(0)?,
                item_order: r.get(1)?,
                file_name: r.get(2)?,
                details: r.get(3)?,
                color: r.get(4)?,
                total_color: r.get(5)?,
                design_image_path: img_path,
                image_preview: preview,
            })
        })?;

        let mut items = Vec::new();
        for r in rows {
            if let Ok(it) = r {
                items.push(it);
            }
        }

        Ok(DesignAttachmentData {
            source_type: "Invoice".to_string(),
            source_id,
            ref_no,
            date,
            client_name,
            items,
        })
    }
}

pub fn get_bulk_pending_designs(client_name: &str) -> Result<Vec<DesignAttachmentData>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, dc_no, date, client_name FROM delivery_challans
         WHERE client_name = ?1
           AND (design_status IN ('Not Attached', 'Partial') OR design_status IS NULL OR design_status = '')
           AND (status IS NULL OR LOWER(TRIM(status)) NOT IN ('converted', 'billed', 'cancelled'))
           AND COALESCE(TRIM(converted_invoice_no), '') = ''
         ORDER BY date DESC, id DESC"
    )?;

    let dc_rows = stmt.query_map(params![client_name], |r| {
        Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, String>(3)?))
    })?;

    let mut result = Vec::new();
    for r in dc_rows {
        if let Ok((dc_id, ref_no, date, cl)) = r {
            let mut it_stmt = conn.prepare(
                "SELECT id, item_order, COALESCE(file_name, ''), COALESCE(details, ''), color, total_color, design_image_path
                 FROM delivery_items
                 WHERE dc_id = ?1
                 ORDER BY item_order ASC, id ASC"
            )?;

            let items_iter = it_stmt.query_map(params![dc_id], |ir| {
                let img_path: Option<String> = ir.get(6)?;
                let preview = img_path.as_ref().and_then(|p| get_image_base64(p).ok());
                Ok(DesignLineItem {
                    id: ir.get(0)?,
                    item_order: ir.get(1)?,
                    file_name: ir.get(2)?,
                    details: ir.get(3)?,
                    color: ir.get(4)?,
                    total_color: ir.get(5)?,
                    design_image_path: img_path,
                    image_preview: preview,
                })
            })?;

            let mut items = Vec::new();
            for it in items_iter {
                if let Ok(item) = it {
                    items.push(item);
                }
            }

            if !items.is_empty() {
                result.push(DesignAttachmentData {
                    source_type: "Delivery".to_string(),
                    source_id: dc_id,
                    ref_no,
                    date,
                    client_name: cl,
                    items,
                });
            }
        }
    }

    Ok(result)
}

pub fn mark_design_no_need(source_type: &str, source_id: i64) -> Result<()> {
    let conn = open_db()?;
    if source_type.eq_ignore_ascii_case("Delivery") {
        conn.execute("UPDATE delivery_challans SET design_status = 'Attached' WHERE id = ?1", params![source_id])?;
    } else {
        conn.execute("UPDATE invoices SET design_status = 'Attached' WHERE id = ?1", params![source_id])?;
    }
    Ok(())
}

pub fn save_design_details(input: SaveDesignDetailsInput) -> Result<()> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    // Read design base folder from settings
    let base_folder: String = tx.query_row(
        "SELECT design_path FROM settings LIMIT 1",
        [],
        |r| r.get(0),
    ).ok()
    .filter(|s: &String| !s.trim().is_empty())
    .unwrap_or_else(|| {
        super::get_db_path()
            .parent()
            .unwrap_or_else(|| Path::new("."))
            .join("designs")
            .to_string_lossy()
            .to_string()
    });

    let is_delivery = input.source_type.eq_ignore_ascii_case("Delivery");
    let items_table = if is_delivery { "delivery_items" } else { "invoice_items" };
    let subfolder = if is_delivery { "Delivery" } else { "Invoice" };

    let mut attached_count = 0;
    let total_count = input.items.len();
    let mut last_fn = String::new();

    for (row_idx, item) in input.items.iter().enumerate() {
        let sanitize_clean_name = |s: &str| -> String {
            let forbidden = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
            let cleaned: String = s.chars().map(|c| if forbidden.contains(&c) { ' ' } else { c }).collect();
            let parts: Vec<&str> = cleaned.split_whitespace().collect();
            if parts.is_empty() { "".to_string() } else { parts.join(" ") }
        };
        let sanitized_fn = sanitize_clean_name(&item.file_name);
        if !sanitized_fn.is_empty() {
            last_fn = sanitized_fn.clone();
        }
        let sanitized_dt = sanitize_clean_name(&item.details);

        if item.clear_image {
            tx.execute(
                &format!("UPDATE {} SET design_image_path = NULL, total_color = ?1 WHERE id = ?2", items_table),
                params![item.total_color, item.id],
            )?;
            continue;
        }

        if let Some(ref img_data) = item.image_data {
            let img_data_str = img_data.trim();
            if img_data_str.starts_with("data:image/") {
                // Base64 image payload: decode and write to disk
                if let Some(bytes) = decode_base64(img_data_str) {
                    let effective_fn = if !sanitized_fn.is_empty() {
                        sanitized_fn.clone()
                    } else {
                        last_fn.clone()
                    };
                    let base_fn = if !effective_fn.is_empty() && !sanitized_dt.is_empty() && !effective_fn.to_lowercase().contains(&sanitized_dt.to_lowercase()) {
                        format!("{} {} {}", input.ref_no, effective_fn, sanitized_dt)
                    } else if !effective_fn.is_empty() {
                        format!("{} {}", input.ref_no, effective_fn)
                    } else if !sanitized_dt.is_empty() {
                        format!("{} {}", input.ref_no, sanitized_dt)
                    } else {
                        format!("{} row {}", input.ref_no, row_idx + 1)
                    };

                    let safe_client = sanitize_clean_name(&input.client_name);
                    let safe_ref = sanitize_clean_name(&input.ref_no);
                    let dest_dir = format!("{}/{}/{}/{}", base_folder, subfolder, safe_client, safe_ref);
                    let _ = fs::create_dir_all(&dest_dir);
                    let dest_file = format!("{}/{}.webp", dest_dir, base_fn);

                    if fs::write(&dest_file, &bytes).is_ok() {
                        tx.execute(
                            &format!("UPDATE {} SET design_image_path = ?1, total_color = ?2 WHERE id = ?3", items_table),
                            params![dest_file, item.total_color, item.id],
                        )?;
                        attached_count += 1;
                        continue;
                    }
                }
            } else if !img_data_str.is_empty() {
                // Existing file path on disk
                tx.execute(
                    &format!("UPDATE {} SET design_image_path = ?1, total_color = ?2 WHERE id = ?3", items_table),
                    params![img_data_str, item.total_color, item.id],
                )?;
                attached_count += 1;
                continue;
            }
        }

        // Just update total_color
        tx.execute(
            &format!("UPDATE {} SET total_color = ?1 WHERE id = ?2", items_table),
            params![item.total_color, item.id],
        )?;

        // Check if item already had an image
        let has_existing_image: bool = tx.query_row(
            &format!("SELECT design_image_path IS NOT NULL AND TRIM(design_image_path) != '' FROM {} WHERE id = ?1", items_table),
            params![item.id],
            |r| r.get(0),
        ).unwrap_or(false);

        if has_existing_image {
            attached_count += 1;
        }
    }

    // Compute design_status from rows requiring artwork (where file_name or details is present)
    let mut item_stmt = tx.prepare(&format!(
        "SELECT file_name, details, design_image_path FROM {} WHERE {} = ?1",
        items_table,
        if is_delivery { "dc_id" } else { "invoice_id" }
    ))?;
    let rows_data: Vec<(Option<String>, Option<String>, Option<String>)> = item_stmt
        .query_map(params![input.source_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
        .filter_map(|r| r.ok())
        .collect();
    drop(item_stmt);
    let _ = (attached_count, total_count);
    let parent_status = super::compute_design_status(
        rows_data.iter().map(|(f, d, i)| (f.as_deref(), d.as_deref(), i.as_deref())),
    );

    if is_delivery {
        tx.execute(
            "UPDATE delivery_challans SET design_status = ?1 WHERE id = ?2 OR dc_no = ?3",
            params![parent_status, input.source_id, input.ref_no],
        )?;
    } else {
        tx.execute(
            "UPDATE invoices SET design_status = ?1 WHERE id = ?2 OR invoice_no = ?3",
            params![parent_status, input.source_id, input.ref_no],
        )?;
    }

    tx.commit()?;
    Ok(())
}

pub fn list_designs(search: &str, status: &str, client_id: Option<i64>, limit: usize) -> Result<Vec<DesignItemRecord>> {
    let conn = open_db()?;
    let query_pattern = format!("%{}%", search.trim());

    let mut sql = "SELECT di.id, di.dc_id, dc.dc_no, dc.client_name, dc.date, di.file_name, di.details, di.format_name, di.color, di.size_w, di.size_h, di.design_image_path
                   FROM delivery_items di
                   JOIN delivery_challans dc ON dc.id = di.dc_id
                   WHERE 1=1".to_string();

    if !search.trim().is_empty() {
        sql.push_str(" AND (di.file_name LIKE ?1 OR dc.client_name LIKE ?1 OR dc.dc_no LIKE ?1 OR di.details LIKE ?1)");
    }

    if let Some(cid) = client_id {
        sql.push_str(&format!(" AND dc.client_id = {}", cid));
    }

    if status == "Pending" {
        sql.push_str(" AND (di.design_image_path IS NULL OR di.design_image_path = '')");
    } else if status == "Attached" {
        sql.push_str(" AND (di.design_image_path IS NOT NULL AND di.design_image_path != '')");
    }

    sql.push_str(" ORDER BY dc.date DESC, dc.id DESC, di.item_order ASC LIMIT ?2");

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![query_pattern, limit as i64], |row| {
        let img_path: Option<String> = row.get(11)?;
        let has_img = img_path.as_ref().map(|s| !s.trim().is_empty()).unwrap_or(false);
        Ok(DesignItemRecord {
            id: row.get(0)?,
            dc_id: row.get(1)?,
            dc_no: row.get(2)?,
            client_name: row.get(3)?,
            date: row.get(4)?,
            file_name: row.get(5)?,
            details: row.get(6)?,
            format_name: row.get(7)?,
            color: row.get(8)?,
            size_w: row.get(9)?,
            size_h: row.get(10)?,
            design_image_path: img_path,
            has_image: has_img,
        })
    })?;

    let mut list = Vec::new();
    for r in rows {
        if let Ok(d) = r {
            list.push(d);
        }
    }
    Ok(list)
}

pub fn attach_design_image(item_id: i64, image_path: String) -> Result<()> {
    let conn = open_db()?;
    conn.execute(
        "UPDATE delivery_items SET design_image_path = ?1 WHERE id = ?2",
        params![image_path, item_id],
    )?;

    let dc_id: Option<i64> = conn.query_row(
        "SELECT dc_id FROM delivery_items WHERE id = ?1",
        params![item_id],
        |r| r.get(0),
    ).ok();

    if let Some(id) = dc_id {
        let mut item_stmt = conn.prepare(
            "SELECT file_name, details, design_image_path FROM delivery_items WHERE dc_id = ?1",
        )?;
        let rows_data: Vec<(Option<String>, Option<String>, Option<String>)> = item_stmt
            .query_map(params![id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .filter_map(|r| r.ok())
            .collect();
        let status = super::compute_design_status(
            rows_data.iter().map(|(f, d, i)| (f.as_deref(), d.as_deref(), i.as_deref())),
        );

        conn.execute(
            "UPDATE delivery_challans SET design_status = ?1 WHERE id = ?2",
            params![status, id],
        )?;
    }
    Ok(())
}

pub fn list_design_job_types() -> Result<Vec<String>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare("SELECT details FROM design_details ORDER BY id ASC")?;
    let rows = stmt.query_map([], |r| r.get(0))?;
    let mut list = Vec::new();
    for r in rows {
        if let Ok(s) = r {
            list.push(s);
        }
    }
    Ok(list)
}

pub fn add_design_job_type(details: String) -> Result<i64> {
    let conn = open_db()?;
    conn.execute(
        "INSERT OR IGNORE INTO design_details (details) VALUES (?1)",
        params![details],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn delete_design_job_type(details: &str) -> Result<()> {
    let conn = open_db()?;
    conn.execute(
        "DELETE FROM design_details WHERE LOWER(TRIM(details)) = LOWER(TRIM(?1))",
        params![details],
    )?;
    Ok(())
}

pub fn get_pending_designs_count() -> Result<i64> {
    let conn = open_db()?;
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM delivery_challans
         WHERE (design_status IN ('Not Attached', 'Partial') OR design_status IS NULL OR design_status = '')
           AND (status IS NULL OR LOWER(TRIM(status)) NOT IN ('converted', 'billed', 'cancelled'))
           AND COALESCE(TRIM(converted_invoice_no), '') = ''",
        [],
        |r| r.get(0),
    ).unwrap_or(0);
    Ok(count)
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DesignGalleryPage {
    pub items: Vec<super::search::SearchDesignItem>,
    pub total_count: usize,
    pub page: usize,
    pub page_size: usize,
    pub clients: Vec<String>,
}

pub fn list_all_design_gallery(
    search: &str,
    client_name: &str,
    source_type: &str,
    page: usize,
    page_size: usize,
) -> Result<DesignGalleryPage> {
    let conn = open_db()?;
    let q = search.trim();
    let pat = format!("%{}%", q);
    let cl = client_name.trim();
    let src = match source_type.trim() {
        "Invoice" | "Delivery" => source_type.trim(),
        _ => "",
    };
    let eff_page_size = page_size.clamp(9, 180);
    let eff_page = page.max(1);

    let cte_sql = "
        WITH all_designs AS (
            SELECT
                di.id AS id,
                COALESCE(di.file_name, '') AS file_name,
                di.details AS details,
                CAST(di.color AS TEXT) AS color,
                CAST(di.total_color AS TEXT) AS total_color,
                TRIM(di.design_image_path) AS design_image_path,
                COALESCE(dc.client_name, '') AS client_name,
                dc.id AS dc_id,
                CAST(dc.dc_no AS TEXT) AS dc_no,
                dc.date AS dc_date,
                NULL AS inv_id,
                CAST(dc.converted_invoice_no AS TEXT) AS invoice_no,
                NULL AS inv_date,
                'Delivery' AS source_type,
                COALESCE(dc.date, '') AS sort_date
            FROM delivery_items di
            JOIN delivery_challans dc ON di.dc_id = dc.id
            WHERE di.design_image_path IS NOT NULL AND TRIM(di.design_image_path) != ''

            UNION ALL

            SELECT
                ii.id AS id,
                COALESCE(ii.file_name, '') AS file_name,
                ii.details AS details,
                CAST(ii.color AS TEXT) AS color,
                CAST(ii.total_color AS TEXT) AS total_color,
                TRIM(ii.design_image_path) AS design_image_path,
                COALESCE(inv.client_name, '') AS client_name,
                NULL AS dc_id,
                CAST(ii.dc_no AS TEXT) AS dc_no,
                NULL AS dc_date,
                inv.id AS inv_id,
                CAST(inv.invoice_no AS TEXT) AS invoice_no,
                inv.date AS inv_date,
                'Invoice' AS source_type,
                COALESCE(inv.date, '') AS sort_date
            FROM invoice_items ii
            JOIN invoices inv ON ii.invoice_id = inv.id
            WHERE ii.design_image_path IS NOT NULL AND TRIM(ii.design_image_path) != ''
        )
    ";

    let filter_clause = "
        WHERE (?1 = '' OR file_name LIKE ?2 OR COALESCE(details, '') LIKE ?2 OR client_name LIKE ?2 OR COALESCE(dc_no, '') LIKE ?2 OR COALESCE(invoice_no, '') LIKE ?2)
          AND (?3 = '' OR client_name = ?3)
          AND (?4 = '' OR source_type = ?4)
    ";

    let count_sql = format!("{} SELECT COUNT(*) FROM all_designs {}", cte_sql, filter_clause);
    let total_count: i64 = conn
        .query_row(&count_sql, params![q, pat, cl, src], |r| r.get(0))
        .unwrap_or(0);
    let total_usize = total_count.max(0) as usize;

    let total_pages = if total_usize == 0 {
        1
    } else {
        (total_usize + eff_page_size - 1) / eff_page_size
    };
    let clamped_page = eff_page.min(total_pages);
    let offset = (clamped_page - 1) * eff_page_size;

    let list_sql = format!(
        "{} SELECT
            p.id, p.file_name, p.details, p.color, p.total_color, p.design_image_path, p.client_name,
            COALESCE(p.dc_id, (SELECT dc3.id FROM delivery_challans dc3 WHERE p.dc_no IS NOT NULL AND TRIM(p.dc_no) != '' AND CAST(dc3.dc_no AS TEXT) = p.dc_no LIMIT 1)) AS dc_id,
            p.dc_no, p.dc_date,
            COALESCE(p.inv_id, (SELECT i3.id FROM invoices i3 WHERE p.invoice_no IS NOT NULL AND TRIM(p.invoice_no) != '' AND CAST(i3.invoice_no AS TEXT) = p.invoice_no LIMIT 1)) AS inv_id,
            p.invoice_no, p.inv_date, p.source_type
         FROM (
            SELECT id, file_name, details, color, total_color, design_image_path, client_name,
                   dc_id, dc_no, dc_date, inv_id, invoice_no, inv_date, source_type
            FROM all_designs {}
            ORDER BY sort_date DESC, id DESC
            LIMIT ?5 OFFSET ?6
         ) p",
        cte_sql, filter_clause
    );
    let mut items = Vec::new();
    let mut stmt = conn.prepare(&list_sql)?;
    let rows = stmt.query_map(
        params![q, pat, cl, src, eff_page_size as i64, offset as i64],
        |r| {
            Ok(super::search::SearchDesignItem {
                id: r.get(0)?,
                file_name: r.get(1)?,
                details: r.get(2)?,
                color: r.get(3)?,
                total_color: r.get(4)?,
                design_image_path: r.get(5)?,
                image_preview: None,
                client_name: r.get(6)?,
                dc_id: r.get(7)?,
                dc_no: r.get(8)?,
                dc_date: r.get(9)?,
                inv_id: r.get(10)?,
                invoice_no: r.get(11)?,
                inv_date: r.get(12)?,
                source_type: r.get(13)?,
            })
        },
    )?;
    for it in rows.flatten() {
        items.push(it);
    }

    let mut clients = Vec::new();
    if let Ok(mut c_stmt) = conn.prepare(
        "SELECT DISTINCT client_name FROM (
            SELECT dc.client_name FROM delivery_items di JOIN delivery_challans dc ON di.dc_id = dc.id
            WHERE di.design_image_path IS NOT NULL AND TRIM(di.design_image_path) != '' AND COALESCE(TRIM(dc.client_name), '') != ''
            UNION
            SELECT inv.client_name FROM invoice_items ii JOIN invoices inv ON ii.invoice_id = inv.id
            WHERE ii.design_image_path IS NOT NULL AND TRIM(ii.design_image_path) != '' AND COALESCE(TRIM(inv.client_name), '') != ''
        ) ORDER BY client_name COLLATE NOCASE ASC",
    ) {
        if let Ok(c_rows) = c_stmt.query_map([], |r| r.get::<_, String>(0)) {
            for c in c_rows.flatten() {
                clients.push(c);
            }
        }
    }

    Ok(DesignGalleryPage {
        items,
        total_count: total_usize,
        page: clamped_page,
        page_size: eff_page_size,
        clients,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_list_all_design_gallery_returns_paginated_items() {
        let page1 = list_all_design_gallery("", "", "", 1, 45).expect("gallery query should succeed");
        assert!(page1.total_count > 0);
        assert_eq!(page1.page, 1);
        assert_eq!(page1.page_size, 45);
        assert!(!page1.items.is_empty());
        assert!(page1.items.len() <= 45);
        assert!(!page1.clients.is_empty());
        for item in &page1.items {
            assert!(!item.design_image_path.as_deref().unwrap_or("").is_empty());
        }
    }
}
