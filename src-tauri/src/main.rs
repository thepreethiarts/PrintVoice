// Prevents black console/terminal window on Windows
#![windows_subsystem = "windows"]

mod calc;
mod db;

use calc::{InvoiceItem, InvoiceTotalsResult, ItemCalculationResult};
use db::DashboardStats;
use db::challans::{ChallanFull, ChallanHeader, CreateChallanInput};
use db::clients::{ClientInput, ClientRecord};
use db::designs::{DesignAttachmentData, DesignItemRecord, PendingDesignRecord, SaveDesignDetailsInput};
use db::formats::{FormatInput, ProductFormatRecord};
use db::garvi::{GarviImageMatch, GarviStatus};
use db::gst::{GstSummary, TaxSlabRecord};
use db::invoices::{CreateInvoiceInput, InvoiceFull, InvoiceHeader};
use db::ledger::ClientStatement;
use db::notifications::NotificationRecord;
use db::payments::{ClientPaymentSummary, PaymentListResult, PaymentRecord, SavePaymentInput};
use db::prices::{ClientFormatRate, GroupPriceRecord, PriceGroupRecord, UpdateCostPriceItem, UpdateFormatShortcut, UpdateGroupRateItem};
use db::reports::{AgingBucket, ExecutiveKpis, MonthlySalesRow, TopClientRow, DashboardAnalytics, MonthlyExecutiveReport};
use db::settings::{AppSettings, CompanyProfile, UserRecord, GstDueDateRecord, NotificationSettings};
use db::tools::DbHealth;
use tauri::Manager;

// --- DASHBOARD ---
#[tauri::command]
fn get_dashboard_stats() -> Result<DashboardStats, String> {
    db::query_dashboard_stats().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_dashboard_analytics(year: Option<i32>, month: Option<u32>) -> Result<DashboardAnalytics, String> {
    db::reports::get_dashboard_analytics(year, month).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_monthly_executive_report(year: i32, month: i32) -> Result<MonthlyExecutiveReport, String> {
    db::reports::get_monthly_executive_report(year, month).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_available_report_months() -> Result<Vec<String>, String> {
    db::reports::list_available_report_months().map_err(|e| e.to_string())
}

// --- CLIENTS ---
#[tauri::command]
fn list_clients(search: String, limit: Option<usize>) -> Result<Vec<ClientRecord>, String> {
    db::clients::list_clients(&search, limit.unwrap_or(200)).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_clients_detailed() -> Result<Vec<db::clients::ClientListItem>, String> {
    db::clients::list_clients_detailed().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_client_by_id(id: i64) -> Result<Option<ClientRecord>, String> {
    db::clients::get_client_by_id(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_client(input: ClientInput) -> Result<i64, String> {
    db::clients::save_client(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_client_full(input: db::clients::ClientFullInput) -> Result<i64, String> {
    db::clients::save_client_full(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_client_by_name(client_name: String) -> Result<(), String> {
    db::clients::delete_client_by_name(&client_name).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_client_overview(client_name: String) -> Result<db::clients::ClientOverviewData, String> {
    db::clients::get_client_overview(&client_name).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_client_quotation(client_name: String) -> Result<db::clients::ClientQuotationData, String> {
    db::clients::get_client_quotation(&client_name).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_client_designs(client_name: String) -> Result<Vec<db::clients::ClientDesignItem>, String> {
    db::clients::get_client_designs(&client_name).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_client_record_analytics(client_name: String, period: String) -> Result<db::clients::ClientRecordAnalytics, String> {
    db::clients::get_client_record_analytics(&client_name, &period).map_err(|e| e.to_string())
}

// --- DELIVERY CHALLANS ---
#[tauri::command]
fn list_challans(search: String, status: String, limit: Option<usize>) -> Result<Vec<ChallanHeader>, String> {
    db::challans::list_challans(&search, &status, limit.unwrap_or(200)).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_challan_by_id(id: i64) -> Result<Option<ChallanFull>, String> {
    db::challans::get_challan_by_id(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_unbilled_challans(client_id: i64) -> Result<Vec<ChallanHeader>, String> {
    db::challans::get_unbilled_challans_for_client(client_id).map_err(|e| e.to_string())
}

#[allow(non_snake_case)]
#[tauri::command]
fn get_next_dc_number(dc_type: Option<String>, dcType: Option<String>) -> Result<String, String> {
    let t = dc_type.or(dcType).unwrap_or_else(|| "REGULAR".into());
    db::challans::get_next_dc_number(&t).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_challan(input: CreateChallanInput) -> Result<i64, String> {
    db::challans::save_challan(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn cancel_challan(id: i64) -> Result<(), String> {
    db::challans::cancel_challan(id)
}

#[tauri::command]
fn delete_challan(id: i64) -> Result<(), String> {
    db::challans::delete_challan(id)
}

// --- INVOICES ---
#[tauri::command]
fn list_invoices(search: String, status: String, limit: Option<usize>) -> Result<Vec<InvoiceHeader>, String> {
    db::invoices::list_invoices(&search, &status, limit.unwrap_or(200)).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_invoice_by_id(id: i64) -> Result<Option<InvoiceFull>, String> {
    db::invoices::get_invoice_by_id(id).map_err(|e| e.to_string())
}

#[allow(non_snake_case)]
#[tauri::command]
fn get_next_invoice_number(inv_type: Option<String>, invType: Option<String>) -> Result<String, String> {
    let t = inv_type.or(invType).unwrap_or_else(|| "REGULAR".into());
    db::invoices::get_next_invoice_number(&t).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_invoice(input: CreateInvoiceInput) -> Result<i64, String> {
    db::invoices::save_invoice(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn cancel_invoice(id: i64) -> Result<(), String> {
    db::invoices::cancel_invoice(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_invoice(id: i64) -> Result<(), String> {
    db::invoices::delete_invoice(id).map_err(|e| e.to_string())
}

// --- PAYMENTS ---
#[tauri::command]
fn list_payments(search: String, limit: Option<usize>) -> Result<Vec<PaymentRecord>, String> {
    db::payments::list_payments(&search, limit.unwrap_or(200)).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_payments_filtered(
    search: String,
    limit: usize,
    offset: usize,
    start_date: Option<String>,
    end_date: Option<String>,
) -> Result<PaymentListResult, String> {
    db::payments::list_payments_filtered(&search, limit, offset, start_date.as_deref(), end_date.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_next_receipt_number() -> Result<String, String> {
    db::payments::get_next_receipt_number().map_err(|e| e.to_string())
}

#[tauri::command]
fn list_payment_types() -> Result<Vec<String>, String> {
    db::payments::list_payment_types().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_client_payment_summary(client_name: String) -> Result<ClientPaymentSummary, String> {
    db::payments::get_client_payment_summary(&client_name).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_payment(input: SavePaymentInput) -> Result<i64, String> {
    db::payments::save_payment(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn record_payment(input: SavePaymentInput) -> Result<i64, String> {
    db::payments::save_payment(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_payment(receipt_no: String) -> Result<(), String> {
    db::payments::delete_payment(&receipt_no).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_payment_by_receipt(receipt_no: String) -> Result<PaymentRecord, String> {
    db::payments::get_payment_by_receipt(&receipt_no).map_err(|e| e.to_string())
}

// --- STATEMENTS / LEDGER ---
#[tauri::command]
fn get_client_statement(
    client_name: Option<String>,
    client_id: Option<i64>,
    from_date: String,
    to_date: String,
) -> Result<ClientStatement, String> {
    let name = client_name.unwrap_or_default();
    db::ledger::get_client_statement(&name, client_id, &from_date, &to_date).map_err(|e| e.to_string())
}

// --- FORMATS & PRICE MATRIX ---
#[tauri::command]
fn list_formats() -> Result<Vec<ProductFormatRecord>, String> {
    db::formats::list_formats().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_format(input: FormatInput) -> Result<i64, String> {
    db::formats::save_format(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_price_groups() -> Result<Vec<PriceGroupRecord>, String> {
    db::prices::list_price_groups().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_price_group(id: Option<i64>, name: String, description: Option<String>) -> Result<i64, String> {
    db::prices::save_price_group(id, name, description).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_price_group_with_rates(id: Option<i64>, name: String, rates: Vec<UpdateGroupRateItem>) -> Result<i64, String> {
    db::prices::save_price_group_with_rates(id, name, rates).map_err(|e| e.to_string())
}

#[tauri::command]
fn duplicate_price_group(source_id: i64, new_name: String) -> Result<i64, String> {
    db::prices::duplicate_price_group(source_id, new_name).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_price_group(id: i64) -> Result<(), String> {
    db::prices::delete_price_group(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_group_prices(price_group_id: i64) -> Result<Vec<GroupPriceRecord>, String> {
    db::prices::get_group_prices(price_group_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_group_price(price_group_id: i64, format_id: i64, rate: f64, minimum_charge: f64) -> Result<(), String> {
    db::prices::save_group_price(price_group_id, format_id, rate, minimum_charge).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_group_prices_bulk(price_group_id: i64, rates: Vec<UpdateGroupRateItem>) -> Result<(), String> {
    db::prices::save_group_prices_bulk(price_group_id, rates).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_cost_prices_bulk(costs: Vec<UpdateCostPriceItem>) -> Result<(), String> {
    db::prices::save_cost_prices_bulk(costs).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_format_shortcuts(shortcuts: Vec<UpdateFormatShortcut>) -> Result<(), String> {
    db::prices::save_format_shortcuts(shortcuts).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_format_and_seed_groups(name: String, code: Option<String>, details: Option<String>, default_rate: f64, cost_price: f64) -> Result<i64, String> {
    db::prices::create_format_and_seed_groups(name, code, details, default_rate, cost_price).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_client_rates(client_id: i64) -> Result<Vec<ClientFormatRate>, String> {
    db::prices::get_client_rates(client_id).map_err(|e| e.to_string())
}

// --- DESIGNS ---
#[tauri::command]
fn list_pending_designs(search: Option<String>, client_name: Option<String>) -> Result<Vec<PendingDesignRecord>, String> {
    db::designs::list_pending_designs(search.as_deref().unwrap_or(""), client_name.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_pending_clients() -> Result<Vec<String>, String> {
    db::designs::list_pending_clients().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_design_attachment_data(source_type: String, source_id: i64) -> Result<DesignAttachmentData, String> {
    db::designs::get_design_attachment_data(&source_type, source_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_bulk_pending_designs(client_name: String) -> Result<Vec<DesignAttachmentData>, String> {
    db::designs::get_bulk_pending_designs(&client_name).map_err(|e| e.to_string())
}

#[tauri::command]
fn mark_design_no_need(source_type: String, source_id: i64) -> Result<(), String> {
    db::designs::mark_design_no_need(&source_type, source_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_design_details(input: SaveDesignDetailsInput) -> Result<(), String> {
    db::designs::save_design_details(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_image_base64(path: String) -> Result<String, String> {
    db::designs::get_image_base64(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_designs(search: String, status: String, client_id: Option<i64>, limit: Option<usize>) -> Result<Vec<DesignItemRecord>, String> {
    db::designs::list_designs(&search, &status, client_id, limit.unwrap_or(200)).map_err(|e| e.to_string())
}

#[tauri::command]
fn attach_design_image(item_id: i64, image_path: String) -> Result<(), String> {
    db::designs::attach_design_image(item_id, image_path).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_design_job_types() -> Result<Vec<String>, String> {
    db::designs::list_design_job_types().map_err(|e| e.to_string())
}

#[tauri::command]
fn add_design_job_type(details: String) -> Result<i64, String> {
    db::designs::add_design_job_type(details).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_design_job_type(details: String) -> Result<(), String> {
    db::designs::delete_design_job_type(&details).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_pending_designs_count() -> Result<i64, String> {
    db::designs::get_pending_designs_count().map_err(|e| e.to_string())
}

#[tauri::command]
fn list_all_design_gallery(
    search: String,
    client_name: String,
    source_type: String,
    page: usize,
    page_size: usize,
) -> Result<db::designs::DesignGalleryPage, String> {
    db::designs::list_all_design_gallery(&search, &client_name, &source_type, page, page_size)
        .map_err(|e| e.to_string())
}

// --- GARVI BRIDGE ---
#[tauri::command]
fn check_garvi_status() -> GarviStatus {
    db::garvi::check_garvi_status()
}

#[tauri::command]
fn auto_match_client_images(dc_id: i64) -> Result<Vec<GarviImageMatch>, String> {
    db::garvi::auto_match_client_images(dc_id).map_err(|e| e.to_string())
}

// --- GST ---
#[tauri::command]
fn get_gst_summary(from_date: String, to_date: String) -> Result<GstSummary, String> {
    db::gst::get_gst_summary(&from_date, &to_date).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_gst_filters() -> Result<db::gst::GstFiltersData, String> {
    db::gst::get_gst_filters().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_gst_table_data(year: String, quarter: String, period: String) -> Result<Vec<db::gst::GstInvoiceRecord>, String> {
    db::gst::get_gst_table_data(&year, &quarter, &period).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_gst_kpis_data(year: String, quarter: String, period: String) -> Result<db::gst::GstKpisData, String> {
    db::gst::get_gst_kpis_data(&year, &quarter, &period).map_err(|e| e.to_string())
}

#[tauri::command]
fn set_gst_invoices_filed(invoice_nos: Vec<String>) -> Result<usize, String> {
    db::gst::set_gst_invoices_filed(&invoice_nos).map_err(|e| e.to_string())
}

#[tauri::command]
fn toggle_gstr9_filed(year: String, status: bool) -> Result<(), String> {
    db::gst::toggle_gstr9_filed(&year, status).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_tax_slabs() -> Result<Vec<TaxSlabRecord>, String> {
    db::gst::list_tax_slabs().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_tax_slab(id: Option<i64>, name: String, rate_cgst: f64, rate_sgst: f64, rate_igst: f64, is_default: i64) -> Result<i64, String> {
    db::gst::save_tax_slab(id, name, rate_cgst, rate_sgst, rate_igst, is_default).map_err(|e| e.to_string())
}

// --- REPORTS ---
#[tauri::command]
fn get_aging_report() -> Result<Vec<AgingBucket>, String> {
    db::reports::get_aging_report().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_monthly_sales_report() -> Result<Vec<MonthlySalesRow>, String> {
    db::reports::get_monthly_sales_report().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_executive_kpis() -> Result<ExecutiveKpis, String> {
    db::reports::get_executive_kpis().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_top_clients(limit: Option<usize>) -> Result<Vec<TopClientRow>, String> {
    db::reports::get_top_clients(limit.unwrap_or(10)).map_err(|e| e.to_string())
}

// --- SETTINGS & PROFILES ---
#[tauri::command]
fn get_company_profiles() -> Result<Vec<CompanyProfile>, String> {
    db::settings::get_company_profiles().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_company_profile(profile_type: Option<String>) -> Result<CompanyProfile, String> {
    db::settings::get_company_profile(&profile_type.unwrap_or_else(|| "Tax Invoice".into())).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_company_profile(input: CompanyProfile) -> Result<(), String> {
    db::settings::save_company_profile(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_app_settings() -> Result<AppSettings, String> {
    db::settings::get_app_settings().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_app_settings(input: AppSettings) -> Result<(), String> {
    db::settings::save_app_settings(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_users() -> Result<Vec<UserRecord>, String> {
    db::settings::list_users().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_user(username: String, password: Option<String>, realname: String, role: String, email: Option<String>, picture: Option<String>) -> Result<(), String> {
    db::settings::save_user(
        &username,
        &password.unwrap_or_default(),
        &realname,
        &role,
        &email.unwrap_or_default(),
        picture.as_deref(),
    ).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_user_picture(username: String, picture: String) -> Result<(), String> {
    db::settings::update_user_picture(&username, &picture).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_active_user() -> Result<Option<UserRecord>, String> {
    db::settings::get_active_user().map_err(|e| e.to_string())
}

#[tauri::command]
fn set_active_user(username: String) -> Result<(), String> {
    db::settings::set_active_user(&username).map_err(|e| e.to_string())
}

#[tauri::command]
fn verify_user_login(username: String, password: String) -> Result<Option<UserRecord>, String> {
    db::settings::verify_user_login(&username, &password).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_user(username: String) -> Result<(), String> {
    db::settings::delete_user(&username).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_gst_due_dates() -> Result<Vec<GstDueDateRecord>, String> {
    db::settings::list_gst_due_dates().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_gst_due_dates(items: Vec<GstDueDateRecord>) -> Result<(), String> {
    db::settings::save_gst_due_dates(items).map_err(|e| e.to_string())
}

#[tauri::command]
fn auto_update_gst_due_dates() -> Result<Vec<GstDueDateRecord>, String> {
    let raw = run_tools_python("fetch_gst_due_dates", "{}")?;
    let val: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let arr = val.get("dates").and_then(|d| d.as_array()).cloned().unwrap_or_default();
    let mut records = Vec::new();
    for item in arr {
        let return_name = item.get("return_name").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
        let due_date = item.get("due_date").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
        if !return_name.is_empty() && !due_date.is_empty() {
            records.push(GstDueDateRecord {
                return_name,
                due_date,
                last_updated: String::new(),
            });
        }
    }
    if !records.is_empty() {
        db::settings::save_gst_due_dates(records).map_err(|e| e.to_string())?;
    }
    db::settings::list_gst_due_dates().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_notification_settings() -> Result<NotificationSettings, String> {
    db::settings::get_notification_settings().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_notification_settings(input: NotificationSettings) -> Result<(), String> {
    db::settings::save_notification_settings(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn run_startup_notifications() -> Result<db::notifications::StartupNotificationResult, String> {
    db::notifications::run_startup_notifications().map_err(|e| e.to_string())
}

// --- GLOBAL SEARCH ---
#[tauri::command]
fn global_search(query: String) -> Result<db::search::GlobalSearchResults, String> {
    db::search::global_search(&query).map_err(|e| e.to_string())
}

// --- NOTIFICATIONS ---
#[tauri::command]
fn list_notifications() -> Result<Vec<NotificationRecord>, String> {
    db::notifications::list_notifications().map_err(|e| e.to_string())
}

#[tauri::command]
fn mark_notification_read(id: i64) -> Result<(), String> {
    db::notifications::mark_notification_read(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn clear_all_notifications() -> Result<(), String> {
    db::notifications::clear_all_notifications().map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_notification(id: i64) -> Result<(), String> {
    db::notifications::delete_notification(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_unread_notification_count() -> Result<i64, String> {
    db::notifications::get_unread_count().map_err(|e| e.to_string())
}

// --- TOOLS ---
#[tauri::command]
fn get_db_health() -> Result<DbHealth, String> {
    db::tools::get_db_health().map_err(|e| e.to_string())
}

#[tauri::command]
fn optimize_db() -> Result<String, String> {
    db::tools::optimize_db().map_err(|e| e.to_string())
}

#[tauri::command]
fn backup_db(dest_path: String) -> Result<String, String> {
    db::tools::backup_db(dest_path).map_err(|e| e.to_string())
}

fn run_tools_python(cmd_name: &str, json_payload: &str) -> Result<String, String> {
    use std::io::Write;
    use std::process::Stdio;

    let mut script_candidates = vec![std::path::PathBuf::from("services/tools_service.py")];
    if let Ok(cwd) = std::env::current_dir() {
        script_candidates.push(cwd.join("services/tools_service.py"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            script_candidates.push(exe_dir.join("services/tools_service.py"));
            if let Some(p1) = exe_dir.parent().and_then(|p| p.parent()) {
                script_candidates.push(p1.join("services/tools_service.py"));
            }
        }
    }
    let script_path = script_candidates
        .into_iter()
        .find(|p| p.exists())
        .unwrap_or_else(|| std::path::PathBuf::from("services/tools_service.py"));

    let python_cmd = if db::hidden_command("python").arg("--version").output().is_ok() {
        "python"
    } else {
        "py"
    };

    let mut cmd = db::hidden_command(python_cmd);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.arg(&script_path)
        .arg(cmd_name)
        .arg("--stdin")
        .env("PRINTFLOW_DB_PATH", db::get_db_path())
        .env("DVOICE_DB_PATH", db::get_db_path())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| format!("Failed to launch tools service: {}", e))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(json_payload.as_bytes()).map_err(|e| format!("Failed to write payload: {}", e))?;
    }
    let output = child.wait_with_output().map_err(|e| format!("Tools service error: {}", e))?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);

    for line in stdout.lines().rev() {
        let trimmed = line.trim();
        if trimmed.starts_with('{') && trimmed.ends_with('}') {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(trimmed) {
                if v["success"].as_bool() == Some(true) {
                    return Ok(trimmed.to_string());
                } else if let Some(err) = v["error"].as_str() {
                    return Err(err.to_string());
                }
            }
        }
    }
    Err(format!(
        "Tools service failed ({}): {} {}",
        cmd_name,
        stdout.trim(),
        stderr.trim()
    ))
}

#[tauri::command]
fn tools_browse_pdf_files() -> Result<Vec<String>, String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let init_dir = db::settings::get_app_settings()
            .ok()
            .map(|s| s.pdf_path.trim().replace('/', "\\"))
            .filter(|s| !s.is_empty() && std::path::Path::new(s).exists())
            .unwrap_or_default();
        let init_line = if init_dir.is_empty() {
            String::new()
        } else {
            format!("$f.InitialDirectory = '{}'", init_dir.replace('\'', "''"))
        };
        let ps_script = format!(r#"
            Add-Type -AssemblyName System.Windows.Forms
            $f = New-Object System.Windows.Forms.OpenFileDialog
            $f.Filter = "PDF Files (*.pdf)|*.pdf"
            $f.Title = "Select PDF Bills / Invoices to Merge"
            $f.Multiselect = $true
            {init_line}
            if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{
                $f.FileNames | ForEach-Object {{ Write-Output $_ }}
            }}
        "#);
        let output = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-Command", &ps_script])
            .output()
            .map_err(|e| e.to_string())?;
        let paths: Vec<String> = String::from_utf8_lossy(&output.stdout)
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect();
        Ok(paths)
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(vec![])
    }
}

#[tauri::command]
fn tools_scan_system_pdfs() -> Result<String, String> {
    run_tools_python("scan_system_pdfs", "{\"limit\":100}")
}

#[tauri::command]
fn tools_inspect_pdfs(paths: Vec<String>) -> Result<String, String> {
    let payload = serde_json::json!({ "paths": paths }).to_string();
    run_tools_python("inspect_pdfs", &payload)
}

#[tauri::command]
fn tools_merge_pdfs(paths: Vec<String>, output_name: String) -> Result<String, String> {
    let payload = serde_json::json!({ "paths": paths, "output_name": output_name }).to_string();
    run_tools_python("merge_pdfs", &payload)
}

#[tauri::command]
fn tools_get_quotation_init() -> Result<db::tools::ToolQuotationInit, String> {
    db::tools::get_quotation_init().map_err(|e| e.to_string())
}

#[tauri::command]
fn tools_list_saved_quotations() -> Result<Vec<db::tools::SavedQuotationItem>, String> {
    db::tools::list_saved_quotations().map_err(|e| e.to_string())
}

#[tauri::command]
fn tools_get_next_quotation_no() -> Result<String, String> {
    db::tools::get_next_quotation_no().map_err(|e| e.to_string())
}

#[tauri::command]
fn tools_preview_quotation(payload_json: String) -> Result<String, String> {
    run_tools_python("render_tool_quotation", &payload_json)
}

#[tauri::command]
fn tools_save_quotation(payload_json: String) -> Result<String, String> {
    let mut val: serde_json::Value =
        serde_json::from_str(&payload_json).map_err(|e| format!("Invalid quotation payload: {}", e))?;
    val["mode"] = serde_json::Value::String("save".to_string());
    let rendered = run_tools_python("render_tool_quotation", &val.to_string())?;
    let res: serde_json::Value =
        serde_json::from_str(&rendered).map_err(|e| format!("Invalid quotation render result: {}", e))?;

    let items_json = serde_json::to_string(&val["items"]).unwrap_or_else(|_| "[]".to_string());
    let input = db::tools::SaveQuotationInput {
        quotation_no: res["quotation_no"].as_str().unwrap_or("Q-001").to_string(),
        date: res["date"].as_str().unwrap_or("").to_string(),
        company: res["company"].as_str().unwrap_or("GARVI SCREEN PRINTING").to_string(),
        client_name: res["client_name"].as_str().unwrap_or("Valued Client").to_string(),
        items_json,
        subtotal: res["subtotal"].as_f64().unwrap_or(0.0),
        tax_mode: val["tax_mode"].as_str().unwrap_or("").to_string(),
        sgst: res["sgst"].as_f64().unwrap_or(0.0),
        cgst: res["cgst"].as_f64().unwrap_or(0.0),
        round_off: res["round_off"].as_f64().unwrap_or(0.0),
        grand_total: res["grand_total"].as_f64().unwrap_or(0.0),
        amount_in_words: res["amount_in_words"].as_str().unwrap_or("").to_string(),
        pdf_path: res["path"].as_str().unwrap_or("").to_string(),
    };
    db::tools::save_quotation_record(input).map_err(|e| e.to_string())?;
    Ok(rendered)
}

#[tauri::command]
fn tools_delete_quotation(quotation_no: String) -> Result<(), String> {
    db::tools::delete_quotation_record(quotation_no).map_err(|e| e.to_string())
}

#[tauri::command]
fn tools_list_outstanding_clients() -> Result<Vec<db::tools::OutstandingClientSummary>, String> {
    db::tools::list_outstanding_clients().map_err(|e| e.to_string())
}

#[tauri::command]
fn tools_get_reminder_client_details(
    client_id: i64,
    balance: f64,
    is_gst: bool,
    gst: String,
) -> Result<db::tools::ReminderClientDetails, String> {
    db::tools::get_reminder_client_details(client_id, balance, is_gst, gst).map_err(|e| e.to_string())
}

#[tauri::command]
fn tools_generate_reminder_pdf(payload_json: String) -> Result<String, String> {
    run_tools_python("generate_reminder_pdf", &payload_json)
}

#[tauri::command]
fn execute_direct_print(payload_json: String) -> Result<String, String> {
    run_tools_python("direct_print", &payload_json)
}

// --- CALCULATION ---
#[tauri::command]
fn calculate_item(
    size_w: f64,
    size_h: f64,
    color: i64,
    rate: f64,
    min_amount: f64,
    film_charge: f64,
) -> ItemCalculationResult {
    calc::calculate_item_amount(size_w, size_h, color, rate, min_amount, film_charge)
}

#[tauri::command]
fn calculate_invoice(
    items: Vec<InvoiceItem>,
    adjustment: f64,
    is_gst: bool,
    cgst_rate: f64,
    sgst_rate: f64,
    igst_rate: f64,
    auto_round: bool,
) -> InvoiceTotalsResult {
    calc::calculate_invoice_totals(&items, adjustment, is_gst, cgst_rate, sgst_rate, igst_rate, auto_round)
}

#[tauri::command]
fn format_currency(val: f64, decimals: usize, symbol: bool) -> String {
    calc::format_inr(val, decimals, symbol)
}

#[tauri::command]
fn amount_to_words(val: f64) -> String {
    calc::number_to_rupees_words(val)
}

fn find_garvi_in_dir(dir: &std::path::Path, depth: u8) -> Option<String> {
    let target_names = ["garviassistant.exe", "garvi assistant.exe"];
    if let Ok(entries) = std::fs::read_dir(dir) {
        let mut subdirs = Vec::new();
        for entry in entries.flatten() {
            let path = entry.path();
            let name_lc = entry.file_name().to_string_lossy().to_lowercase();
            if path.is_file() && target_names.contains(&name_lc.as_str()) {
                return Some(path.to_string_lossy().to_string());
            } else if path.is_dir() && depth > 0 {
                if name_lc.contains("garvi") || depth >= 2 {
                    subdirs.push(path);
                }
            }
        }
        for sub in subdirs {
            if let Some(found) = find_garvi_in_dir(&sub, depth - 1) {
                return Some(found);
            }
        }
    }
    None
}

#[tauri::command]
fn detect_garvi_assistant() -> Result<Option<String>, String> {
    let mut roots: Vec<std::path::PathBuf> = vec![
        std::path::PathBuf::from(r"C:\Program Files"),
        std::path::PathBuf::from(r"C:\Program Files (x86)"),
    ];
    if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
        roots.push(std::path::PathBuf::from(local_app).join("Programs"));
    }
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let p = std::path::PathBuf::from(&profile);
        roots.push(p.join("AppData").join("Local"));
        roots.push(p.join("Desktop"));
    }
    for root in roots {
        if root.exists() {
            if let Some(found) = find_garvi_in_dir(&root, 2) {
                return Ok(Some(found));
            }
        }
    }
    let dir_fallbacks = [
        r"C:\Program Files\Garvi Assistant",
        r"C:\Program Files (x86)\Garvi Assistant",
    ];
    for d in &dir_fallbacks {
        if std::path::Path::new(d).exists() {
            return Ok(Some((*d).to_string()));
        }
    }
    Ok(None)
}

#[tauri::command]
fn export_text_file(filename: String, content: String) -> Result<String, String> {
    let downloads_dir = std::env::var("USERPROFILE")
        .map(|p| std::path::PathBuf::from(p).join("Downloads"))
        .unwrap_or_else(|_| std::path::PathBuf::from(r"C:\Users\Aadava\Downloads"));
    let _ = std::fs::create_dir_all(&downloads_dir);
    let target = downloads_dir.join(&filename);
    std::fs::write(&target, content).map_err(|e| format!("Failed to save file: {}", e))?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
fn save_payment_receipt_image(receipt_no: String, client_name: String, image_data: String) -> Result<String, String> {
    let conn = db::open_db().map_err(|e| e.to_string())?;
    let pdf_base: String = conn.query_row(
        "SELECT invoice_pdf FROM settings LIMIT 1",
        [],
        |r| r.get(0),
    ).unwrap_or_else(|_| "D:/My Invoices/pdf".to_string());

    let receipts_folder = std::path::Path::new(&pdf_base).join("payment receipts");
    let _ = std::fs::create_dir_all(&receipts_folder);

    let clean_client = client_name.replace(|c: char| !c.is_alphanumeric() && c != '_' && c != '-', "_");
    let filename = format!("Receipt_{}_{}.jpg", receipt_no.trim(), clean_client);
    let target = receipts_folder.join(&filename);

    if let Some(bytes) = db::designs::decode_base64(&image_data) {
        std::fs::write(&target, &bytes).map_err(|e| format!("Failed to save payment receipt: {}", e))?;
        Ok(target.to_string_lossy().to_string())
    } else {
        Err("Invalid image base64 data".to_string())
    }
}

#[tauri::command]
fn convert_deliveries_to_invoices(dc_ids: Vec<i64>) -> Result<Vec<String>, String> {
    db::invoices::convert_deliveries_to_invoices(dc_ids).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_company_logo(company_name: String, file_name: String, image_data: String) -> Result<String, String> {
    let clean_comp = company_name.chars().map(|c| if ['<', '>', ':', '"', '/', '\\', '|', '?', '*'].contains(&c) { ' ' } else { c }).collect::<String>();
    let clean_comp_str = clean_comp.split_whitespace().collect::<Vec<_>>().join(" ");
    
    let base_dir = db::get_app_data_dir();
    let comp_dir = base_dir.join("company");
    let _ = std::fs::create_dir_all(&comp_dir);

    let raw_fn = if file_name.trim().is_empty() {
        if !clean_comp_str.is_empty() {
            format!("{}_logo", clean_comp_str)
        } else {
            "logo".to_string()
        }
    } else {
        std::path::Path::new(file_name.trim())
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("logo")
            .to_string()
    };
    let clean_stem: String = raw_fn
        .chars()
        .map(|c| if ['<', '>', ':', '"', '/', '\\', '|', '?', '*'].contains(&c) { '_' } else { c })
        .collect();
    let clean_fn = format!("{}.png", if clean_stem.trim().is_empty() { "logo".to_string() } else { clean_stem.trim().to_string() });
    
    let dest_file = comp_dir.join(&clean_fn);
    
    if image_data.starts_with("data:") {
        if let Some(bytes) = db::designs::decode_base64(&image_data) {
            std::fs::write(&dest_file, &bytes).map_err(|e| format!("Failed to write logo file: {}", e))?;
        } else {
            return Err("Invalid base64 image data for logo".to_string());
        }
    } else if let Ok(bytes) = std::fs::read(&image_data) {
        std::fs::write(&dest_file, &bytes).map_err(|e| format!("Failed to copy logo file: {}", e))?;
    } else {
        std::fs::write(&dest_file, image_data.as_bytes()).map_err(|e| format!("Failed to save logo text: {}", e))?;
    }

    Ok(dest_file.to_string_lossy().to_string())
}

#[tauri::command]
fn list_system_printers() -> Result<Vec<String>, String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let output = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-Command", "Get-CimInstance Win32_Printer | Sort-Object -Descending Default | Select-Object -ExpandProperty Name"])
            .output();
        if let Ok(out) = output {
            let stdout = String::from_utf8_lossy(&out.stdout);
            let list: Vec<String> = stdout
                .lines()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
            if !list.is_empty() {
                return Ok(list);
            }
        }
        Ok(vec!["Default Printer".to_string()])
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(vec!["Default Printer".to_string()])
    }
}

#[tauri::command]
fn open_printer_properties(printer_name: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let _ = Command::new("rundll32.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["printui.dll,PrintUIEntry", "/p", "/n", &printer_name])
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(())
    }
}

// --- PRODUCTION PDF EXPORT COMMANDS (WITH OPTION A RESIDENT DAEMON) ---
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, ChildStdout, Stdio};
use std::sync::Mutex;

struct PythonDaemon {
    child: Child,
    stdin: ChildStdin,
    reader: BufReader<ChildStdout>,
}

static PYTHON_DAEMON: Mutex<Option<PythonDaemon>> = Mutex::new(None);

fn get_daemon_response(payload: &serde_json::Value) -> Result<String, String> {
    let mut lock = PYTHON_DAEMON.lock().map_err(|e| e.to_string())?;

    let mut spawn_needed = false;
    if let Some(ref mut d) = *lock {
        if let Ok(Some(_)) = d.child.try_wait() {
            spawn_needed = true;
        }
    } else {
        spawn_needed = true;
    }

    if spawn_needed {
        *lock = None;
        let mut script_candidates = vec![std::path::PathBuf::from("services/pdf_generator.py")];
        if let Ok(exe) = std::env::current_exe() {
            if let Some(exe_dir) = exe.parent() {
                script_candidates.push(exe_dir.join("services/pdf_generator.py"));
                if let Some(ws) = exe_dir.parent().and_then(|p| p.parent()).and_then(|p| p.parent()) {
                    script_candidates.push(ws.join("services/pdf_generator.py"));
                }
            }
        }
        if let Ok(cwd) = std::env::current_dir() {
            script_candidates.push(cwd.join("services/pdf_generator.py"));
        }
        script_candidates.push(std::path::PathBuf::from("services/pdf_generator.py"));
        let script_path = script_candidates
            .into_iter()
            .find(|p| p.exists())
            .unwrap_or_else(|| std::path::PathBuf::from("services/pdf_generator.py"));

        static PYTHON_CMD: std::sync::OnceLock<&'static str> = std::sync::OnceLock::new();
        let python_cmd = *PYTHON_CMD.get_or_init(|| {
            if db::hidden_command("python").arg("--version").output().is_ok() {
                "python"
            } else {
                "py"
            }
        });

        let mut cmd = db::hidden_command(python_cmd);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        cmd.env("PRINTFLOW_DB_PATH", db::get_db_path());
        cmd.env("DVOICE_DB_PATH", db::get_db_path());
        cmd.arg(&script_path).arg("daemon");
        cmd.stdin(Stdio::piped());
        cmd.stdout(Stdio::piped());
        cmd.stderr(Stdio::null());

        let mut child = cmd.spawn().map_err(|e| format!("Failed to spawn Python daemon: {}", e))?;
        let stdin = child.stdin.take().ok_or("Failed to capture stdin")?;
        let stdout = child.stdout.take().ok_or("Failed to capture stdout")?;
        let mut reader = BufReader::new(stdout);

        let mut ready_line = String::new();
        reader.read_line(&mut ready_line).map_err(|e| format!("Failed to read daemon handshake: {}", e))?;

        *lock = Some(PythonDaemon {
            child,
            stdin,
            reader,
        });
    }

    if let Some(ref mut d) = *lock {
        let req_json = serde_json::to_string(payload).map_err(|e| e.to_string())? + "\n";
        d.stdin.write_all(req_json.as_bytes()).map_err(|e| format!("Write to daemon stdin failed: {}", e))?;
        d.stdin.flush().map_err(|e| format!("Flush daemon stdin failed: {}", e))?;

        let mut resp_line = String::new();
        d.reader.read_line(&mut resp_line).map_err(|e| format!("Read from daemon stdout failed: {}", e))?;
        let trimmed = resp_line.trim();
        if trimmed.is_empty() {
            return Err("Empty response from Python daemon".to_string());
        }
        return Ok(trimmed.to_string());
    }

    Err("Daemon unavailable".to_string())
}

fn run_pdf_cmd(cmd_name: &str, id_or_arg: &str, extra: Vec<&str>) -> Result<String, String> {
    let is_preview = cmd_name.starts_with("preview");
    let payload = serde_json::json!({
        "cmd": cmd_name,
        "id": id_or_arg,
        "extra_args": extra
    });

    if let Ok(resp_str) = get_daemon_response(&payload) {
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&resp_str) {
            if v["success"].as_bool() == Some(true) {
                if is_preview {
                    return Ok(resp_str);
                } else if let Some(p) = v["path"].as_str() {
                    return Ok(p.to_string());
                } else {
                    return Ok(resp_str);
                }
            } else if let Some(err) = v["error"].as_str() {
                return Err(err.to_string());
            }
        }
    }

    // Fallback to standard CLI invocation
    let mut args = vec![cmd_name, id_or_arg];
    for e in &extra {
        args.push(e);
    }
    run_python_pdf_generator(&args)
}

fn run_python_pdf_generator(args: &[&str]) -> Result<String, String> {
    let mut script_candidates = vec![std::path::PathBuf::from("services/pdf_generator.py")];
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            script_candidates.push(exe_dir.join("services/pdf_generator.py"));
            if let Some(ws) = exe_dir.parent().and_then(|p| p.parent()).and_then(|p| p.parent()) {
                script_candidates.push(ws.join("services/pdf_generator.py"));
            }
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        script_candidates.push(cwd.join("services/pdf_generator.py"));
    }
    script_candidates.push(std::path::PathBuf::from("services/pdf_generator.py"));

    let script_path = script_candidates
        .into_iter()
        .find(|p| p.exists())
        .unwrap_or_else(|| std::path::PathBuf::from("services/pdf_generator.py"));

    static PYTHON_CMD: std::sync::OnceLock<&'static str> = std::sync::OnceLock::new();
    let python_cmd = *PYTHON_CMD.get_or_init(|| {
        if db::hidden_command("python").arg("--version").output().is_ok() {
            "python"
        } else {
            "py"
        }
    });

    let mut cmd = db::hidden_command(python_cmd);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.env("PRINTFLOW_DB_PATH", db::get_db_path());
    cmd.env("DVOICE_DB_PATH", db::get_db_path());
    cmd.arg(&script_path);
    for a in args {
        cmd.arg(a);
    }

    let output = cmd.output().map_err(|e| format!("Failed to run PDF generator: {}", e))?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);

    for line in stdout.lines().rev() {
        let trimmed = line.trim();
        if trimmed.starts_with('{') && trimmed.ends_with('}') {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(trimmed) {
                if v["success"].as_bool() == Some(true) {
                    let is_preview = args.first().map(|s| s.starts_with("preview")).unwrap_or(false);
                    if is_preview {
                        return Ok(trimmed.to_string());
                    } else if let Some(p) = v["path"].as_str() {
                        return Ok(p.to_string());
                    } else {
                        return Ok(trimmed.to_string());
                    }
                } else if let Some(err) = v["error"].as_str() {
                    return Err(err.to_string());
                }
            }
        }
    }

    if !output.status.success() {
        return Err(format!("PDF export failed ({}): {}\n{}", output.status, stderr, stdout));
    }

    Ok(stdout.trim().to_string())
}

#[tauri::command]
fn export_invoice_pdf(invoice_id: i64, template_choice: Option<String>) -> Result<String, String> {
    let id_str = invoice_id.to_string();
    let tpl = template_choice.unwrap_or_default();
    if tpl.trim().is_empty() {
        run_pdf_cmd("invoice", &id_str, vec![])
    } else {
        run_pdf_cmd("invoice", &id_str, vec![tpl.trim()])
    }
}

#[tauri::command]
fn get_invoice_pdf_preview(invoice_id: i64, template_choice: Option<String>) -> Result<String, String> {
    let id_str = invoice_id.to_string();
    let tpl = template_choice.unwrap_or_default();
    if tpl.trim().is_empty() {
        run_pdf_cmd("preview_invoice", &id_str, vec![])
    } else {
        run_pdf_cmd("preview_invoice", &id_str, vec![tpl.trim()])
    }
}

#[tauri::command]
fn get_bulk_invoices_pdf_preview(invoice_ids: Vec<i64>) -> Result<String, String> {
    let ids_str = invoice_ids.iter().map(|id| id.to_string()).collect::<Vec<_>>().join(",");
    run_pdf_cmd("preview_bulk_invoices", &ids_str, vec![])
}

#[tauri::command]
fn export_delivery_pdf(dc_id: i64) -> Result<String, String> {
    run_pdf_cmd("delivery", &dc_id.to_string(), vec![])
}

#[tauri::command]
fn get_delivery_pdf_preview(dc_id: i64) -> Result<String, String> {
    run_pdf_cmd("preview_delivery", &dc_id.to_string(), vec![])
}

#[tauri::command]
fn get_bulk_deliveries_pdf_preview(dc_ids: Vec<i64>) -> Result<String, String> {
    let ids_str = dc_ids.iter().map(|id| id.to_string()).collect::<Vec<_>>().join(",");
    run_pdf_cmd("preview_bulk_deliveries", &ids_str, vec![])
}

#[tauri::command]
fn export_statement_pdf(client_name: String, from_date: Option<String>, to_date: Option<String>) -> Result<String, String> {
    let f_str = from_date.unwrap_or_default();
    let t_str = to_date.unwrap_or_default();
    let mut extra = Vec::new();
    if !f_str.is_empty() { extra.push(f_str.as_str()); }
    if !t_str.is_empty() { extra.push(t_str.as_str()); }
    run_pdf_cmd("statement", &client_name, extra)
}

#[tauri::command]
fn get_statement_pdf_preview(client_name: String, from_date: Option<String>, to_date: Option<String>) -> Result<String, String> {
    let f_str = from_date.unwrap_or_default();
    let t_str = to_date.unwrap_or_default();
    let mut extra = Vec::new();
    if !f_str.is_empty() { extra.push(f_str.as_str()); }
    if !t_str.is_empty() { extra.push(t_str.as_str()); }
    run_pdf_cmd("preview_statement", &client_name, extra)
}

#[tauri::command]
fn export_design_artwork_pdf(source_type: String, source_id: i64, items_json: Option<String>) -> Result<String, String> {
    if let Some(json_str) = items_json {
        if !json_str.trim().is_empty() {
            let temp_path = std::env::temp_dir().join(format!("artwork_items_{}.json", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis()));
            let _ = std::fs::write(&temp_path, &json_str);
            let path_str = temp_path.to_string_lossy().to_string();
            let res = run_pdf_cmd("artwork_items", &path_str, vec![]);
            let _ = std::fs::remove_file(temp_path);
            return res;
        }
    }
    run_pdf_cmd("artwork", &source_type, vec![&source_id.to_string()])
}

#[tauri::command]
fn get_artwork_pdf_preview(source_type: String, source_id: i64, items_json: Option<String>) -> Result<String, String> {
    if let Some(json_str) = items_json {
        if !json_str.trim().is_empty() {
            let temp_path = std::env::temp_dir().join(format!("artwork_items_prev_{}.json", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis()));
            let _ = std::fs::write(&temp_path, &json_str);
            let path_str = temp_path.to_string_lossy().to_string();
            let res = run_pdf_cmd("preview_artwork_items", &path_str, vec![]);
            let _ = std::fs::remove_file(temp_path);
            return res;
        }
    }
    run_pdf_cmd("preview_artwork", &source_type, vec![&source_id.to_string()])
}

#[tauri::command]
fn export_quotation_pdf(client_name: String, gst_text: Option<String>) -> Result<String, String> {
    let gst_str = gst_text.unwrap_or_else(|| "0%".to_string());
    run_pdf_cmd("quotation", &client_name, vec![gst_str.as_str()])
}

#[tauri::command]
fn get_quotation_pdf_preview(client_name: String, gst_text: Option<String>) -> Result<String, String> {
    let gst_str = gst_text.unwrap_or_else(|| "0%".to_string());
    run_pdf_cmd("preview_quotation", &client_name, vec![gst_str.as_str()])
}

#[tauri::command]
fn find_garvi_design_image(client_name: String, file_name: String, details: Option<String>) -> Result<Option<String>, String> {
    Ok(db::garvi::find_garvi_design_image(&client_name, &file_name, details.as_deref()))
}

#[tauri::command]
fn cleanup_garvi_staging_files(paths: Vec<String>) -> Result<(), String> {
    db::garvi::cleanup_staging_paths_bg(paths);
    Ok(())
}

#[tauri::command]
fn export_monthly_report_pdf(year: i32, month: i32) -> Result<String, String> {
    let y_str = year.to_string();
    let m_str = month.to_string();
    run_pdf_cmd("monthly_report", &y_str, vec![&m_str])
}

#[tauri::command]
fn get_monthly_report_preview(year: i32, month: i32) -> Result<String, String> {
    let y_str = year.to_string();
    let m_str = month.to_string();
    run_pdf_cmd("preview_monthly_report", &y_str, vec![&m_str])
}

#[tauri::command]
fn open_in_file_manager(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        let p = std::path::Path::new(&path);
        if p.is_file() {
            let _ = Command::new("explorer")
                .arg(format!("/select,\"{}\"", path.replace('/', "\\")))
                .spawn();
        } else {
            let _ = Command::new("explorer")
                .arg(path.replace('/', "\\"))
                .spawn();
        }
    }
    Ok(())
}

#[tauri::command]
fn open_file_external(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let _ = db::hidden_command("cmd")
            .args(&["/c", "start", "", &path.replace('/', "\\")])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn backup_database(custom_dir: Option<String>) -> Result<String, String> {
    let conn = db::open_db().map_err(|e| e.to_string())?;
    let default_dir = db::get_app_data_dir().join("backups").join("manual");
    let backup_dir = if let Some(d) = custom_dir {
        if !d.trim().is_empty() { d.trim().to_string() } else { default_dir.to_string_lossy().to_string() }
    } else {
        let saved: String = conn.query_row(
            "SELECT COALESCE(backup_location, '') FROM settings LIMIT 1",
            [],
            |r| r.get::<_, String>(0),
        ).unwrap_or_default();
        if saved.trim().is_empty() { default_dir.to_string_lossy().to_string() } else { saved }
    };

    let dir_path = std::path::Path::new(&backup_dir);
    let _ = std::fs::create_dir_all(dir_path);

    use std::time::SystemTime;
    let now = SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let filename = format!("printflow_backup_{}.db", now);
    let dest = dir_path.join(&filename);

    let mut dest_conn = rusqlite::Connection::open(&dest).map_err(|e| format!("Failed to create backup file: {}", e))?;
    {
        let backup = rusqlite::backup::Backup::new(&conn, &mut dest_conn)
            .map_err(|e| format!("Failed to initialize SQLite backup: {}", e))?;
        backup.run_to_completion(500, std::time::Duration::from_millis(10), None)
            .map_err(|e| format!("SQLite online backup failed: {}", e))?;
    }
    let size_bytes = std::fs::metadata(&dest).map(|m| m.len() as i64).unwrap_or(0);
    db::notifications::mark_backup_timestamp(&conn);
    db::finance_erp::record_backup_history("Manual", &dest.to_string_lossy(), size_bytes, "Success");

    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
fn choose_restore_file_dialog() -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let ps_script = r#"
            Add-Type -AssemblyName System.Windows.Forms
            $f = New-Object System.Windows.Forms.OpenFileDialog
            $f.Filter = "SQLite Database (*.db;*.sqlite;*.gi)|*.db;*.sqlite;*.gi|All Files (*.*)|*.*"
            $f.Title = "Select Database File to Restore"
            $f.InitialDirectory = "D:\My Invoices"
            if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
                Write-Output $f.FileName
            }
        "#;
        let output = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-Command", ps_script])
            .output()
            .map_err(|e| e.to_string())?;
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if path.is_empty() {
            Ok(None)
        } else {
            Ok(Some(path))
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(None)
    }
}

#[tauri::command]
fn restore_database(source_path: String) -> Result<String, String> {
    let src = std::path::Path::new(&source_path);
    if !src.exists() {
        return Err("Selected backup file does not exist.".to_string());
    }

    // Verify SQLite header magic bytes
    let mut f = std::fs::File::open(src).map_err(|e| format!("Cannot open file: {}", e))?;
    use std::io::Read;
    let mut header = [0u8; 16];
    if f.read_exact(&mut header).is_err() || &header != b"SQLite format 3\0" {
        return Err("The selected file is not a valid SQLite database.".to_string());
    }

    // Create pre-restore safety backup before overwriting active database
    let safety_dir = db::get_app_data_dir().join("backups").join("pre_restore");
    let _ = std::fs::create_dir_all(&safety_dir);
    let safety_path = safety_dir.join("pre_restore_safety.db");
    if let Ok(active_conn) = db::open_db() {
        if let Ok(mut safe_conn) = rusqlite::Connection::open(&safety_path) {
            if let Ok(bkp) = rusqlite::backup::Backup::new(&active_conn, &mut safe_conn) {
                let _ = bkp.run_to_completion(500, std::time::Duration::from_millis(10), None);
            }
        }
    }

    // Connect to source backup database
    let src_conn = rusqlite::Connection::open(src)
        .map_err(|e| format!("Cannot open backup database: {}", e))?;

    // Connect to active destination database
    let mut dest_conn = db::open_db()
        .map_err(|e| format!("Cannot connect to active database: {}", e))?;

    // Perform online SQLite page backup into active database (handles active connection without OS lock errors)
    let backup = rusqlite::backup::Backup::new(&src_conn, &mut dest_conn)
        .map_err(|e| format!("Failed to initialize database restore: {}", e))?;

    backup.run_to_completion(500, std::time::Duration::from_millis(10), None)
        .map_err(|e| format!("Database restore failed: {}", e))?;

    let filename = src.file_name().and_then(|n| n.to_str()).unwrap_or("backup file");
    Ok(format!("Database restored successfully from {}", filename))
}

#[tauri::command]
fn reset_all_data_start_fresh() -> Result<(), String> {
    let mut conn = db::open_db().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    // Tables to wipe completely (Starting fresh)
    // PRESERVING STRICTLY: design_details, payment_type, product_formats, tax_slabs
    let wipe_tables = [
        "clients",
        "delivery_challans",
        "delivery_items",
        "invoices",
        "invoice_items",
        "payments",
        "adjustments",
        "ledger_entries",
        "gst_table",
        "notifications",
        "quotations",
        "price_groups",
        "group_prices",
        "app_kv_store",
        "account",
        "gst_due_dates",
        "enquiries",
        "erp_quotations",
        "erp_quotation_items",
        "erp_quotation_revisions",
        "sales_orders",
        "sales_order_items",
        "customer_material_receipts",
        "artworks",
        "screens_register",
        "machines_register",
        "job_cards",
        "production_sessions",
        "inventory_items",
        "stock_movements",
        "suppliers",
        "purchase_orders",
        "purchase_po_items",
        "goods_receipts",
        "purchase_bills",
        "supplier_payments",
        "qc_inspections",
        "packing_records",
        "dispatches",
        "expenses",
        "journal_entries",
        "journal_lines",
        "job_cost_sheets",
        "audit_logs",
        "backup_history",
    ];

    for t in &wipe_tables {
        let _ = tx.execute(&format!("DELETE FROM \"{}\"", t), []);
        let _ = tx.execute("DELETE FROM sqlite_sequence WHERE name = ?1", [t]);
    }
    let _ = tx.execute("UPDATE document_sequences SET next_number = 1", []);
    let _ = tx.execute("UPDATE accounts_chart SET balance = 0.0", []);

    // Reset company profiles to empty strings for a complete fresh start
    let _ = tx.execute(
        "UPDATE profile SET company = '', pro_name = '', designation = '', first_name = '', last_name = '',
         email = '', phone_no = '', add1 = '', add2 = '', add3 = '', city = '', state = '',
         gst = '', bank = '', ac_no = '', ac_name = '', ifsc = '', upi = '', hsn = '', logo = ''",
        [],
    );

    // Reset settings storage paths, sequence counters, and data management locations
    let _ = tx.execute(
        "UPDATE settings SET 
            tax_invoice_no = 1, regular_invoice_no = 1, tax_delivery_no = 1, regular_delivery_no = 1, payment_receipt_no = 1,
            pdf_generation = 'No', client_type = 'Customer', pending_delivery = 'Show',
            invoice_name = 'Invoice', invoice_pdf = '', design_path = '', design_pdf = '',
            statements = '', terms = '', business_name = '', gstn = '', default_gst = '',
            q1 = '', q2 = '', q3 = '', q4 = '', auto_backup = 'No', backup_location = '',
            Folder = '', garvi_path = ''",
        [],
    );

    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

// ==========================================
// PRINTFLOW ERP COMMANDS (ALL 7 PHASES)
// ==========================================

#[tauri::command]
fn list_document_sequences() -> Result<Vec<db::sequences::DocumentSequence>, String> {
    db::sequences::list_document_sequences().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_document_sequence(seq: db::sequences::DocumentSequence) -> Result<(), String> {
    db::sequences::save_document_sequence(seq).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_document_sequences_bulk(seqs: Vec<db::sequences::DocumentSequence>) -> Result<(), String> {
    db::sequences::save_document_sequences_bulk(seqs).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_next_document_number(doc_key: String) -> Result<String, String> {
    db::sequences::get_next_formatted_number(&doc_key).map_err(|e| e.to_string())
}

#[tauri::command]
fn calculate_screen_print_item(input: calc::ScreenPrintCalculationInput) -> calc::ScreenPrintCalculationResult {
    calc::calculate_screen_print_item(&input)
}

#[tauri::command]
fn list_garment_masters() -> Result<Vec<db::sales_erp::GarmentMaster>, String> {
    db::sales_erp::list_garment_masters().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_garment_master(input: db::sales_erp::GarmentMaster) -> Result<i64, String> {
    db::sales_erp::save_garment_master(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_print_methods() -> Result<Vec<db::sales_erp::PrintMethodRecord>, String> {
    db::sales_erp::list_print_methods().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_print_method(input: db::sales_erp::PrintMethodRecord) -> Result<i64, String> {
    db::sales_erp::save_print_method(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_enquiries(search: String, status: String) -> Result<Vec<db::sales_erp::EnquiryRecord>, String> {
    db::sales_erp::list_enquiries(&search, &status).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_enquiry(input: db::sales_erp::EnquiryRecord) -> Result<i64, String> {
    db::sales_erp::save_enquiry(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_enquiry(id: i64) -> Result<(), String> {
    db::sales_erp::delete_enquiry(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_erp_quotations(search: String, status: String) -> Result<Vec<db::sales_erp::ErpQuotationHeader>, String> {
    db::sales_erp::list_erp_quotations(&search, &status).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_erp_quotation(id: i64) -> Result<Option<db::sales_erp::ErpQuotationFull>, String> {
    db::sales_erp::get_erp_quotation(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_erp_quotation(input: db::sales_erp::ErpQuotationFull) -> Result<i64, String> {
    db::sales_erp::save_erp_quotation(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_erp_quotation(id: i64) -> Result<(), String> {
    db::sales_erp::delete_erp_quotation(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn convert_quotation_to_order(quotation_id: i64, order_type: String) -> Result<String, String> {
    db::sales_erp::convert_quotation_to_order(quotation_id, &order_type).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_sales_orders(search: String, status: String) -> Result<Vec<db::sales_erp::SalesOrderHeader>, String> {
    db::sales_erp::list_sales_orders(&search, &status).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_sales_order(id: i64) -> Result<Option<db::sales_erp::SalesOrderFull>, String> {
    db::sales_erp::get_sales_order(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_sales_order(input: db::sales_erp::SalesOrderFull) -> Result<i64, String> {
    db::sales_erp::save_sales_order(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_sales_order(id: i64) -> Result<(), String> {
    db::sales_erp::delete_sales_order(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_customer_material_receipts(order_no: Option<String>) -> Result<Vec<db::sales_erp::CustomerMaterialReceipt>, String> {
    db::sales_erp::list_customer_material_receipts(order_no).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_customer_material_receipt(input: db::sales_erp::CustomerMaterialReceipt) -> Result<i64, String> {
    db::sales_erp::save_customer_material_receipt(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_erp_artworks(search: String) -> Result<Vec<db::production_erp::ErpArtworkRecord>, String> {
    db::production_erp::list_erp_artworks(&search).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_erp_artwork(input: db::production_erp::ErpArtworkRecord) -> Result<i64, String> {
    db::production_erp::save_erp_artwork(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_screens() -> Result<Vec<db::production_erp::ScreenRegisterRecord>, String> {
    db::production_erp::list_screens().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_screen(input: db::production_erp::ScreenRegisterRecord) -> Result<i64, String> {
    db::production_erp::save_screen(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_machines() -> Result<Vec<db::production_erp::MachineRegisterRecord>, String> {
    db::production_erp::list_machines().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_machine(input: db::production_erp::MachineRegisterRecord) -> Result<i64, String> {
    db::production_erp::save_machine(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_job_cards(search: String, stage: String) -> Result<Vec<db::production_erp::JobCardRecord>, String> {
    db::production_erp::list_job_cards(&search, &stage).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_job_card(input: db::production_erp::JobCardRecord) -> Result<i64, String> {
    db::production_erp::save_job_card(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn update_job_card_stage(id: i64, stage: String) -> Result<(), String> {
    db::production_erp::update_job_card_stage(id, &stage).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_production_sessions(job_card_id: Option<i64>) -> Result<Vec<db::production_erp::ProductionSessionRecord>, String> {
    db::production_erp::list_production_sessions(job_card_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_production_session(input: db::production_erp::ProductionSessionRecord) -> Result<i64, String> {
    db::production_erp::save_production_session(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_inventory_items(search: String, category: String) -> Result<Vec<db::inventory_erp::InventoryItemRecord>, String> {
    db::inventory_erp::list_inventory_items(&search, &category).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_inventory_item(input: db::inventory_erp::InventoryItemRecord) -> Result<i64, String> {
    db::inventory_erp::save_inventory_item(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn record_stock_movement(input: db::inventory_erp::StockMovementRecord) -> Result<i64, String> {
    db::inventory_erp::record_stock_movement(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_stock_movements(item_id: Option<i64>) -> Result<Vec<db::inventory_erp::StockMovementRecord>, String> {
    db::inventory_erp::list_stock_movements(item_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_suppliers() -> Result<Vec<db::inventory_erp::SupplierRecord>, String> {
    db::inventory_erp::list_suppliers().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_supplier(input: db::inventory_erp::SupplierRecord) -> Result<i64, String> {
    db::inventory_erp::save_supplier(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_purchase_orders() -> Result<Vec<db::inventory_erp::PurchaseOrderHeader>, String> {
    db::inventory_erp::list_purchase_orders().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_purchase_order(input: db::inventory_erp::PurchaseOrderFull) -> Result<i64, String> {
    db::inventory_erp::save_purchase_order(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_goods_receipts() -> Result<Vec<db::inventory_erp::GoodsReceiptRecord>, String> {
    db::inventory_erp::list_goods_receipts().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_goods_receipt(input: db::inventory_erp::GoodsReceiptRecord) -> Result<i64, String> {
    db::inventory_erp::save_goods_receipt(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_purchase_bills() -> Result<Vec<db::inventory_erp::PurchaseBillRecord>, String> {
    db::inventory_erp::list_purchase_bills().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_purchase_bill(input: db::inventory_erp::PurchaseBillRecord) -> Result<i64, String> {
    db::inventory_erp::save_purchase_bill(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_supplier_payment(input: db::inventory_erp::SupplierPaymentRecord) -> Result<i64, String> {
    db::inventory_erp::save_supplier_payment(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_qc_inspections() -> Result<Vec<db::operations_erp::QcInspectionRecord>, String> {
    db::operations_erp::list_qc_inspections().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_qc_inspection(input: db::operations_erp::QcInspectionRecord) -> Result<i64, String> {
    db::operations_erp::save_qc_inspection(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_packing_records() -> Result<Vec<db::operations_erp::PackingRecord>, String> {
    db::operations_erp::list_packing_records().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_packing_record(input: db::operations_erp::PackingRecord) -> Result<i64, String> {
    db::operations_erp::save_packing_record(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_dispatches() -> Result<Vec<db::operations_erp::DispatchRecord>, String> {
    db::operations_erp::list_dispatches().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_dispatch(input: db::operations_erp::DispatchRecord) -> Result<i64, String> {
    db::operations_erp::save_dispatch(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_expenses(search: String) -> Result<Vec<db::finance_erp::ExpenseRecord>, String> {
    db::finance_erp::list_expenses(&search).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_expense(input: db::finance_erp::ExpenseRecord) -> Result<i64, String> {
    db::finance_erp::save_expense(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_expense(id: i64) -> Result<(), String> {
    db::finance_erp::delete_expense(id).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_accounts_chart() -> Result<Vec<db::finance_erp::AccountChartRecord>, String> {
    db::finance_erp::list_accounts_chart().map_err(|e| e.to_string())
}

#[tauri::command]
fn list_journal_entries() -> Result<Vec<db::finance_erp::JournalEntryRecord>, String> {
    db::finance_erp::list_journal_entries().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_financial_statements() -> Result<db::finance_erp::FinancialStatements, String> {
    db::finance_erp::get_financial_statements().map_err(|e| e.to_string())
}

#[tauri::command]
fn list_job_cost_sheets() -> Result<Vec<db::finance_erp::JobCostSheetRecord>, String> {
    db::finance_erp::list_job_cost_sheets().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_job_cost_sheet(input: db::finance_erp::JobCostSheetRecord) -> Result<i64, String> {
    db::finance_erp::save_job_cost_sheet(input).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_backup_history() -> Result<Vec<db::finance_erp::BackupHistoryRecord>, String> {
    db::finance_erp::list_backup_history().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_erp_dashboard_summary() -> Result<db::finance_erp::ErpDashboardSummary, String> {
    db::finance_erp::get_erp_dashboard_summary().map_err(|e| e.to_string())
}

#[tauri::command]
fn close_splashscreen(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.maximize();
        let _ = main_win.show();
        let _ = main_win.set_focus();
    }
    if let Some(splash_win) = app.get_webview_window("splashscreen") {
        let _ = splash_win.close();
    }
    Ok(())
}

fn shutdown_python_daemon() {
    if let Ok(mut guard) = PYTHON_DAEMON.lock() {
        if let Some(mut d) = guard.take() {
            let _ = d.child.kill();
            let _ = d.child.wait();
        }
    }
}

#[tauri::command]
fn exit_app(app: tauri::AppHandle) -> Result<(), String> {
    shutdown_python_daemon();
    if let Some(splash) = app.get_webview_window("splashscreen") {
        let _ = splash.destroy();
    }
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.destroy();
    }
    app.exit(0);
    std::process::exit(0);
}

#[cfg(target_os = "windows")]
mod single_instance {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    type HANDLE = isize;
    const ERROR_ALREADY_EXISTS: u32 = 183;
    const EVENT_MODIFY_STATE: u32 = 0x0002;
    const INFINITE: u32 = 0xFFFFFFFF;

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateMutexW(lp_mutex_attributes: *const std::ffi::c_void, b_initial_owner: i32, lp_name: *const u16) -> HANDLE;
        fn GetLastError() -> u32;
        fn CreateEventW(lp_event_attributes: *const std::ffi::c_void, b_manual_reset: i32, b_initial_state: i32, lp_name: *const u16) -> HANDLE;
        fn OpenEventW(dw_desired_access: u32, b_inherit_handle: i32, lp_name: *const u16) -> HANDLE;
        fn SetEvent(h_event: HANDLE) -> i32;
        fn WaitForSingleObject(h_handle: HANDLE, dw_milliseconds: u32) -> u32;
        fn CloseHandle(h_object: HANDLE) -> i32;
    }

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    pub struct SingleInstanceGuard {
        _mutex: HANDLE,
        show_event: HANDLE,
    }

    /// Returns `Some(guard)` for the primary instance, or `None` after signaling the running instance.
    pub fn acquire_or_signal() -> Option<SingleInstanceGuard> {
        let mutex_name = to_wide("Local\\Garvi_PrintFlow_ERP_Mutex");
        let event_name = to_wide("Local\\Garvi_PrintFlow_ERP_Show_Event");
        unsafe {
            let h_mutex = CreateMutexW(std::ptr::null(), 1, mutex_name.as_ptr());
            let err = GetLastError();
            if err == ERROR_ALREADY_EXISTS {
                let h_ev = OpenEventW(EVENT_MODIFY_STATE, 0, event_name.as_ptr());
                if h_ev != 0 {
                    let _ = SetEvent(h_ev);
                    let _ = CloseHandle(h_ev);
                }
                if h_mutex != 0 {
                    let _ = CloseHandle(h_mutex);
                }
                return None;
            }
            let h_ev = CreateEventW(std::ptr::null(), 0, 0, event_name.as_ptr());
            Some(SingleInstanceGuard {
                _mutex: h_mutex,
                show_event: h_ev,
            })
        }
    }

    pub fn spawn_focus_listener(guard: SingleInstanceGuard, app_handle: tauri::AppHandle) {
        use tauri::Manager;
        let show_ev = guard.show_event;
        std::mem::forget(guard);
        if show_ev == 0 {
            return;
        }
        std::thread::spawn(move || loop {
            let wait_res = unsafe { WaitForSingleObject(show_ev, INFINITE) };
            if wait_res != 0 {
                break;
            }
            if let Some(main_win) = app_handle.get_webview_window("main") {
                let _ = main_win.unminimize();
                let _ = main_win.show();
                let _ = main_win.set_focus();
            } else if let Some(splash_win) = app_handle.get_webview_window("splashscreen") {
                let _ = splash_win.unminimize();
                let _ = splash_win.show();
                let _ = splash_win.set_focus();
            }
        });
    }
}

fn main() {
    if std::env::args().any(|a| a == "--system-notify") {
        let _ = db::notifications::evaluate_notifications("system");
        return;
    }

    #[cfg(target_os = "windows")]
    let instance_guard = match single_instance::acquire_or_signal() {
        Some(g) => Some(g),
        None => return,
    };

    std::panic::set_hook(Box::new(|info| {
        let msg = format!("PANIC: {}\n", info);
        eprintln!("{}", msg);
        let _ = std::fs::write("panic.log", &msg);
        let _ = std::fs::write(db::get_app_data_dir().join("panic.log"), &msg);
    }));

    tauri::Builder::default()
        .on_window_event(|window, event| {
            if window.label() == "main" {
                match event {
                    tauri::WindowEvent::CloseRequested { .. } | tauri::WindowEvent::Destroyed => {
                        shutdown_python_daemon();
                    }
                    _ => {}
                }
            }
        })
        .setup(move |app| {
            #[cfg(target_os = "windows")]
            if let Some(guard) = instance_guard {
                single_instance::spawn_focus_listener(guard, app.handle().clone());
            }

            if let Some(splash) = app.get_webview_window("splashscreen") {
                let _ = splash.show();
                let _ = splash.set_focus();
            }

            // Defer creating the heavy hidden main window by 40ms so splashscreen paints first with minimal startup delay
            let handle_main = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(40));
                if handle_main.get_webview_window("main").is_none() {
                    let _ = tauri::WebviewWindowBuilder::new(
                        &handle_main,
                        "main",
                        tauri::WebviewUrl::App("index.html".into()),
                    )
                    .title("Garvi Screen Printing — PrintFlow ERP")
                    .inner_size(1320.0, 840.0)
                    .min_inner_size(950.0, 650.0)
                    .center()
                    .resizable(true)
                    .visible(false)
                    .build();
                }
            });

            // Failsafe reveal if background UI fails to signal readiness within 5.5s
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(5500));
                if handle.get_webview_window("splashscreen").is_some() {
                    let _ = close_splashscreen(handle);
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            close_splashscreen,
            exit_app,
            get_dashboard_stats,
            get_dashboard_analytics,
            get_monthly_executive_report,
            list_available_report_months,
            list_clients,
            list_clients_detailed,
            get_client_by_id,
            save_client,
            save_client_full,
            delete_client_by_name,
            get_client_overview,
            get_client_quotation,
            get_client_designs,
            get_client_record_analytics,
            list_challans,
            get_challan_by_id,
            get_unbilled_challans,
            get_next_dc_number,
            save_challan,
            cancel_challan,
            delete_challan,
            list_invoices,
            get_invoice_by_id,
            get_next_invoice_number,
            save_invoice,
            cancel_invoice,
            delete_invoice,
            list_payments,
            list_payments_filtered,
            get_next_receipt_number,
            list_payment_types,
            get_client_payment_summary,
            save_payment,
            record_payment,
            delete_payment,
            get_payment_by_receipt,
            get_client_statement,
            list_formats,
            save_format,
            list_price_groups,
            save_price_group,
            save_price_group_with_rates,
            duplicate_price_group,
            delete_price_group,
            get_group_prices,
            save_group_price,
            save_group_prices_bulk,
            save_cost_prices_bulk,
            save_format_shortcuts,
            create_format_and_seed_groups,
            get_client_rates,
            list_designs,
            list_pending_designs,
            list_pending_clients,
            get_design_attachment_data,
            get_bulk_pending_designs,
            mark_design_no_need,
            save_design_details,
            get_image_base64,
            attach_design_image,
            list_design_job_types,
            add_design_job_type,
            delete_design_job_type,
            get_pending_designs_count,
            list_all_design_gallery,
            check_garvi_status,
            auto_match_client_images,
            get_gst_summary,
            get_gst_filters,
            get_gst_table_data,
            get_gst_kpis_data,
            set_gst_invoices_filed,
            toggle_gstr9_filed,
            list_tax_slabs,
            save_tax_slab,
            get_aging_report,
            get_monthly_sales_report,
            get_executive_kpis,
            get_top_clients,
            get_company_profiles,
            get_company_profile,
            save_company_profile,
            get_app_settings,
            save_app_settings,
            list_users,
            save_user,
            update_user_picture,
            get_active_user,
            set_active_user,
            verify_user_login,
            delete_user,
            list_gst_due_dates,
            save_gst_due_dates,
            auto_update_gst_due_dates,
            get_notification_settings,
            save_notification_settings,
            global_search,
            list_notifications,
            mark_notification_read,
            clear_all_notifications,
            delete_notification,
            get_unread_notification_count,
            run_startup_notifications,
            get_db_health,
            optimize_db,
            backup_db,
            tools_browse_pdf_files,
            tools_scan_system_pdfs,
            tools_inspect_pdfs,
            tools_merge_pdfs,
            tools_get_quotation_init,
            tools_list_saved_quotations,
            tools_get_next_quotation_no,
            tools_preview_quotation,
            tools_save_quotation,
            tools_delete_quotation,
            tools_list_outstanding_clients,
            tools_get_reminder_client_details,
            tools_generate_reminder_pdf,
            execute_direct_print,
            calculate_item,
            calculate_invoice,
            format_currency,
            amount_to_words,
            detect_garvi_assistant,
            export_text_file,
            save_payment_receipt_image,
            convert_deliveries_to_invoices,
            save_company_logo,
            list_system_printers,
            open_printer_properties,
            export_invoice_pdf,
            get_invoice_pdf_preview,
            get_bulk_invoices_pdf_preview,
            export_delivery_pdf,
            get_delivery_pdf_preview,
            get_bulk_deliveries_pdf_preview,
            export_statement_pdf,
            get_statement_pdf_preview,
            export_design_artwork_pdf,
            get_artwork_pdf_preview,
            export_quotation_pdf,
            get_quotation_pdf_preview,
            find_garvi_design_image,
            cleanup_garvi_staging_files,
            export_monthly_report_pdf,
            get_monthly_report_preview,
            open_in_file_manager,
            open_file_external,
            backup_database,
            choose_restore_file_dialog,
            restore_database,
            reset_all_data_start_fresh,
            list_document_sequences,
            save_document_sequence,
            save_document_sequences_bulk,
            get_next_document_number,
            calculate_screen_print_item,
            list_garment_masters,
            save_garment_master,
            list_print_methods,
            save_print_method,
            list_enquiries,
            save_enquiry,
            delete_enquiry,
            list_erp_quotations,
            get_erp_quotation,
            save_erp_quotation,
            delete_erp_quotation,
            convert_quotation_to_order,
            list_sales_orders,
            get_sales_order,
            save_sales_order,
            delete_sales_order,
            list_customer_material_receipts,
            save_customer_material_receipt,
            list_erp_artworks,
            save_erp_artwork,
            list_screens,
            save_screen,
            list_machines,
            save_machine,
            list_job_cards,
            save_job_card,
            update_job_card_stage,
            list_production_sessions,
            save_production_session,
            list_inventory_items,
            save_inventory_item,
            record_stock_movement,
            list_stock_movements,
            list_suppliers,
            save_supplier,
            list_purchase_orders,
            save_purchase_order,
            list_goods_receipts,
            save_goods_receipt,
            list_purchase_bills,
            save_purchase_bill,
            save_supplier_payment,
            list_qc_inspections,
            save_qc_inspection,
            list_packing_records,
            save_packing_record,
            list_dispatches,
            save_dispatch,
            list_expenses,
            save_expense,
            delete_expense,
            list_accounts_chart,
            list_journal_entries,
            get_financial_statements,
            list_job_cost_sheets,
            save_job_cost_sheet,
            list_backup_history,
            get_erp_dashboard_summary
        ])
        .run(tauri::generate_context!())
        .expect("error while running PrintFlow ERP application");
}
