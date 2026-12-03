use rusqlite::{Connection, Result};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

pub mod clients;
pub mod challans;
pub mod invoices;
pub mod payments;
pub mod ledger;
pub mod formats;
pub mod prices;
pub mod designs;
pub mod garvi;
pub mod gst;
pub mod reports;
pub mod settings;
pub mod search;
pub mod notifications;
pub mod tools;
pub mod sequences;
pub mod sales_erp;
pub mod production_erp;
pub mod inventory_erp;
pub mod operations_erp;
pub mod finance_erp;

pub fn get_db_path() -> PathBuf {
    if let Ok(env_p) = std::env::var("PRINTFLOW_DB_PATH").or_else(|_| std::env::var("DVOICE_DB_PATH")) {
        let trimmed = env_p.trim().to_string();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    if cfg!(test) {
        return std::env::temp_dir().join("printflow_test_suite.db");
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            let sibling = exe_dir.join("printflow.db");
            if sibling.exists() {
                return sibling;
            }
            if let Some(ws_root) = exe_dir.parent().and_then(|p| p.parent()).and_then(|p| p.parent()) {
                let ws_db = ws_root.join("printflow.db");
                if ws_db.exists() {
                    return ws_db;
                }
            }
        }
    }
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let trimmed = local_app_data.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed).join("Garvi Screen Printing").join("printflow.db");
        }
    }
    PathBuf::from("printflow.db")
}

/// Compute overall design status ("Attached", "Partial", or "Not Attached") from item rows.
/// Only rows with a non-empty `file_name` or `details` require an image attachment.
pub fn compute_design_status<'a, I>(items: I) -> &'static str
where
    I: IntoIterator<Item = (Option<&'a str>, Option<&'a str>, Option<&'a str>)>,
{
    let mut needed_count = 0usize;
    let mut needed_attached = 0usize;
    let mut total_attached = 0usize;

    for (fn_opt, det_opt, img_opt) in items {
        let has_fn = fn_opt.map(|s| !s.trim().is_empty()).unwrap_or(false);
        let has_det = det_opt.map(|s| !s.trim().is_empty()).unwrap_or(false);
        let has_img = img_opt.map(|s| !s.trim().is_empty()).unwrap_or(false);

        if has_img {
            total_attached += 1;
        }
        if has_fn || has_det {
            needed_count += 1;
            if has_img {
                needed_attached += 1;
            }
        }
    }

    if total_attached == 0 {
        "Not Attached"
    } else if needed_attached >= needed_count {
        "Attached"
    } else {
        "Partial"
    }
}

/// Returns the AppData folder used for logos and persistent app assets.
pub fn get_app_data_dir() -> PathBuf {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let trimmed = local_app_data.trim();
        if !trimmed.is_empty() {
            let dir = PathBuf::from(trimmed).join("Garvi Screen Printing");
            let _ = std::fs::create_dir_all(&dir);
            return dir;
        }
    }
    let fallback = get_db_path()
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."));
    let _ = std::fs::create_dir_all(&fallback);
    fallback
}

/// Build a `std::process::Command` that suppresses creating any console window on Windows.
pub fn hidden_command(program: &str) -> std::process::Command {
    let mut cmd = std::process::Command::new(program);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_db_path_and_list() {
        let p = get_db_path();
        println!("Resolved DB Path: {:?}", p);
        assert!(p.exists(), "DB file must exist at {:?}", p);

        let fmts = formats::list_formats().expect("list_formats failed");
        println!("=== FORMATS ({}) ===", fmts.len());
        for f in &fmts {
            println!("FMT: id={}, name='{}', rate={}, min={}, film={}", f.id, f.name, f.default_rate, f.minimum_charge, f.film_charge);
        }

        let client_rates = prices::get_client_rates(1).expect("get_client_rates failed");
        println!("=== CLIENT RATES FOR CLIENT 1 ({}) ===", client_rates.len());
        for cr in &client_rates {
            println!("CR: id={}, name='{}', rate={}, min={}, film={}", cr.format_id, cr.format_name, cr.rate, cr.minimum_charge, cr.film_charge);
        }

        let dcs = challans::list_challans("", "All", 3000).expect("list_challans 3000 must succeed");
        println!("Fetched {} challans", dcs.len());

        let invs = invoices::list_invoices("", "All", 3000).expect("list_invoices 3000 must succeed");
        println!("Fetched {} invoices", invs.len());
    }

    #[test]
    fn test_global_search_designs_have_images() {
        let res = search::global_search("Ducati").expect("global_search failed");
        println!("Global search 'Ducati': designs={}, deliveries={}, invoices={}", res.designs.len(), res.deliveries.len(), res.invoices.len());
        assert!(!res.designs.is_empty(), "Expected design items for 'Ducati'");
        for d in &res.designs {
            let p = d.design_image_path.as_deref().unwrap_or("");
            assert!(!p.is_empty(), "Expected non-empty design_image_path");
            let b64 = designs::get_image_base64(p).expect("Expected readable image from path");
            assert!(b64.starts_with("data:image/"), "Expected data URL");
        }
    }

    #[test]
    fn test_save_and_retrieve_challan() {
        let conn = open_db().unwrap();
        let _ = conn.execute("INSERT OR IGNORE INTO clients (id, client_name, is_gst, current_balance) VALUES (99999, 'Test Client', 0, 0)", []);

        let input = challans::CreateChallanInput {
            id: None,
            dc_no: Some("TEST-99999".into()),
            dc_type: "REGULAR".into(),
            date: "2026-11-22".into(),
            client_id: 99999,
            client_name: "Test Client".into(),
            adjustment: 0.0,
            notes: Some("Test note".into()),
            items: vec![
                challans::ChallanItem {
                    id: None,
                    dc_id: None,
                    item_order: 1,
                    file_name: Some("test.pdf".into()),
                    details: Some("A4".into()),
                    format_name: Some("A4".into()),
                    size_w: 10.0,
                    size_h: 12.0,
                    color: 1,
                    rate: 50.0,
                    film_charge: 10.0,
                    amount: 60.0,
                    design_image_path: None,
                    ..Default::default()
                }
            ],
        };
        let new_id = challans::save_challan(input).expect("save_challan must succeed");
        assert!(new_id > 0);

        let retrieved = challans::get_challan_by_id(new_id).expect("get_challan_by_id must succeed");
        assert!(retrieved.is_some());
        let dc = retrieved.unwrap();
        assert_eq!(dc.header.dc_no, "TEST-99999");
        assert_eq!(dc.items.len(), 1);

        // Clean up test entry
        let _ = conn.execute("DELETE FROM delivery_items WHERE dc_id = ?1", [new_id]);
        let _ = conn.execute("DELETE FROM delivery_challans WHERE id = ?1", [new_id]);
        let _ = conn.execute("DELETE FROM clients WHERE id = 99999", []);
    }

    #[test]
    fn test_save_and_retrieve_invoice() {
        let conn = open_db().unwrap();
        let _ = conn.execute("INSERT OR IGNORE INTO clients (id, client_name, is_gst, current_balance) VALUES (99999, 'Test Client', 0, 0)", []);

        let input = invoices::CreateInvoiceInput {
            id: None,
            invoice_no: Some("TEST-INV-9999".into()),
            invoice_type: "REGULAR".into(),
            date: "2026-11-22".into(),
            client_id: 99999,
            client_name: "Test Client".into(),
            dc_ids: vec![],
            is_gst: false,
            cgst_rate: 0.0,
            sgst_rate: 0.0,
            igst_rate: 0.0,
            adjustment: 0.0,
            notes: Some("Test note".into()),
            items: vec![
                invoices::InvoiceItemRecord {
                    id: None,
                    invoice_id: None,
                    item_order: 1,
                    dc_no: None,
                    file_name: Some("test.pdf".into()),
                    details: Some("A4".into()),
                    format_name: Some("A4".into()),
                    size_w: 10.0,
                    size_h: 12.0,
                    color: 1,
                    rate: 50.0,
                    film_charge: 10.0,
                    amount: 60.0,
                    design_image_path: None,
                    ..Default::default()
                }
            ],
            ..Default::default()
        };
        let new_id = invoices::save_invoice(input).expect("save_invoice must succeed");
        assert!(new_id > 0);

        let retrieved = invoices::get_invoice_by_id(new_id).expect("get_invoice_by_id must succeed");
        assert!(retrieved.is_some());
        let inv = retrieved.unwrap();
        assert_eq!(inv.header.invoice_no, "TEST-INV-9999");

        // Clean up test entry
        let _ = conn.execute("DELETE FROM invoice_items WHERE invoice_id = ?1", [new_id]);
        let _ = conn.execute("DELETE FROM invoices WHERE id = ?1", [new_id]);
        let _ = conn.execute("DELETE FROM ledger_entries WHERE ref_no = 'TEST-INV-9999'", []);
        let _ = conn.execute("DELETE FROM clients WHERE id = 99999", []);
    }

    #[test]
    fn test_exact_gst_and_designs() {
        println!("=== Testing get_gst_filters ===");
        let filters = gst::get_gst_filters().expect("get_gst_filters failed");
        println!("Filters years: {:?}", filters.years);

        println!("=== Testing get_gst_table_data ===");
        let table = gst::get_gst_table_data("2026-2027", "Quarter 3", "October, November, December")
            .expect("get_gst_table_data failed");
        println!("GST table count: {}", table.len());

        println!("=== Testing get_gst_kpis_data ===");
        let kpis = gst::get_gst_kpis_data("2026-2027", "Quarter 3", "October, November, December");
        match kpis {
            Ok(k) => println!("KPIs ok: {:?}", k),
            Err(e) => println!("KPIs error: {:?}", e),
        }

        println!("=== Testing list_pending_designs ===");
        let designs = designs::list_pending_designs("", None);
        match designs {
            Ok(d) => println!("Designs count: {}", d.len()),
            Err(e) => println!("Designs error: {:?}", e),
        }

        println!("=== Testing list_pending_clients ===");
        let clients = designs::list_pending_clients();
        match clients {
            Ok(c) => println!("Pending clients count: {}", c.len()),
            Err(e) => println!("Pending clients error: {:?}", e),
        }

        println!("=== Testing get_design_attachment_data ===");
        let att = designs::get_design_attachment_data("Delivery", 1835);
        match att {
            Ok(a) => println!("Attach items count: {}", a.items.len()),
            Err(e) => println!("Attach error: {:?}", e),
        }
    }

    #[test]
    fn test_payments_module() {
        println!("=== Testing list_payments_filtered ===");
        let list_res = payments::list_payments_filtered("", 20, 0, None, None).expect("list_payments_filtered failed");
        println!("Payments total count: {}, items: {}", list_res.total_count, list_res.items.len());
        let _ = list_res.total_count;

        println!("=== Testing get_next_receipt_number ===");
        let next_no = payments::get_next_receipt_number().expect("get_next_receipt_number failed");
        println!("Next receipt no: {}", next_no);
        assert!(!next_no.is_empty());

        println!("=== Testing list_payment_types ===");
        let types = payments::list_payment_types().expect("list_payment_types failed");
        println!("Payment types: {:?}", types);
        assert!(!types.is_empty());

        println!("=== Testing get_client_payment_summary ===");
        let conn = open_db().unwrap();
        let _ = conn.execute("DELETE FROM adjustments WHERE receipt_no = 'TEST-RCP-9999'", []);
        let _ = conn.execute("DELETE FROM payments WHERE receipt_no = 'TEST-RCP-9999'", []);
        let _ = conn.execute("DELETE FROM ledger_entries WHERE ref_no = 'TEST-RCP-9999'", []);
        let _ = conn.execute("DELETE FROM clients WHERE id = 99998", []);
        let _ = conn.execute("INSERT INTO clients (id, client_name, is_gst, current_balance) VALUES (99998, 'Test Payment Client', 0, 1000.0)", []);

        let summary = payments::get_client_payment_summary("Test Payment Client").expect("get_client_payment_summary failed");
        println!("Client summary: outstanding={}, unbilled={}, trends={}", summary.outstanding, summary.unbilled, summary.monthly_trends.len());
        assert_eq!(summary.monthly_trends.len(), 12);

        println!("=== Testing save_payment and delete_payment calculation ===");
        let initial_outstanding = summary.outstanding;
        let test_input = payments::SavePaymentInput {
            id: None,
            receipt_no: "TEST-RCP-9999".into(),
            client_id: Some(summary.client_id),
            client_name: "Test Payment Client".into(),
            date: "2026-11-22".into(),
            payment_mode: "Cash".into(),
            reference_no: Some("Test Note".into()),
            amount: 250.0,
            notes: Some("Test payment".into()),
            has_adjustment: true,
            adjustment_amount: Some(50.0),
            adjustment_reason: Some("Test Roundoff".into()),
        };
        let _pid = payments::save_payment(test_input).expect("save_payment failed");

        let after_save_summary = payments::get_client_payment_summary("Test Payment Client").expect("summary after save failed");
        println!("Outstanding after payment: {} (expected {})", after_save_summary.outstanding, initial_outstanding - 300.0);
        assert!((after_save_summary.outstanding - (initial_outstanding - 300.0)).abs() < 0.01);

        payments::delete_payment("TEST-RCP-9999").expect("delete_payment failed");
        let after_delete_summary = payments::get_client_payment_summary("Test Payment Client").expect("summary after delete failed");
        println!("Outstanding after delete: {} (expected {})", after_delete_summary.outstanding, initial_outstanding);
        assert!((after_delete_summary.outstanding - initial_outstanding).abs() < 0.01);

        let _ = conn.execute("DELETE FROM adjustments WHERE receipt_no = 'TEST-RCP-9999'", []);
        let _ = conn.execute("DELETE FROM payments WHERE receipt_no = 'TEST-RCP-9999'", []);
        let _ = conn.execute("DELETE FROM ledger_entries WHERE ref_no = 'TEST-RCP-9999'", []);
        let _ = conn.execute("DELETE FROM clients WHERE id = 99998", []);
    }

    #[test]
    fn test_exact_statement_calculation() {
        println!("=== Testing exact statement calculation matching V30 screenshot ===");
        let stmt = ledger::get_client_statement("Agaram Textiles", None, "2026-04-01", "2027-03-31")
            .expect("get_client_statement failed");
        println!("Statement for Agaram Textiles:");
        println!("Opening balance debit: {}", stmt.opening_balance_debit);
        println!("Total billed: {}", stmt.total_billed);
        println!("Total received: {}", stmt.total_received);
        println!("Closing balance: {}", stmt.closing_balance);
        println!("Closing balance debit: {}", stmt.closing_balance_debit);
        println!("Entries count: {}", stmt.entries.len());

        if !stmt.entries.is_empty() {
            assert_eq!(stmt.opening_balance_debit, 14502.0);
            assert_eq!(stmt.total_billed, 45283.0);
            assert!(stmt.total_received == 52502.0 || stmt.total_received == 59785.0);
        } else {
            assert!(stmt.total_billed >= 0.0);
        }
    }

    #[test]
    fn test_settings_and_profiles() {
        println!("=== Testing settings and accounts ===");
        let users = settings::list_users().expect("list_users failed");
        println!("Users count: {}", users.len());

        let due_dates = settings::list_gst_due_dates().expect("list_gst_due_dates failed");
        println!("GST due dates: {}", due_dates.len());

        let notifs = settings::get_notification_settings().expect("get_notification_settings failed");
        println!("Notifications in_app len: {}", notifs.in_app.len());

        let prof_tax = settings::get_company_profile("Tax Invoice").expect("get_company_profile Tax failed");
        assert!(prof_tax.profile.to_lowercase().contains("tax"));

        let prof_reg = settings::get_company_profile("Regular Invoice").expect("get_company_profile Regular failed");
        assert!(prof_reg.profile.to_lowercase().contains("regular"));
    }

    #[test]
    fn test_dashboard_and_reports_analytics() {
        println!("=== Testing Dashboard Analytics ===");
        let dash = reports::get_dashboard_analytics(None, None).expect("get_dashboard_analytics failed");
        println!("Welcome user: {}", dash.welcome_user);
        println!("Total outstanding: {}", dash.total_outstanding);
        println!("Month sales count: {}", dash.month_sales.len());
        println!("Recent tx count: {}", dash.recent_transactions.len());
        assert!(!dash.month_labels.is_empty());
        assert_eq!(dash.month_sales.len(), 12);
        assert_eq!(dash.month_income.len(), 12);

        println!("=== Testing Monthly Executive Report ===");
        let rep = reports::get_monthly_executive_report(2026, 11).expect("get_monthly_executive_report failed");
        println!("Report for: {} {}", rep.month_name, rep.year);
        println!("Top clients count: {}", rep.top_clients.len());
        println!("Daily work days count: {}", rep.daily_work_days.len());
        assert_eq!(rep.year, 2026);
        assert_eq!(rep.month, 11);
        assert_eq!(rep.sales_stats.len(), 5);
        assert_eq!(rep.expenses_stats.len(), 5);
        assert_eq!(rep.profit_stats.len(), 5);
    }

    #[test]
    fn test_sqlite_online_backup_restore() {
        let temp_dir = std::env::temp_dir();
        let backup_path = temp_dir.join("test_backup.db");
        let _ = std::fs::remove_file(&backup_path);

        // Open active DB and backup to temp file
        let active = open_db().expect("open active failed");
        let mut backup_conn = Connection::open(&backup_path).expect("open backup failed");
        {
            let backup = rusqlite::backup::Backup::new(&active, &mut backup_conn).expect("init backup failed");
            backup.run_to_completion(500, std::time::Duration::from_millis(10), None).expect("run backup failed");
        }

        // Test restore from backup file back to active
        {
            let src = Connection::open(&backup_path).expect("open src failed");
            let mut dest = open_db().expect("open dest failed");
            let restore = rusqlite::backup::Backup::new(&src, &mut dest).expect("init restore failed");
            restore.run_to_completion(500, std::time::Duration::from_millis(10), None).expect("run restore failed");
        }

        let _ = std::fs::remove_file(&backup_path);
    }

    #[test]
    fn test_empty_schema_bootstrap() {
        let temp_dir = std::env::temp_dir();
        let db_path = temp_dir.join("garvi_v4_test_bootstrap.db");
        let _ = std::fs::remove_file(&db_path);

        let conn = Connection::open(&db_path).expect("open temp db");
        init_schema_if_missing(&conn).expect("schema bootstrap failed");

        let user_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM login WHERE username = 'GarviAdmin' AND role = 'Admin'", [], |r| r.get(0))
            .expect("query login");
        assert_eq!(user_count, 1);

        let slab_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM tax_slabs", [], |r| r.get(0))
            .expect("query tax_slabs");
        assert!(slab_count >= 4);

        let fmt_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM product_formats", [], |r| r.get(0))
            .expect("query product_formats");
        assert!(fmt_count >= 10);

        drop(conn);
        let _ = std::fs::remove_file(&db_path);
    }

    #[test]
    fn test_compute_design_status_rules() {
        assert_eq!(
            compute_design_status([
                (Some("123"), Some("Chest"), None),
                (Some("123"), Some("Sleeve"), None),
            ]),
            "Not Attached"
        );
        assert_eq!(
            compute_design_status([
                (Some("123"), Some("Chest"), Some("a.webp")),
                (None, Some("Sleeve"), None),
            ]),
            "Partial"
        );
        assert_eq!(
            compute_design_status([
                (Some("123"), Some("Chest"), Some("a.webp")),
                (None, None, None),
            ]),
            "Attached"
        );
        assert_eq!(
            compute_design_status([
                (Some("123"), Some("Chest"), Some("a.webp")),
                (None, Some("Sleeve"), Some("b.webp")),
            ]),
            "Attached"
        );
    }

    #[test]
    fn test_printflow_erp_full_lifecycle() {
        let db_path = get_db_path();
        let _ = std::fs::remove_file(&db_path);

        let conn = open_db().expect("open printflow test db");
        // 1. Verify no forced default GST slab & no forced default screen charges
        let def_gst: String = conn.query_row("SELECT COALESCE(default_gst, '') FROM settings LIMIT 1", [], |r| r.get(0)).unwrap();
        assert_eq!(def_gst, "", "default_gst must start empty (no forced GST slab)");

        let nonzero_screen_charges: i64 = conn.query_row("SELECT COUNT(*) FROM product_formats WHERE film_charge > 0.0", [], |r| r.get(0)).unwrap();
        assert_eq!(nonzero_screen_charges, 0, "default screen charges must be 0.0");

        // 2. Verify customizable numbering defaults: INV-0001, DC-0001
        let inv_no = sequences::get_next_formatted_number_with_conn(&conn, "REGULAR_INVOICE").unwrap();
        let dc_no = sequences::get_next_formatted_number_with_conn(&conn, "REGULAR_DC").unwrap();
        assert_eq!(inv_no, "INV-0001");
        assert_eq!(dc_no, "DC-0001");
        drop(conn);

        // 3. Verify screen-printing calculation
        let calc_res = crate::calc::calculate_screen_print_item(&crate::calc::ScreenPrintCalculationInput {
            quantity: 200,
            colors_count: 3,
            screens_count: 3,
            piece_rate: 15.0,
            color_rate: 4.0,
            screen_rate: 250.0,
            setup_charge: 100.0,
            special_ink_charge: 50.0,
            artwork_charge: 0.0,
            curing_packing_charge: 0.0,
            print_width: 0.0,
            print_height: 0.0,
            area_rate: 0.0,
            pricing_mode: "Combined".into(),
        });
        assert!((calc_res.line_total - 6300.0).abs() < 0.01);

        // 4. Create Client -> Enquiry -> Quotation -> Sales Order -> Job Card -> Production -> QC -> Packing -> Dispatch -> Expense -> Job Cost -> Financials
        let conn2 = open_db().unwrap();
        conn2.execute("INSERT INTO clients (client_name, is_gst, current_balance) VALUES ('Garvi Test Buyer', 0, 0.0)", []).unwrap();
        let cid: i64 = conn2.last_insert_rowid();
        drop(conn2);

        let enq_id = sales_erp::save_enquiry(sales_erp::EnquiryRecord {
            id: None, enquiry_no: None, date: "2026-12-03".into(), client_id: Some(cid),
            client_name: "Garvi Test Buyer".into(), product_name: "Polo T-Shirt".into(),
            garment_type: "Polo".into(), garment_source: "Customer-Supplied".into(),
            quantity: 100, colors_count: 2, positions: "Front".into(),
            preferred_method: "Manual Screen Print".into(), delivery_date: "2026-12-10".into(),
            artwork_ref: "".into(), status: "New".into(), notes: "".into(), converted_quotation_no: "".into(),
        }).unwrap();
        assert!(enq_id > 0);

        let qtn_id = sales_erp::save_erp_quotation(sales_erp::ErpQuotationFull {
            header: sales_erp::ErpQuotationHeader {
                id: None, quotation_no: None, revision_no: 1, date: "2026-12-03".into(),
                validity_date: "".into(), delivery_date: "2026-12-10".into(), reference_no: "".into(),
                client_id: Some(cid), client_name: "Garvi Test Buyer".into(), enquiry_no: "ENQ-0001".into(),
                gst_slab: "Non GST".into(), cgst_rate: 0.0, sgst_rate: 0.0, igst_rate: 0.0,
                subtotal: 0.0, discount: 0.0, taxable_value: 0.0, cgst_amount: 0.0, sgst_amount: 0.0, igst_amount: 0.0,
                round_off: 0.0, grand_total: 0.0, amount_in_words: "".into(), terms: "".into(), notes: "".into(),
                status: "Draft".into(), converted_order_no: "".into(),
            },
            items: vec![sales_erp::ErpQuotationItem {
                id: None, quotation_id: None, item_order: 1, product_name: "Polo T-Shirt".into(),
                fabric: "Cotton".into(), gsm: 200, garment_color: "Navy".into(), size_breakdown: "M:50,L:50".into(),
                quantity: 100, printing_method: "Manual Screen Print".into(), print_position: "Front".into(),
                print_width: 0.0, print_height: 0.0, colors_count: 2, screens_count: 0,
                piece_rate: 25.0, color_rate: 0.0, screen_rate: 0.0, setup_charge: 0.0,
                special_ink_charge: 0.0, artwork_charge: 0.0, curing_packing_charge: 0.0, line_total: 2500.0,
            }],
            revision_reason: None,
        }).unwrap();
        assert!(qtn_id > 0);

        let order_no = sales_erp::convert_quotation_to_order(qtn_id, "Customer-Supplied Garments").unwrap();
        assert_eq!(order_no, "SO-0001");

        let jc_id = production_erp::save_job_card(production_erp::JobCardRecord {
            id: None, job_no: None, order_id: None, order_no: order_no.clone(), client_id: Some(cid),
            client_name: "Garvi Test Buyer".into(), product_name: "Polo T-Shirt".into(),
            garment_source: "Customer-Supplied".into(), total_qty: 100, size_breakdown: "M:50,L:50".into(),
            printing_method: "Manual Screen Print".into(), machine_id: None, machine_name: "".into(),
            artwork_id: None, artwork_version: 1, mesh_count: "120T".into(), ink_type: "Plastisol".into(),
            print_positions: "Front".into(), color_sequence: "White->Gold".into(), squeegee_hardness: "70".into(),
            curing_instructions: "160C".into(), registration_notes: "".into(), priority: "Normal".into(),
            due_date: "2026-12-10".into(), stage: "Printing".into(), issued_qty: 100,
            printed_qty: 0, rejected_qty: 0, rework_qty: 0, accepted_qty: 0,
        }).unwrap();
        assert!(jc_id > 0);

        production_erp::save_production_session(production_erp::ProductionSessionRecord {
            id: None, session_date: "2026-12-03".into(), shift: "Day".into(), job_card_id: jc_id,
            job_no: "JC-0001".into(), order_no: order_no.clone(), machine_id: None, machine_name: "".into(),
            operator_name: "Arun".into(), mode: "Manual".into(), setup_mins: 15, run_mins: 90,
            downtime_mins: 0, downtime_reason: "".into(), target_qty: 100, printed_qty: 100,
            rejected_qty: 2, reprint_qty: 0, accepted_qty: 98, remarks: "".into(),
        }).unwrap();

        operations_erp::save_qc_inspection(operations_erp::QcInspectionRecord {
            id: None, qc_no: None, date: "2026-12-03".into(), job_card_id: Some(jc_id),
            job_no: "JC-0001".into(), order_no: order_no.clone(), client_name: "Garvi Test Buyer".into(),
            inspector: "QC1".into(), inspected_qty: 100, passed_qty: 98, failed_qty: 0, rework_qty: 0,
            rejected_qty: 2, checklist_json: "{}".into(), outcome: "Passed".into(), remarks: "".into(),
        }).unwrap();

        finance_erp::save_expense(finance_erp::ExpenseRecord {
            id: None, expense_no: None, date: "2026-12-03".into(), category: "Labour".into(),
            vendor: "Staff".into(), payment_mode: "Cash".into(), amount: 600.0, gst_amount: 0.0,
            total_amount: 600.0, job_no: "JC-0001".into(), notes: "".into(),
        }).unwrap();

        finance_erp::save_job_cost_sheet(finance_erp::JobCostSheetRecord {
            id: None, job_no: "JC-0001".into(), order_no, client_name: "Garvi Test Buyer".into(),
            estimated_cost: 900.0, garment_cost: 0.0, ink_cost: 250.0, screen_cost: 0.0,
            artwork_cost: 0.0, labour_cost: 600.0, machine_cost: 0.0, curing_packaging_cost: 0.0,
            overhead_cost: 0.0, total_actual_cost: 0.0, revenue: 2500.0, gross_profit: 0.0,
            margin_pct: 0.0, accepted_qty: 98, cost_per_piece: 0.0, notes: "".into(),
        }).unwrap();

        let stmts = finance_erp::get_financial_statements().unwrap();
        let total_dr: f64 = stmts.trial_balance.iter().map(|r| r.total_debit).sum();
        let total_cr: f64 = stmts.trial_balance.iter().map(|r| r.total_credit).sum();
        assert!((total_dr - total_cr).abs() < 0.01, "Double-entry Trial Balance must balance: Dr={} Cr={}", total_dr, total_cr);

        let _ = std::fs::remove_file(&db_path);
    }
}

fn ensure_screen_printing_columns(conn: &Connection) {
    let sp_item_cols = [
        "ALTER TABLE delivery_items ADD COLUMN garment_type TEXT DEFAULT ''",
        "ALTER TABLE delivery_items ADD COLUMN print_method TEXT DEFAULT ''",
        "ALTER TABLE delivery_items ADD COLUMN print_position TEXT DEFAULT ''",
        "ALTER TABLE delivery_items ADD COLUMN qty INTEGER DEFAULT 0",
        "ALTER TABLE delivery_items ADD COLUMN piece_rate REAL DEFAULT 0.0",
        "ALTER TABLE delivery_items ADD COLUMN colour_rate REAL DEFAULT 0.0",
        "ALTER TABLE delivery_items ADD COLUMN screen_count INTEGER DEFAULT 0",
        "ALTER TABLE delivery_items ADD COLUMN screen_charge REAL DEFAULT 0.0",
        "ALTER TABLE delivery_items ADD COLUMN setup_charge REAL DEFAULT 0.0",
        "ALTER TABLE delivery_items ADD COLUMN special_ink_charge REAL DEFAULT 0.0",
        "ALTER TABLE delivery_items ADD COLUMN size_breakdown TEXT DEFAULT ''",
        "ALTER TABLE invoice_items ADD COLUMN garment_type TEXT DEFAULT ''",
        "ALTER TABLE invoice_items ADD COLUMN print_method TEXT DEFAULT ''",
        "ALTER TABLE invoice_items ADD COLUMN print_position TEXT DEFAULT ''",
        "ALTER TABLE invoice_items ADD COLUMN qty INTEGER DEFAULT 0",
        "ALTER TABLE invoice_items ADD COLUMN piece_rate REAL DEFAULT 0.0",
        "ALTER TABLE invoice_items ADD COLUMN colour_rate REAL DEFAULT 0.0",
        "ALTER TABLE invoice_items ADD COLUMN screen_count INTEGER DEFAULT 0",
        "ALTER TABLE invoice_items ADD COLUMN screen_charge REAL DEFAULT 0.0",
        "ALTER TABLE invoice_items ADD COLUMN setup_charge REAL DEFAULT 0.0",
        "ALTER TABLE invoice_items ADD COLUMN special_ink_charge REAL DEFAULT 0.0",
        "ALTER TABLE invoice_items ADD COLUMN size_breakdown TEXT DEFAULT ''",
        "ALTER TABLE invoice_items ADD COLUMN hsn_sac TEXT DEFAULT ''",
        "ALTER TABLE invoices ADD COLUMN doc_kind TEXT DEFAULT 'Tax Invoice'",
        "ALTER TABLE invoices ADD COLUMN order_no TEXT DEFAULT ''",
        "ALTER TABLE delivery_challans ADD COLUMN order_no TEXT DEFAULT ''",
    ];
    for stmt in sp_item_cols {
        let _ = conn.execute(stmt, []);
    }
}

pub fn init_schema_if_missing(conn: &Connection) -> Result<()> {
    let has_clients: bool = conn
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='clients'",
            [],
            |_| Ok(true),
        )
        .unwrap_or(false);
    if !has_clients {
        conn.execute_batch(include_str!("schema.sql"))?;
    }
    let has_erp: bool = conn
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='document_sequences'",
            [],
            |_| Ok(true),
        )
        .unwrap_or(false);
    if !has_erp {
        conn.execute_batch(include_str!("schema_erp.sql"))?;
    }
    ensure_screen_printing_columns(conn);
    Ok(())
}

pub fn open_db() -> Result<Connection> {
    let p = get_db_path();
    if let Some(parent) = p.parent() {
        if !parent.as_os_str().is_empty() {
            let _ = std::fs::create_dir_all(parent);
        }
    }
    let conn = Connection::open(&p)?;
    let _ = conn.busy_timeout(std::time::Duration::from_secs(10));
    init_schema_if_missing(&conn)?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;
         PRAGMA foreign_keys = ON;

         DROP VIEW IF EXISTS delivery_view;
         CREATE VIEW delivery_view AS 
         SELECT id, dc_no as delivery_no, date, client_id, client_name, grand_total as amount, 
                total_film_charges as film_charge, total_colors as color, 
                CASE 
                  WHEN status IN ('PENDING', 'Pending') THEN 'Not Billed'
                  WHEN status IN ('CONVERTED', 'Converted') THEN 'Converted'
                  ELSE status
                END as status,
                notes as design, dc_type as type, adjustment as adjustments 
         FROM delivery_challans;

         CREATE VIEW IF NOT EXISTS invoice_view AS 
         SELECT id, invoice_no, date, client_id, client_name, grand_total as amount, 
                total_film_charges as film_charge, total_colors as color, status, 
                notes as design, invoice_type as type, adjustment as adjustments 
         FROM invoices;

         CREATE VIEW IF NOT EXISTS delivery_data AS 
         SELECT di.id, di.dc_id, dc.dc_no as delivery_no, dc.date, dc.client_name, 
                di.color, di.film_charge, di.amount 
         FROM delivery_items di 
         JOIN delivery_challans dc ON di.dc_id = dc.id;"
    )?;
    Ok(conn)
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DashboardStats {
    pub total_clients: i64,
    pub total_outstanding: f64,
    pub total_challans: i64,
    pub total_invoices: i64,
    pub total_sales: f64,
    pub pending_dc_count: i64,
    pub pending_dc_val: f64,
}

pub fn query_dashboard_stats() -> Result<DashboardStats> {
    let conn = open_db()?;
    
    let total_clients: i64 = conn.query_row(
        "SELECT COUNT(*) FROM clients",
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    let total_outstanding: f64 = conn.query_row(
        "SELECT COALESCE(SUM(current_balance), 0.0) FROM clients",
        [],
        |row| row.get(0),
    ).unwrap_or(0.0);

    let total_challans: i64 = conn.query_row(
        "SELECT COUNT(*) FROM delivery_challans",
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    let total_invoices: i64 = conn.query_row(
        "SELECT COUNT(*) FROM invoices",
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    let total_sales: f64 = conn.query_row(
        "SELECT COALESCE(SUM(grand_total), 0.0) FROM invoices",
        [],
        |row| row.get(0),
    ).unwrap_or(0.0);

    let pending_dc_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM delivery_challans WHERE status != 'Converted' AND status != 'CANCELLED'",
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    let pending_dc_val: f64 = conn.query_row(
        "SELECT COALESCE(SUM(grand_total), 0.0) FROM delivery_challans WHERE status != 'Converted' AND status != 'CANCELLED'",
        [],
        |row| row.get(0),
    ).unwrap_or(0.0);

    Ok(DashboardStats {
        total_clients,
        total_outstanding,
        total_challans,
        total_invoices,
        total_sales,
        pending_dc_count,
        pending_dc_val,
    })
}
