use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::open_db;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InvoiceHeader {
    pub id: i64,
    pub invoice_no: String,
    pub invoice_type: String,
    pub date: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub dc_nos: Option<String>,
    pub subtotal: f64,
    pub total_colors: i64,
    pub total_film_charges: f64,
    pub adjustment: f64,
    pub taxable_amount: f64,
    pub cgst_rate: f64,
    pub sgst_rate: f64,
    pub igst_rate: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub round_off: f64,
    pub grand_total: f64,
    pub amount_in_words: Option<String>,
    pub paid_amount: f64,
    pub balance_amount: f64,
    pub status: String,
    pub notes: Option<String>,
    pub design_status: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct InvoiceItemRecord {
    pub id: Option<i64>,
    pub invoice_id: Option<i64>,
    pub item_order: i64,
    pub dc_no: Option<String>,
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
    #[serde(default)]
    pub hsn_sac: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InvoiceFull {
    pub header: InvoiceHeader,
    pub items: Vec<InvoiceItemRecord>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct CreateInvoiceInput {
    pub id: Option<i64>,
    pub invoice_no: Option<String>,
    pub invoice_type: String, // "TAX" or "REGULAR"
    pub date: String,
    pub client_id: i64,
    pub client_name: String,
    pub dc_ids: Vec<i64>,     // IDs of DCs being converted
    pub is_gst: bool,
    pub cgst_rate: f64,
    pub sgst_rate: f64,
    pub igst_rate: f64,
    pub adjustment: f64,
    pub notes: Option<String>,
    pub items: Vec<InvoiceItemRecord>,
    #[serde(default)]
    pub doc_kind: Option<String>,
    #[serde(default)]
    pub order_no: Option<String>,
}

pub fn list_invoices(search: &str, status: &str, limit: usize) -> Result<Vec<InvoiceHeader>> {
    let conn = open_db()?;
    let query_pattern = format!("%{}%", search.trim());
    
    let mut sql = "SELECT id, invoice_no, invoice_type, date, client_id, client_name, dc_nos, subtotal, total_colors, total_film_charges, adjustment, taxable_amount, cgst_rate, sgst_rate, igst_rate, cgst_amount, sgst_amount, igst_amount, round_off, grand_total, amount_in_words, paid_amount, balance_amount, status, notes, design_status FROM invoices WHERE 1=1".to_string();

    if !search.trim().is_empty() {
        sql.push_str(" AND (invoice_no LIKE ?1 OR client_name LIKE ?1 OR dc_nos LIKE ?1)");
    }
    if !status.is_empty() && status != "All" {
        sql.push_str(&format!(" AND status = '{}'", status));
    }
    sql.push_str(" ORDER BY date DESC, id DESC LIMIT ?2");

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![query_pattern, limit as i64], |row| map_invoice_header(row))?;

    let mut results = Vec::new();
    for r in rows {
        if let Ok(inv) = r {
            results.push(inv);
        }
    }
    Ok(results)
}

pub fn get_invoice_by_id(id: i64) -> Result<Option<InvoiceFull>> {
    let conn = open_db()?;
    let header_sql = "SELECT id, invoice_no, invoice_type, date, client_id, client_name, dc_nos, subtotal, total_colors, total_film_charges, adjustment, taxable_amount, cgst_rate, sgst_rate, igst_rate, cgst_amount, sgst_amount, igst_amount, round_off, grand_total, amount_in_words, paid_amount, balance_amount, status, notes, design_status FROM invoices WHERE id = ?1";
    let mut stmt = conn.prepare(header_sql)?;
    let mut header_rows = stmt.query_map(params![id], |row| map_invoice_header(row))?;
    
    let header = if let Some(h) = header_rows.next() {
        h?
    } else {
        return Ok(None);
    };

    let items_sql = "SELECT id, invoice_id, COALESCE(item_order, 1), dc_no, file_name, details, format_name, COALESCE(size_w, 0.0), COALESCE(size_h, 0.0), COALESCE(color, 1), COALESCE(rate, 0.0), COALESCE(film_charge, 0.0), COALESCE(amount, 0.0), design_image_path, COALESCE(garment_type,''), COALESCE(print_method,''), COALESCE(print_position,''), COALESCE(qty,0), COALESCE(piece_rate,0.0), COALESCE(colour_rate,0.0), COALESCE(screen_count,0), COALESCE(screen_charge,0.0), COALESCE(setup_charge,0.0), COALESCE(special_ink_charge,0.0), COALESCE(size_breakdown,''), COALESCE(hsn_sac,'') FROM invoice_items WHERE invoice_id = ?1 ORDER BY item_order ASC, id ASC";
    let mut items_stmt = conn.prepare(items_sql)?;
    let item_rows = items_stmt.query_map(params![id], |row| {
        Ok(InvoiceItemRecord {
            id: Some(row.get(0)?),
            invoice_id: Some(row.get(1)?),
            item_order: row.get(2)?,
            dc_no: row.get(3)?,
            file_name: row.get(4)?,
            details: row.get(5)?,
            format_name: row.get(6)?,
            size_w: row.get(7)?,
            size_h: row.get(8)?,
            color: row.get(9)?,
            rate: row.get(10)?,
            film_charge: row.get(11)?,
            amount: row.get(12)?,
            design_image_path: row.get(13).ok(),
            garment_type: row.get(14).unwrap_or_default(),
            print_method: row.get(15).unwrap_or_default(),
            print_position: row.get(16).unwrap_or_default(),
            qty: row.get(17).unwrap_or(0),
            piece_rate: row.get(18).unwrap_or(0.0),
            colour_rate: row.get(19).unwrap_or(0.0),
            screen_count: row.get(20).unwrap_or(0),
            screen_charge: row.get(21).unwrap_or(0.0),
            setup_charge: row.get(22).unwrap_or(0.0),
            special_ink_charge: row.get(23).unwrap_or(0.0),
            size_breakdown: row.get(24).unwrap_or_default(),
            hsn_sac: row.get(25).unwrap_or_default(),
        })
    })?;

    let mut items = Vec::new();
    for it in item_rows {
        if let Ok(mut item) = it {
            if item.design_image_path.as_ref().map(|s| s.trim().is_empty()).unwrap_or(true) {
                if let Some(ref fn_name) = item.file_name {
                    let mut found_path: Option<String> = None;
                    if let Some(ref dc) = item.dc_no {
                        if !dc.trim().is_empty() {
                            let query = "SELECT di.design_image_path FROM delivery_items di JOIN delivery_challans d ON di.dc_id = d.id WHERE d.dc_no = ?1 AND di.file_name = ?2 AND di.design_image_path IS NOT NULL AND TRIM(di.design_image_path) != '' LIMIT 1";
                            found_path = conn.query_row(query, params![dc, fn_name], |r| r.get::<_, String>(0)).ok();
                        }
                    }
                    if found_path.is_none() {
                        if let Some(ref dcs) = header.dc_nos {
                            for piece in dcs.split(',') {
                                let dc_trim = piece.trim();
                                if !dc_trim.is_empty() {
                                    let query = "SELECT di.design_image_path FROM delivery_items di JOIN delivery_challans d ON di.dc_id = d.id WHERE d.dc_no = ?1 AND di.file_name = ?2 AND di.design_image_path IS NOT NULL AND TRIM(di.design_image_path) != '' LIMIT 1";
                                    if let Ok(fp) = conn.query_row(query, params![dc_trim, fn_name], |r| r.get::<_, String>(0)) {
                                        found_path = Some(fp);
                                        break;
                                    }
                                }
                            }
                        }
                    }
                    if let Some(fp) = found_path {
                        item.design_image_path = Some(fp);
                    }
                }
            }
            items.push(item);
        }
    }

    Ok(Some(InvoiceFull { header, items }))
}

pub fn get_next_invoice_number(inv_type: &str) -> Result<String> {
    let upper = inv_type.to_uppercase();
    let doc_key = if upper.contains("TAX") && !upper.contains("NON") { "TAX_INVOICE" } else { "REGULAR_INVOICE" };
    super::settings::get_next_number_for(doc_key)
}

pub fn save_invoice(input: CreateInvoiceInput) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let invoice_no = if let Some(ref num) = input.invoice_no {
        num.clone()
    } else {
        super::settings::get_next_number_for(&input.invoice_type).unwrap_or_else(|_| "1".into())
    };

    let mut subtotal: f64 = 0.0;
    let mut total_colors: i64 = 0;
    let mut total_film: f64 = 0.0;
    for it in &input.items {
        subtotal += it.amount;
        total_colors += it.color;
        total_film += it.film_charge;
    }

    let taxable_amount = (subtotal + input.adjustment).max(0.0);
    let (cgst_amount, sgst_amount, igst_amount) = if input.is_gst {
        let cgst = (taxable_amount * input.cgst_rate / 100.0 * 100.0).round() / 100.0;
        let sgst = (taxable_amount * input.sgst_rate / 100.0 * 100.0).round() / 100.0;
        let igst = (taxable_amount * input.igst_rate / 100.0 * 100.0).round() / 100.0;
        (cgst, sgst, igst)
    } else {
        (0.0, 0.0, 0.0)
    };

    let total_with_tax = taxable_amount + cgst_amount + sgst_amount + igst_amount;
    let rounded_grand_total = total_with_tax.round();
    let round_off = ((rounded_grand_total - total_with_tax) * 100.0).round() / 100.0;
    let words = crate::calc::number_to_rupees_words(rounded_grand_total);

    let dc_nos_str = {
        let mut dc_list = Vec::new();
        for item in &input.items {
            if let Some(ref dcn) = item.dc_no {
                if !dcn.trim().is_empty() && !dc_list.contains(dcn) {
                    dc_list.push(dcn.clone());
                }
            }
        }
        dc_list.join(", ")
    };

    let design_status = super::compute_design_status(
        input.items.iter().map(|it| (it.file_name.as_deref(), it.details.as_deref(), it.design_image_path.as_deref())),
    );

    let inv_id = if let Some(id) = input.id {
        tx.execute(
            "UPDATE invoices SET invoice_no = ?1, invoice_type = ?2, date = ?3, client_id = ?4, client_name = ?5,
             dc_nos = ?6, subtotal = ?7, total_colors = ?8, total_film_charges = ?9, adjustment = ?10, taxable_amount = ?11,
             cgst_rate = ?12, sgst_rate = ?13, igst_rate = ?14, cgst_amount = ?15, sgst_amount = ?16, igst_amount = ?17,
             round_off = ?18, grand_total = ?19, balance_amount = ?19 - paid_amount, amount_in_words = ?20, notes = ?21, design_status = ?22, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?23",
            params![
                invoice_no, input.invoice_type, input.date, input.client_id, input.client_name,
                dc_nos_str, subtotal, total_colors, total_film, input.adjustment, taxable_amount,
                input.cgst_rate, input.sgst_rate, input.igst_rate, cgst_amount, sgst_amount, igst_amount,
                round_off, rounded_grand_total, words, input.notes, design_status, id
            ]
        )?;
        tx.execute("DELETE FROM invoice_items WHERE invoice_id = ?1", params![id])?;
        id
    } else {
        let existing_id: Option<i64> = tx.query_row(
            "SELECT id FROM invoices WHERE invoice_no = ?1",
            params![invoice_no],
            |r| r.get(0)
        ).ok();

        if let Some(eid) = existing_id {
            tx.execute(
                "UPDATE invoices SET invoice_type = ?1, date = ?2, client_id = ?3, client_name = ?4,
                 dc_nos = ?5, subtotal = ?6, total_colors = ?7, total_film_charges = ?8, adjustment = ?9, taxable_amount = ?10,
                 cgst_rate = ?11, sgst_rate = ?12, igst_rate = ?13, cgst_amount = ?14, sgst_amount = ?15, igst_amount = ?16,
                 round_off = ?17, grand_total = ?18, balance_amount = ?18 - paid_amount, amount_in_words = ?19, notes = ?20, design_status = ?21, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?22",
                params![
                    input.invoice_type, input.date, input.client_id, input.client_name,
                    dc_nos_str, subtotal, total_colors, total_film, input.adjustment, taxable_amount,
                    input.cgst_rate, input.sgst_rate, input.igst_rate, cgst_amount, sgst_amount, igst_amount,
                    round_off, rounded_grand_total, words, input.notes, design_status, eid
                ]
            )?;
            tx.execute("DELETE FROM invoice_items WHERE invoice_id = ?1", params![eid])?;
            eid
        } else {
            tx.execute(
                "INSERT INTO invoices (invoice_no, invoice_type, date, client_id, client_name, dc_nos, subtotal, total_colors, total_film_charges, adjustment, taxable_amount, cgst_rate, sgst_rate, igst_rate, cgst_amount, sgst_amount, igst_amount, round_off, grand_total, balance_amount, amount_in_words, notes, status, design_status)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?19, ?20, ?21, 'Documented', ?22)",
                params![
                    invoice_no, input.invoice_type, input.date, input.client_id, input.client_name,
                    dc_nos_str, subtotal, total_colors, total_film, input.adjustment, taxable_amount,
                    input.cgst_rate, input.sgst_rate, input.igst_rate, cgst_amount, sgst_amount, igst_amount,
                    round_off, rounded_grand_total, words, input.notes, design_status
                ]
            )?;
            let new_id = tx.last_insert_rowid();

            // Update client current_balance (+ grand_total)
            tx.execute(
                "UPDATE clients SET current_balance = current_balance + ?1 WHERE id = ?2",
                params![rounded_grand_total, input.client_id],
            )?;

            // Record double-entry ledger debit
            tx.execute(
                "INSERT INTO ledger_entries (client_id, client_name, date, txn_type, ref_no, particulars, debit, credit, balance_after)
                 VALUES (?1, ?2, ?3, 'INVOICE', ?4, ?5, ?6, 0.0, (SELECT current_balance FROM clients WHERE id = ?1))",
                params![
                    input.client_id, input.client_name, input.date, invoice_no,
                    format!("Invoice #{} (DCs: {})", invoice_no, dc_nos_str),
                    rounded_grand_total
                ]
            )?;

            // Update sequence in document_sequences + legacy settings
            let doc_key = if input.invoice_type.to_uppercase().contains("TAX") && !input.invoice_type.to_uppercase().contains("NON") {
                "TAX_INVOICE"
            } else {
                "REGULAR_INVOICE"
            };
            super::sequences::advance_sequence_if_used(&tx, doc_key, &invoice_no);
            if input.invoice_type.to_uppercase().contains("TAX") {
                if let Ok(num_val) = invoice_no.parse::<i64>() {
                    let _ = tx.execute("UPDATE settings SET tax_invoice_no = ?1 WHERE tax_invoice_no <= ?1", [num_val + 1]);
                }
            } else {
                if let Ok(num_val) = invoice_no.parse::<i64>() {
                    let _ = tx.execute("UPDATE settings SET regular_invoice_no = ?1 WHERE regular_invoice_no <= ?1", [num_val + 1]);
                }
            }

            let doc_kind = input.doc_kind.as_deref().unwrap_or(if input.is_gst { "Tax Invoice" } else { "Regular Invoice" });
            let order_no_val = input.order_no.as_deref().unwrap_or("");
            let _ = tx.execute(
                "UPDATE invoices SET doc_kind = ?1, order_no = ?2 WHERE id = ?3",
                params![doc_kind, order_no_val, new_id],
            );

            // Auto-post double-entry accounting journal entry
            super::finance_erp::post_invoice_journal_with_conn(
                &tx,
                &input.date,
                &invoice_no,
                &input.client_name,
                taxable_amount,
                cgst_amount + sgst_amount + igst_amount,
                rounded_grand_total,
            );

            super::notifications::notify_invoice_saved(&tx, &invoice_no, &input.client_name, rounded_grand_total);

            new_id
        }
    };

    // Insert items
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
                    "Invoice",
                    &input.client_name,
                    &invoice_no,
                    effective_fn.as_deref(),
                    item.details.as_deref(),
                    idx + 1,
                    raw.trim(),
                )
            }
        });

        tx.execute(
            "INSERT INTO invoice_items (invoice_id, item_order, dc_no, file_name, details, format_name, size_w, size_h, color, rate, film_charge, amount, design_image_path,
             garment_type, print_method, print_position, qty, piece_rate, colour_rate, screen_count, screen_charge, setup_charge, special_ink_charge, size_breakdown, hsn_sac)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25)",
            params![
                inv_id, (idx + 1) as i64, item.dc_no, item.file_name, item.details, item.format_name,
                item.size_w, item.size_h, item.color, item.rate, item.film_charge, item.amount,
                final_art_path,
                item.garment_type, item.print_method, item.print_position, item.qty, item.piece_rate,
                item.colour_rate, item.screen_count, item.screen_charge, item.setup_charge,
                item.special_ink_charge, item.size_breakdown, item.hsn_sac
            ]
        )?;
    }

    // Mark converted DCs as 'Converted'
    for dc_id in input.dc_ids {
        tx.execute(
            "UPDATE delivery_challans SET status = 'Converted', converted_invoice_no = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2",
            params![invoice_no, dc_id],
        )?;
    }

    tx.commit()?;
    Ok(inv_id)
}

pub fn cancel_invoice(id: i64) -> Result<()> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let (inv_no, client_id, client_name, grand_total, status): (String, i64, String, f64, String) = tx.query_row(
        "SELECT invoice_no, client_id, client_name, grand_total, status FROM invoices WHERE id = ?1",
        params![id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
    )?;

    if status == "CANCELLED" {
        return Ok(());
    }

    // Revert client balance
    tx.execute(
        "UPDATE clients SET current_balance = current_balance - ?1 WHERE id = ?2",
        params![grand_total, client_id],
    )?;

    // Add reversal entry to ledger
    tx.execute(
        "INSERT INTO ledger_entries (client_id, client_name, date, txn_type, ref_no, particulars, debit, credit, balance_after)
         VALUES (?1, ?2, date('now'), 'CANCELLED_INVOICE', ?3, ?4, 0.0, ?5, (SELECT current_balance FROM clients WHERE id = ?1))",
        params![
            client_id, client_name, inv_no,
            format!("Cancelled Invoice #{}", inv_no),
            grand_total
        ]
    )?;

    // Revert converted DCs
    tx.execute(
        "UPDATE delivery_challans SET status = 'Not Billed', converted_invoice_no = NULL WHERE converted_invoice_no = ?1",
        params![inv_no],
    )?;

    // Update status to CANCELLED
    tx.execute("UPDATE invoices SET status = 'CANCELLED' WHERE id = ?1", params![id])?;

    tx.commit()?;
    Ok(())
}

pub fn delete_invoice(id: i64) -> Result<()> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    let row = tx.query_row(
        "SELECT invoice_no, client_name, invoice_type, client_id, grand_total, status FROM invoices WHERE id = ?1",
        params![id],
        |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, Option<i64>>(3)?, r.get::<_, f64>(4)?, r.get::<_, String>(5)?)),
    );

    if let Ok((inv_no, client_name, _inv_type, client_id, grand_total, status)) = row {
        if status != "CANCELLED" {
            if let Some(cid) = client_id {
                let _ = tx.execute(
                    "UPDATE clients SET current_balance = current_balance - ?1 WHERE id = ?2",
                    params![grand_total, cid],
                );
            }
        }

        // Delete physical image artwork directory for this invoice:
        // <design_path>/Invoice/<client_name>/<invoice_no>
        let design_root: String = tx.query_row(
            "SELECT COALESCE(design_path, '') FROM settings LIMIT 1",
            [],
            |r| r.get(0),
        ).unwrap_or_else(|_| "D:/My Invoices/designs".to_string());
        let root = if design_root.trim().is_empty() { "D:/My Invoices/designs" } else { design_root.trim() };
        let safe_client: String = client_name.chars()
            .map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' { c } else { '_' })
            .collect();
        let safe_inv: String = inv_no.chars().filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_').collect();

        let dir = std::path::PathBuf::from(root).join("Invoice").join(safe_client.trim()).join(&safe_inv);
        if dir.exists() {
            let _ = std::fs::remove_dir_all(&dir);
        }

        // Revert converted DCs to status 'Reverted'
        let _ = tx.execute(
            "UPDATE delivery_challans SET status = 'Reverted', converted_invoice_no = NULL WHERE converted_invoice_no = ?1",
            params![inv_no],
        );

        // Delete related ledger entries
        let _ = tx.execute(
            "DELETE FROM ledger_entries WHERE ref_no = ?1",
            params![inv_no],
        );

        // Delete invoice items
        tx.execute("DELETE FROM invoice_items WHERE invoice_id = ?1", params![id])?;

        // Delete invoice record
        tx.execute("DELETE FROM invoices WHERE id = ?1", params![id])?;

        // Reset continuous numbering so deleted sequence numbers are immediately reused
        let _ = tx.execute(
            "UPDATE settings SET regular_invoice_no = (SELECT COALESCE(MAX(CAST(invoice_no AS INTEGER)), 0) + 1 FROM invoices WHERE UPPER(invoice_type) NOT LIKE '%TAX%')",
            [],
        );
        let _ = tx.execute(
            "UPDATE settings SET tax_invoice_no = (SELECT COALESCE(MAX(CAST(invoice_no AS INTEGER)), 0) + 1 FROM invoices WHERE UPPER(invoice_type) LIKE '%TAX%')",
            [],
        );
    }

    tx.commit()?;
    Ok(())
}

pub fn convert_deliveries_to_invoices(dc_ids: Vec<i64>) -> Result<Vec<String>> {
    if dc_ids.is_empty() {
        return Err(rusqlite::Error::InvalidQuery);
    }
    let mut conn = open_db()?;
    let tx = conn.transaction()?;

    struct DcData {
        id: i64,
        dc_no: String,
        dc_type: String,
        date: String,
        client_id: i64,
        client_name: String,
        adjustment: f64,
        status: String,
    }
    struct DcItemData {
        file_name: String,
        details: String,
        format_name: String,
        size_w: f64,
        size_h: f64,
        color: i64,
        rate: f64,
        film_charge: f64,
        amount: f64,
        design_image_path: Option<String>,
    }

    let mut unique_ids: Vec<i64> = Vec::new();
    for id in dc_ids {
        if !unique_ids.contains(&id) {
            unique_ids.push(id);
        }
    }

    let mut dcs: Vec<DcData> = Vec::new();
    for &id in &unique_ids {
        let dc: DcData = tx.query_row(
            "SELECT id,
                    COALESCE(dc_no, ''),
                    COALESCE(dc_type, 'REGULAR'),
                    COALESCE(date, ''),
                    COALESCE(client_id, (SELECT id FROM clients WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(delivery_challans.client_name)) LIMIT 1), 0),
                    COALESCE(client_name, ''),
                    COALESCE(adjustment, 0.0),
                    COALESCE(status, '')
             FROM delivery_challans
             WHERE id = ?1",
            params![id],
            |r| Ok(DcData {
                id: r.get(0)?,
                dc_no: r.get(1)?,
                dc_type: r.get(2)?,
                date: r.get(3)?,
                client_id: r.get(4)?,
                client_name: r.get(5)?,
                adjustment: r.get(6)?,
                status: r.get(7)?,
            }),
        )?;
        if dc.status.eq_ignore_ascii_case("Converted") || dc.status.eq_ignore_ascii_case("Invoiced") || dc.status.eq_ignore_ascii_case("CANCELLED") {
            return Err(rusqlite::Error::ToSqlConversionFailure(Box::new(std::io::Error::new(
                std::io::ErrorKind::Other,
                format!("Delivery #{} is already converted or cancelled.", dc.dc_no),
            ))));
        }
        dcs.push(dc);
    }

    let first_client_id = dcs[0].client_id;
    let first_client_name = dcs[0].client_name.clone();
    for dc in &dcs {
        let same_id = first_client_id > 0 && dc.client_id > 0 && dc.client_id == first_client_id;
        let same_name = !dc.client_name.trim().is_empty()
            && dc.client_name.trim().eq_ignore_ascii_case(first_client_name.trim());
        if !(same_id || (same_name && (first_client_id == 0 || dc.client_id == 0))) {
            return Err(rusqlite::Error::ToSqlConversionFailure(Box::new(std::io::Error::new(
                std::io::ErrorKind::Other,
                "All selected deliveries must belong to the same client.",
            ))));
        }
    }

    // Order selected deliveries chronologically so invoice lines follow DC sequence
    dcs.sort_by(|a, b| a.date.cmp(&b.date).then_with(|| a.id.cmp(&b.id)));

    let any_tax_dc = dcs.iter().any(|d| {
        let t = d.dc_type.to_uppercase();
        t.contains("TAX") && !t.contains("NON")
    });
    let any_regular_dc = dcs.iter().any(|d| {
        let t = d.dc_type.to_uppercase();
        t.contains("REGULAR")
    });

    let (client_is_gst_flag, client_gstn, client_tax_type): (i64, String, String) = tx.query_row(
        "SELECT COALESCE(is_gst, 0), COALESCE(gstn, ''), COALESCE(tax_type, '') FROM clients WHERE id = ?1",
        params![first_client_id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    ).unwrap_or((0, String::new(), String::new()));

    let client_has_valid_gstn = {
        let g = client_gstn.trim().to_uppercase();
        !g.is_empty() && g != "NON GST" && g != "NONE" && g != "N/A"
    };
    let client_is_tax = (client_is_gst_flag == 1) || (client_tax_type.to_uppercase().contains("GST") && !client_tax_type.to_uppercase().contains("NON")) || client_has_valid_gstn;

    let is_gst = if any_tax_dc {
        true
    } else if any_regular_dc {
        false
    } else {
        client_is_tax
    };

    struct DcGroup {
        dc_id: i64,
        dc_no: String,
        items: Vec<DcItemData>,
    }
    let mut groups: Vec<DcGroup> = Vec::new();
    for dc in &dcs {
        let mut stmt = tx.prepare(
            "SELECT COALESCE(file_name, ''),
                    COALESCE(details, ''),
                    COALESCE(format_name, ''),
                    COALESCE(size_w, 0.0),
                    COALESCE(size_h, 0.0),
                    COALESCE(color, 1),
                    COALESCE(rate, 0.0),
                    COALESCE(film_charge, 0.0),
                    COALESCE(amount, 0.0),
                    design_image_path
             FROM delivery_items
             WHERE dc_id = ?1
             ORDER BY item_order ASC, id ASC"
        )?;
        let items: Vec<DcItemData> = stmt.query_map(params![dc.id], |r| {
            Ok(DcItemData {
                file_name: r.get(0)?,
                details: r.get(1)?,
                format_name: r.get(2)?,
                size_w: r.get(3)?,
                size_h: r.get(4)?,
                color: r.get(5)?,
                rate: r.get(6)?,
                film_charge: r.get(7)?,
                amount: r.get(8)?,
                design_image_path: r.get(9)?,
            })
        })?.collect::<Result<Vec<DcItemData>>>()?;
        groups.push(DcGroup {
            dc_id: dc.id,
            dc_no: dc.dc_no.clone(),
            items,
        });
    }

    let mut chunks: Vec<Vec<DcGroup>> = Vec::new();
    let mut current_chunk: Vec<DcGroup> = Vec::new();
    let mut current_count = 0;
    for grp in groups {
        let size = grp.items.len();
        if current_count + size > 19 && !current_chunk.is_empty() {
            chunks.push(current_chunk);
            current_chunk = vec![grp];
            current_count = size;
        } else {
            current_chunk.push(grp);
            current_count += size;
        }
    }
    if !current_chunk.is_empty() {
        chunks.push(current_chunk);
    }

    if chunks.is_empty() {
        return Err(rusqlite::Error::ToSqlConversionFailure(Box::new(std::io::Error::new(
            std::io::ErrorKind::Other,
            "Selected deliveries have no line items to convert.",
        ))));
    }

    let inv_type = if is_gst { "TAX" } else { "REGULAR" };
    let doc_key = if is_gst { "TAX_INVOICE" } else { "REGULAR_INVOICE" };
    let (seq_prefix, seq_start, seq_pad, seq_suffix): (String, i64, i64, String) = tx.query_row(
        "SELECT prefix, next_number, padding, suffix FROM document_sequences WHERE doc_key = ?1",
        params![doc_key],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
    ).unwrap_or_else(|_| ("INV-".to_string(), 1, 4, String::new()));
    let mut next_num = seq_start.max(1);

    let today: String = tx.query_row("SELECT date('now', 'localtime')", [], |r| r.get(0)).unwrap_or_else(|_| "2026-11-23".to_string());
    let mut generated_invoices: Vec<String> = Vec::new();
    let mut dc_adjustments: std::collections::HashMap<i64, f64> = dcs.iter().map(|d| (d.id, d.adjustment)).collect();

    for chunk in chunks {
        let mut inv_no_str = super::sequences::format_doc_number(&seq_prefix, next_num, seq_pad, &seq_suffix);
        while tx.query_row(
            "SELECT COUNT(1) FROM invoices WHERE invoice_no = ?1",
            params![inv_no_str],
            |r| r.get::<_, i64>(0),
        ).unwrap_or(0) > 0 {
            next_num += 1;
            inv_no_str = super::sequences::format_doc_number(&seq_prefix, next_num, seq_pad, &seq_suffix);
        }
        generated_invoices.push(inv_no_str.clone());

        let mut included_dc_nos: Vec<String> = Vec::new();
        let mut inv_adj = 0.0;

        for grp in &chunk {
            if !included_dc_nos.contains(&grp.dc_no) {
                included_dc_nos.push(grp.dc_no.clone());
            }
            if let Some(adj) = dc_adjustments.remove(&grp.dc_id) {
                inv_adj += adj;
            }
        }
        let dc_nos_str = included_dc_nos.join(", ");

        let mut subtotal = 0.0;
        let mut total_colors: i64 = 0;
        let mut total_fc = 0.0;
        let mut has_design = false;

        for grp in &chunk {
            for itm in &grp.items {
                let fmt_n = &itm.format_name;
                let is_fixed = ["A3", "A4", "Minimum", "D.Charge"].iter().any(|f| f.eq_ignore_ascii_case(fmt_n));
                let clr = (itm.color.max(1)) as f64;

                let itm_fc = if itm.film_charge > 0.0 {
                    itm.film_charge
                } else {
                    let base_fc: f64 = tx.query_row(
                        "SELECT COALESCE(film_charge, 0.0) FROM product_formats WHERE name = ?1 LIMIT 1",
                        params![fmt_n],
                        |r| r.get(0),
                    ).unwrap_or(0.0);
                    if is_fixed {
                        base_fc * clr
                    } else {
                        (itm.size_w.max(1.0) * itm.size_h.max(1.0) * base_fc * clr * 100.0).round() / 100.0
                    }
                };

                let itm_amt = if itm.amount > 0.0 {
                    itm.amount
                } else {
                    let rate = if itm.rate > 0.0 {
                        itm.rate
                    } else {
                        tx.query_row(
                            "SELECT COALESCE(default_rate, 0.0) FROM product_formats WHERE name = ?1 LIMIT 1",
                            params![fmt_n],
                            |r| r.get(0),
                        ).unwrap_or(0.0)
                    };
                    let raw = if is_fixed {
                        rate * clr
                    } else {
                        (itm.size_w * itm.size_h * rate * clr * 100.0).round() / 100.0
                    };
                    let min_charge: f64 = tx.query_row(
                        "SELECT COALESCE(minimum_charge, 0.0) FROM product_formats WHERE name = ?1 LIMIT 1",
                        params![fmt_n],
                        |r| r.get(0),
                    ).unwrap_or(0.0);
                    if min_charge > 0.0 && raw < min_charge {
                        min_charge
                    } else if raw > 0.0 {
                        raw
                    } else {
                        itm_fc
                    }
                };

                subtotal += itm_amt;
                total_colors += itm.color.max(1);
                total_fc += itm_fc;
                if itm.design_image_path.as_ref().map(|s| !s.trim().is_empty()).unwrap_or(false) {
                    has_design = true;
                }
            }
        }

        let discount = inv_adj.abs();
        let taxable_amount = (subtotal - discount).max(0.0);
        // Respect user-configured default_gst only if explicitly set; otherwise 0% (no default GST slab)
        let configured_gst: String = tx.query_row("SELECT COALESCE(default_gst, '') FROM settings LIMIT 1", [], |r| r.get(0)).unwrap_or_default();
        let (cgst_rate, sgst_rate, cgst_amt, sgst_amt, tax_name) = if is_gst && !configured_gst.trim().is_empty() && !configured_gst.eq_ignore_ascii_case("Non GST") {
            let (cr, sr): (f64, f64) = tx.query_row(
                "SELECT COALESCE(rate_cgst, 0.0), COALESCE(rate_sgst, 0.0) FROM tax_slabs WHERE name = ?1 LIMIT 1",
                params![configured_gst.trim()],
                |r| Ok((r.get(0)?, r.get(1)?)),
            ).unwrap_or((0.0, 0.0));
            let ca = (taxable_amount * (cr / 100.0) * 100.0).round() / 100.0;
            let sa = (taxable_amount * (sr / 100.0) * 100.0).round() / 100.0;
            (cr, sr, ca, sa, configured_gst.trim().to_string())
        } else {
            (0.0, 0.0, 0.0, 0.0, "".to_string())
        };

        let raw_grand = taxable_amount + cgst_amt + sgst_amt;
        let grand_total = raw_grand.round();
        let round_off = ((grand_total - raw_grand) * 100.0).round() / 100.0;
        let words_full = crate::calc::number_to_rupees_words(grand_total);
        let _ = has_design;
        let design_status = super::compute_design_status(
            chunk.iter().flat_map(|g| g.items.iter()).map(|itm| {
                (
                    Some(itm.file_name.as_str()),
                    Some(itm.details.as_str()),
                    itm.design_image_path.as_deref(),
                )
            }),
        );

        tx.execute(
            "INSERT INTO invoices (
                invoice_no, invoice_type, date, client_id, client_name, dc_nos,
                subtotal, total_colors, total_film_charges, adjustment, taxable_amount,
                tax_name, cgst_rate, sgst_rate, igst_rate, cgst_amount, sgst_amount,
                igst_amount, round_off, grand_total, amount_in_words, paid_amount,
                balance_amount, status, notes, design_status
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 0.0, ?15, ?16, 0.0, ?17, ?18, ?19, 0.0, ?20, 'Pending', '', ?21)",
            params![
                inv_no_str, inv_type, today, first_client_id, first_client_name, dc_nos_str,
                subtotal, total_colors, total_fc, -discount, taxable_amount,
                tax_name, cgst_rate, sgst_rate, cgst_amt, sgst_amt,
                round_off, grand_total, words_full, grand_total, design_status
            ],
        )?;
        let target_inv_id = tx.last_insert_rowid();

        let mut item_order = 1;
        for grp in &chunk {
            let mut last_dc_fn = String::new();
            for (r_idx, itm) in grp.items.iter().enumerate() {
                let effective_fn = super::garvi::resolve_item_artwork_label(
                    &mut last_dc_fn,
                    Some(itm.file_name.as_str()),
                    Some(itm.details.as_str()),
                );
                let d_no_cell = if r_idx == 0 { grp.dc_no.as_str() } else { "" };
                let fmt_n = &itm.format_name;
                let is_fixed = ["A3", "A4", "Minimum", "D.Charge"].iter().any(|f| f.eq_ignore_ascii_case(fmt_n));
                let clr = (itm.color.max(1)) as f64;

                let itm_fc = if itm.film_charge > 0.0 {
                    itm.film_charge
                } else {
                    let base_fc: f64 = tx.query_row(
                        "SELECT COALESCE(film_charge, 0.0) FROM product_formats WHERE name = ?1 LIMIT 1",
                        params![fmt_n],
                        |r| r.get(0),
                    ).unwrap_or(0.0);
                    if is_fixed {
                        base_fc * clr
                    } else {
                        (itm.size_w.max(1.0) * itm.size_h.max(1.0) * base_fc * clr * 100.0).round() / 100.0
                    }
                };

                let itm_amt = if itm.amount > 0.0 {
                    itm.amount
                } else {
                    let rate = if itm.rate > 0.0 {
                        itm.rate
                    } else {
                        tx.query_row(
                            "SELECT COALESCE(default_rate, 0.0) FROM product_formats WHERE name = ?1 LIMIT 1",
                            params![fmt_n],
                            |r| r.get(0),
                        ).unwrap_or(0.0)
                    };
                    let raw = if is_fixed {
                        rate * clr
                    } else {
                        (itm.size_w * itm.size_h * rate * clr * 100.0).round() / 100.0
                    };
                    let min_charge: f64 = tx.query_row(
                        "SELECT COALESCE(minimum_charge, 0.0) FROM product_formats WHERE name = ?1 LIMIT 1",
                        params![fmt_n],
                        |r| r.get(0),
                    ).unwrap_or(0.0);
                    if min_charge > 0.0 && raw < min_charge {
                        min_charge
                    } else if raw > 0.0 {
                        raw
                    } else {
                        itm_fc
                    }
                };
                let final_art_path = itm.design_image_path.as_ref().map(|raw| {
                    if raw.trim().is_empty() {
                        raw.clone()
                    } else {
                        super::garvi::persist_item_artwork(
                            &tx,
                            "Invoice",
                            &first_client_name,
                            &inv_no_str,
                            effective_fn.as_deref(),
                            Some(itm.details.as_str()),
                            item_order as usize,
                            raw.trim(),
                        )
                    }
                });

                fn opt_str(s: &str) -> Option<&str> {
                    if s.trim().is_empty() { None } else { Some(s) }
                }
                tx.execute(
                    "INSERT INTO invoice_items (
                        invoice_id, item_order, dc_no, file_name, details, format_name,
                        size_w, size_h, color, total_color, rate, film_charge, amount, design_image_path
                    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
                    params![
                        target_inv_id, item_order, d_no_cell, opt_str(&itm.file_name), opt_str(&itm.details), opt_str(&itm.format_name),
                        itm.size_w, itm.size_h, itm.color, itm.color, itm.rate, itm_fc, itm_amt,
                        final_art_path
                    ],
                )?;
                item_order += 1;
            }
        }

        // Mark only this chunk's DCs as Converted with this specific invoice number
        for grp in &chunk {
            tx.execute(
                "UPDATE delivery_challans SET status = 'Converted', converted_invoice_no = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2",
                params![inv_no_str, grp.dc_id],
            )?;
        }

        // Update Client Balance first so ledger balance_after reflects updated total
        if first_client_id > 0 {
            tx.execute(
                "UPDATE clients SET current_balance = COALESCE(current_balance, 0.0) + ?1 WHERE id = ?2",
                params![grand_total, first_client_id],
            )?;
        }

        // Ledger Entry
        let client_id_param: Option<i64> = if first_client_id > 0 { Some(first_client_id) } else { None };
        let updated_balance: f64 = if first_client_id > 0 {
            tx.query_row(
                "SELECT COALESCE(current_balance, 0.0) FROM clients WHERE id = ?1",
                params![first_client_id],
                |r| r.get(0),
            ).unwrap_or(grand_total)
        } else {
            grand_total
        };
        tx.execute(
            "INSERT INTO ledger_entries (client_id, client_name, date, txn_type, ref_no, particulars, debit, credit, balance_after)
             VALUES (?1, ?2, ?3, 'INVOICE', ?4, ?5, ?6, 0.0, ?7)",
            params![
                client_id_param, first_client_name, today, inv_no_str,
                format!("Invoice #{} (DC: {})", inv_no_str, dc_nos_str),
                grand_total, updated_balance
            ],
        )?;

        super::finance_erp::post_invoice_journal_with_conn(
            &tx,
            &today,
            &inv_no_str,
            &first_client_name,
            taxable_amount,
            cgst_amt + sgst_amt,
            grand_total,
        );

        super::notifications::notify_invoice_saved(&tx, &inv_no_str, &first_client_name, grand_total);

        next_num += 1;
    }

    let _ = tx.execute(
        "UPDATE document_sequences SET next_number = ?1, updated_at = CURRENT_TIMESTAMP WHERE doc_key = ?2 AND next_number < ?1",
        params![next_num, doc_key],
    );
    if is_gst {
        tx.execute(
            "UPDATE settings SET tax_invoice_no = ?1 WHERE tax_invoice_no IS NULL OR CAST(tax_invoice_no AS INTEGER) < ?1",
            params![next_num],
        )?;
    } else {
        tx.execute(
            "UPDATE settings SET regular_invoice_no = ?1 WHERE regular_invoice_no IS NULL OR CAST(regular_invoice_no AS INTEGER) < ?1",
            params![next_num],
        )?;
    }

    tx.commit()?;
    Ok(generated_invoices)
}

fn map_invoice_header(row: &rusqlite::Row) -> Result<InvoiceHeader> {
    Ok(InvoiceHeader {
        id: row.get(0)?,
        invoice_no: row.get(1)?,
        invoice_type: row.get(2)?,
        date: row.get(3)?,
        client_id: row.get(4)?,
        client_name: row.get(5)?,
        dc_nos: row.get(6)?,
        subtotal: row.get(7)?,
        total_colors: row.get(8)?,
        total_film_charges: row.get(9)?,
        adjustment: row.get(10)?,
        taxable_amount: row.get(11)?,
        cgst_rate: row.get(12)?,
        sgst_rate: row.get(13)?,
        igst_rate: row.get(14)?,
        cgst_amount: row.get(15)?,
        sgst_amount: row.get(16)?,
        igst_amount: row.get(17)?,
        round_off: row.get(18)?,
        grand_total: row.get(19)?,
        amount_in_words: row.get(20)?,
        paid_amount: row.get(21)?,
        balance_amount: row.get(22)?,
        status: row.get(23)?,
        notes: row.get(24)?,
        design_status: row.get(25).ok(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_convert_8_deliveries_with_null_item_fields_no_skips() {
        let conn = open_db().expect("open_db failed");
        let _ = conn.execute(
            "INSERT OR IGNORE INTO clients (id, client_name, is_gst, current_balance, tax_type) VALUES (99998, 'Test Conv 8 Client', 0, 0.0, 'Non GST')",
            [],
        );
        let prev_reg_no: i64 = conn
            .query_row("SELECT COALESCE(regular_invoice_no, 1) FROM settings LIMIT 1", [], |r| r.get(0))
            .unwrap_or(1);

        let mut dc_ids = Vec::new();
        for i in 1..=8 {
            let dc_no = format!("TEST-DC8-{}", i);
            conn.execute(
                "INSERT INTO delivery_challans (dc_no, dc_type, date, client_id, client_name, subtotal, total_colors, total_film_charges, adjustment, grand_total, status, design_status)
                 VALUES (?1, 'REGULAR', '2026-11-28', 99998, 'Test Conv 8 Client', 100.0, 1, 0.0, 0.0, 100.0, 'Not Billed', 'Not Attached')",
                params![dc_no],
            )
            .unwrap();
            let dc_id = conn.last_insert_rowid();
            dc_ids.push(dc_id);

            // Mix NULL file_name and NULL details just like real user deliveries
            let fn_val: Option<&str> = if i % 2 == 0 { None } else { Some("DesignFile") };
            let det_val: Option<&str> = if i % 3 == 0 { Some("Sleeve") } else { None };
            conn.execute(
                "INSERT INTO delivery_items (dc_id, item_order, file_name, details, format_name, size_w, size_h, color, rate, film_charge, amount)
                 VALUES (?1, 1, ?2, ?3, 'A4', 10.0, 12.0, 1, 100.0, 0.0, 100.0)",
                params![dc_id, fn_val, det_val],
            )
            .unwrap();
        }

        let inv_nos = convert_deliveries_to_invoices(dc_ids.clone()).expect("convert_deliveries_to_invoices must succeed");
        assert_eq!(inv_nos.len(), 1, "8 single-item DCs must produce 1 invoice");
        let inv_no = &inv_nos[0];

        let inv_id: i64 = conn
            .query_row("SELECT id FROM invoices WHERE invoice_no = ?1", params![inv_no], |r| r.get(0))
            .unwrap();
        let inv_full = get_invoice_by_id(inv_id).unwrap().unwrap();
        assert_eq!(inv_full.items.len(), 8, "all 8 DCs items must be included with none skipped");
        assert!((inv_full.header.grand_total - 800.0).abs() < 0.01);

        // Verify all 8 DCs are marked Converted referencing this invoice
        for dc_id in &dc_ids {
            let (st, conv): (String, Option<String>) = conn
                .query_row("SELECT status, converted_invoice_no FROM delivery_challans WHERE id = ?1", params![dc_id], |r| Ok((r.get(0)?, r.get(1)?)))
                .unwrap();
            assert_eq!(st, "Converted");
            assert_eq!(conv.as_deref(), Some(inv_no.as_str()));
        }

        // Cleanup test artifacts and restore sequence
        let _ = delete_invoice(inv_id);
        for dc_id in dc_ids {
            let _ = conn.execute("DELETE FROM delivery_items WHERE dc_id = ?1", [dc_id]);
            let _ = conn.execute("DELETE FROM delivery_challans WHERE id = ?1", [dc_id]);
        }
        let _ = conn.execute("DELETE FROM ledger_entries WHERE client_id = 99998", []);
        let _ = conn.execute("DELETE FROM clients WHERE id = 99998", []);
        let _ = conn.execute("UPDATE settings SET regular_invoice_no = ?1", [prev_reg_no]);
    }
}
