use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ChallanHeader {
    pub id: i64,
    pub dc_no: String,
    pub dc_type: String,
    pub date: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub subtotal: f64,
    pub total_colors: i64,
    pub total_film_charges: f64,
    pub adjustment: f64,
    pub grand_total: f64,
    pub amount_in_words: Option<String>,
    pub status: String,
    pub converted_invoice_no: Option<String>,
    pub notes: Option<String>,
    pub design_status: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct ChallanItem {
    pub id: Option<i64>,
    pub dc_id: Option<i64>,
    pub item_order: i64,
    pub file_name: Option<String>,
    pub details: Option<String>,
    pub format_name: Option<String>,
    pub size_w: f64,
    pub size_h: f64,
    pub color: i64,
    pub rate: f64,
    pub film_charge: f64,
    pub amount: f64,
    pub design_image_path: Option<String>,
    #[serde(default)]
    pub garment_type: String,
    #[serde(default)]
    pub print_method: String,
    #[serde(default)]
    pub print_position: String,
    #[serde(default)]
    pub qty: i64,
    #[serde(default)]
    pub piece_rate: f64,
    #[serde(default)]
    pub colour_rate: f64,
    #[serde(default)]
    pub screen_count: i64,
    #[serde(default)]
    pub screen_charge: f64,
    #[serde(default)]
    pub setup_charge: f64,
    #[serde(default)]
    pub special_ink_charge: f64,
    #[serde(default)]
    pub size_breakdown: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ChallanFull {
    pub header: ChallanHeader,
    pub items: Vec<ChallanItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CreateChallanInput {
    pub id: Option<i64>,
    pub dc_no: Option<String>,
    pub dc_type: String, // "TAX" or "REGULAR"
    pub date: String,
    pub client_id: i64,
    pub client_name: String,
    pub adjustment: f64,
    pub notes: Option<String>,
    pub items: Vec<ChallanItem>,
}

pub fn list_challans(search: &str, status: &str, limit: usize) -> Result<Vec<ChallanHeader>> {
    let conn = open_db()?;
    let query_pattern = format!("%{}%", search.trim());
    
    let mut sql = "SELECT id, dc_no, dc_type, date, client_id, client_name, subtotal, total_colors, total_film_charges, adjustment, grand_total, amount_in_words, status, converted_invoice_no, notes, design_status FROM delivery_challans WHERE 1=1".to_string();

    if !search.trim().is_empty() {
        sql.push_str(" AND (dc_no LIKE ?1 OR client_name LIKE ?1 OR notes LIKE ?1)");
    }
    if !status.is_empty() && status != "All" {
        sql.push_str(&format!(" AND status = '{}'", status));
    }
    sql.push_str(" ORDER BY date DESC, id DESC LIMIT ?2");

    let mut stmt = conn.prepare(&sql)?;
    let mut results = Vec::new();
    let rows = stmt.query_map(params![query_pattern, limit as i64], map_header)?;
    for r in rows {
        if let Ok(c) = r {
            results.push(c);
        }
    }
    Ok(results)
}

pub fn get_unbilled_challans_for_client(client_id: i64) -> Result<Vec<ChallanHeader>> {
    let conn = open_db()?;
    let sql = "SELECT id, dc_no, dc_type, date, client_id, client_name, subtotal, total_colors, total_film_charges, adjustment, grand_total, amount_in_words, status, converted_invoice_no, notes, design_status 
               FROM delivery_challans 
               WHERE client_id = ?1 AND status != 'Converted' AND status != 'CANCELLED'
               ORDER BY date ASC, id ASC";
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map(params![client_id], |row| map_header(row))?;
    let mut results = Vec::new();
    for r in rows {
        if let Ok(c) = r {
            results.push(c);
        }
    }
    Ok(results)
}

pub fn get_challan_by_id(id: i64) -> Result<Option<ChallanFull>> {
    let conn = open_db()?;
    let header_sql = "SELECT id, dc_no, dc_type, date, client_id, client_name, subtotal, total_colors, total_film_charges, adjustment, grand_total, amount_in_words, status, converted_invoice_no, notes, design_status FROM delivery_challans WHERE id = ?1";
    let mut stmt = conn.prepare(header_sql)?;
    let mut header_rows = stmt.query_map(params![id], |row| map_header(row))?;
    
    let header = if let Some(h) = header_rows.next() {
        h?
    } else {
        return Ok(None);
    };

    let items_sql = "SELECT id, dc_id, COALESCE(item_order, 1), file_name, details, format_name, COALESCE(size_w, 0.0), COALESCE(size_h, 0.0), COALESCE(color, 1), COALESCE(rate, 0.0), COALESCE(film_charge, 0.0), COALESCE(amount, 0.0), design_image_path, COALESCE(garment_type,''), COALESCE(print_method,''), COALESCE(print_position,''), COALESCE(qty,0), COALESCE(piece_rate,0.0), COALESCE(colour_rate,0.0), COALESCE(screen_count,0), COALESCE(screen_charge,0.0), COALESCE(setup_charge,0.0), COALESCE(special_ink_charge,0.0), COALESCE(size_breakdown,'') FROM delivery_items WHERE dc_id = ?1 ORDER BY item_order ASC, id ASC";
    let mut items_stmt = conn.prepare(items_sql)?;
    let item_rows = items_stmt.query_map(params![id], |row| {
        Ok(ChallanItem {
            id: Some(row.get(0)?),
            dc_id: Some(row.get(1)?),
            item_order: row.get(2)?,
            file_name: row.get(3)?,
            details: row.get(4)?,
            format_name: row.get(5)?,
            size_w: row.get(6)?,
            size_h: row.get(7)?,
            color: row.get(8)?,
            rate: row.get(9)?,
            film_charge: row.get(10)?,
            amount: row.get(11)?,
            design_image_path: row.get(12).ok(),
            garment_type: row.get(13).unwrap_or_default(),
            print_method: row.get(14).unwrap_or_default(),
            print_position: row.get(15).unwrap_or_default(),
            qty: row.get(16).unwrap_or(0),
            piece_rate: row.get(17).unwrap_or(0.0),
            colour_rate: row.get(18).unwrap_or(0.0),
            screen_count: row.get(19).unwrap_or(0),
            screen_charge: row.get(20).unwrap_or(0.0),
            setup_charge: row.get(21).unwrap_or(0.0),
            special_ink_charge: row.get(22).unwrap_or(0.0),
            size_breakdown: row.get(23).unwrap_or_default(),
        })
    })?;

    let mut items = Vec::new();
    for it in item_rows {
        if let Ok(item) = it {
            items.push(item);
        }
    }

    Ok(Some(ChallanFull { header, items }))
}

pub fn get_next_dc_number(dc_type: &str) -> Result<String> {
    let upper = dc_type.to_uppercase();
    let doc_key = if upper.contains("TAX") && !upper.contains("NON") { "TAX_DC" } else { "REGULAR_DC" };
    super::settings::get_next_number_for(doc_key)
}

pub fn save_challan(input: CreateChallanInput) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let dc_no = if let Some(ref num) = input.dc_no {
        num.clone()
    } else {
        get_next_dc_number(&input.dc_type).unwrap_or_else(|_| "1".into())
    };

    let mut subtotal: f64 = 0.0;
    let mut total_colors: i64 = 0;
    let mut total_film: f64 = 0.0;
    for it in &input.items {
        subtotal += it.amount;
        total_colors += it.color;
        total_film += it.film_charge;
    }
    let grand_total = (subtotal + input.adjustment).max(0.0);
    let words = crate::calc::number_to_rupees_words(grand_total);

    let design_status = super::compute_design_status(
        input.items.iter().map(|it| (it.file_name.as_deref(), it.details.as_deref(), it.design_image_path.as_deref())),
    );

    let dc_id = if let Some(id) = input.id {
        tx.execute(
            "UPDATE delivery_challans SET dc_no = ?1, dc_type = ?2, date = ?3, client_id = ?4, client_name = ?5,
             subtotal = ?6, total_colors = ?7, total_film_charges = ?8, adjustment = ?9, grand_total = ?10, amount_in_words = ?11, notes = ?12, design_status = ?13, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?14",
            params![
                dc_no, input.dc_type, input.date, input.client_id, input.client_name,
                subtotal, total_colors, total_film, input.adjustment, grand_total, words, input.notes, design_status, id
            ]
        )?;
        tx.execute("DELETE FROM delivery_items WHERE dc_id = ?1", params![id])?;
        id
    } else {
        // If dc_no already exists in delivery_challans, update it smoothly
        let existing_id: Option<i64> = tx.query_row(
            "SELECT id FROM delivery_challans WHERE dc_no = ?1",
            params![dc_no],
            |r| r.get(0)
        ).ok();

        if let Some(eid) = existing_id {
            tx.execute(
                "UPDATE delivery_challans SET dc_type = ?1, date = ?2, client_id = ?3, client_name = ?4,
                 subtotal = ?5, total_colors = ?6, total_film_charges = ?7, adjustment = ?8, grand_total = ?9, amount_in_words = ?10, notes = ?11, design_status = ?12, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?13",
                params![
                    input.dc_type, input.date, input.client_id, input.client_name,
                    subtotal, total_colors, total_film, input.adjustment, grand_total, words, input.notes, design_status, eid
                ]
            )?;
            tx.execute("DELETE FROM delivery_items WHERE dc_id = ?1", params![eid])?;
            eid
        } else {
            tx.execute(
                "INSERT INTO delivery_challans (dc_no, dc_type, date, client_id, client_name, subtotal, total_colors, total_film_charges, adjustment, grand_total, amount_in_words, notes, status, design_status)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'Not Billed', ?13)",
                params![
                    dc_no, input.dc_type, input.date, input.client_id, input.client_name,
                    subtotal, total_colors, total_film, input.adjustment, grand_total, words, input.notes, design_status
                ]
            )?;
            let new_id = tx.last_insert_rowid();

            let doc_key = if input.dc_type.to_uppercase().contains("TAX") && !input.dc_type.to_uppercase().contains("NON") {
                "TAX_DC"
            } else {
                "REGULAR_DC"
            };
            super::sequences::advance_sequence_if_used(&tx, doc_key, &dc_no);

            // Increment legacy sequence in settings if integer
            if let Ok(num_val) = dc_no.parse::<i64>() {
                if input.dc_type.to_uppercase().contains("TAX") {
                    let _ = tx.execute("UPDATE settings SET tax_delivery_no = ?1 WHERE tax_delivery_no <= ?1", [num_val + 1]);
                } else {
                    let _ = tx.execute("UPDATE settings SET regular_delivery_no = ?1 WHERE regular_delivery_no <= ?1", [num_val + 1]);
                }
            }
            new_id
        }
    };

    let mut last_fn = String::new();
    for (idx, item) in input.items.iter().enumerate() {
        let effective_fn = super::garvi::resolve_item_artwork_label(
            &mut last_fn,
            item.file_name.as_deref(),
            item.details.as_deref(),
        );
        let final_art_path = item.design_image_path.as_ref().map(|raw| {
            if raw.trim().is_empty() {
                raw.clone()
            } else {
                super::garvi::persist_item_artwork(
                    &tx,
                    "delivery",
                    &input.client_name,
                    &dc_no,
                    effective_fn.as_deref(),
                    item.details.as_deref(),
                    idx + 1,
                    raw.trim(),
                )
            }
        });

        tx.execute(
            "INSERT INTO delivery_items (dc_id, item_order, file_name, details, format_name, size_w, size_h, color, rate, film_charge, amount, design_image_path,
             garment_type, print_method, print_position, qty, piece_rate, colour_rate, screen_count, screen_charge, setup_charge, special_ink_charge, size_breakdown)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)",
            params![
                dc_id, (idx + 1) as i64, item.file_name, item.details, item.format_name,
                item.size_w, item.size_h, item.color, item.rate, item.film_charge, item.amount,
                final_art_path,
                item.garment_type, item.print_method, item.print_position, item.qty, item.piece_rate,
                item.colour_rate, item.screen_count, item.screen_charge, item.setup_charge,
                item.special_ink_charge, item.size_breakdown
            ]
        )?;
    }

    tx.commit()?;
    Ok(dc_id)
}

pub fn cancel_challan(id: i64) -> std::result::Result<(), String> {
    let conn = open_db().map_err(|e| e.to_string())?;
    let converted_inv: Option<String> = conn.query_row(
        "SELECT converted_invoice_no FROM delivery_challans WHERE id = ?1",
        params![id],
        |r| r.get(0),
    ).unwrap_or(None);

    if let Some(ref inv) = converted_inv {
        if !inv.trim().is_empty() {
            return Err(format!("Cannot cancel delivery challan because it is already converted to Invoice #{}", inv));
        }
    }

    conn.execute(
        "UPDATE delivery_challans SET status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP WHERE id = ?1",
        params![id],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn delete_challan(id: i64) -> std::result::Result<(), String> {
    let mut conn = open_db().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    let row_meta: Option<(String, String, String, Option<String>, String)> = tx.query_row(
        "SELECT dc_no, client_name, dc_type, converted_invoice_no, COALESCE(status, '') FROM delivery_challans WHERE id = ?1",
        params![id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
    ).ok();

    if let Some((ref dc_no, ref client_name, _dc_type, ref converted, ref status)) = row_meta {
        let is_converted = status.eq_ignore_ascii_case("Converted") || status.eq_ignore_ascii_case("Billed") || converted.as_ref().map(|s| !s.trim().is_empty()).unwrap_or(false);
        if is_converted {
            let inv_str = converted.clone().unwrap_or_else(|| "attached".to_string());
            return Err(format!("Delivery Challan #{} is already converted to Invoice #{}. To delete this delivery, please delete Invoice #{} first.", dc_no, inv_str, inv_str));
        }

        // Delete physical image artwork directory for this delivery:
        // <design_path>/delivery/<client_name>/<dc_no>
        let design_root: String = tx.query_row(
            "SELECT COALESCE(design_path, '') FROM settings LIMIT 1",
            [],
            |r| r.get(0),
        ).unwrap_or_else(|_| "D:/My Invoices/designs".to_string());
        let root = if design_root.trim().is_empty() { "D:/My Invoices/designs" } else { design_root.trim() };
        let safe_client: String = client_name.chars()
            .map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' { c } else { '_' })
            .collect();
        let safe_dc: String = dc_no.chars().filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_').collect();

        let dir = std::path::PathBuf::from(root).join("delivery").join(safe_client.trim()).join(&safe_dc);
        if dir.exists() {
            let _ = std::fs::remove_dir_all(&dir);
        }
    }

    tx.execute("DELETE FROM delivery_items WHERE dc_id = ?1", params![id]).map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM delivery_challans WHERE id = ?1", params![id]).map_err(|e| e.to_string())?;

    // Reset continuous numbering so deleted sequence numbers are immediately reused
    let _ = tx.execute(
        "UPDATE settings SET regular_delivery_no = (SELECT COALESCE(MAX(CAST(dc_no AS INTEGER)), 0) + 1 FROM delivery_challans WHERE UPPER(dc_type) NOT LIKE '%TAX%')",
        [],
    );
    let _ = tx.execute(
        "UPDATE settings SET tax_delivery_no = (SELECT COALESCE(MAX(CAST(dc_no AS INTEGER)), 0) + 1 FROM delivery_challans WHERE UPPER(dc_type) LIKE '%TAX%')",
        [],
    );

    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

fn map_header(row: &rusqlite::Row) -> Result<ChallanHeader> {
    Ok(ChallanHeader {
        id: row.get(0)?,
        dc_no: row.get(1)?,
        dc_type: row.get(2)?,
        date: row.get(3)?,
        client_id: row.get(4)?,
        client_name: row.get(5)?,
        subtotal: row.get(6)?,
        total_colors: row.get(7)?,
        total_film_charges: row.get(8)?,
        adjustment: row.get(9)?,
        grand_total: row.get(10)?,
        amount_in_words: row.get(11)?,
        status: row.get(12)?,
        converted_invoice_no: row.get(13)?,
        notes: row.get(14)?,
        design_status: row.get(15).ok(),
    })
}
