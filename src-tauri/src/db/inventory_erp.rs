use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::{open_db, sequences};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InventoryItemRecord {
    pub id: Option<i64>,
    pub sku: String,
    pub name: String,
    pub category: String,
    pub brand: String,
    pub fabric: String,
    pub gsm: i64,
    pub color: String,
    pub size: String,
    pub unit: String,
    pub current_stock: f64,
    pub reorder_level: f64,
    pub unit_cost: f64,
    pub location: String,
    pub is_active: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StockMovementRecord {
    pub id: Option<i64>,
    pub item_id: i64,
    pub item_name: String,
    pub movement_type: String, // Opening, Receipt, Issue, Return, Adjustment, Wastage, Purchase Return
    pub qty_delta: f64,
    pub balance_after: f64,
    pub unit_cost: f64,
    pub ref_type: String,
    pub ref_no: String,
    pub notes: String,
    pub movement_date: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SupplierRecord {
    pub id: Option<i64>,
    pub supplier_code: Option<String>,
    pub name: String,
    pub contact_person: String,
    pub phone: String,
    pub email: String,
    pub gstin: String,
    pub address: String,
    pub city: String,
    pub state: String,
    pub opening_balance: f64,
    pub current_balance: f64,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PurchasePoItem {
    pub id: Option<i64>,
    pub po_id: Option<i64>,
    pub inventory_item_id: Option<i64>,
    pub item_name: String,
    pub unit: String,
    pub ordered_qty: f64,
    pub received_qty: f64,
    pub unit_rate: f64,
    pub gst_rate: f64,
    pub line_total: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PurchaseOrderHeader {
    pub id: Option<i64>,
    pub po_no: Option<String>,
    pub date: String,
    pub expected_date: String,
    pub supplier_id: Option<i64>,
    pub supplier_name: String,
    pub status: String,
    pub subtotal: f64,
    pub gst_amount: f64,
    pub grand_total: f64,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PurchaseOrderFull {
    pub header: PurchaseOrderHeader,
    pub items: Vec<PurchasePoItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GoodsReceiptRecord {
    pub id: Option<i64>,
    pub grn_no: Option<String>,
    pub date: String,
    pub po_id: Option<i64>,
    pub po_no: String,
    pub supplier_id: Option<i64>,
    pub supplier_name: String,
    pub items_json: String,
    pub total_qty: f64,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PurchaseBillRecord {
    pub id: Option<i64>,
    pub bill_no: Option<String>,
    pub date: String,
    pub supplier_id: Option<i64>,
    pub supplier_name: String,
    pub po_no: String,
    pub grn_no: String,
    pub taxable_amount: f64,
    pub gst_amount: f64,
    pub grand_total: f64,
    pub paid_amount: f64,
    pub balance_amount: f64,
    pub status: String,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SupplierPaymentRecord {
    pub id: Option<i64>,
    pub pay_no: Option<String>,
    pub date: String,
    pub supplier_id: Option<i64>,
    pub supplier_name: String,
    pub bill_no: String,
    pub payment_mode: String,
    pub reference_no: String,
    pub amount: f64,
    pub notes: String,
}

pub fn list_inventory_items(search: &str, category: &str) -> Result<Vec<InventoryItemRecord>> {
    let conn = open_db()?;
    let pat = format!("%{}%", search.trim());
    let mut sql = "SELECT id, sku, name, category, COALESCE(brand,''), COALESCE(fabric,''), COALESCE(gsm,0),
                          COALESCE(color,''), COALESCE(size,''), COALESCE(unit,'Pcs'), COALESCE(current_stock,0),
                          COALESCE(reorder_level,0), COALESCE(unit_cost,0), COALESCE(location,'Main Store'), COALESCE(is_active,1)
                   FROM inventory_items WHERE is_active = 1".to_string();
    if !search.trim().is_empty() {
        sql.push_str(" AND (sku LIKE ?1 OR name LIKE ?1 OR brand LIKE ?1 OR color LIKE ?1)");
    }
    if !category.is_empty() && category != "All" {
        sql.push_str(&format!(" AND category = '{}'", category.replace('\'', "''")));
    }
    sql.push_str(" ORDER BY name ASC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = if !search.trim().is_empty() {
        stmt.query_map(params![pat], map_inv_item)?
    } else {
        stmt.query_map([], map_inv_item)?
    };
    Ok(rows.flatten().collect())
}

fn map_inv_item(r: &rusqlite::Row) -> Result<InventoryItemRecord> {
    Ok(InventoryItemRecord {
        id: Some(r.get(0)?),
        sku: r.get(1)?,
        name: r.get(2)?,
        category: r.get(3)?,
        brand: r.get(4)?,
        fabric: r.get(5)?,
        gsm: r.get(6)?,
        color: r.get(7)?,
        size: r.get(8)?,
        unit: r.get(9)?,
        current_stock: r.get(10)?,
        reorder_level: r.get(11)?,
        unit_cost: r.get(12)?,
        location: r.get(13)?,
        is_active: r.get(14)?,
    })
}

pub fn save_inventory_item(input: InventoryItemRecord) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let sku = if input.sku.trim().is_empty() {
        let next_id: i64 = tx.query_row("SELECT COALESCE(MAX(id),0)+1 FROM inventory_items", [], |r| r.get(0)).unwrap_or(1);
        format!("SKU-{:04}", next_id)
    } else {
        input.sku.trim().to_string()
    };

    let item_id = if let Some(id) = input.id {
        // Update metadata only; stock must be adjusted via stock_movements!
        tx.execute(
            "UPDATE inventory_items SET sku=?1, name=?2, category=?3, brand=?4, fabric=?5, gsm=?6,
             color=?7, size=?8, unit=?9, reorder_level=?10, unit_cost=?11, location=?12 WHERE id=?13",
            params![
                sku, input.name, input.category, input.brand, input.fabric, input.gsm,
                input.color, input.size, input.unit, input.reorder_level, input.unit_cost,
                input.location, id
            ],
        )?;
        id
    } else {
        tx.execute(
            "INSERT INTO inventory_items (sku, name, category, brand, fabric, gsm, color, size, unit,
             current_stock, reorder_level, unit_cost, location, is_active)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,1)",
            params![
                sku, input.name, input.category, input.brand, input.fabric, input.gsm,
                input.color, input.size, input.unit, input.current_stock, input.reorder_level,
                input.unit_cost, input.location
            ],
        )?;
        let new_id = tx.last_insert_rowid();
        if input.current_stock.abs() > 0.0001 {
            let today: String = tx.query_row("SELECT date('now','localtime')", [], |r| r.get(0)).unwrap_or_else(|_| "2026-12-01".into());
            tx.execute(
                "INSERT INTO stock_movements (item_id, item_name, movement_type, qty_delta, balance_after, unit_cost, ref_type, ref_no, notes, movement_date)
                 VALUES (?1, ?2, 'Opening', ?3, ?3, ?4, 'Opening', ?5, 'Initial opening stock', ?6)",
                params![new_id, input.name, input.current_stock, input.unit_cost, sku, today],
            )?;
        }
        new_id
    };
    tx.commit()?;
    Ok(item_id)
}

pub fn record_stock_movement(input: StockMovementRecord) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let (item_name, cur_stock, def_cost): (String, f64, f64) = tx.query_row(
        "SELECT name, COALESCE(current_stock, 0.0), COALESCE(unit_cost, 0.0) FROM inventory_items WHERE id = ?1",
        params![input.item_id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )?;

    let signed_delta = match input.movement_type.as_str() {
        "Issue" | "Wastage" | "Purchase Return" => -input.qty_delta.abs(),
        "Opening" | "Receipt" | "Return" => input.qty_delta.abs(),
        _ => input.qty_delta, // Adjustment can be +/-
    };
    let new_bal = (cur_stock + signed_delta).max(0.0);
    let cost = if input.unit_cost > 0.0 { input.unit_cost } else { def_cost };

    tx.execute(
        "UPDATE inventory_items SET current_stock = ?1 WHERE id = ?2",
        params![new_bal, input.item_id],
    )?;
    tx.execute(
        "INSERT INTO stock_movements (item_id, item_name, movement_type, qty_delta, balance_after, unit_cost, ref_type, ref_no, notes, movement_date)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
        params![
            input.item_id, item_name, input.movement_type, signed_delta, new_bal, cost,
            input.ref_type, input.ref_no, input.notes, input.movement_date
        ],
    )?;
    let mid = tx.last_insert_rowid();
    tx.commit()?;
    Ok(mid)
}

pub fn list_stock_movements(item_id: Option<i64>) -> Result<Vec<StockMovementRecord>> {
    let conn = open_db()?;
    let mut sql = "SELECT id, item_id, item_name, movement_type, qty_delta, balance_after, unit_cost,
                          COALESCE(ref_type,''), COALESCE(ref_no,''), COALESCE(notes,''), movement_date
                   FROM stock_movements".to_string();
    if let Some(iid) = item_id {
        sql.push_str(&format!(" WHERE item_id = {}", iid));
    }
    sql.push_str(" ORDER BY id DESC LIMIT 300");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], |r| {
        Ok(StockMovementRecord {
            id: Some(r.get(0)?),
            item_id: r.get(1)?,
            item_name: r.get(2)?,
            movement_type: r.get(3)?,
            qty_delta: r.get(4)?,
            balance_after: r.get(5)?,
            unit_cost: r.get(6)?,
            ref_type: r.get(7)?,
            ref_no: r.get(8)?,
            notes: r.get(9)?,
            movement_date: r.get(10)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn list_suppliers() -> Result<Vec<SupplierRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, supplier_code, name, COALESCE(contact_person,''), COALESCE(phone,''), COALESCE(email,''),
                COALESCE(gstin,''), COALESCE(address,''), COALESCE(city,''), COALESCE(state,''),
                COALESCE(opening_balance,0), COALESCE(current_balance,0), COALESCE(notes,'')
         FROM suppliers ORDER BY name ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(SupplierRecord {
            id: Some(r.get(0)?),
            supplier_code: Some(r.get(1)?),
            name: r.get(2)?,
            contact_person: r.get(3)?,
            phone: r.get(4)?,
            email: r.get(5)?,
            gstin: r.get(6)?,
            address: r.get(7)?,
            city: r.get(8)?,
            state: r.get(9)?,
            opening_balance: r.get(10)?,
            current_balance: r.get(11)?,
            notes: r.get(12)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_supplier(input: SupplierRecord) -> Result<i64> {
    let conn = open_db()?;
    let code = match input.supplier_code.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => {
            let n: i64 = conn.query_row("SELECT COALESCE(MAX(id),0)+1 FROM suppliers", [], |r| r.get(0)).unwrap_or(1);
            format!("SUP-{:04}", n)
        }
    };
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE suppliers SET supplier_code=?1, name=?2, contact_person=?3, phone=?4, email=?5,
             gstin=?6, address=?7, city=?8, state=?9, opening_balance=?10, notes=?11 WHERE id=?12",
            params![
                code, input.name, input.contact_person, input.phone, input.email, input.gstin,
                input.address, input.city, input.state, input.opening_balance, input.notes, id
            ],
        )?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO suppliers (supplier_code, name, contact_person, phone, email, gstin, address, city, state, opening_balance, current_balance, notes)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?10,?11)",
            params![
                code, input.name, input.contact_person, input.phone, input.email, input.gstin,
                input.address, input.city, input.state, input.opening_balance, input.notes
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }
}

pub fn list_purchase_orders() -> Result<Vec<PurchaseOrderHeader>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, po_no, date, COALESCE(expected_date,''), supplier_id, supplier_name,
                COALESCE(status,'Ordered'), COALESCE(subtotal,0), COALESCE(gst_amount,0),
                COALESCE(grand_total,0), COALESCE(notes,'')
         FROM purchase_orders ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(PurchaseOrderHeader {
            id: Some(r.get(0)?),
            po_no: Some(r.get(1)?),
            date: r.get(2)?,
            expected_date: r.get(3)?,
            supplier_id: r.get(4)?,
            supplier_name: r.get(5)?,
            status: r.get(6)?,
            subtotal: r.get(7)?,
            gst_amount: r.get(8)?,
            grand_total: r.get(9)?,
            notes: r.get(10)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_purchase_order(input: PurchaseOrderFull) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let h = input.header;
    let po_no = match h.po_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&tx, "PURCHASE_ORDER")?,
    };
    let subtotal: f64 = crate::calc::round_2(input.items.iter().map(|i| i.line_total).sum());
    let gst_amt: f64 = crate::calc::round_2(input.items.iter().map(|i| i.line_total * i.gst_rate / 100.0).sum());
    let grand = (subtotal + gst_amt).round();

    let po_id = if let Some(id) = h.id {
        tx.execute(
            "UPDATE purchase_orders SET po_no=?1, date=?2, expected_date=?3, supplier_id=?4, supplier_name=?5,
             status=?6, subtotal=?7, gst_amount=?8, grand_total=?9, notes=?10 WHERE id=?11",
            params![
                po_no, h.date, h.expected_date, h.supplier_id, h.supplier_name, h.status,
                subtotal, gst_amt, grand, h.notes, id
            ],
        )?;
        tx.execute("DELETE FROM purchase_po_items WHERE po_id = ?1", params![id])?;
        id
    } else {
        tx.execute(
            "INSERT INTO purchase_orders (po_no, date, expected_date, supplier_id, supplier_name, status, subtotal, gst_amount, grand_total, notes)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            params![
                po_no, h.date, h.expected_date, h.supplier_id, h.supplier_name, h.status,
                subtotal, gst_amt, grand, h.notes
            ],
        )?;
        sequences::advance_sequence_if_used(&tx, "PURCHASE_ORDER", &po_no);
        tx.last_insert_rowid()
    };

    for it in &input.items {
        tx.execute(
            "INSERT INTO purchase_po_items (po_id, inventory_item_id, item_name, unit, ordered_qty, received_qty, unit_rate, gst_rate, line_total)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
            params![
                po_id, it.inventory_item_id, it.item_name, it.unit, it.ordered_qty,
                it.received_qty, it.unit_rate, it.gst_rate, it.line_total
            ],
        )?;
    }
    tx.commit()?;
    Ok(po_id)
}

pub fn list_goods_receipts() -> Result<Vec<GoodsReceiptRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, grn_no, date, po_id, COALESCE(po_no,''), supplier_id, supplier_name,
                COALESCE(items_json,'[]'), COALESCE(total_qty,0), COALESCE(notes,'')
         FROM goods_receipts ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(GoodsReceiptRecord {
            id: Some(r.get(0)?),
            grn_no: Some(r.get(1)?),
            date: r.get(2)?,
            po_id: r.get(3)?,
            po_no: r.get(4)?,
            supplier_id: r.get(5)?,
            supplier_name: r.get(6)?,
            items_json: r.get(7)?,
            total_qty: r.get(8)?,
            notes: r.get(9)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_goods_receipt(input: GoodsReceiptRecord) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let grn_no = match input.grn_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&tx, "GRN")?,
    };
    tx.execute(
        "INSERT INTO goods_receipts (grn_no, date, po_id, po_no, supplier_id, supplier_name, items_json, total_qty, notes)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![
            grn_no, input.date, input.po_id, input.po_no, input.supplier_id, input.supplier_name,
            input.items_json, input.total_qty, input.notes
        ],
    )?;
    let grn_id = tx.last_insert_rowid();
    sequences::advance_sequence_if_used(&tx, "GRN", &grn_no);

    // Update stock for any items JSON entries {item_id, qty, unit_cost}
    if let Ok(arr) = serde_json::from_str::<Vec<serde_json::Value>>(&input.items_json) {
        for entry in arr {
            if let Some(iid) = entry["item_id"].as_i64() {
                let qty = entry["qty"].as_f64().unwrap_or(0.0);
                let cost = entry["unit_cost"].as_f64().unwrap_or(0.0);
                if qty > 0.0 {
                    if let Ok((iname, cur)) = tx.query_row(
                        "SELECT name, COALESCE(current_stock,0.0) FROM inventory_items WHERE id=?1",
                        params![iid],
                        |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?)),
                    ) {
                        let new_bal = cur + qty;
                        let _ = tx.execute("UPDATE inventory_items SET current_stock=?1 WHERE id=?2", params![new_bal, iid]);
                        let _ = tx.execute(
                            "INSERT INTO stock_movements (item_id, item_name, movement_type, qty_delta, balance_after, unit_cost, ref_type, ref_no, notes, movement_date)
                             VALUES (?1,?2,'Receipt',?3,?4,?5,'GRN',?6,'Goods received into store',?7)",
                            params![iid, iname, qty, new_bal, cost, grn_no, input.date],
                        );
                    }
                }
            }
        }
    }

    if !input.po_no.trim().is_empty() {
        let _ = tx.execute(
            "UPDATE purchase_orders SET status = 'Received' WHERE po_no = ?1",
            params![input.po_no],
        );
    }

    tx.commit()?;
    Ok(grn_id)
}

pub fn list_purchase_bills() -> Result<Vec<PurchaseBillRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, bill_no, date, supplier_id, supplier_name, COALESCE(po_no,''), COALESCE(grn_no,''),
                COALESCE(taxable_amount,0), COALESCE(gst_amount,0), COALESCE(grand_total,0),
                COALESCE(paid_amount,0), COALESCE(balance_amount,0), COALESCE(status,'Unpaid'), COALESCE(notes,'')
         FROM purchase_bills ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(PurchaseBillRecord {
            id: Some(r.get(0)?),
            bill_no: Some(r.get(1)?),
            date: r.get(2)?,
            supplier_id: r.get(3)?,
            supplier_name: r.get(4)?,
            po_no: r.get(5)?,
            grn_no: r.get(6)?,
            taxable_amount: r.get(7)?,
            gst_amount: r.get(8)?,
            grand_total: r.get(9)?,
            paid_amount: r.get(10)?,
            balance_amount: r.get(11)?,
            status: r.get(12)?,
            notes: r.get(13)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_purchase_bill(input: PurchaseBillRecord) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let bill_no = match input.bill_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&tx, "PURCHASE_BILL")?,
    };
    let grand = if input.grand_total > 0.0 {
        input.grand_total
    } else {
        crate::calc::round_2(input.taxable_amount + input.gst_amount)
    };
    let bal = (grand - input.paid_amount).max(0.0);
    tx.execute(
        "INSERT INTO purchase_bills (bill_no, date, supplier_id, supplier_name, po_no, grn_no,
         taxable_amount, gst_amount, grand_total, paid_amount, balance_amount, status, notes)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)",
        params![
            bill_no, input.date, input.supplier_id, input.supplier_name, input.po_no, input.grn_no,
            input.taxable_amount, input.gst_amount, grand, input.paid_amount, bal,
            if bal <= 0.01 { "Paid" } else { "Unpaid" }, input.notes
        ],
    )?;
    let id = tx.last_insert_rowid();
    sequences::advance_sequence_if_used(&tx, "PURCHASE_BILL", &bill_no);

    if let Some(sid) = input.supplier_id {
        let _ = tx.execute("UPDATE suppliers SET current_balance = COALESCE(current_balance,0)+?1 WHERE id=?2", params![bal, sid]);
    }
    super::finance_erp::post_purchase_bill_journal_with_conn(
        &tx, &input.date, &bill_no, &input.supplier_name, input.taxable_amount, input.gst_amount, grand,
    );

    tx.commit()?;
    Ok(id)
}

pub fn save_supplier_payment(input: SupplierPaymentRecord) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let pay_no = match input.pay_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => {
            let n: i64 = tx.query_row("SELECT COALESCE(MAX(id),0)+1 FROM supplier_payments", [], |r| r.get(0)).unwrap_or(1);
            format!("SPAY-{:04}", n)
        }
    };
    tx.execute(
        "INSERT INTO supplier_payments (pay_no, date, supplier_id, supplier_name, bill_no, payment_mode, reference_no, amount, notes)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![
            pay_no, input.date, input.supplier_id, input.supplier_name, input.bill_no,
            input.payment_mode, input.reference_no, input.amount, input.notes
        ],
    )?;
    let id = tx.last_insert_rowid();
    if let Some(sid) = input.supplier_id {
        let _ = tx.execute("UPDATE suppliers SET current_balance = MAX(0, COALESCE(current_balance,0)-?1) WHERE id=?2", params![input.amount, sid]);
    }
    if !input.bill_no.trim().is_empty() {
        let _ = tx.execute(
            "UPDATE purchase_bills SET paid_amount = paid_amount + ?1, balance_amount = MAX(0, grand_total - (paid_amount + ?1)),
             status = CASE WHEN grand_total - (paid_amount + ?1) <= 0.01 THEN 'Paid' ELSE 'Partial' END WHERE bill_no = ?2",
            params![input.amount, input.bill_no],
        );
    }
    super::finance_erp::post_supplier_payment_journal_with_conn(
        &tx, &input.date, &pay_no, &input.supplier_name, &input.payment_mode, input.amount,
    );
    tx.commit()?;
    Ok(id)
}
