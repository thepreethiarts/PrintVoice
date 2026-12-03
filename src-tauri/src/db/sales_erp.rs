use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::{open_db, sequences};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GarmentMaster {
    pub id: Option<i64>,
    pub sku: String,
    pub name: String,
    pub brand: String,
    pub fabric: String,
    pub gsm: i64,
    pub color: String,
    pub sizes: String,
    pub unit: String,
    pub default_cost: f64,
    pub default_price: f64,
    pub hsn_code: String,
    pub is_active: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PrintMethodRecord {
    pub id: Option<i64>,
    pub name: String,
    pub mode: String,
    pub description: String,
    pub default_piece_rate: f64,
    pub default_color_rate: f64,
    pub default_screen_rate: f64,
    pub default_setup_charge: f64,
    pub sac_code: String,
    pub is_active: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct EnquiryRecord {
    pub id: Option<i64>,
    pub enquiry_no: Option<String>,
    pub date: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub product_name: String,
    pub garment_type: String,
    pub garment_source: String,
    pub quantity: i64,
    pub colors_count: i64,
    pub positions: String,
    pub preferred_method: String,
    pub delivery_date: String,
    pub artwork_ref: String,
    pub status: String,
    pub notes: String,
    pub converted_quotation_no: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ErpQuotationItem {
    pub id: Option<i64>,
    pub quotation_id: Option<i64>,
    pub item_order: i64,
    pub product_name: String,
    pub fabric: String,
    pub gsm: i64,
    pub garment_color: String,
    pub size_breakdown: String,
    pub quantity: i64,
    pub printing_method: String,
    pub print_position: String,
    pub print_width: f64,
    pub print_height: f64,
    pub colors_count: i64,
    pub screens_count: i64,
    pub piece_rate: f64,
    pub color_rate: f64,
    pub screen_rate: f64,
    pub setup_charge: f64,
    pub special_ink_charge: f64,
    pub artwork_charge: f64,
    pub curing_packing_charge: f64,
    pub line_total: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ErpQuotationHeader {
    pub id: Option<i64>,
    pub quotation_no: Option<String>,
    pub revision_no: i64,
    pub date: String,
    pub validity_date: String,
    pub delivery_date: String,
    pub reference_no: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub enquiry_no: String,
    pub gst_slab: String,
    pub cgst_rate: f64,
    pub sgst_rate: f64,
    pub igst_rate: f64,
    pub subtotal: f64,
    pub discount: f64,
    pub taxable_value: f64,
    pub cgst_amount: f64,
    pub sgst_amount: f64,
    pub igst_amount: f64,
    pub round_off: f64,
    pub grand_total: f64,
    pub amount_in_words: String,
    pub terms: String,
    pub notes: String,
    pub status: String,
    pub converted_order_no: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ErpQuotationFull {
    pub header: ErpQuotationHeader,
    pub items: Vec<ErpQuotationItem>,
    pub revision_reason: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SalesOrderItem {
    pub id: Option<i64>,
    pub order_id: Option<i64>,
    pub item_order: i64,
    pub product_name: String,
    pub fabric: String,
    pub gsm: i64,
    pub garment_color: String,
    pub size_breakdown: String,
    pub quantity: i64,
    pub printing_method: String,
    pub print_position: String,
    pub print_width: f64,
    pub print_height: f64,
    pub colors_count: i64,
    pub screens_count: i64,
    pub piece_rate: f64,
    pub color_rate: f64,
    pub screen_rate: f64,
    pub setup_charge: f64,
    pub special_ink_charge: f64,
    pub line_total: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SalesOrderHeader {
    pub id: Option<i64>,
    pub order_no: Option<String>,
    pub date: String,
    pub delivery_date: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub quotation_no: String,
    pub order_type: String,
    pub status: String,
    pub priority: String,
    pub total_qty: i64,
    pub garment_received_qty: i64,
    pub subtotal: f64,
    pub discount: f64,
    pub gst_slab: String,
    pub tax_amount: f64,
    pub grand_total: f64,
    pub notes: String,
    pub specs_locked: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SalesOrderFull {
    pub header: SalesOrderHeader,
    pub items: Vec<SalesOrderItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CustomerMaterialReceipt {
    pub id: Option<i64>,
    pub receipt_no: String,
    pub date: String,
    pub order_id: Option<i64>,
    pub order_no: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub garment_desc: String,
    pub color: String,
    pub size_breakdown: String,
    pub received_qty: i64,
    pub damaged_qty: i64,
    pub accepted_qty: i64,
    pub remarks: String,
}

pub fn list_garment_masters() -> Result<Vec<GarmentMaster>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, COALESCE(sku,''), name, COALESCE(brand,''), COALESCE(fabric,''), COALESCE(gsm,180),
                COALESCE(color,''), COALESCE(sizes,''), COALESCE(unit,'Pcs'), COALESCE(default_cost,0),
                COALESCE(default_price,0), COALESCE(hsn_code,'6109'), COALESCE(is_active,1)
         FROM garment_masters ORDER BY name ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(GarmentMaster {
            id: Some(r.get(0)?),
            sku: r.get(1)?,
            name: r.get(2)?,
            brand: r.get(3)?,
            fabric: r.get(4)?,
            gsm: r.get(5)?,
            color: r.get(6)?,
            sizes: r.get(7)?,
            unit: r.get(8)?,
            default_cost: r.get(9)?,
            default_price: r.get(10)?,
            hsn_code: r.get(11)?,
            is_active: r.get(12)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_garment_master(input: GarmentMaster) -> Result<i64> {
    let conn = open_db()?;
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE garment_masters SET sku=?1, name=?2, brand=?3, fabric=?4, gsm=?5, color=?6, sizes=?7,
             unit=?8, default_cost=?9, default_price=?10, hsn_code=?11, is_active=?12 WHERE id=?13",
            params![
                input.sku, input.name, input.brand, input.fabric, input.gsm, input.color, input.sizes,
                input.unit, input.default_cost, input.default_price, input.hsn_code, input.is_active, id
            ],
        )?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO garment_masters (sku, name, brand, fabric, gsm, color, sizes, unit, default_cost, default_price, hsn_code, is_active)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
            params![
                input.sku, input.name, input.brand, input.fabric, input.gsm, input.color, input.sizes,
                input.unit, input.default_cost, input.default_price, input.hsn_code, input.is_active
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }
}

pub fn list_print_methods() -> Result<Vec<PrintMethodRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, name, COALESCE(mode,'Manual'), COALESCE(description,''), COALESCE(default_piece_rate,0),
                COALESCE(default_color_rate,0), COALESCE(default_screen_rate,0), COALESCE(default_setup_charge,0),
                COALESCE(sac_code,'998912'), COALESCE(is_active,1)
         FROM print_methods ORDER BY id ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(PrintMethodRecord {
            id: Some(r.get(0)?),
            name: r.get(1)?,
            mode: r.get(2)?,
            description: r.get(3)?,
            default_piece_rate: r.get(4)?,
            default_color_rate: r.get(5)?,
            default_screen_rate: r.get(6)?,
            default_setup_charge: r.get(7)?,
            sac_code: r.get(8)?,
            is_active: r.get(9)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_print_method(input: PrintMethodRecord) -> Result<i64> {
    let conn = open_db()?;
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE print_methods SET name=?1, mode=?2, description=?3, default_piece_rate=?4,
             default_color_rate=?5, default_screen_rate=?6, default_setup_charge=?7, sac_code=?8, is_active=?9 WHERE id=?10",
            params![
                input.name, input.mode, input.description, input.default_piece_rate,
                input.default_color_rate, input.default_screen_rate, input.default_setup_charge,
                input.sac_code, input.is_active, id
            ],
        )?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO print_methods (name, mode, description, default_piece_rate, default_color_rate, default_screen_rate, default_setup_charge, sac_code, is_active)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
            params![
                input.name, input.mode, input.description, input.default_piece_rate,
                input.default_color_rate, input.default_screen_rate, input.default_setup_charge,
                input.sac_code, input.is_active
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }
}

pub fn list_enquiries(search: &str, status: &str) -> Result<Vec<EnquiryRecord>> {
    let conn = open_db()?;
    let pat = format!("%{}%", search.trim());
    let mut sql = "SELECT id, enquiry_no, date, client_id, client_name, product_name, COALESCE(garment_type,''),
                          COALESCE(garment_source,'Customer-Supplied'), COALESCE(quantity,0), COALESCE(colors_count,1),
                          COALESCE(positions,''), COALESCE(preferred_method,''), COALESCE(delivery_date,''),
                          COALESCE(artwork_ref,''), COALESCE(status,'New'), COALESCE(notes,''), COALESCE(converted_quotation_no,'')
                   FROM enquiries WHERE 1=1".to_string();
    if !search.trim().is_empty() {
        sql.push_str(" AND (enquiry_no LIKE ?1 OR client_name LIKE ?1 OR product_name LIKE ?1)");
    }
    if !status.is_empty() && status != "All" {
        sql.push_str(&format!(" AND status = '{}'", status.replace('\'', "''")));
    }
    sql.push_str(" ORDER BY date DESC, id DESC");
    let mut stmt = conn.prepare(&sql)?;
    let mut out = Vec::new();
    let rows = if !search.trim().is_empty() {
        stmt.query_map(params![pat], map_enquiry_row)?
    } else {
        stmt.query_map([], map_enquiry_row)?
    };
    for r in rows.flatten() {
        out.push(r);
    }
    Ok(out)
}

fn map_enquiry_row(r: &rusqlite::Row) -> Result<EnquiryRecord> {
    Ok(EnquiryRecord {
        id: Some(r.get(0)?),
        enquiry_no: Some(r.get(1)?),
        date: r.get(2)?,
        client_id: r.get(3)?,
        client_name: r.get(4)?,
        product_name: r.get(5)?,
        garment_type: r.get(6)?,
        garment_source: r.get(7)?,
        quantity: r.get(8)?,
        colors_count: r.get(9)?,
        positions: r.get(10)?,
        preferred_method: r.get(11)?,
        delivery_date: r.get(12)?,
        artwork_ref: r.get(13)?,
        status: r.get(14)?,
        notes: r.get(15)?,
        converted_quotation_no: r.get(16)?,
    })
}

pub fn save_enquiry(input: EnquiryRecord) -> Result<i64> {
    let conn = open_db()?;
    let enq_no = match input.enquiry_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&conn, "ENQUIRY")?,
    };
    let cid = input.client_id.or_else(|| {
        conn.query_row(
            "SELECT id FROM clients WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(?1)) LIMIT 1",
            params![input.client_name],
            |r| r.get(0),
        ).ok()
    });

    if let Some(id) = input.id {
        conn.execute(
            "UPDATE enquiries SET enquiry_no=?1, date=?2, client_id=?3, client_name=?4, product_name=?5,
             garment_type=?6, garment_source=?7, quantity=?8, colors_count=?9, positions=?10,
             preferred_method=?11, delivery_date=?12, artwork_ref=?13, status=?14, notes=?15, converted_quotation_no=?16
             WHERE id=?17",
            params![
                enq_no, input.date, cid, input.client_name, input.product_name, input.garment_type,
                input.garment_source, input.quantity, input.colors_count, input.positions,
                input.preferred_method, input.delivery_date, input.artwork_ref, input.status,
                input.notes, input.converted_quotation_no, id
            ],
        )?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO enquiries (enquiry_no, date, client_id, client_name, product_name, garment_type,
             garment_source, quantity, colors_count, positions, preferred_method, delivery_date, artwork_ref,
             status, notes, converted_quotation_no)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16)",
            params![
                enq_no, input.date, cid, input.client_name, input.product_name, input.garment_type,
                input.garment_source, input.quantity, input.colors_count, input.positions,
                input.preferred_method, input.delivery_date, input.artwork_ref, input.status,
                input.notes, input.converted_quotation_no
            ],
        )?;
        sequences::advance_sequence_if_used(&conn, "ENQUIRY", &enq_no);
        Ok(conn.last_insert_rowid())
    }
}

pub fn delete_enquiry(id: i64) -> Result<()> {
    let conn = open_db()?;
    conn.execute("DELETE FROM enquiries WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn list_erp_quotations(search: &str, status: &str) -> Result<Vec<ErpQuotationHeader>> {
    let conn = open_db()?;
    let pat = format!("%{}%", search.trim());
    let mut sql = "SELECT id, quotation_no, revision_no, date, COALESCE(validity_date,''), COALESCE(delivery_date,''),
                          COALESCE(reference_no,''), client_id, client_name, COALESCE(enquiry_no,''),
                          COALESCE(gst_slab,'Non GST'), COALESCE(cgst_rate,0), COALESCE(sgst_rate,0), COALESCE(igst_rate,0),
                          COALESCE(subtotal,0), COALESCE(discount,0), COALESCE(taxable_value,0),
                          COALESCE(cgst_amount,0), COALESCE(sgst_amount,0), COALESCE(igst_amount,0),
                          COALESCE(round_off,0), COALESCE(grand_total,0), COALESCE(amount_in_words,''),
                          COALESCE(terms,''), COALESCE(notes,''), COALESCE(status,'Draft'), COALESCE(converted_order_no,'')
                   FROM erp_quotations WHERE 1=1".to_string();
    if !search.trim().is_empty() {
        sql.push_str(" AND (quotation_no LIKE ?1 OR client_name LIKE ?1 OR reference_no LIKE ?1)");
    }
    if !status.is_empty() && status != "All" {
        sql.push_str(&format!(" AND status = '{}'", status.replace('\'', "''")));
    }
    sql.push_str(" ORDER BY date DESC, id DESC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = if !search.trim().is_empty() {
        stmt.query_map(params![pat], map_erp_quotation_header)?
    } else {
        stmt.query_map([], map_erp_quotation_header)?
    };
    Ok(rows.flatten().collect())
}

fn map_erp_quotation_header(r: &rusqlite::Row) -> Result<ErpQuotationHeader> {
    Ok(ErpQuotationHeader {
        id: Some(r.get(0)?),
        quotation_no: Some(r.get(1)?),
        revision_no: r.get(2)?,
        date: r.get(3)?,
        validity_date: r.get(4)?,
        delivery_date: r.get(5)?,
        reference_no: r.get(6)?,
        client_id: r.get(7)?,
        client_name: r.get(8)?,
        enquiry_no: r.get(9)?,
        gst_slab: r.get(10)?,
        cgst_rate: r.get(11)?,
        sgst_rate: r.get(12)?,
        igst_rate: r.get(13)?,
        subtotal: r.get(14)?,
        discount: r.get(15)?,
        taxable_value: r.get(16)?,
        cgst_amount: r.get(17)?,
        sgst_amount: r.get(18)?,
        igst_amount: r.get(19)?,
        round_off: r.get(20)?,
        grand_total: r.get(21)?,
        amount_in_words: r.get(22)?,
        terms: r.get(23)?,
        notes: r.get(24)?,
        status: r.get(25)?,
        converted_order_no: r.get(26)?,
    })
}

pub fn get_erp_quotation(id: i64) -> Result<Option<ErpQuotationFull>> {
    let conn = open_db()?;
    let header = match conn.query_row(
        "SELECT id, quotation_no, revision_no, date, COALESCE(validity_date,''), COALESCE(delivery_date,''),
                COALESCE(reference_no,''), client_id, client_name, COALESCE(enquiry_no,''),
                COALESCE(gst_slab,'Non GST'), COALESCE(cgst_rate,0), COALESCE(sgst_rate,0), COALESCE(igst_rate,0),
                COALESCE(subtotal,0), COALESCE(discount,0), COALESCE(taxable_value,0),
                COALESCE(cgst_amount,0), COALESCE(sgst_amount,0), COALESCE(igst_amount,0),
                COALESCE(round_off,0), COALESCE(grand_total,0), COALESCE(amount_in_words,''),
                COALESCE(terms,''), COALESCE(notes,''), COALESCE(status,'Draft'), COALESCE(converted_order_no,'')
         FROM erp_quotations WHERE id = ?1",
        params![id],
        map_erp_quotation_header,
    ) {
        Ok(h) => h,
        Err(_) => return Ok(None),
    };

    let mut stmt = conn.prepare(
        "SELECT id, quotation_id, item_order, product_name, COALESCE(fabric,''), COALESCE(gsm,0),
                COALESCE(garment_color,''), COALESCE(size_breakdown,''), COALESCE(quantity,0),
                COALESCE(printing_method,''), COALESCE(print_position,''), COALESCE(print_width,0),
                COALESCE(print_height,0), COALESCE(colors_count,1), COALESCE(screens_count,0),
                COALESCE(piece_rate,0), COALESCE(color_rate,0), COALESCE(screen_rate,0),
                COALESCE(setup_charge,0), COALESCE(special_ink_charge,0), COALESCE(artwork_charge,0),
                COALESCE(curing_packing_charge,0), COALESCE(line_total,0)
         FROM erp_quotation_items WHERE quotation_id = ?1 ORDER BY item_order ASC, id ASC",
    )?;
    let items = stmt.query_map(params![id], |r| {
        Ok(ErpQuotationItem {
            id: Some(r.get(0)?),
            quotation_id: Some(r.get(1)?),
            item_order: r.get(2)?,
            product_name: r.get(3)?,
            fabric: r.get(4)?,
            gsm: r.get(5)?,
            garment_color: r.get(6)?,
            size_breakdown: r.get(7)?,
            quantity: r.get(8)?,
            printing_method: r.get(9)?,
            print_position: r.get(10)?,
            print_width: r.get(11)?,
            print_height: r.get(12)?,
            colors_count: r.get(13)?,
            screens_count: r.get(14)?,
            piece_rate: r.get(15)?,
            color_rate: r.get(16)?,
            screen_rate: r.get(17)?,
            setup_charge: r.get(18)?,
            special_ink_charge: r.get(19)?,
            artwork_charge: r.get(20)?,
            curing_packing_charge: r.get(21)?,
            line_total: r.get(22)?,
        })
    })?.flatten().collect();

    Ok(Some(ErpQuotationFull { header, items, revision_reason: None }))
}

pub fn save_erp_quotation(input: ErpQuotationFull) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let h = input.header;
    let qtn_no = match h.quotation_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&tx, "QUOTATION")?,
    };
    let cid = h.client_id.or_else(|| {
        tx.query_row(
            "SELECT id FROM clients WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(?1)) LIMIT 1",
            params![h.client_name],
            |r| r.get(0),
        ).ok()
    });

    let mut subtotal = 0.0;
    for it in &input.items {
        subtotal += it.line_total;
    }
    subtotal = crate::calc::round_2(subtotal);
    let taxable = crate::calc::round_2((subtotal - h.discount).max(0.0));
    let cgst_amt = crate::calc::round_2(taxable * h.cgst_rate / 100.0);
    let sgst_amt = crate::calc::round_2(taxable * h.sgst_rate / 100.0);
    let igst_amt = crate::calc::round_2(taxable * h.igst_rate / 100.0);
    let raw_total = taxable + cgst_amt + sgst_amt + igst_amt;
    let grand_total = raw_total.round();
    let round_off = crate::calc::round_2(grand_total - raw_total);
    let words = crate::calc::number_to_rupees_words(grand_total);

    let q_id = if let Some(id) = h.id {
        // Save revision snapshot before overwriting
        if let Ok(snap_json) = serde_json::to_string(&input.items) {
            let _ = tx.execute(
                "INSERT INTO erp_quotation_revisions (quotation_id, revision_no, snapshot_json, reason)
                 VALUES (?1, ?2, ?3, ?4)",
                params![id, h.revision_no, snap_json, input.revision_reason.clone().unwrap_or_default()],
            );
        }
        tx.execute(
            "UPDATE erp_quotations SET quotation_no=?1, revision_no=?2, date=?3, validity_date=?4, delivery_date=?5,
             reference_no=?6, client_id=?7, client_name=?8, enquiry_no=?9, gst_slab=?10, cgst_rate=?11,
             sgst_rate=?12, igst_rate=?13, subtotal=?14, discount=?15, taxable_value=?16, cgst_amount=?17,
             sgst_amount=?18, igst_amount=?19, round_off=?20, grand_total=?21, amount_in_words=?22,
             terms=?23, notes=?24, status=?25, updated_at=CURRENT_TIMESTAMP WHERE id=?26",
            params![
                qtn_no, h.revision_no, h.date, h.validity_date, h.delivery_date, h.reference_no, cid,
                h.client_name, h.enquiry_no, h.gst_slab, h.cgst_rate, h.sgst_rate, h.igst_rate,
                subtotal, h.discount, taxable, cgst_amt, sgst_amt, igst_amt, round_off, grand_total,
                words, h.terms, h.notes, h.status, id
            ],
        )?;
        tx.execute("DELETE FROM erp_quotation_items WHERE quotation_id = ?1", params![id])?;
        id
    } else {
        tx.execute(
            "INSERT INTO erp_quotations (quotation_no, revision_no, date, validity_date, delivery_date,
             reference_no, client_id, client_name, enquiry_no, gst_slab, cgst_rate, sgst_rate, igst_rate,
             subtotal, discount, taxable_value, cgst_amount, sgst_amount, igst_amount, round_off, grand_total,
             amount_in_words, terms, notes, status)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25)",
            params![
                qtn_no, h.revision_no.max(1), h.date, h.validity_date, h.delivery_date, h.reference_no, cid,
                h.client_name, h.enquiry_no, h.gst_slab, h.cgst_rate, h.sgst_rate, h.igst_rate,
                subtotal, h.discount, taxable, cgst_amt, sgst_amt, igst_amt, round_off, grand_total,
                words, h.terms, h.notes, h.status
            ],
        )?;
        sequences::advance_sequence_if_used(&tx, "QUOTATION", &qtn_no);
        if !h.enquiry_no.trim().is_empty() {
            let _ = tx.execute(
                "UPDATE enquiries SET status = 'Quotation Prepared', converted_quotation_no = ?1 WHERE enquiry_no = ?2",
                params![qtn_no, h.enquiry_no],
            );
        }
        tx.last_insert_rowid()
    };

    for (idx, it) in input.items.iter().enumerate() {
        tx.execute(
            "INSERT INTO erp_quotation_items (quotation_id, item_order, product_name, fabric, gsm, garment_color,
             size_breakdown, quantity, printing_method, print_position, print_width, print_height, colors_count,
             screens_count, piece_rate, color_rate, screen_rate, setup_charge, special_ink_charge,
             artwork_charge, curing_packing_charge, line_total)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22)",
            params![
                q_id, (idx + 1) as i64, it.product_name, it.fabric, it.gsm, it.garment_color,
                it.size_breakdown, it.quantity, it.printing_method, it.print_position, it.print_width,
                it.print_height, it.colors_count, it.screens_count, it.piece_rate, it.color_rate,
                it.screen_rate, it.setup_charge, it.special_ink_charge, it.artwork_charge,
                it.curing_packing_charge, it.line_total
            ],
        )?;
    }
    tx.commit()?;
    Ok(q_id)
}

pub fn delete_erp_quotation(id: i64) -> Result<()> {
    let conn = open_db()?;
    conn.execute("DELETE FROM erp_quotations WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn convert_quotation_to_order(quotation_id: i64, order_type: &str) -> Result<String> {
    let q = get_erp_quotation(quotation_id)?
        .ok_or(rusqlite::Error::QueryReturnedNoRows)?;
    let conn = open_db()?;
    let order_no = sequences::get_next_formatted_number_with_conn(&conn, "SALES_ORDER")?;
    let today: String = conn.query_row("SELECT date('now','localtime')", [], |r| r.get(0)).unwrap_or_else(|_| q.header.date.clone());
    drop(conn);

    let total_qty: i64 = q.items.iter().map(|i| i.quantity).sum();
    let tax_amount = crate::calc::round_2(q.header.cgst_amount + q.header.sgst_amount + q.header.igst_amount);
    let items: Vec<SalesOrderItem> = q.items.iter().map(|it| SalesOrderItem {
        id: None,
        order_id: None,
        item_order: it.item_order,
        product_name: it.product_name.clone(),
        fabric: it.fabric.clone(),
        gsm: it.gsm,
        garment_color: it.garment_color.clone(),
        size_breakdown: it.size_breakdown.clone(),
        quantity: it.quantity,
        printing_method: it.printing_method.clone(),
        print_position: it.print_position.clone(),
        print_width: it.print_width,
        print_height: it.print_height,
        colors_count: it.colors_count,
        screens_count: it.screens_count,
        piece_rate: it.piece_rate,
        color_rate: it.color_rate,
        screen_rate: it.screen_rate,
        setup_charge: it.setup_charge,
        special_ink_charge: it.special_ink_charge,
        line_total: it.line_total,
    }).collect();

    let so = SalesOrderFull {
        header: SalesOrderHeader {
            id: None,
            order_no: Some(order_no.clone()),
            date: today,
            delivery_date: q.header.delivery_date.clone(),
            client_id: q.header.client_id,
            client_name: q.header.client_name.clone(),
            quotation_no: q.header.quotation_no.clone().unwrap_or_default(),
            order_type: order_type.to_string(),
            status: "Confirmed".to_string(),
            priority: "Normal".to_string(),
            total_qty,
            garment_received_qty: 0,
            subtotal: q.header.subtotal,
            discount: q.header.discount,
            gst_slab: q.header.gst_slab.clone(),
            tax_amount,
            grand_total: q.header.grand_total,
            notes: q.header.notes.clone(),
            specs_locked: 0,
        },
        items,
    };
    save_sales_order(so)?;

    let conn2 = open_db()?;
    let _ = conn2.execute(
        "UPDATE erp_quotations SET status = 'Converted', converted_order_no = ?1 WHERE id = ?2",
        params![order_no, quotation_id],
    );
    if !q.header.enquiry_no.trim().is_empty() {
        let _ = conn2.execute(
            "UPDATE enquiries SET status = 'Converted' WHERE enquiry_no = ?1",
            params![q.header.enquiry_no],
        );
    }
    Ok(order_no)
}

pub fn list_sales_orders(search: &str, status: &str) -> Result<Vec<SalesOrderHeader>> {
    let conn = open_db()?;
    let pat = format!("%{}%", search.trim());
    let mut sql = "SELECT id, order_no, date, COALESCE(delivery_date,''), client_id, client_name,
                          COALESCE(quotation_no,''), COALESCE(order_type,'Customer-Supplied Garments'),
                          COALESCE(status,'Confirmed'), COALESCE(priority,'Normal'),
                          COALESCE(total_qty,0), COALESCE(garment_received_qty,0),
                          COALESCE(subtotal,0), COALESCE(discount,0), COALESCE(gst_slab,'Non GST'),
                          COALESCE(tax_amount,0), COALESCE(grand_total,0), COALESCE(notes,''), COALESCE(specs_locked,0)
                   FROM sales_orders WHERE 1=1".to_string();
    if !search.trim().is_empty() {
        sql.push_str(" AND (order_no LIKE ?1 OR client_name LIKE ?1 OR quotation_no LIKE ?1)");
    }
    if !status.is_empty() && status != "All" {
        sql.push_str(&format!(" AND status = '{}'", status.replace('\'', "''")));
    }
    sql.push_str(" ORDER BY date DESC, id DESC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = if !search.trim().is_empty() {
        stmt.query_map(params![pat], map_sales_order_header)?
    } else {
        stmt.query_map([], map_sales_order_header)?
    };
    Ok(rows.flatten().collect())
}

fn map_sales_order_header(r: &rusqlite::Row) -> Result<SalesOrderHeader> {
    Ok(SalesOrderHeader {
        id: Some(r.get(0)?),
        order_no: Some(r.get(1)?),
        date: r.get(2)?,
        delivery_date: r.get(3)?,
        client_id: r.get(4)?,
        client_name: r.get(5)?,
        quotation_no: r.get(6)?,
        order_type: r.get(7)?,
        status: r.get(8)?,
        priority: r.get(9)?,
        total_qty: r.get(10)?,
        garment_received_qty: r.get(11)?,
        subtotal: r.get(12)?,
        discount: r.get(13)?,
        gst_slab: r.get(14)?,
        tax_amount: r.get(15)?,
        grand_total: r.get(16)?,
        notes: r.get(17)?,
        specs_locked: r.get(18)?,
    })
}

pub fn get_sales_order(id: i64) -> Result<Option<SalesOrderFull>> {
    let conn = open_db()?;
    let header = match conn.query_row(
        "SELECT id, order_no, date, COALESCE(delivery_date,''), client_id, client_name,
                COALESCE(quotation_no,''), COALESCE(order_type,'Customer-Supplied Garments'),
                COALESCE(status,'Confirmed'), COALESCE(priority,'Normal'),
                COALESCE(total_qty,0), COALESCE(garment_received_qty,0),
                COALESCE(subtotal,0), COALESCE(discount,0), COALESCE(gst_slab,'Non GST'),
                COALESCE(tax_amount,0), COALESCE(grand_total,0), COALESCE(notes,''), COALESCE(specs_locked,0)
         FROM sales_orders WHERE id = ?1",
        params![id],
        map_sales_order_header,
    ) {
        Ok(h) => h,
        Err(_) => return Ok(None),
    };

    let mut stmt = conn.prepare(
        "SELECT id, order_id, item_order, product_name, COALESCE(fabric,''), COALESCE(gsm,0),
                COALESCE(garment_color,''), COALESCE(size_breakdown,''), COALESCE(quantity,0),
                COALESCE(printing_method,''), COALESCE(print_position,''), COALESCE(print_width,0),
                COALESCE(print_height,0), COALESCE(colors_count,1), COALESCE(screens_count,0),
                COALESCE(piece_rate,0), COALESCE(color_rate,0), COALESCE(screen_rate,0),
                COALESCE(setup_charge,0), COALESCE(special_ink_charge,0), COALESCE(line_total,0)
         FROM sales_order_items WHERE order_id = ?1 ORDER BY item_order ASC, id ASC",
    )?;
    let items = stmt.query_map(params![id], |r| {
        Ok(SalesOrderItem {
            id: Some(r.get(0)?),
            order_id: Some(r.get(1)?),
            item_order: r.get(2)?,
            product_name: r.get(3)?,
            fabric: r.get(4)?,
            gsm: r.get(5)?,
            garment_color: r.get(6)?,
            size_breakdown: r.get(7)?,
            quantity: r.get(8)?,
            printing_method: r.get(9)?,
            print_position: r.get(10)?,
            print_width: r.get(11)?,
            print_height: r.get(12)?,
            colors_count: r.get(13)?,
            screens_count: r.get(14)?,
            piece_rate: r.get(15)?,
            color_rate: r.get(16)?,
            screen_rate: r.get(17)?,
            setup_charge: r.get(18)?,
            special_ink_charge: r.get(19)?,
            line_total: r.get(20)?,
        })
    })?.flatten().collect();

    Ok(Some(SalesOrderFull { header, items }))
}

pub fn save_sales_order(input: SalesOrderFull) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let h = input.header;
    let order_no = match h.order_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&tx, "SALES_ORDER")?,
    };
    let cid = h.client_id.or_else(|| {
        tx.query_row(
            "SELECT id FROM clients WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(?1)) LIMIT 1",
            params![h.client_name],
            |r| r.get(0),
        ).ok()
    });
    let total_qty: i64 = input.items.iter().map(|i| i.quantity).sum();
    let subtotal: f64 = crate::calc::round_2(input.items.iter().map(|i| i.line_total).sum());
    let taxable = (subtotal - h.discount).max(0.0);
    let grand_total = (taxable + h.tax_amount).round();

    let o_id = if let Some(id) = h.id {
        tx.execute(
            "UPDATE sales_orders SET order_no=?1, date=?2, delivery_date=?3, client_id=?4, client_name=?5,
             quotation_no=?6, order_type=?7, status=?8, priority=?9, total_qty=?10, subtotal=?11, discount=?12,
             gst_slab=?13, tax_amount=?14, grand_total=?15, notes=?16, specs_locked=?17, updated_at=CURRENT_TIMESTAMP
             WHERE id=?18",
            params![
                order_no, h.date, h.delivery_date, cid, h.client_name, h.quotation_no, h.order_type,
                h.status, h.priority, total_qty, subtotal, h.discount, h.gst_slab, h.tax_amount,
                grand_total, h.notes, h.specs_locked, id
            ],
        )?;
        tx.execute("DELETE FROM sales_order_items WHERE order_id = ?1", params![id])?;
        id
    } else {
        tx.execute(
            "INSERT INTO sales_orders (order_no, date, delivery_date, client_id, client_name, quotation_no,
             order_type, status, priority, total_qty, garment_received_qty, subtotal, discount, gst_slab,
             tax_amount, grand_total, notes, specs_locked)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,0,?11,?12,?13,?14,?15,?16,?17)",
            params![
                order_no, h.date, h.delivery_date, cid, h.client_name, h.quotation_no, h.order_type,
                h.status, h.priority, total_qty, subtotal, h.discount, h.gst_slab, h.tax_amount,
                grand_total, h.notes, h.specs_locked
            ],
        )?;
        sequences::advance_sequence_if_used(&tx, "SALES_ORDER", &order_no);
        tx.last_insert_rowid()
    };

    for (idx, it) in input.items.iter().enumerate() {
        tx.execute(
            "INSERT INTO sales_order_items (order_id, item_order, product_name, fabric, gsm, garment_color,
             size_breakdown, quantity, printing_method, print_position, print_width, print_height, colors_count,
             screens_count, piece_rate, color_rate, screen_rate, setup_charge, special_ink_charge, line_total)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20)",
            params![
                o_id, (idx + 1) as i64, it.product_name, it.fabric, it.gsm, it.garment_color,
                it.size_breakdown, it.quantity, it.printing_method, it.print_position, it.print_width,
                it.print_height, it.colors_count, it.screens_count, it.piece_rate, it.color_rate,
                it.screen_rate, it.setup_charge, it.special_ink_charge, it.line_total
            ],
        )?;
    }

    tx.commit()?;
    Ok(o_id)
}

pub fn delete_sales_order(id: i64) -> Result<()> {
    let conn = open_db()?;
    conn.execute("DELETE FROM sales_orders WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn list_customer_material_receipts(order_no: Option<String>) -> Result<Vec<CustomerMaterialReceipt>> {
    let conn = open_db()?;
    let mut sql = "SELECT id, receipt_no, date, order_id, order_no, client_id, client_name,
                          garment_desc, COALESCE(color,''), COALESCE(size_breakdown,''),
                          COALESCE(received_qty,0), COALESCE(damaged_qty,0), COALESCE(accepted_qty,0), COALESCE(remarks,'')
                   FROM customer_material_receipts".to_string();
    if let Some(ref ono) = order_no {
        if !ono.trim().is_empty() {
            sql.push_str(&format!(" WHERE order_no = '{}'", ono.replace('\'', "''")));
        }
    }
    sql.push_str(" ORDER BY date DESC, id DESC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], |r| {
        Ok(CustomerMaterialReceipt {
            id: Some(r.get(0)?),
            receipt_no: r.get(1)?,
            date: r.get(2)?,
            order_id: r.get(3)?,
            order_no: r.get(4)?,
            client_id: r.get(5)?,
            client_name: r.get(6)?,
            garment_desc: r.get(7)?,
            color: r.get(8)?,
            size_breakdown: r.get(9)?,
            received_qty: r.get(10)?,
            damaged_qty: r.get(11)?,
            accepted_qty: r.get(12)?,
            remarks: r.get(13)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_customer_material_receipt(input: CustomerMaterialReceipt) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let accepted = (input.received_qty - input.damaged_qty).max(0);
    let order_id: Option<i64> = input.order_id.or_else(|| {
        tx.query_row("SELECT id FROM sales_orders WHERE order_no = ?1 LIMIT 1", params![input.order_no], |r| r.get(0)).ok()
    });
    tx.execute(
        "INSERT INTO customer_material_receipts (receipt_no, date, order_id, order_no, client_id, client_name,
         garment_desc, color, size_breakdown, received_qty, damaged_qty, accepted_qty, remarks)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)",
        params![
            input.receipt_no, input.date, order_id, input.order_no, input.client_id, input.client_name,
            input.garment_desc, input.color, input.size_breakdown, input.received_qty, input.damaged_qty,
            accepted, input.remarks
        ],
    )?;
    let id = tx.last_insert_rowid();
    if let Some(oid) = order_id {
        let _ = tx.execute(
            "UPDATE sales_orders SET garment_received_qty = (
                SELECT COALESCE(SUM(accepted_qty), 0) FROM customer_material_receipts WHERE order_id = ?1
             ) WHERE id = ?1",
            params![oid],
        );
    }
    tx.commit()?;
    Ok(id)
}
