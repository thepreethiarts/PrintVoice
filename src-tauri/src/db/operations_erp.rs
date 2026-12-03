use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::{open_db, sequences};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct QcInspectionRecord {
    pub id: Option<i64>,
    pub qc_no: Option<String>,
    pub date: String,
    pub job_card_id: Option<i64>,
    pub job_no: String,
    pub order_no: String,
    pub client_name: String,
    pub inspector: String,
    pub inspected_qty: i64,
    pub passed_qty: i64,
    pub failed_qty: i64,
    pub rework_qty: i64,
    pub rejected_qty: i64,
    pub checklist_json: String,
    pub outcome: String,
    pub remarks: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PackingRecord {
    pub id: Option<i64>,
    pub pack_no: Option<String>,
    pub date: String,
    pub order_no: String,
    pub job_no: String,
    pub client_name: String,
    pub package_count: i64,
    pub packed_qty: i64,
    pub size_breakdown: String,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DispatchRecord {
    pub id: Option<i64>,
    pub dispatch_no: Option<String>,
    pub date: String,
    pub order_no: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub dc_no: String,
    pub pack_no: String,
    pub dispatched_qty: i64,
    pub transporter: String,
    pub vehicle_no: String,
    pub tracking_no: String,
    pub delivery_address: String,
    pub status: String,
    pub notes: String,
}

pub fn list_qc_inspections() -> Result<Vec<QcInspectionRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, qc_no, date, job_card_id, COALESCE(job_no,''), COALESCE(order_no,''), client_name,
                COALESCE(inspector,''), COALESCE(inspected_qty,0), COALESCE(passed_qty,0), COALESCE(failed_qty,0),
                COALESCE(rework_qty,0), COALESCE(rejected_qty,0), COALESCE(checklist_json,'{}'),
                COALESCE(outcome,'Passed'), COALESCE(remarks,'')
         FROM qc_inspections ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(QcInspectionRecord {
            id: Some(r.get(0)?),
            qc_no: Some(r.get(1)?),
            date: r.get(2)?,
            job_card_id: r.get(3)?,
            job_no: r.get(4)?,
            order_no: r.get(5)?,
            client_name: r.get(6)?,
            inspector: r.get(7)?,
            inspected_qty: r.get(8)?,
            passed_qty: r.get(9)?,
            failed_qty: r.get(10)?,
            rework_qty: r.get(11)?,
            rejected_qty: r.get(12)?,
            checklist_json: r.get(13)?,
            outcome: r.get(14)?,
            remarks: r.get(15)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_qc_inspection(input: QcInspectionRecord) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let qc_no = match input.qc_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&tx, "QC")?,
    };
    tx.execute(
        "INSERT INTO qc_inspections (qc_no, date, job_card_id, job_no, order_no, client_name, inspector,
         inspected_qty, passed_qty, failed_qty, rework_qty, rejected_qty, checklist_json, outcome, remarks)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)",
        params![
            qc_no, input.date, input.job_card_id, input.job_no, input.order_no, input.client_name,
            input.inspector, input.inspected_qty, input.passed_qty, input.failed_qty, input.rework_qty,
            input.rejected_qty, input.checklist_json, input.outcome, input.remarks
        ],
    )?;
    let id = tx.last_insert_rowid();
    sequences::advance_sequence_if_used(&tx, "QC", &qc_no);

    if let Some(jid) = input.job_card_id {
        let next_stage = if input.outcome == "Passed" { "Completed" } else { "QC" };
        let _ = tx.execute(
            "UPDATE job_cards SET accepted_qty = ?1, rejected_qty = ?2, rework_qty = ?3, stage = ?4, updated_at = CURRENT_TIMESTAMP WHERE id = ?5",
            params![input.passed_qty, input.rejected_qty + input.failed_qty, input.rework_qty, next_stage, jid],
        );
    }

    tx.commit()?;
    Ok(id)
}

pub fn list_packing_records() -> Result<Vec<PackingRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, pack_no, date, COALESCE(order_no,''), COALESCE(job_no,''), client_name,
                COALESCE(package_count,1), COALESCE(packed_qty,0), COALESCE(size_breakdown,''), COALESCE(notes,'')
         FROM packing_records ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(PackingRecord {
            id: Some(r.get(0)?),
            pack_no: Some(r.get(1)?),
            date: r.get(2)?,
            order_no: r.get(3)?,
            job_no: r.get(4)?,
            client_name: r.get(5)?,
            package_count: r.get(6)?,
            packed_qty: r.get(7)?,
            size_breakdown: r.get(8)?,
            notes: r.get(9)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_packing_record(input: PackingRecord) -> Result<i64> {
    let conn = open_db()?;
    let pack_no = match input.pack_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&conn, "PACKING")?,
    };
    conn.execute(
        "INSERT INTO packing_records (pack_no, date, order_no, job_no, client_name, package_count, packed_qty, size_breakdown, notes)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![
            pack_no, input.date, input.order_no, input.job_no, input.client_name,
            input.package_count, input.packed_qty, input.size_breakdown, input.notes
        ],
    )?;
    sequences::advance_sequence_if_used(&conn, "PACKING", &pack_no);
    Ok(conn.last_insert_rowid())
}

pub fn list_dispatches() -> Result<Vec<DispatchRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, dispatch_no, date, COALESCE(order_no,''), client_id, client_name,
                COALESCE(dc_no,''), COALESCE(pack_no,''), COALESCE(dispatched_qty,0),
                COALESCE(transporter,''), COALESCE(vehicle_no,''), COALESCE(tracking_no,''),
                COALESCE(delivery_address,''), COALESCE(status,'Dispatched'), COALESCE(notes,'')
         FROM dispatches ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(DispatchRecord {
            id: Some(r.get(0)?),
            dispatch_no: Some(r.get(1)?),
            date: r.get(2)?,
            order_no: r.get(3)?,
            client_id: r.get(4)?,
            client_name: r.get(5)?,
            dc_no: r.get(6)?,
            pack_no: r.get(7)?,
            dispatched_qty: r.get(8)?,
            transporter: r.get(9)?,
            vehicle_no: r.get(10)?,
            tracking_no: r.get(11)?,
            delivery_address: r.get(12)?,
            status: r.get(13)?,
            notes: r.get(14)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_dispatch(input: DispatchRecord) -> Result<i64> {
    let conn = open_db()?;
    let disp_no = match input.dispatch_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&conn, "DISPATCH")?,
    };
    conn.execute(
        "INSERT INTO dispatches (dispatch_no, date, order_no, client_id, client_name, dc_no, pack_no,
         dispatched_qty, transporter, vehicle_no, tracking_no, delivery_address, status, notes)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)",
        params![
            disp_no, input.date, input.order_no, input.client_id, input.client_name, input.dc_no,
            input.pack_no, input.dispatched_qty, input.transporter, input.vehicle_no,
            input.tracking_no, input.delivery_address, input.status, input.notes
        ],
    )?;
    sequences::advance_sequence_if_used(&conn, "DISPATCH", &disp_no);
    if !input.order_no.trim().is_empty() {
        let _ = conn.execute(
            "UPDATE sales_orders SET status = 'Dispatched' WHERE order_no = ?1",
            params![input.order_no],
        );
    }
    Ok(conn.last_insert_rowid())
}
