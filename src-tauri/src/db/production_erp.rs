use rusqlite::{params, Result};
use serde::{Deserialize, Serialize};
use super::{open_db, sequences};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ErpArtworkRecord {
    pub id: Option<i64>,
    pub artwork_code: Option<String>,
    pub order_id: Option<i64>,
    pub order_no: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub title: String,
    pub file_path: String,
    pub file_format: String,
    pub width_in: f64,
    pub height_in: f64,
    pub colors_count: i64,
    pub color_names: String,
    pub positions: String,
    pub separations_ready: i64,
    pub version: i64,
    pub status: String,
    pub remarks: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ScreenRegisterRecord {
    pub id: Option<i64>,
    pub screen_code: String,
    pub mesh_count: String,
    pub frame_size: String,
    pub emulsion: String,
    pub artwork_id: Option<i64>,
    pub artwork_title: String,
    pub prep_date: String,
    pub condition: String,
    pub storage_location: String,
    pub status: String,
    pub reuse_count: i64,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MachineRegisterRecord {
    pub id: Option<i64>,
    pub machine_code: String,
    pub machine_name: String,
    pub manufacturer: String,
    pub machine_type: String,
    pub stations: i64,
    pub max_colors: i64,
    pub max_area: String,
    pub capacity_per_hr: i64,
    pub install_date: String,
    pub status: String,
    pub downtime_hours: f64,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct JobCardRecord {
    pub id: Option<i64>,
    pub job_no: Option<String>,
    pub order_id: Option<i64>,
    pub order_no: String,
    pub client_id: Option<i64>,
    pub client_name: String,
    pub product_name: String,
    pub garment_source: String,
    pub total_qty: i64,
    pub size_breakdown: String,
    pub printing_method: String,
    pub machine_id: Option<i64>,
    pub machine_name: String,
    pub artwork_id: Option<i64>,
    pub artwork_version: i64,
    pub mesh_count: String,
    pub ink_type: String,
    pub print_positions: String,
    pub color_sequence: String,
    pub squeegee_hardness: String,
    pub curing_instructions: String,
    pub registration_notes: String,
    pub priority: String,
    pub due_date: String,
    pub stage: String,
    pub issued_qty: i64,
    pub printed_qty: i64,
    pub rejected_qty: i64,
    pub rework_qty: i64,
    pub accepted_qty: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProductionSessionRecord {
    pub id: Option<i64>,
    pub session_date: String,
    pub shift: String,
    pub job_card_id: i64,
    pub job_no: String,
    pub order_no: String,
    pub machine_id: Option<i64>,
    pub machine_name: String,
    pub operator_name: String,
    pub mode: String,
    pub setup_mins: i64,
    pub run_mins: i64,
    pub downtime_mins: i64,
    pub downtime_reason: String,
    pub target_qty: i64,
    pub printed_qty: i64,
    pub rejected_qty: i64,
    pub reprint_qty: i64,
    pub accepted_qty: i64,
    pub remarks: String,
}

pub fn list_erp_artworks(search: &str) -> Result<Vec<ErpArtworkRecord>> {
    let conn = open_db()?;
    let pat = format!("%{}%", search.trim());
    let mut sql = "SELECT id, artwork_code, order_id, COALESCE(order_no,''), client_id, client_name, title,
                          COALESCE(file_path,''), COALESCE(file_format,'PNG'), COALESCE(width_in,0), COALESCE(height_in,0),
                          COALESCE(colors_count,1), COALESCE(color_names,''), COALESCE(positions,''),
                          COALESCE(separations_ready,0), COALESCE(version,1), COALESCE(status,'Received'), COALESCE(remarks,'')
                   FROM artworks WHERE 1=1".to_string();
    if !search.trim().is_empty() {
        sql.push_str(" AND (artwork_code LIKE ?1 OR client_name LIKE ?1 OR title LIKE ?1 OR order_no LIKE ?1)");
    }
    sql.push_str(" ORDER BY id DESC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = if !search.trim().is_empty() {
        stmt.query_map(params![pat], map_artwork)?
    } else {
        stmt.query_map([], map_artwork)?
    };
    Ok(rows.flatten().collect())
}

fn map_artwork(r: &rusqlite::Row) -> Result<ErpArtworkRecord> {
    Ok(ErpArtworkRecord {
        id: Some(r.get(0)?),
        artwork_code: Some(r.get(1)?),
        order_id: r.get(2)?,
        order_no: r.get(3)?,
        client_id: r.get(4)?,
        client_name: r.get(5)?,
        title: r.get(6)?,
        file_path: r.get(7)?,
        file_format: r.get(8)?,
        width_in: r.get(9)?,
        height_in: r.get(10)?,
        colors_count: r.get(11)?,
        color_names: r.get(12)?,
        positions: r.get(13)?,
        separations_ready: r.get(14)?,
        version: r.get(15)?,
        status: r.get(16)?,
        remarks: r.get(17)?,
    })
}

pub fn save_erp_artwork(input: ErpArtworkRecord) -> Result<i64> {
    let conn = open_db()?;
    let code = match input.artwork_code.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => {
            let count: i64 = conn.query_row("SELECT COALESCE(MAX(id),0)+1 FROM artworks", [], |r| r.get(0)).unwrap_or(1);
            format!("ART-{:04}", count)
        }
    };
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE artworks SET artwork_code=?1, order_id=?2, order_no=?3, client_id=?4, client_name=?5,
             title=?6, file_path=?7, file_format=?8, width_in=?9, height_in=?10, colors_count=?11,
             color_names=?12, positions=?13, separations_ready=?14, version=?15, status=?16, remarks=?17,
             updated_at=CURRENT_TIMESTAMP WHERE id=?18",
            params![
                code, input.order_id, input.order_no, input.client_id, input.client_name, input.title,
                input.file_path, input.file_format, input.width_in, input.height_in, input.colors_count,
                input.color_names, input.positions, input.separations_ready, input.version, input.status,
                input.remarks, id
            ],
        )?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO artworks (artwork_code, order_id, order_no, client_id, client_name, title,
             file_path, file_format, width_in, height_in, colors_count, color_names, positions,
             separations_ready, version, status, remarks)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17)",
            params![
                code, input.order_id, input.order_no, input.client_id, input.client_name, input.title,
                input.file_path, input.file_format, input.width_in, input.height_in, input.colors_count,
                input.color_names, input.positions, input.separations_ready, input.version.max(1),
                input.status, input.remarks
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }
}

pub fn list_screens() -> Result<Vec<ScreenRegisterRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, screen_code, COALESCE(mesh_count,'120T'), COALESCE(frame_size,''), COALESCE(emulsion,''),
                artwork_id, COALESCE(artwork_title,''), COALESCE(prep_date,''), COALESCE(condition,'Good'),
                COALESCE(storage_location,''), COALESCE(status,'Reusable'), COALESCE(reuse_count,0), COALESCE(notes,'')
         FROM screens_register ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(ScreenRegisterRecord {
            id: Some(r.get(0)?),
            screen_code: r.get(1)?,
            mesh_count: r.get(2)?,
            frame_size: r.get(3)?,
            emulsion: r.get(4)?,
            artwork_id: r.get(5)?,
            artwork_title: r.get(6)?,
            prep_date: r.get(7)?,
            condition: r.get(8)?,
            storage_location: r.get(9)?,
            status: r.get(10)?,
            reuse_count: r.get(11)?,
            notes: r.get(12)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_screen(input: ScreenRegisterRecord) -> Result<i64> {
    let conn = open_db()?;
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE screens_register SET screen_code=?1, mesh_count=?2, frame_size=?3, emulsion=?4,
             artwork_id=?5, artwork_title=?6, prep_date=?7, condition=?8, storage_location=?9,
             status=?10, reuse_count=?11, notes=?12 WHERE id=?13",
            params![
                input.screen_code, input.mesh_count, input.frame_size, input.emulsion, input.artwork_id,
                input.artwork_title, input.prep_date, input.condition, input.storage_location,
                input.status, input.reuse_count, input.notes, id
            ],
        )?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO screens_register (screen_code, mesh_count, frame_size, emulsion, artwork_id,
             artwork_title, prep_date, condition, storage_location, status, reuse_count, notes)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
            params![
                input.screen_code, input.mesh_count, input.frame_size, input.emulsion, input.artwork_id,
                input.artwork_title, input.prep_date, input.condition, input.storage_location,
                input.status, input.reuse_count, input.notes
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }
}

pub fn list_machines() -> Result<Vec<MachineRegisterRecord>> {
    let conn = open_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, machine_code, machine_name, COALESCE(manufacturer,''), COALESCE(machine_type,'Manual'),
                COALESCE(stations,4), COALESCE(max_colors,4), COALESCE(max_area,''), COALESCE(capacity_per_hr,0),
                COALESCE(install_date,''), COALESCE(status,'Active'), COALESCE(downtime_hours,0), COALESCE(notes,'')
         FROM machines_register ORDER BY id ASC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(MachineRegisterRecord {
            id: Some(r.get(0)?),
            machine_code: r.get(1)?,
            machine_name: r.get(2)?,
            manufacturer: r.get(3)?,
            machine_type: r.get(4)?,
            stations: r.get(5)?,
            max_colors: r.get(6)?,
            max_area: r.get(7)?,
            capacity_per_hr: r.get(8)?,
            install_date: r.get(9)?,
            status: r.get(10)?,
            downtime_hours: r.get(11)?,
            notes: r.get(12)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_machine(input: MachineRegisterRecord) -> Result<i64> {
    let conn = open_db()?;
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE machines_register SET machine_code=?1, machine_name=?2, manufacturer=?3, machine_type=?4,
             stations=?5, max_colors=?6, max_area=?7, capacity_per_hr=?8, install_date=?9, status=?10,
             downtime_hours=?11, notes=?12 WHERE id=?13",
            params![
                input.machine_code, input.machine_name, input.manufacturer, input.machine_type,
                input.stations, input.max_colors, input.max_area, input.capacity_per_hr,
                input.install_date, input.status, input.downtime_hours, input.notes, id
            ],
        )?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO machines_register (machine_code, machine_name, manufacturer, machine_type,
             stations, max_colors, max_area, capacity_per_hr, install_date, status, downtime_hours, notes)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
            params![
                input.machine_code, input.machine_name, input.manufacturer, input.machine_type,
                input.stations, input.max_colors, input.max_area, input.capacity_per_hr,
                input.install_date, input.status, input.downtime_hours, input.notes
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }
}

pub fn list_job_cards(search: &str, stage: &str) -> Result<Vec<JobCardRecord>> {
    let conn = open_db()?;
    let pat = format!("%{}%", search.trim());
    let mut sql = "SELECT id, job_no, order_id, COALESCE(order_no,''), client_id, client_name, product_name,
                          COALESCE(garment_source,'Customer-Supplied'), COALESCE(total_qty,0), COALESCE(size_breakdown,''),
                          COALESCE(printing_method,''), machine_id, COALESCE(machine_name,''), artwork_id,
                          COALESCE(artwork_version,1), COALESCE(mesh_count,''), COALESCE(ink_type,''),
                          COALESCE(print_positions,''), COALESCE(color_sequence,''), COALESCE(squeegee_hardness,''),
                          COALESCE(curing_instructions,''), COALESCE(registration_notes,''), COALESCE(priority,'Normal'),
                          COALESCE(due_date,''), COALESCE(stage,'Pending Setup'), COALESCE(issued_qty,0),
                          COALESCE(printed_qty,0), COALESCE(rejected_qty,0), COALESCE(rework_qty,0), COALESCE(accepted_qty,0)
                   FROM job_cards WHERE 1=1".to_string();
    if !search.trim().is_empty() {
        sql.push_str(" AND (job_no LIKE ?1 OR order_no LIKE ?1 OR client_name LIKE ?1 OR product_name LIKE ?1)");
    }
    if !stage.is_empty() && stage != "All" {
        sql.push_str(&format!(" AND stage = '{}'", stage.replace('\'', "''")));
    }
    sql.push_str(" ORDER BY id DESC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = if !search.trim().is_empty() {
        stmt.query_map(params![pat], map_job_card)?
    } else {
        stmt.query_map([], map_job_card)?
    };
    Ok(rows.flatten().collect())
}

fn map_job_card(r: &rusqlite::Row) -> Result<JobCardRecord> {
    Ok(JobCardRecord {
        id: Some(r.get(0)?),
        job_no: Some(r.get(1)?),
        order_id: r.get(2)?,
        order_no: r.get(3)?,
        client_id: r.get(4)?,
        client_name: r.get(5)?,
        product_name: r.get(6)?,
        garment_source: r.get(7)?,
        total_qty: r.get(8)?,
        size_breakdown: r.get(9)?,
        printing_method: r.get(10)?,
        machine_id: r.get(11)?,
        machine_name: r.get(12)?,
        artwork_id: r.get(13)?,
        artwork_version: r.get(14)?,
        mesh_count: r.get(15)?,
        ink_type: r.get(16)?,
        print_positions: r.get(17)?,
        color_sequence: r.get(18)?,
        squeegee_hardness: r.get(19)?,
        curing_instructions: r.get(20)?,
        registration_notes: r.get(21)?,
        priority: r.get(22)?,
        due_date: r.get(23)?,
        stage: r.get(24)?,
        issued_qty: r.get(25)?,
        printed_qty: r.get(26)?,
        rejected_qty: r.get(27)?,
        rework_qty: r.get(28)?,
        accepted_qty: r.get(29)?,
    })
}

pub fn save_job_card(input: JobCardRecord) -> Result<i64> {
    let conn = open_db()?;
    let job_no = match input.job_no.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => sequences::get_next_formatted_number_with_conn(&conn, "JOB_CARD")?,
    };
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE job_cards SET job_no=?1, order_id=?2, order_no=?3, client_id=?4, client_name=?5,
             product_name=?6, garment_source=?7, total_qty=?8, size_breakdown=?9, printing_method=?10,
             machine_id=?11, machine_name=?12, artwork_id=?13, artwork_version=?14, mesh_count=?15,
             ink_type=?16, print_positions=?17, color_sequence=?18, squeegee_hardness=?19,
             curing_instructions=?20, registration_notes=?21, priority=?22, due_date=?23, stage=?24,
             issued_qty=?25, updated_at=CURRENT_TIMESTAMP WHERE id=?26",
            params![
                job_no, input.order_id, input.order_no, input.client_id, input.client_name,
                input.product_name, input.garment_source, input.total_qty, input.size_breakdown,
                input.printing_method, input.machine_id, input.machine_name, input.artwork_id,
                input.artwork_version, input.mesh_count, input.ink_type, input.print_positions,
                input.color_sequence, input.squeegee_hardness, input.curing_instructions,
                input.registration_notes, input.priority, input.due_date, input.stage,
                input.issued_qty, id
            ],
        )?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO job_cards (job_no, order_id, order_no, client_id, client_name, product_name,
             garment_source, total_qty, size_breakdown, printing_method, machine_id, machine_name,
             artwork_id, artwork_version, mesh_count, ink_type, print_positions, color_sequence,
             squeegee_hardness, curing_instructions, registration_notes, priority, due_date, stage, issued_qty)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25)",
            params![
                job_no, input.order_id, input.order_no, input.client_id, input.client_name,
                input.product_name, input.garment_source, input.total_qty, input.size_breakdown,
                input.printing_method, input.machine_id, input.machine_name, input.artwork_id,
                input.artwork_version.max(1), input.mesh_count, input.ink_type, input.print_positions,
                input.color_sequence, input.squeegee_hardness, input.curing_instructions,
                input.registration_notes, input.priority, input.due_date, input.stage, input.issued_qty
            ],
        )?;
        sequences::advance_sequence_if_used(&conn, "JOB_CARD", &job_no);
        // Protect Sales Order specs once production job card is created
        if !input.order_no.trim().is_empty() {
            let _ = conn.execute(
                "UPDATE sales_orders SET specs_locked = 1, status = 'In Production' WHERE order_no = ?1",
                params![input.order_no],
            );
        }
        Ok(conn.last_insert_rowid())
    }
}

pub fn update_job_card_stage(id: i64, stage: &str) -> Result<()> {
    let conn = open_db()?;
    conn.execute(
        "UPDATE job_cards SET stage = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2",
        params![stage, id],
    )?;
    Ok(())
}

pub fn list_production_sessions(job_card_id: Option<i64>) -> Result<Vec<ProductionSessionRecord>> {
    let conn = open_db()?;
    let mut sql = "SELECT id, session_date, COALESCE(shift,'Day'), job_card_id, job_no, COALESCE(order_no,''),
                          machine_id, COALESCE(machine_name,''), COALESCE(operator_name,''), COALESCE(mode,'Manual'),
                          COALESCE(setup_mins,0), COALESCE(run_mins,0), COALESCE(downtime_mins,0),
                          COALESCE(downtime_reason,''), COALESCE(target_qty,0), COALESCE(printed_qty,0),
                          COALESCE(rejected_qty,0), COALESCE(reprint_qty,0), COALESCE(accepted_qty,0), COALESCE(remarks,'')
                   FROM production_sessions".to_string();
    if let Some(jid) = job_card_id {
        sql.push_str(&format!(" WHERE job_card_id = {}", jid));
    }
    sql.push_str(" ORDER BY session_date DESC, id DESC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], |r| {
        Ok(ProductionSessionRecord {
            id: Some(r.get(0)?),
            session_date: r.get(1)?,
            shift: r.get(2)?,
            job_card_id: r.get(3)?,
            job_no: r.get(4)?,
            order_no: r.get(5)?,
            machine_id: r.get(6)?,
            machine_name: r.get(7)?,
            operator_name: r.get(8)?,
            mode: r.get(9)?,
            setup_mins: r.get(10)?,
            run_mins: r.get(11)?,
            downtime_mins: r.get(12)?,
            downtime_reason: r.get(13)?,
            target_qty: r.get(14)?,
            printed_qty: r.get(15)?,
            rejected_qty: r.get(16)?,
            reprint_qty: r.get(17)?,
            accepted_qty: r.get(18)?,
            remarks: r.get(19)?,
        })
    })?;
    Ok(rows.flatten().collect())
}

pub fn save_production_session(input: ProductionSessionRecord) -> Result<i64> {
    let mut conn = open_db()?;
    let tx = conn.transaction()?;
    let accepted = if input.accepted_qty > 0 {
        input.accepted_qty
    } else {
        (input.printed_qty - input.rejected_qty).max(0)
    };
    tx.execute(
        "INSERT INTO production_sessions (session_date, shift, job_card_id, job_no, order_no, machine_id,
         machine_name, operator_name, mode, setup_mins, run_mins, downtime_mins, downtime_reason,
         target_qty, printed_qty, rejected_qty, reprint_qty, accepted_qty, remarks)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19)",
        params![
            input.session_date, input.shift, input.job_card_id, input.job_no, input.order_no,
            input.machine_id, input.machine_name, input.operator_name, input.mode, input.setup_mins,
            input.run_mins, input.downtime_mins, input.downtime_reason, input.target_qty,
            input.printed_qty, input.rejected_qty, input.reprint_qty, accepted, input.remarks
        ],
    )?;
    let sid = tx.last_insert_rowid();

    // Update Job Card reconciliation totals
    let _ = tx.execute(
        "UPDATE job_cards SET
           printed_qty = (SELECT COALESCE(SUM(printed_qty),0) FROM production_sessions WHERE job_card_id = ?1),
           rejected_qty = (SELECT COALESCE(SUM(rejected_qty),0) FROM production_sessions WHERE job_card_id = ?1),
           rework_qty = (SELECT COALESCE(SUM(reprint_qty),0) FROM production_sessions WHERE job_card_id = ?1),
           accepted_qty = (SELECT COALESCE(SUM(accepted_qty),0) FROM production_sessions WHERE job_card_id = ?1),
           updated_at = CURRENT_TIMESTAMP
         WHERE id = ?1",
        params![input.job_card_id],
    );

    if input.downtime_mins > 0 {
        if let Some(mid) = input.machine_id {
            let hrs = (input.downtime_mins as f64) / 60.0;
            let _ = tx.execute(
                "UPDATE machines_register SET downtime_hours = COALESCE(downtime_hours,0) + ?1 WHERE id = ?2",
                params![hrs, mid],
            );
        }
    }

    tx.commit()?;
    Ok(sid)
}
